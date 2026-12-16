"""FitSet v3.4.2: level-aware overload tip shows in the existing coach / progress copy.
Serve app/ on :8931 first."""
import json, os, uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.4.2')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = '/workspace/gym-app/screens/v342/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)

def beginner_hist():
    path = '/tmp/v342-beg-squat.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(
        unit='lb', level='beginner', onboarded=True, look_asked=True, install_dismissed=True, gender='m', accent='gold'))
    return path

def db_press_hist():
    """Beginner, kg, several sessions of Incline Dumbbell Press at 16 kg × 12 (hits 8-12)."""
    path = '/tmp/v342-db-press.json'
    tz = ZoneInfo('America/Vancouver')
    st = {'unit': 'kg', 'plan_days': 5, 'plan_chosen': True, 'goal': 'muscle', 'level': 'beginner',
          'onboarded': True, 'look_asked': True, 'install_dismissed': True, 'rest_secs': 90, 'gender': 'm'}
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

def tall(pg, sel, n=48):
    loc = pg.locator(sel)
    if not loc.count(): return False
    bb = loc.first.bounding_box()
    return bool(bb) and bb['height'] >= n - 0.5

def fits(pg):
    return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # 1. Beginner + squat history: same 5 lb jump, but the tip names the beginner step
    ctx, pg, ca = open_page(b, SMALL, WED, beginner_hist())
    check(pg.evaluate('window.__liftlog.version') == EXP, 'squat: app ' + EXP)
    check(pg.evaluate("JSON.parse(localStorage.getItem('liftlog.v1')).schema === 5"), 'squat: schema still 5')
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(350)
    why = pg.inner_text('#coach-why') if pg.locator('#coach-why').count() else ''
    tip = (pg.inner_text('#coach-t') if pg.locator('#coach-t').count() else '') + ' ' + why
    check('Beginner step: +5 lb' in tip, f'squat: coach tip names the beginner step ({tip!r})')
    check('increase by 5 lb' in why and '195 lb × 6' in pg.inner_text('#wn-target'), f'squat: increment stays the loadable 5 lb step ({why!r})')
    check(tall(pg, '#coach-use') and fits(pg), 'squat: Use is ≥48 px; no sideways scroll')
    hide_toast(pg); pg.screenshot(path=SH + '01-coach-beginner-squat-360.png')
    check(not ca, f'squat: no console errors ({ca[:3]})')
    ctx.close()

    # 2. Beginner + dumbbell 16 kg × 12: smaller +1 kg jump, label in the existing progress tip
    ctx, pg, ca = open_page(b, SMALL, WED, db_press_hist())
    check(pg.evaluate('window.__liftlog.version') == EXP, 'db: app ' + EXP)
    if pg.locator('#quick-anyway').count():
        pg.click('#quick-anyway'); pg.wait_for_timeout(350)
    else:
        pg.evaluate("window.__liftlog.openQuickLog && window.__liftlog.openQuickLog()")
        pg.wait_for_timeout(350)
    pg.fill('#new-ex', 'Incline Dumbbell Press'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(400); hide_toast(pg)
    badge = pg.inner_text('#progress-text') if pg.locator('#progress-text').count() else ''
    prev = pg.inner_text('#prev-line') if pg.locator('#prev-line').count() else ''
    tg = pg.inner_text('#target-line') if pg.locator('#target-line').count() else ''
    blob = ' '.join([badge, prev, tg])
    check('Beginner step: +1 kg' in blob, f'db: existing tip shows Beginner step: +1 kg ({blob!r})')
    check('17' in blob and 'kg' in blob, f'db: next weight is 17 kg ({blob!r})')
    check(fits(pg), 'db: no sideways scroll at 360')
    hide_toast(pg)
    # crop-friendly full view of the logger tip
    if pg.locator('#progress-badge').count() and pg.locator('#progress-badge').is_visible():
        pg.locator('#progress-badge').scroll_into_view_if_needed()
    elif pg.locator('#prev-line').count():
        pg.locator('#prev-line').scroll_into_view_if_needed()
    pg.wait_for_timeout(200)
    pg.screenshot(path=SH + '02-tip-beginner-dumbbell-360.png')
    check(not ca, f'db: no console errors ({ca[:3]})')
    ctx.close()
    b.close()

print(f'\nPASS {len(ok)}  FAIL {len(errs)}')
if errs:
    print('FAILED: ' + '; '.join(errs)); raise SystemExit(1)
