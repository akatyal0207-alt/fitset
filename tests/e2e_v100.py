"""Lift Log v1.0.3 end-to-end tests + screenshots 60-69 (Playwright + Chrome). Serve app/ on :8931 first (or pass a base URL).
Covers: real v0.4.0 / v0.3.1 -> v1.0.3 upgrade (old app writes the data, then the page is switched to v1.0.3 on the SAME origin),
IndexedDB primary + localStorage fallback, supersets (no rest mid-round, rest after the round, Quick Log auto-advance),
set quick actions (± / duplicate / delete + Undo / keyboard Delete), Repeat This Workout, chart tabs + e1RM, RPE + CSV,
progress nudge, body heatmap, exercise detail, import preview (merge dedupe / replace / cancel) + snapshot, snapshots restore,
share-sheet backup + download fallback + cancel, manifest shortcuts, offline boot from the service worker, Media Session,
v1 UI: hero, quick unit toggle, NEW PR badge, live volume, rest presets, Flex Card share/clipboard."""
import json, os, re, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
import ql_shim  # v2.1.0: Quick log is its own screen now (see tests/ql_shim.py)
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8931/'
APP = '/workspace/gym-app/app'
SHOTS = '/workspace/gym-app/screenshots/'
FRI = "new Date(2026, 10, 13, 18, 0, 0).getTime()"   # Friday = Arms day with Superset A + B (5-day plan)
MON = "new Date(2026, 10, 9, 18, 0, 0).getTime()"
errs, ok = [], []
def check(c, m): (ok if c else errs).append(m); print(('PASS ' if c else 'FAIL ') + m, flush=True)
def watch(pg, bag):
    pg.on('console', lambda m: m.type == 'error' and bag.append(f'{m.type}: {m.text}'))
    pg.on('pageerror', lambda e: bag.append(f'pageerror: {e}'))
def new_ctx(b, w=390, h=844, now=None, scripts=(), dpr=2):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, is_mobile=True, has_touch=True, accept_downloads=True)
    for s in scripts: ctx.add_init_script(s)
    if now: ctx.add_init_script(f"window.__liftlogNow = {now};")
    return ctx
def onboard(pg):
    pg.wait_for_selector('#onboard:not(.hidden)')
    pg.click('#onboard [data-goal="muscle"]'); pg.click('#ob-next'); pg.click('#onboard [data-days="5"]'); pg.click('#ob-next')
    pg.click('#onboard [data-level="intermediate"]'); pg.click('#ob-next'); pg.click('#onboard [data-unit="lb"]'); pg.click('#ob-next')
    pg.wait_for_selector('#onboard', state='hidden'); pg.wait_for_function('history.state && history.state.d === 0')
    hide_toast(pg)
def hide_toast(pg): pg.evaluate("document.getElementById('toast').classList.add('hidden')")
def ready(pg): pg.wait_for_function('window.__liftlog && !window.__llBooting', timeout=8000)
def skip_rest(pg):
    if pg.locator('#rest-skip').is_visible(): pg.click('#rest-skip')
MEM = lambda pg: pg.evaluate('JSON.parse(JSON.stringify(window.__liftlog.db))')
IDB = lambda pg: pg.evaluate("""() => new Promise(res => { const r = indexedDB.open('liftlog'); r.onsuccess = () => { const d = r.result;
  const t = d.transaction('kv'); const a = t.objectStore('kv').get('state'), m = t.objectStore('kv').get('migration');
  t.oncomplete = () => { res({ state: a.result ? JSON.parse(a.result.json) : null, rev: a.result && a.result.rev, migration: m.result || null }); d.close(); }; }; r.onerror = () => res(null); })""")
def seed(pg, fn_js, arg=None):
    pg.evaluate("""([src, arg]) => { const d = JSON.parse(localStorage.getItem('liftlog.v1')); (new Function('d', 'arg', 'C', src))(d, arg, window.Core); localStorage.setItem('liftlog.v1', JSON.stringify(d)); }""", [fn_js, arg])
# seeded history: n sessions 2 days apart before "now": 1 warm-up + 3 working sets, library ids
HIST = """const now = new Date(window.__liftlogNow); const n = arg.n, reps = arg.reps || 8, w0 = arg.w || 135, id = arg.id || 'barbell-bench-press', name = arg.name || 'Barbell Bench Press';
  if (!d.exercises.some(e => e.id === id)) d.exercises.push({ id, name, created_at: '2026-09-01T10:00:00Z', library: true });
  for (let i = n; i >= 1; i--) { const day = new Date(now); day.setDate(now.getDate() - i * 2); const sid = 'h' + id + i;
    d.sessions.push({ id: sid, day: C.dayKey(day), started_at: day.toISOString(), ended_at: new Date(day.getTime() + 3000000).toISOString() });
    let t = day.getTime(); const add = (wt, r, k) => { t += 60000; const s = { id: sid + '-' + t, session_id: sid, exercise_id: id, weight: wt, unit: 'lb', reps: r, logged_at: new Date(t).toISOString() }; if (k) s.kind = k; d.sets.push(s); };
    add(95, 10, 'warmup'); for (let k = 0; k < 3; k++) add(w0 + (n - i) * 5, reps); }"""

