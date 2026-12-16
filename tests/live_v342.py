"""v3.4.2 live check on https://fitset.deed.page/: version, SW cache, overload tip, no console errors.
Test-browser storage only; does not touch a real user's phone."""
import os, sys, json, uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('LL_BASE', 'https://fitset.deed.page/')
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.4.2')
LIVE = os.environ['LL_BASE']
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = '/workspace/gym-app/screens/v342/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)

def db_press_hist():
    path = '/tmp/live342-db-press.json'
    tz = ZoneInfo('America/Vancouver')
    st = {'unit': 'kg', 'plan_days': 5, 'plan_chosen': True, 'goal': 'muscle', 'level': 'beginner',
          'onboarded': True, 'look_asked': True, 'install_dismissed': True, 'rest_secs': 90, 'gender': 'm', 'accent': 'gold'}
    db = {'v': 1, 'schema': 5, 'exercises': [{'id': 'incline-dumbbell-press', 'name': 'Incline Dumbbell Press', 'created_at': '2026-10-20T01:00:00.000Z', 'library': True}],
          'sessions': [], 'sets': [], 'bodyweight': [], 'planCustom': {}, 'settings': st, 'meta': {'rev': 40}}
    for i in range(8):
        d = datetime(2026, 11, 9, 18, 0, tzinfo=tz) + timedelta(days=i)
        sid = str(uuid.uuid4())
        started = d.astimezone(timezone.utc)
        db['sessions'].append({'id': sid, 'day': d.strftime('%Y-%m-%d'), 'started_at': started.strftime('%Y-%m-%dT%H:%M:%S.000Z'),
                               'ended_at': (started + timedelta(minutes=25)).strftime('%Y-%m-%dT%H:%M:%S.000Z')})
        t = started
        for r in (12, 12, 12):
            t += timedelta(minutes=2)
            db['sets'].append({'id': str(uuid.uuid4()), 'session_id': sid, 'exercise_id': 'incline-dumbbell-press',
                               'weight': 16, 'unit': 'kg', 'reps': r, 'logged_at': t.strftime('%Y-%m-%dT%H:%M:%S.000Z')})
    json.dump(db, open(path, 'w'))
    return path

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # 1. fresh load: version + SW cache
    ctx = new_ctx(b, SMALL)
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(LIVE + '?fresh=' + str(os.getpid()), wait_until='networkidle'); ready(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'fresh: live serves {EXP}')
    if pg.evaluate("!!navigator.serviceWorker"):
        pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller || false", timeout=30000)
    pg.reload(wait_until='networkidle'); ready(pg)
    keys = pg.evaluate("caches.keys()")
    check(f'liftlog-v{EXP}' in keys, f'fresh: service worker cache liftlog-v{EXP} installed ({keys})')
    check(not ca, f'fresh: no console errors ({ca[:3]})')
    ctx.close()

    # 2. tip on Quick log (beginner, 16 kg dumbbell press hit the top of the range)
    ctx, pg, ca = open_page(b, SMALL, WED, db_press_hist())
    check(pg.evaluate('window.__liftlog.version') == EXP, f'tip: live {EXP}')
    check(pg.evaluate("JSON.parse(localStorage.getItem('liftlog.v1')).schema === 5"), 'tip: schema still 5')
    if pg.locator('#quick-anyway').count():
        pg.click('#quick-anyway'); pg.wait_for_timeout(400)
    else:
        pg.evaluate("window.__liftlog.openQuickLog && window.__liftlog.openQuickLog()")
        pg.wait_for_timeout(400)
    pg.fill('#new-ex', 'Incline Dumbbell Press'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(450); hide_toast(pg)
    badge = pg.inner_text('#progress-text') if pg.locator('#progress-text').count() else ''
    check('Beginner step: +1 kg' in badge, f'tip: existing badge shows Beginner step: +1 kg ({badge!r})')
    check('17' in badge and 'kg' in badge, f'tip: next weight is 17 kg ({badge!r})')
    check(pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1"), 'tip: no sideways scroll at 360')
    if pg.locator('#progress-badge').count() and pg.locator('#progress-badge').is_visible():
        pg.locator('#progress-badge').scroll_into_view_if_needed()
    hide_toast(pg); pg.wait_for_timeout(250)
    pg.screenshot(path=SH + '03-live-tip-beginner-dumbbell-360.png')
    check(not ca, f'tip: no console errors ({ca[:3]})')
    ctx.close()
    b.close()

print(f'\nPASS {len(ok)}  FAIL {len(errs)}')
if errs:
    print('FAILED: ' + '; '.join(errs)); raise SystemExit(1)
