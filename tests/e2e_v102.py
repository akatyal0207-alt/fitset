"""Lift Log v1.0.2 end-to-end tests (Playwright + Chrome): device-local times in several zones + the Time zone setting, and
snapshots inside the full backup (download + share sheet, Replace / Merge import, no nesting). Serve app/ on :8931 first.
Screenshots: 73-time-zone.png, 74-import-snapshots.png."""
import json, os, re, sys, time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
import ql_shim  # v2.1.0: Quick log is its own screen now (see tests/ql_shim.py)
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8931/'
SHOTS = '/workspace/gym-app/screenshots/'
MON = "new Date(2026, 10, 9, 18, 0, 0).getTime()"
errs, ok = [], []
def check(c, m): (ok if c else errs).append(m); print(('PASS ' if c else 'FAIL ') + m, flush=True)
def watch(pg, bag):
    pg.on('console', lambda m: m.type == 'error' and bag.append(f'{m.type}: {m.text}'))
    pg.on('pageerror', lambda e: bag.append(f'pageerror: {e}'))
def new_ctx(b, now=None, scripts=(), tz=None, w=390, h=844, **extra):
    kw = dict(**extra, viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True)
    if tz: kw['timezone_id'] = tz
    ctx = b.new_context(**kw)
    for s in scripts: ctx.add_init_script(s)
    if now: ctx.add_init_script(f"window.__liftlogNow = {now};")
    return ctx
def ready(pg): pg.wait_for_function('window.__liftlog && !window.__llBooting', timeout=8000)
def hide_toast(pg): pg.evaluate("document.getElementById('toast').classList.add('hidden')")
def onboard(pg):
    pg.wait_for_selector('#onboard:not(.hidden)')
    pg.click('#onboard [data-goal="muscle"]'); pg.click('#ob-next'); pg.click('#onboard [data-days="5"]'); pg.click('#ob-next')
    pg.click('#onboard [data-level="intermediate"]'); pg.click('#ob-next'); pg.click('#onboard [data-unit="lb"]'); pg.click('#ob-next')
    pg.wait_for_selector('#onboard', state='hidden'); pg.wait_for_function('history.state && history.state.d === 0'); hide_toast(pg)
def fresh(b, **kw):
    ctx = new_ctx(b, **kw); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg); return ctx, pg, ca
MEM = lambda pg: pg.evaluate('JSON.parse(JSON.stringify(window.__liftlog.db))')
def skip_rest(pg):
    if pg.locator('#rest-skip').is_visible(): pg.click('#rest-skip')
def pick(pg, name):
    pg.fill('#new-ex', name); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(150); hide_toast(pg)
def log(pg, wt, r, kind=''):
    pg.click(f'#set-type [data-k="{kind}"]'); pg.fill('#weight', str(wt)); pg.fill('#reps', str(r)); pg.click('#log-btn'); pg.wait_for_timeout(150)
def seed(pg, js, arg=None):
    pg.evaluate("""([src, arg]) => { const d = JSON.parse(localStorage.getItem('liftlog.v1')); (new Function('d', 'arg', src))(d, arg); d.meta.rev = (d.meta.rev || 0) + 100; localStorage.setItem('liftlog.v1', JSON.stringify(d)); }""", [js, arg])
def overlap(a, b): return a and b and not (a['x'] + a['width'] <= b['x'] or b['x'] + b['width'] <= a['x'] or a['y'] + a['height'] <= b['y'] or b['y'] + b['height'] <= a['y'])


# shift the page clock so "now" is a chosen instant (timers still run normally)
def clock_at(ms): return """(() => { const R = Date, off = %d - R.now(); class D extends R { constructor(...a) { if (!a.length) super(R.now() + off); else super(...a); } static now() { return R.now() + off; } } window.Date = D; })();""" % ms
def utc_ms(local, tz): return int(local.replace(tzinfo=ZoneInfo(tz)).timestamp() * 1000)
def edit_time(pg):
    pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(150); pg.evaluate('window.__liftlog.openQuickLog()'); pg.wait_for_timeout(150)  # v2.1.0: today's sets live on the Quick log screen
    if not pg.locator('#today [data-qa="edit"]').is_visible(): pg.locator('#today .set').first.click()
    pg.click('#today [data-qa="edit"]'); pg.wait_for_selector('#sheet .set-time')
    t = pg.inner_text('#sheet .set-time').replace('\u202f', ' '); pg.click('#sheet-back'); pg.wait_for_timeout(150); return t