def start_server(port, root):
    pr = subprocess.Popen([sys.executable, '/workspace/gym-app/tests/swserver.py', str(port), root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try: urllib.request.urlopen(f'http://127.0.0.1:{port}/index.html', timeout=1); return pr
        except Exception: time.sleep(0.1)
    return pr

EXP = os.environ.get('LL_EXPECT', '1.0.3')  # v1.0.4: version-aware
def leave_wo(pg):  # v1.0.4: back during a workout now asks first (in-app); choose "Leave · keep it running"
    pg.wait_for_timeout(250)
    if pg.locator('#lv-leave').is_visible(): pg.click('#lv-leave'); pg.wait_for_timeout(300)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ============ A. real upgrade: v0.4.0 and v0.3.1 write data, then the same origin serves v1.0.3 ============
    for old, port in (('/workspace/gym-app-v0.4.0-backup', 8941), ('/workspace/gym-app-v0.3.1-backup', 8942)):
        tag = os.path.basename(old).replace('gym-app-', '').replace('-backup', '')
        srv = start_server(port, old); U = f'http://127.0.0.1:{port}/'
        ctx = new_ctx(b, now=MON); pg = ctx.new_page(); ca = []; watch(pg, ca)
        pg.goto(U, wait_until='networkidle'); pg.wait_for_timeout(600)
        check(pg.evaluate('window.__liftlog && window.__liftlog.version') == tag.lstrip('v'), f'{tag}: old app running ({tag})')
        onboard(pg)
        pg.fill('#new-ex', 'Goblet Squat'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(200); hide_toast(pg)
        for wt, r in ((40, 10), (45, 8)):
            pg.fill('#weight', str(wt)); pg.fill('#reps', str(r)); pg.click('#log-btn'); pg.wait_for_timeout(150); skip_rest(pg)
        old_db = json.loads(pg.evaluate("localStorage.getItem('liftlog.v1')"))
        check(len(old_db['sets']) == 2 and 'rev' not in old_db.get('meta', {}), f'{tag}: old app saved 2 sets in localStorage (no rev field)')
        urllib.request.urlopen(f'{U}__root?d={APP}').read()      # "deploy" v1.0.3 on the same origin
        pg.reload(wait_until='networkidle'); pg.wait_for_timeout(300)
        if pg.evaluate('!window.__liftlog || window.__liftlog.version !== "' + EXP + '"'): pg.reload(wait_until='networkidle')
        ready(pg); pg.wait_for_timeout(500)
        st = pg.evaluate('window.__liftlog.storage()'); idb = IDB(pg); m = MEM(pg)
        check(pg.evaluate('window.__liftlog.version') == EXP and pg.locator('#onboard').is_hidden(), f'{tag}: v1.0.3 boots on the old data, no onboarding')
        check(st['engine'] == 'idb' and idb['migration'] and idb['migration']['verified'] is True and idb['migration']['from'] == 'localStorage', f'{tag}: one-time migration to IndexedDB is verified: {idb["migration"]}')
        check(len(m['sets']) == 2 and [s['weight'] for s in m['sets']] == [40, 45] and m['schema'] == 5, f'{tag}: both sets kept, schema 5')
        check(idb['state'] and len(idb['state']['sets']) == 2 and pg.evaluate("!!localStorage.getItem('liftlog.v1')"), f'{tag}: IndexedDB holds the data and the localStorage copy is kept')
        check('Goblet Squat' in pg.inner_text('#today'), f'{tag}: today\'s sets show after the upgrade')
        pg.reload(wait_until='networkidle'); ready(pg); pg.wait_for_timeout(300)
        check(IDB(pg)['migration']['at'] == idb['migration']['at'] and len(MEM(pg)['sets']) == 2, f'{tag}: migration runs only once')
        check(not ca, f'{tag}: no console errors: ' + json.dumps(ca[:3]))
        ctx.close(); srv.terminate()

    # ============ B. IndexedDB primary + fallback ============
    ctx = new_ctx(b, now=MON); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pg.fill('#new-ex', 'Leg Press'); pg.press('#new-ex', 'Enter'); pg.fill('#weight', '200'); pg.fill('#reps', '10'); pg.click('#log-btn'); pg.wait_for_timeout(300)
    pg.evaluate('window.__liftlog.flush()')
    pg.evaluate("localStorage.removeItem('liftlog.v1')")          # mirror lost -> IndexedDB still has everything
    pg.reload(wait_until='networkidle'); ready(pg); pg.wait_for_timeout(300)
    check(len(MEM(pg)['sets']) == 1 and pg.evaluate('window.__liftlog.storage().engine') == 'idb', 'IndexedDB is the primary store (data survives losing the localStorage copy)')
    check(pg.evaluate("!!localStorage.getItem('liftlog.v1')"), 'localStorage safety copy is rewritten from IndexedDB')
    ctx.close()
    NOIDB = "Object.defineProperty(window, 'indexedDB', { configurable: true, get() { return undefined; } });"
    ctx = new_ctx(b, now=MON, scripts=[NOIDB]); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    check(pg.evaluate('window.__liftlog.storage().engine') == 'ls', 'no IndexedDB -> falls back to localStorage')
    pg.fill('#new-ex', 'Leg Press'); pg.press('#new-ex', 'Enter'); pg.fill('#weight', '200'); pg.fill('#reps', '10'); pg.click('#log-btn'); pg.wait_for_timeout(200)
    pg.reload(wait_until='networkidle'); ready(pg); pg.wait_for_timeout(200)
    check(len(MEM(pg)['sets']) == 1, 'localStorage-only mode keeps sets across reloads')
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(300)
    check('localStorage' in pg.inner_text('#storage-status'), 'Settings says where data is stored: ' + pg.inner_text('#storage-status'))
    pg.click('#snap-now'); pg.wait_for_timeout(300)
    check(pg.locator('#snap-list .snap').count() >= 1, 'snapshots also work in localStorage-only mode')
    check(not ca, 'no console errors without IndexedDB: ' + json.dumps(ca[:3]))
    ctx.close()
    HANG = "indexedDB.open = () => ({});"   # open() never answers
    ctx = new_ctx(b, now=MON, scripts=[HANG]); pg = ctx.new_page(); ca = []; watch(pg, ca)
    t0 = time.time(); pg.goto(BASE, wait_until='load'); ready(pg); dt = time.time() - t0
    check(pg.locator('#onboard').is_visible() and pg.evaluate('window.__liftlog.storage().engine') == 'ls' and not pg.locator('#boot-error').count(), f'IndexedDB that hangs -> starts from localStorage after the timeout ({dt:.1f}s), no boot error')
    ctx.close()

    # ============ C. supersets ============
    ctx = new_ctx(b, now=FRI); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    seed(pg, HIST, {'n': 6}); pg.reload(wait_until='networkidle'); ready(pg); pg.wait_for_timeout(400)
    check('Arms' in pg.inner_text('#hero'), 'Friday = Arms day')
    cards = pg.locator('#today-plan .ex-card[data-kind="ex"]')
    check(cards.nth(1).get_attribute('data-ss') == 'A' and cards.nth(2).get_attribute('data-ss') == 'A' and cards.nth(3).get_attribute('data-ss') == 'B', 'superset A/B badges on the plan cards')
    check('Superset A · 1/2' in cards.nth(1).inner_text() and 'ss-first' in cards.nth(1).get_attribute('class') and 'ss-last' in cards.nth(2).get_attribute('class'), 'cards show "Superset A · 1/2" with a colored left border group')
    pg.evaluate("window.scrollTo(0, document.querySelector('#today-plan').offsetTop + 120)"); pg.wait_for_timeout(400)
    pg.screenshot(path=SHOTS + '61-superset.png')
    pg.fill('#new-ex', 'Incline Dumbbell Curl'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(200)
    pg.fill('#weight', '25'); pg.fill('#reps', '10'); pg.click('#log-btn'); pg.wait_for_timeout(250)
    check(pg.locator('#rest-bar').is_hidden() and 'Skull' in pg.inner_text('#cur-ex'), 'Quick Log: superset logs jump to the partner with NO rest: ' + pg.inner_text('#cur-ex'))
    pg.fill('#weight', '50'); pg.fill('#reps', '10'); pg.click('#log-btn'); pg.wait_for_timeout(250)
    check(pg.locator('#rest-bar').is_visible() and 'Incline' in pg.inner_text('#cur-ex'), 'Quick Log: rest starts only after the last exercise of the round, next round preselected')
    check(pg.locator('#rb-presets .rp').count() == 3, 'rest bar has 60/90/120 presets')
    pg.click('#rest-skip')
    pg.evaluate('window.scrollTo(0,0)'); pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)')
    pg.locator('#workout .wo-dots [data-goto="1"]').click(); pg.wait_for_timeout(200)
    check('Superset A · 1/2' in pg.inner_text('#wo-ss'), 'workout mode shows the superset badge')
    vol0 = pg.inner_text('#wo-vol')
    def first_open():
        rows = pg.locator('#workout .set-row2'); return rows.nth([i for i in range(rows.count()) if 'done' not in rows.nth(i).get_attribute('class')][0])
    first_open().locator('[data-done]').click(); pg.wait_for_timeout(300)
    check(pg.locator('#wo-rest').count() == 0 and 'Skull' in pg.inner_text('#wo-name'), 'workout: checking curl auto-advances to skull crusher with no rest')
    check(pg.inner_text('#wo-vol') != vol0, f'live session volume updates ({vol0} -> {pg.inner_text("#wo-vol")})')
    first_open().locator('[data-done]').click(); pg.wait_for_timeout(300)
    check(pg.locator('#wo-rest').is_visible() and 'Round done' in pg.inner_text('#wo-rest'), 'workout: full rest after the round: ' + (pg.inner_text('#wo-rest .rs-next') if pg.locator('#wo-rest').count() else ''))
    check(pg.locator('#wo-rest .rest-presets .rp').count() == 3, 'rest presets 60/90/120 in the rest screen')
    pg.click('#wo-rest [data-rp="120"]'); pg.wait_for_timeout(200)
    # v1.1.0 FEATURE 2: a preset during a rest is remembered for THAT exercise (the Settings default stays)
    check(any(e.get('rest') == 120 for e in MEM(pg)['exercises']) and pg.evaluate('Math.round((window.__liftlog.rest().end - Date.now())/1000)') in range(117, 121), 'tapping 120s restarts the rest at 2:00 and remembers it for this exercise')
    pg.screenshot(path='/tmp/wo-rest.png')
    pg.click('#wr-skip'); pg.wait_for_timeout(150)
    check('Incline' in pg.inner_text('#wo-name'), 'after the round you are back on exercise 1 of the superset')
    pg.screenshot(path='/tmp/wo-superset.png')
    check(not ca, 'no console errors (supersets): ' + json.dumps(ca[:3]))
    pg.click('#wo-back'); leave_wo(pg); pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(300)
    pg.click('#week-plan [data-open="5"]'); pg.wait_for_selector('#sheet:not(.hidden)')
    check(pg.locator('#sheet [data-link]').count() == 4 and pg.get_attribute('#sheet [data-link="1"]', 'aria-pressed') == 'true', 'day sheet has link toggles between neighbours (curl+skull linked)')
    pg.click('#sheet [data-link="0"]'); pg.wait_for_timeout(200)
    raw = MEM(pg)['planCustom']['5']['5']['exercises']
    check([x.get('superset') for x in raw[:3]] == ['a', 'a', 'a'], 'linking a 3rd exercise makes a circuit: ' + str([x.get('superset') for x in raw]))
    check('Circuit A' in pg.inner_text('#sheet'), 'circuit label shown')
    pg.click('#sheet [data-link="0"]'); pg.wait_for_timeout(200)
    raw = MEM(pg)['planCustom']['5']['5']['exercises']; check(raw[0].get('superset') is None and raw[1].get('superset') == 'a', 'unlinking restores the superset')
    ctx.close()

    # ============ D. nudge, set quick actions, effort, CSV, backup, chart, repeat ============
    ctx = new_ctx(b, now=MON); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    seed(pg, HIST, {'n': 5, 'reps': 12, 'w': 100}); pg.reload(wait_until='networkidle'); ready(pg); pg.wait_for_timeout(300)
    pg.fill('#new-ex', 'Barbell Bench Press'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(300)
    pt = pg.inner_text('#progress-badge') if pg.locator('#progress-badge').is_visible() else ''
    check('Ready to progress: Try 125 lb × 8 or 120 lb × 13' in pt, 'progress nudge after a session at the top of the range (default 8-12): ' + pt.replace('\n', ' '))
    pg.click('#progress-badge [data-prog="a"]'); check(pg.input_value('#weight') == '125' and pg.input_value('#reps') == '8', 'tapping the suggestion pre-fills 125 × 8')
    pg.click('#log-btn'); pg.wait_for_timeout(200); skip_rest(pg)
    check(pg.locator('#today .set .pr-new').count() == 0, 'no NEW PR badge for 125 × 8 (e1RM 158 < 168 from 120 × 12)')
    chip = pg.locator('#today .set').first; chip.click(); pg.wait_for_timeout(150)
    check(pg.locator('#today .set-tray').count() == 1 and pg.locator('#today .set').first.get_attribute('aria-expanded') == 'true', 'tap a set -> quick-action tray (aria-expanded)')
    pg.click('#today [data-qa="w+"]'); pg.click('#today [data-qa="r+"]'); pg.wait_for_timeout(100)
    s0 = MEM(pg)['sets'][-1]; check(s0['weight'] == 130 and s0['reps'] == 9, f'+weight / +rep micro-adjusters ({s0["weight"]} × {s0["reps"]})')
    check(pg.evaluate("document.activeElement && document.activeElement.dataset.qa") == 'r+', 'focus stays on the button after an adjust (keyboard friendly)')
    check(pg.locator('#today .set .pr-new').count() == 1 and pg.locator('#today .set.pr').count() == 1, 'pulsing NEW PR badge once the set beats the best e1RM (130 × 9)')
    pg.evaluate('window.scrollTo(0, document.querySelector("#today").offsetTop - 260)'); pg.wait_for_timeout(300)
    hide_toast(pg); pg.wait_for_timeout(50); pg.screenshot(path=SHOTS + '62-set-actions.png')
    n0 = len(MEM(pg)['sets']); pg.click('#today [data-qa="dup"]'); pg.wait_for_timeout(200)
    check(len(MEM(pg)['sets']) == n0 + 1 and MEM(pg)['sets'][-1]['weight'] == 130, '1-tap duplicate')
    skip_rest(pg)
    pg.click('#today .dup-last'); pg.wait_for_timeout(200); check(len(MEM(pg)['sets']) == n0 + 2, 'group "Same" button duplicates the last set in 1 tap')
    skip_rest(pg)
    pg.locator('#today .set').last.click(); pg.click('#today [data-qa="del"]'); pg.wait_for_timeout(150)
    check(len(MEM(pg)['sets']) == n0 + 1 and 'Undo' in pg.inner_text('#toast'), 'delete shows an Undo toast')
    pg.click('#toast button'); pg.wait_for_timeout(150); check(len(MEM(pg)['sets']) == n0 + 2, 'Undo brings the deleted set back')
    pg.locator('#today .set').last.focus(); pg.keyboard.press('Delete'); pg.wait_for_timeout(150)
    check(len(MEM(pg)['sets']) == n0 + 1, 'keyboard Delete on a focused set deletes it (with Undo)')
    pg.click('.tabs [data-tab="settings"]'); pg.click('#effort-seg [data-v="rpe"]'); pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(200)
    check(pg.locator('#effort-ql [data-ef]').count() == 5, 'RPE pills (6-10) appear in Quick Log when turned on')
    pg.click('#set-type [data-k="warmup"]'); check(pg.locator('#effort-ql').count() == 0, 'no RPE pills for warm-up sets'); pg.click('#set-type [data-k=""]')
    pg.click('#effort-ql [data-ef="8"]'); check(pg.get_attribute('#effort-ql [data-ef="8"]', 'aria-checked') == 'true', 'RPE pill is a radio (aria-checked)')
    pg.fill('#weight', '125'); pg.fill('#reps', '8'); pg.click('#log-btn'); pg.wait_for_timeout(200)
    check(MEM(pg)['sets'][-1].get('rpe') == 8 and '@8' in pg.inner_text('#today'), 'RPE 8 stored on the set and shown as "@8"')
    skip_rest(pg)
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(200)
    with pg.expect_download() as dl: pg.click('#export-btn')
    csv = open(dl.value.path()).read().strip().split('\n')
    check(csv[0].split(',')[8:11] == ['set_type', 'rpe', 'rir'] and csv[-1].split(',')[8:11] == ['normal', '8', ''], 'CSV: rpe/rir appended as trailing columns: ' + csv[-1])  # v3.6.0: utc_offset, logged_at follow
    with pg.expect_download() as dl: pg.click('#export-json')
    bk = json.load(open(dl.value.path()))
    check(pg.evaluate('window.__llLastBackup') == 'download' and bk['sets'][-1].get('rpe') == 8, 'no share sheet -> backup downloads (JSON keeps rpe)')
    pg.click('.tabs [data-tab="history"]'); pg.wait_for_timeout(200); pg.locator('#hist-lifts .list-item').first.click(); pg.wait_for_timeout(300)
    tabs = pg.locator('#metric-seg [role=tab]')
    check(tabs.count() == 3 and tabs.all_inner_texts() == ['Max Weight', 'e1RM', 'Session Volume'] and pg.get_attribute('#tab-e1rm', 'aria-selected') == 'true', 'chart tabs: Max Weight / e1RM / Session Volume (tablist)')
    pg.locator('#tab-e1rm').focus(); pg.keyboard.press('ArrowLeft'); pg.wait_for_timeout(200)
    check(pg.get_attribute('#tab-top', 'aria-selected') == 'true' and 'Heaviest' in pg.inner_text('#metric-cap'), 'arrow keys move between chart tabs')
    pg.click('#tab-vol'); pg.wait_for_timeout(200); check('volume' in pg.inner_text('#metric-cap').lower(), 'Session Volume tab')
    pg.click('#tab-e1rm'); pg.wait_for_timeout(300)
    today_best = pg.evaluate("""() => { const db = window.__liftlog.db, t = db.sessions[db.sessions.length - 1];
       return Math.max(...db.sets.filter(s => s.session_id === t.id && s.kind !== 'warmup').map(s => s.weight * (1 + s.reps / 30))); }""")
    mlat = re.search(r'Latest\s*([\d,.]+)', pg.inner_text('#chart-summary'))
    check(mlat and abs(float(mlat.group(1).replace(',', '')) - today_best) < 1.0, f'e1RM = Epley w × (1 + reps/30) of the best working set ({today_best:.1f}); warm-ups excluded')
    hide_toast(pg); pg.wait_for_timeout(50); pg.screenshot(path=SHOTS + '63-chart-tabs.png')
    pg.click('.tabs [data-tab="history"]'); pg.click('#hist-seg [data-v="sessions"]'); pg.wait_for_timeout(200)
    check(pg.locator('#hist-open').is_visible(), 'v1.0.1: today\'s unfinished workout is not listed in History (in-progress note)'); pg.locator('#hist-sessions [data-session]').nth(0).click(); pg.wait_for_timeout(300)
    pg.click('#repeat-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(300)
    wo = MEM(pg)['meta']['workout']
    check(wo.get('custom') and wo['custom']['exercises'][0]['id'] == 'barbell-bench-press' and wo['custom']['exercises'][0]['sets'] == 3, 'Repeat This Workout loads the past exercises + set count into today')
    rows = pg.locator('#workout .set-row2'); vals = [(rows.nth(i).locator('[data-in="w"]').input_value(), rows.nth(i).locator('[data-in="r"]').input_value()) for i in range(rows.count())]
    pf = wo['custom']['exercises'][0].get('prefill') or []
    check(len(pf) == 3 and all(x['w'] == 120 and x['r'] == 12 for x in pf), 'repeated workout carries that session\'s exact targets (120 × 12 ×3): ' + str(pf))
    check(len(vals) >= 3 and ('130', '9') in vals, 'sets already logged today fill the first rows as done: ' + str(vals))
    check('Repeat' in pg.inner_text('.wo-title'), 'workout title says Repeat · <date>')
    pg.click('#wo-back'); pg.wait_for_timeout(200); leave_wo(pg); check('Repeat' in pg.inner_text('#hero') and 'Resume' in pg.inner_text('#hero'), 'Home hero shows the repeated workout in progress')
    check(not ca, 'no console errors (set actions / chart / repeat): ' + json.dumps(ca[:3]))
    ctx.close()

    # ============ F. heatmap + exercise detail ============
    ctx = new_ctx(b, now=FRI); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    seed(pg, """const now = new Date(window.__liftlogNow); const sid = 'tw'; d.sessions.push({ id: sid, day: C.dayKey(now), started_at: new Date(now.getTime() - 7200000).toISOString() });
      d.exercises.push({ id: 'barbell-bench-press', name: 'Barbell Bench Press', created_at: '2026-09-01T10:00:00Z', library: true }, { id: 'incline-dumbbell-curl', name: 'Incline Dumbbell Curl', created_at: '2026-09-01T10:00:00Z', library: true });
      for (let k = 0; k < 13; k++) d.sets.push({ id: 'tw' + k, session_id: sid, exercise_id: 'barbell-bench-press', weight: 135, unit: 'lb', reps: 8, logged_at: new Date(now.getTime() - 7000000 + k * 1000).toISOString() });
      for (let k = 0; k < 5; k++) d.sets.push({ id: 'tc' + k, session_id: sid, exercise_id: 'incline-dumbbell-curl', weight: 25, unit: 'lb', reps: 10, logged_at: new Date(now.getTime() - 6000000 + k * 1000).toISOString() });""")
    pg.reload(wait_until='networkidle'); ready(pg)
    pg.click(".tabs [data-tab=\"history\"]"); pg.wait_for_timeout(300); pg.click("#prog-tabs [data-pt=\"muscles\"]"); pg.wait_for_timeout(400)  # v2.1.0: muscle map moved Plan → Progress › Muscles
    lv = pg.evaluate("Object.fromEntries([...document.querySelectorAll('#body-map [data-m][data-side=front]')].map(e => [e.dataset.m, +e.dataset.level]))")
    check(lv.get('chest') == 4 and lv.get('biceps') == 2 and lv.get('quads') == 0, 'front heatmap shades chest deep (13 sets), biceps lighter (5), quads none: ' + json.dumps(lv))
    check(pg.locator('#body-map [data-side=back][data-m="back"]').count() == 1 and pg.locator('#body-map svg[role=img] desc').count() == 1 and pg.locator('#body-map .hm-key').count() == 5, 'front + back views, accessible title/desc and a 5-step legend')
    check('Chest: 13 working sets this week' in pg.evaluate("document.querySelector('#body-map [data-m=chest] title').textContent"), 'each region has a text label with its set count')
    pg.locator('#body-map').scroll_into_view_if_needed(); pg.evaluate('window.scrollBy(0,-90)'); pg.wait_for_timeout(300)
    hide_toast(pg); pg.wait_for_timeout(50); pg.screenshot(path=SHOTS + '64-heatmap.png')
    pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(300)  # v2.1.0: back to Plan for the library
    pg.fill('#lib-search', 'romanian'); pg.wait_for_timeout(200); pg.locator('#lib-list .lib-item').first.click(); pg.wait_for_selector('#sheet:not(.hidden)')
    st = pg.inner_text('#sheet')
    check('Hamstrings' in pg.inner_text('#exd-primary') and pg.inner_text('#exd-equipment').strip() != '' and pg.locator('#exd-cues li').count() == 3, 'exercise detail: primary/secondary muscles, equipment, 3 form cues: ' + pg.inner_text('#exd-primary') + ' / ' + pg.inner_text('#exd-equipment'))
    check(pg.locator('#sheet .form-hero img').count() >= 1 and 'How to do it' in st, 'detail shows the picture and the full how-to (folded)')
    pg.wait_for_timeout(400); hide_toast(pg); pg.wait_for_timeout(50); pg.screenshot(path=SHOTS + '65-exercise-detail.png')
    pg.locator('#sheet [data-zoom]').first.click(); pg.wait_for_timeout(300)
    check(pg.locator('#viewer').is_visible(), 'tapping the picture opens the big picture viewer')
    check(not ca, 'no console errors (heatmap/detail): ' + json.dumps(ca[:3]))
    ctx.close()

    # ============ G. import preview (merge / replace / cancel) + snapshots ============
    ctx = new_ctx(b, now=MON); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    seed(pg, HIST, {'n': 3}); pg.reload(wait_until='networkidle'); ready(pg); pg.wait_for_timeout(300)
    cur = MEM(pg); inc = json.loads(json.dumps(cur))
    inc['sessions'].append({'id': 'imp1', 'day': '2026-10-01', 'started_at': '2026-10-01T17:00:00.000Z'})
    inc['sets'].append({'id': 'imp1-a', 'session_id': 'imp1', 'exercise_id': 'barbell-bench-press', 'weight': 120, 'unit': 'lb', 'reps': 5, 'logged_at': '2026-10-01T17:05:00.000Z'})
    inc['sets'].append({'id': 'bad', 'session_id': 'imp1', 'exercise_id': 'barbell-bench-press', 'weight': 'x', 'reps': -1})
    open('/tmp/v1-import.json', 'w').write(json.dumps(inc))
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(200)
    n_sets = len(cur['sets'])
    pg.set_input_files('#import-file', '/tmp/v1-import.json'); pg.wait_for_selector('#imp-found')
    t = pg.inner_text('#imp-found')
    check(f'Found 4 workouts, {n_sets + 1} sets — Merge or Replace?' in t, 'import preview: ' + t)
    check('1 damaged row will be skipped' in pg.inner_text('#sheet') and pg.locator('#imp-merge').is_visible() and pg.locator('#imp-replace').is_visible() and pg.locator('#imp-cancel').is_visible(), 'preview lists skipped rows and offers Merge / Replace / Cancel')
    pg.wait_for_timeout(300); hide_toast(pg); pg.wait_for_timeout(50); pg.screenshot(path=SHOTS + '66-import-preview.png')
    pg.click('#imp-cancel'); pg.wait_for_timeout(200); check(len(MEM(pg)['sets']) == n_sets, 'Cancel changes nothing')
    pg.set_input_files('#import-file', '/tmp/v1-import.json'); pg.wait_for_selector('#imp-merge'); pg.click('#imp-merge'); pg.wait_for_timeout(500)
    m = MEM(pg); check(len(m['sets']) == n_sets + 1 and len({s['id'] for s in m['sets']}) == len(m['sets']), f'Merge adds only the new set (dedupe by id): {len(m["sets"])}')
    check('already here' in pg.inner_text('#toast'), 'merge toast reports duplicates: ' + pg.inner_text('#toast'))
    snaps = pg.evaluate('window.__liftlog.snapshots()')
    check(any('Before import (merge)' == s['reason'] for s in snaps), 'a snapshot is taken before applying the import')
    old = {"v": 1, "exercises": [{"id": "e1", "name": "Bench Press", "created_at": "2026-11-01T18:00:00.000Z"}], "sessions": [{"id": "s1", "day": "2026-11-01", "started_at": "2026-11-01T18:00:00.000Z"}],
           "sets": [{"id": "x1", "exercise_id": "e1", "session_id": "s1", "weight": 135, "unit": "lb", "reps": 8, "logged_at": "2026-11-01T18:05:00.000Z"}], "settings": {"unit": "lb"}, "meta": {}, "schema": 3}
    open('/tmp/v1-old.json', 'w').write(json.dumps(old))
    pg.set_input_files('#import-file', '/tmp/v1-old.json'); pg.wait_for_selector('#imp-replace'); pg.click('#imp-replace'); pg.wait_for_timeout(500)
    check(len(MEM(pg)['sets']) == 1 and MEM(pg)['schema'] == 5, 'Replace makes the data exactly the (old v0.3) backup')
    pg.set_input_files('#import-file', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': b'{"hello": 1}'}); pg.wait_for_timeout(300)
    check(pg.locator('#imp-found').count() == 0 and 'backup' in pg.inner_text('#toast').lower(), 'a non-backup file is rejected with a clear message: ' + pg.inner_text('#toast'))
    pg.click('.tabs [data-tab="home"]'); pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(400)
    check(pg.locator('#snap-list .snap').count() == 3, 'Settings lists the newest 3 snapshots (rolling)')
    pg.locator('#snap-list').scroll_into_view_if_needed(); pg.evaluate('window.scrollBy(0,160)'); pg.wait_for_timeout(300)
    hide_toast(pg); pg.wait_for_timeout(50); pg.screenshot(path=SHOTS + '67-snapshots.png')
    target = [s for s in pg.evaluate('window.__liftlog.snapshots()') if s['reason'] == 'Before import (replace)'][0]
    pg.click(f'#snap-list [data-restore="{target["id"]}"]'); pg.wait_for_selector('#sheet:not(.hidden) #cf-yes')
    msg = pg.inner_text('#cf-msg')
    pg.click('#cf-yes'); pg.wait_for_timeout(700)
    check('Are you sure?' in msg and len(MEM(pg)['sets']) == n_sets + 1, 'Restore asks "Are you sure?" in the app, then brings back the pre-replace data: ' + msg[:60])
    check(pg.evaluate('window.__liftlog.snapshots()')[0]['reason'] == 'Before restoring a snapshot', 'current data is snapshotted before a restore')
    pg.reload(wait_until='networkidle'); ready(pg); check(len(MEM(pg)['sets']) == n_sets + 1, 'restored data survives a reload')
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(300)
    before = len(MEM(pg)['sets'])
    pg.locator('#snap-list [data-restore]').last.click(); pg.wait_for_selector('#cf-no'); pg.click('#cf-no'); pg.wait_for_timeout(400); check(len(MEM(pg)['sets']) == before, 'Cancel on the confirm restores nothing')
    check(not ca, 'no console errors (import/snapshots): ' + json.dumps(ca[:3]))
    ctx.close()

    # ============ H. share sheet backup (file) + cancel ============
    FAKE_SHARE = """window.__shared = []; navigator.canShare = d => !!(d && d.files && d.files.length);
      navigator.share = async d => { if (window.__shareAbort) throw new DOMException('cancel', 'AbortError'); window.__shared.push({ files: (d.files || []).map(f => [f.name, f.type, f.size]), text: d.text || '' }); };"""
    ctx = new_ctx(b, now=MON, scripts=[FAKE_SHARE]); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg); seed(pg, HIST, {'n': 2}); pg.reload(wait_until='networkidle'); ready(pg)
    pg.click('.tabs [data-tab="settings"]'); pg.click('#export-json'); pg.wait_for_timeout(300)
    sh = pg.evaluate('window.__shared')
    check(len(sh) == 1 and sh[0]['files'][0][0].endswith('.json') and sh[0]['files'][0][1] == 'application/json' and pg.evaluate('window.__llLastBackup') == 'share', 'canShare({files}) -> backup goes to the share sheet as a .json File')
    check(MEM(pg)['meta']['backup']['lastExportAt'], 'shared backup counts as a backup (reminder resets)')
    pg.evaluate("window.__liftlog.db.meta.backup.lastExportAt = null; window.__shareAbort = true")
    pg.click('#export-json'); pg.wait_for_timeout(300)
    check(MEM(pg)['meta']['backup']['lastExportAt'] is None and 'cancelled' in pg.inner_text('#toast'), 'cancelling the share sheet does not mark a backup as done')
    ctx.close()

    # ============ I. manifest shortcuts ============
    man = json.loads(urllib.request.urlopen(BASE + 'manifest.webmanifest').read())
    check([s['url'] for s in man['shortcuts']] == ['./?action=start', './?action=plan', './?action=backup'] and all(s['icons'] for s in man['shortcuts']), 'manifest has Start Workout / View Plan / Export Backup shortcuts with icons')
    for u in [s['icons'][0]['src'] for s in man['shortcuts']]: check(urllib.request.urlopen(BASE + u).status == 200, 'shortcut icon served: ' + u)
    ctx = new_ctx(b, now=MON); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pg.goto(BASE + '?action=plan', wait_until='networkidle'); ready(pg); pg.wait_for_timeout(300)
    check(pg.locator('#view-plan').is_visible() and 'action=' not in pg.url, 'shortcut ?action=plan opens the Plan (param stripped)')
    pg.goto(BASE + '?action=start', wait_until='networkidle'); ready(pg); pg.wait_for_timeout(400)
    check(pg.locator('#workout').is_visible() and 'Barbell Bench Press' in pg.inner_text('#wo-name'), 'shortcut ?action=start opens today\'s workout')
    pg.goto(BASE + '?action=backup', wait_until='networkidle'); ready(pg); pg.wait_for_timeout(500)
    check(pg.locator('#view-settings').is_visible() and 'Export now' in pg.inner_text('#toast'), 'shortcut ?action=backup opens Settings and asks for one tap to export')
    with pg.expect_download() as dl: pg.click('#toast button')
    check(dl.value.suggested_filename.endswith('.json'), 'tapping Export now saves the backup')
    pg.goto(BASE + '#plan', wait_until='networkidle'); ready(pg); pg.wait_for_timeout(300); check(pg.locator('#view-plan').is_visible(), 'hash #plan works too')
    check(not ca, 'no console errors (shortcuts): ' + json.dumps(ca[:3]))
    ctx.close()

    # ============ J. offline boot from the service worker ============
    ctx = new_ctx(b, now=MON); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pg.wait_for_function('navigator.serviceWorker && navigator.serviceWorker.controller', timeout=15000); pg.wait_for_timeout(2500)
    keys = pg.evaluate(f"caches.open('liftlog-v{EXP}').then(c => c.keys()).then(k => k.map(r => new URL(r.url).pathname))")
    need = ['/store.js', '/app.js', '/core.js', '/plan.js', '/styles.css', '/manifest.webmanifest', '/icons/shortcut-start.png']
    nth = sum('/images/exercises/' in k for k in keys)
    check(all(any(k.endswith(n) for k in keys) for n in need) and nth >= 100, f'SW precaches the whole shell + {nth} thumbnails')
    ctx.set_offline(True)
    t0 = time.time(); pg.reload(wait_until='load'); ready(pg); dt = time.time() - t0
    check(pg.evaluate('window.__liftlog.version') == EXP and pg.locator('#hero').is_visible() and pg.locator('#boot-error').count() == 0, f'offline reload boots v1.0.3 from cache ({dt * 1000:.0f} ms)')
    check(dt < 3.0, 'offline boot is fast (no network wait)')
    imgs_ok = pg.evaluate("Promise.all([...document.querySelectorAll('#today-plan img, #today img, img[src*=exercises]')].slice(0, 3).map(i => Promise.race([fetch(i.currentSrc || i.src).then(r => r.ok && r.headers.get('content-type').startsWith('image'), () => false), new Promise(r => setTimeout(() => r(false), 3000))])))")
    imgs_ok = imgs_ok if imgs_ok else [False]
    check(imgs_ok and all(imgs_ok), 'exercise thumbnails load offline')
    ctx.set_offline(False); ctx.close()

    # ============ K. Media Session (lock screen) ============
    CAP = """window.__ms = {}; if (navigator.mediaSession) { const o = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);
      navigator.mediaSession.setActionHandler = (a, f) => { window.__ms[a] = f; try { o(a, f); } catch (e) {} }; }
      HTMLMediaElement.prototype.play = function () { window.__played = (window.__played || 0) + 1; return Promise.resolve(); };"""
    ctx = new_ctx(b, now=MON, scripts=[CAP]); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(200)
    check(pg.locator('#lock-on').is_enabled() and not pg.is_checked('#lock-on'), 'lock-screen timer setting exists, off by default')
    pg.locator('#lock-on').check(force=True); pg.click('.tabs [data-tab="home"]')
    pg.fill('#new-ex', 'Leg Press'); pg.press('#new-ex', 'Enter'); pg.fill('#weight', '200'); pg.fill('#reps', '10'); pg.click('#log-btn'); pg.wait_for_timeout(1200)
    md = pg.evaluate('window.__liftlog.media()'); meta = pg.evaluate("navigator.mediaSession.metadata && [navigator.mediaSession.metadata.title, navigator.mediaSession.metadata.artist]")
    check(md['on'] and re.match(r'Rest \d:\d\d', md['title'] or '') and meta and meta[1] == 'Leg Press', f'Media Session shows {meta} during rest (silent audio played: {pg.evaluate("window.__played")})')
    end0 = pg.evaluate('window.__liftlog.rest().end'); pg.evaluate("window.__ms.seekforward && window.__ms.seekforward()"); pg.wait_for_timeout(100)
    check(28000 <= pg.evaluate('window.__liftlog.rest().end') - end0 <= 31000, 'lock-screen seek-forward adds 30 s')
    pg.evaluate("window.__ms.nexttrack && window.__ms.nexttrack()"); pg.wait_for_timeout(200)
    check(not pg.evaluate('window.__liftlog.rest().active') and not pg.evaluate('window.__liftlog.media().on') and pg.evaluate('navigator.mediaSession.metadata') is None, 'lock-screen next/skip ends the rest and clears the media session')
    check(not ca, 'no console errors (media session): ' + json.dumps(ca[:3]))
    ctx.close()

    # ============ L. v1 UI: hero, quick unit toggle, flex card ============
    ctx = new_ctx(b, now=MON); pg = ctx.new_page(); ca = []; watch(pg, ca)
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg); seed(pg, HIST, {'n': 4}); pg.reload(wait_until='networkidle'); ready(pg); pg.wait_for_timeout(500)
    check(pg.locator('#hero .hero-ring').count() == 1 and pg.locator('.app-bar .brand').is_visible() and pg.locator('#unit-quick').is_visible(), 'hero ring + sticky app bar with brand, streak and lb/kg toggle')
    pg.evaluate('window.scrollTo(0,0)'); pg.wait_for_timeout(300); pg.screenshot(path=SHOTS + '68-hero-home.png'); pg.screenshot(path=SHOTS + '60-home.png')
    pg.click('#unit-quick'); pg.wait_for_timeout(200)
    check(MEM(pg)['settings']['unit'] == 'kg' and 'Switch to lb' in pg.get_attribute('#unit-quick', 'aria-label'), 'quick lb/kg toggle switches units')
    pg.click('#unit-quick'); hide_toast(pg)
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)')
    for i in range(3):
        pg.locator('#workout .set-row2').nth(i).locator('[data-done]').click(); pg.wait_for_timeout(150)
        if pg.locator('#wr-skip').count(): pg.click('#wr-skip')
    pg.click('#wo-finish'); pg.wait_for_selector('#flex-card'); pg.wait_for_timeout(700)
    fc = pg.inner_text('#flex-card'); fcl = fc.lower()
    check('volume' in fcl and 'sets' in fcl and 'prs' in fcl and 'time' in fcl and '3' in fc, 'Flex Card shows real volume, sets, PRs, duration, streak: ' + fc.replace('\n', ' | '))
    pg.locator('#flex-card').scroll_into_view_if_needed(); pg.wait_for_timeout(300); pg.screenshot(path=SHOTS + '69-flex-card.png')
    pg.click('#flex-share'); pg.wait_for_timeout(800)
    clip = pg.evaluate('navigator.clipboard.readText()')
    check(pg.evaluate('window.__llLastFlex') == 'clipboard' and 'sets' in clip and 'FitSet' in clip, 'no share sheet -> summary text copied to the clipboard: ' + clip.replace('\n', ' | '))
    check(not ca, 'no console errors (UI/flex): ' + json.dumps(ca[:3]))
    ctx.close()
    ctx = new_ctx(b, now=MON, scripts=[FAKE_SHARE]); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.locator('#workout .set-row2').nth(0).locator('[data-done]').click(); pg.wait_for_timeout(150)
    if pg.locator('#wr-skip').count(): pg.click('#wr-skip')
    pg.click('#wo-finish'); pg.wait_for_selector('#flex-share'); pg.click('#flex-share'); pg.wait_for_timeout(1200)
    sh = pg.evaluate('window.__shared')
    check(sh and sh[0]['files'] and sh[0]['files'][0][1] == 'image/png' and sh[0]['files'][0][2] > 5000 and 'FitSet' in sh[0]['text'], f'share sheet gets a rendered PNG Flex Card + text ({sh[0]["files"][0][2] if sh and sh[0]["files"] else 0} bytes)')
    pg.evaluate("""() => { window.__png = null; }""")
    ctx.close()
    ctx = new_ctx(b, now=FRI); pg = ctx.new_page()
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg); pg.click('#theme-btn'); pg.wait_for_timeout(400)
    pg.screenshot(path='/tmp/v1-light.png'); check(pg.evaluate("document.documentElement.dataset.theme") == 'light', 'light theme still works'); ctx.close()
    b.close()

print(f'\n{len(ok)} passed, {len(errs)} failed')
for e in errs: print('  FAIL', e)
sys.exit(1 if errs else 0)