def csv_time(pg):
    pg.click('.tabs [data-tab="settings"]')
    with pg.expect_download() as dl: pg.click('#export-btn')
    row = open(dl.value.path()).read().splitlines()[1].split(','); return row[0], row[1]
def history_date(pg):
    pg.click('.tabs [data-tab="history"]'); pg.wait_for_timeout(200); return pg.inner_text('#history') if pg.locator('#history').count() else pg.inner_text('body')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # ===== 1. A set logged at 9:14 local shows 9:14 everywhere, in the browser's own zone =====
    cases = [('America/Los_Angeles', datetime(2026, 11, 14, 9, 14)), ('America/Los_Angeles', datetime(2026, 7, 14, 9, 14)),
             ('America/Vancouver', datetime(2026, 11, 14, 9, 14)), ('America/Vancouver', datetime(2026, 7, 14, 9, 14)),
             ('America/Denver', datetime(2026, 11, 14, 9, 14)), ('America/Denver', datetime(2026, 7, 14, 9, 14)), ('Etc/GMT+8', datetime(2026, 11, 14, 9, 14))]
    for tz, local in cases:
        ms = utc_ms(local, tz)
        ctx = new_ctx(b, tz=tz, scripts=[clock_at(ms)]); pg = ctx.new_page(); ca = []; watch(pg, ca)
        pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
        off = pg.evaluate('-new Date().getTimezoneOffset()')
        pick(pg, 'Bench Press'); log(pg, 135, 5); skip_rest(pg); hide_toast(pg)   # logged live, "now" = 9:14 local
        stored = MEM(pg)['sets'][0]['logged_at']
        shown = edit_time(pg); d, t = csv_time(pg)
        pg.click('.tabs [data-tab="home"]'); pg.click('#finish-btn'); pg.wait_for_selector('#sheet:not(.hidden) #ok'); pg.click('#sheet #ok')
        pg.click('.tabs [data-tab="history"]'); pg.click('#hist-seg [data-v="sessions"]'); pg.wait_for_timeout(300); pg.locator('#hist-sessions [data-session]').first.click(); pg.wait_for_timeout(300)
        title = pg.inner_text('#session-title')
        check(shown == '9:14 AM' and t == '09:14' and d == local.strftime('%Y-%m-%d') and local.strftime('%b %-d') in title,
              f'{tz} {local:%b}: logged at 9:14 local (stored {stored}, browser offset {off} min) → edit sheet "{shown}", CSV {d} {t}, history "{title}"')
        check(stored.endswith('Z'), f'{tz} {local:%b}: stored in universal time only ({stored})')
        check(not ca, f'no console errors ({tz}): ' + json.dumps(ca[:2])); ctx.close()

    # ===== 2. Existing (v1.0.1-format) data displays in the device zone; nothing to migrate =====
    old = json.load(open('/tmp/v101-backup.json')) if os.path.exists('/tmp/v101-backup.json') else None
    check(old is None or all(s['logged_at'].endswith('Z') for s in old['sets']), 'older backups store set times as UTC ISO strings (no local-time strings to migrate)')
    ctx = new_ctx(b, tz='America/Los_Angeles'); pg = ctx.new_page(); pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pick(pg, 'Curl'); log(pg, 30, 10); skip_rest(pg); hide_toast(pg)
    pg.evaluate("() => { const d = window.__liftlog.db; d.sets[0].logged_at = '2026-11-14T17:12:00.000Z'; window.__liftlog.save(); }")  # what v1.0.1 stored for 9:12 AM PST
    shown = edit_time(pg); d, t = csv_time(pg)
    check(shown == '9:12 AM' and t == '09:12', f'a set stored by an older version at 17:12Z shows 9:12 AM in Pacific Standard Time (UI "{shown}", CSV {t})')
    ctx.close()

    # ===== 3. Browser with the new BC rules (Vancouver = UTC-7) but a phone clock on PST: Settings → Time zone =====
    ms = Date_ms = int(datetime(2026, 11, 14, 17, 14, tzinfo=timezone.utc).timestamp() * 1000)
    ctx = new_ctx(b, tz='America/Vancouver', scripts=[clock_at(ms)]); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pick(pg, 'Bench Press'); log(pg, 135, 5); skip_rest(pg); hide_toast(pg)
    before = edit_time(pg)
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(200)
    st = pg.inner_text('#tz-status')
    check('America/Vancouver' in st and 'UTC−7' in st and 'BC stopped changing clocks' in st, 'Settings shows the zone the app uses + the BC 2026 note: ' + st[:120])
    pg.click('#tz-btn'); pg.wait_for_selector('#sheet [data-tz="Etc/GMT+8"]')
    pg.evaluate("document.querySelector('#tz-btn').scrollIntoView({block:'center'})"); pg.wait_for_timeout(200)
    pg.screenshot(path=SHOTS + '73-time-zone.png')
    pg.click('#sheet [data-tz="Etc/GMT+8"]'); pg.click('#tz-save'); pg.wait_for_timeout(200)
    after = edit_time(pg); d, t = csv_time(pg)
    check(before == '10:14 AM' and after == '9:14 AM' and t == '09:14', f'browser on new BC rules shows {before}; after picking "Always UTC−8" the set shows {after}, CSV {t}')
    pg.reload(wait_until='networkidle'); ready(pg)
    check(edit_time(pg) == '9:14 AM' and MEM(pg)['settings']['tz'] == 'Etc/GMT+8', 'the choice is saved and survives a reload')
    pg.click('.tabs [data-tab="settings"]'); pg.click('#tz-btn'); pg.wait_for_selector('#sheet [data-tz=""]'); pg.click('#sheet [data-tz=""]'); pg.click('#tz-save'); pg.wait_for_timeout(200)
    check(edit_time(pg) == '10:14 AM' and MEM(pg)['settings']['tz'] == '', 'Automatic goes back to the browser zone')
    check(not ca, 'no console errors (time zone): ' + json.dumps(ca[:2])); ctx.close()
    ctx = new_ctx(b, tz='America/Los_Angeles'); pg = ctx.new_page(); pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pg.click('.tabs [data-tab="settings"]'); st = pg.inner_text('#tz-status')
    check('America/Los_Angeles' in st and 'BC stopped' not in st, 'no BC note for other zones: ' + st[:80]); ctx.close()

    # ===== 4. Snapshots ride along in the full backup =====
    ctx, pg, ca = fresh(b, now=MON)
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(300)
    pg.evaluate("() => Promise.all([]).then(() => LLStore.setSnapshots([]))")  # start clean (the daily one)
    ids = []
    for i, (name, wt) in enumerate((('Squat', 185), ('Deadlift', 225), ('Row', 135), ('Press', 95))):
        pg.click('.tabs [data-tab="home"]'); pick(pg, name); log(pg, wt, 5); skip_rest(pg); hide_toast(pg)
        pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(150); pg.click('#snap-now'); pg.wait_for_timeout(500)
    snaps = pg.evaluate('window.__liftlog.snapshots()')
    check(len(snaps) == 3, f'the phone keeps the newest 3 snapshots ({len(snaps)})')
    with pg.expect_download() as dl: pg.click('#export-json')
    bk = json.load(open(dl.value.path())); raw = open(dl.value.path()).read()
    check(len(bk.get('snapshots', [])) == 3 and [s['id'] for s in bk['snapshots']] == [s['id'] for s in snaps], 'the full backup file contains the 3 snapshots, newest first')
    check(all('snapshots' not in s['data'] for s in bk['snapshots']) and raw.count('"snapshots"') == 1, 'no snapshot contains nested snapshots (backup cannot grow recursively)')
    check([len(s['data']['sets']) for s in bk['snapshots']] == [4, 3, 2] and bk['snapshots'][0]['reason'], 'each snapshot carries its own full data: ' + str([len(s['data']['sets']) for s in bk['snapshots']]))
    open('/tmp/v102-backup.json', 'w').write(raw)
    # share-sheet path carries the same file
    pg.evaluate("""() => { window.__shared = null; navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = await d.files[0].text(); }; }""")
    pg.click('#export-json'); pg.wait_for_timeout(500)
    sh = json.loads(pg.evaluate('window.__shared') or '{}')
    check(pg.evaluate('window.__llLastBackup') == 'share' and len(sh.get('snapshots', [])) == 3, 'the share-sheet backup has the 3 snapshots too')
    # export twice more: size stays the same (no growth)
    pg.evaluate("() => { navigator.canShare = () => false; }")
    with pg.expect_download() as dl2: pg.click('#export-json')
    s2 = len(open(dl2.value.path()).read())
    check(abs(s2 - len(raw)) < 200, f'backup size is stable across exports ({len(raw)} → {s2} bytes)')
    check(not ca, 'no console errors (backup): ' + json.dumps(ca[:2])); ctx.close()

    # Replace on another phone: its snapshots become the backup's (plus the "Before import" safety copy)
    ctx, pg, ca = fresh(b, now=MON)
    pick(pg, 'Lunge'); log(pg, 50, 10); skip_rest(pg); hide_toast(pg)
    pg.click('.tabs [data-tab="settings"]'); pg.click('#snap-now'); pg.wait_for_timeout(500)
    mine = [s['id'] for s in pg.evaluate('window.__liftlog.snapshots()')]
    pg.set_input_files('#import-file', '/tmp/v102-backup.json'); pg.wait_for_selector('#imp-replace')
    check('3 snapshots in the backup' in pg.inner_text('#imp-snaps'), 'import preview: ' + pg.inner_text('#imp-snaps'))
    hide_toast(pg); pg.wait_for_timeout(700)
    pg.screenshot(path=SHOTS + '74-import-snapshots.png')
    pg.click('#imp-replace'); pg.wait_for_timeout(900)
    got = pg.evaluate('window.__liftlog.snapshots()'); gid = [s['id'] for s in got]
    check(len(got) == 3 and got[0]['reason'] == 'Before import (replace)' and gid[1:] == [s['id'] for s in bk['snapshots'][:2]] and not set(mine) & set(gid),
          'Replace: the phone\'s old snapshots are replaced by the backup\'s (newest 2 + the safety copy of what was here): ' + json.dumps([s['reason'] for s in got]))
    check(len(MEM(pg)['sets']) == 4 and 'snapshots' not in MEM(pg), 'Replace: workout data = backup; snapshots are not stored inside the data')
    pg.reload(wait_until='networkidle'); ready(pg); pg.click('.tabs [data-tab="settings"]'); pg.wait_for_selector('#snap-list .snap')
    check(pg.locator('#snap-list .snap').count() == 3, 'imported snapshots are listed after a reload')
    pg.click(f'#snap-list [data-restore="{bk["snapshots"][1]["id"]}"]'); pg.wait_for_selector('#cf-yes'); pg.click('#cf-yes'); pg.wait_for_timeout(800)
    check(len(MEM(pg)['sets']) == 3, 'an imported snapshot restores (3 sets)')
    check(not ca, 'no console errors (replace): ' + json.dumps(ca[:2])); ctx.close()

    # Merge: union by id / content, newest 3, no duplicates on a second import
    ctx, pg, ca = fresh(b, now=MON)
    pick(pg, 'Lunge'); log(pg, 50, 10); skip_rest(pg); hide_toast(pg)
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(300)
    pg.evaluate("() => LLStore.setSnapshots([])")
    pg.evaluate("""(bk) => LLStore.setSnapshots([{ id: 'snap-future', at: '2030-01-01T00:00:00.000Z', reason: 'Mine (newest)', bytes: 2, hash: 'h-mine', json: localStorage.getItem('liftlog.v1'), workouts: 1, sets: 1 }])""", bk)
    for rnd in (1, 2):
        pg.set_input_files('#import-file', '/tmp/v102-backup.json'); pg.wait_for_selector('#imp-merge'); pg.click('#imp-merge'); pg.wait_for_timeout(900)
        got = pg.evaluate('window.__liftlog.snapshots()'); gid = [s['id'] for s in got]
        check(len(got) == 3 and len(set(gid)) == 3 and gid[0] == 'snap-future', f'Merge #{rnd}: newest 3 by time, no duplicates: ' + json.dumps([s['reason'] for s in got]))
    pg.evaluate("() => { const i = document.getElementById('import-file'); i.value = ''; }")
    bad = json.loads(open('/tmp/v102-backup.json').read()); bad['snapshots'] = [{'id': '../../x', 'at': 'nope', 'data': []}, {'id': 'ok-1', 'at': '2026-11-20T00:00:00Z', 'data': bad['snapshots'][0]['data']}]
    open('/tmp/v102-bad.json', 'w').write(json.dumps(bad))
    pg.set_input_files('#import-file', '/tmp/v102-bad.json'); pg.wait_for_selector('#imp-merge')
    txt = pg.inner_text('#sheet')
    check('1 damaged snapshot will be skipped' in txt and '1 snapshot in the backup' in txt, 'damaged snapshots are flagged and skipped')
    pg.click('#imp-cancel'); pg.wait_for_timeout(200)
    check(not ca, 'no console errors (merge): ' + json.dumps(ca[:2])); ctx.close()
    b.close()

print(f'\n{len(ok)} passed, {len(errs)} failed')
for e in errs: print('FAIL', e)
sys.exit(1 if errs else 0)
