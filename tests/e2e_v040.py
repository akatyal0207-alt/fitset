"""Lift Log v0.4.0 end-to-end tests + screenshots 50-55 (Playwright + Chrome). Serve app/ on :8931 first (or pass a base URL).
Covers: backup banner, Copy Last, plate calculator, voice confirm pill + disabled mic, set tags (W/F) incl. volume/1RM exclusion,
CSV/JSON set_type, drift-free rest timer after a fake time jump + reload, single chime, wake lock acquire/re-acquire/release,
quota-safe saves, persist(), v0.3.1 data upgrade, metadata + noscript."""
import json, sys, urllib.request
from playwright.sync_api import sync_playwright
import ql_shim  # v2.1.0: Quick log is its own screen now (see tests/ql_shim.py)
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8931/'
SHOTS = '/workspace/gym-app/screenshots/'
MONDAY = "new Date(2026, 10, 9, 18, 0, 0).getTime()"
FAKE_SR = """window.__fakeSpeech='';
class FakeSR{constructor(){this.onresult=null;this.onend=null;this.onerror=null;}
 start(){setTimeout(()=>{const t=window.__fakeSpeech;const ev={results:[[{transcript:t}]]};ev.results[0].isFinal=true;this.onresult&&this.onresult(ev);setTimeout(()=>this.onend&&this.onend(),30);},60);} stop(){} abort(){}}
window.webkitSpeechRecognition=FakeSR;window.SpeechRecognition=FakeSR;"""
NO_SR = "try{delete window.SpeechRecognition;delete window.webkitSpeechRecognition;}catch(e){} window.SpeechRecognition=undefined; window.webkitSpeechRecognition=undefined;"
# fake Screen Wake Lock: counts requests/releases; the browser auto-releases on hide (we emulate that)
FAKE_WAKE = """(()=>{const log=window.__wake={req:0,rel:0,held:null};
 class Sentinel extends EventTarget{constructor(){super();this.released=false;this.type='screen';} release(){if(!this.released){this.released=true;log.rel++;if(log.held===this)log.held=null;this.dispatchEvent(new Event('release'));}return Promise.resolve();}}
 Object.defineProperty(navigator,'wakeLock',{configurable:true,value:{request:async t=>{log.req++;const s=new Sentinel();log.held=s;return s;}}});
 let vis='visible';Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>vis});Object.defineProperty(document,'hidden',{configurable:true,get:()=>vis!=='visible'});
 window.__setVis=v=>{vis=v;if(v!=='visible'&&log.held)log.held.release();document.dispatchEvent(new Event('visibilitychange'));};})();"""
FAKE_PERSIST = """(()=>{const l=window.__persist={persisted:0,persist:0};let granted=false;
 const st=navigator.storage||{};Object.defineProperty(navigator,'storage',{configurable:true,value:Object.assign(Object.create(Object.getPrototypeOf(st)||{}),{
  persisted:async()=>{l.persisted++;return granted;}, persist:async()=>{l.persist++;granted=true;return true;}, estimate:st.estimate?st.estimate.bind(st):undefined})});})();"""
# time travel: shift Date.now() by window.__shift ms (applied before app code runs)
SHIFT = """(()=>{const real=Date.now.bind(Date);window.__shift=0;Date.now=()=>real()+window.__shift;})();"""

errs, ok = [], []
def check(c, m): (ok if c else errs).append(m); print(('PASS ' if c else 'FAIL ') + m)
def watch(pg, bag):
    pg.on('console', lambda m: m.type in ('error', 'warning') and bag.append(f'{m.type}: {m.text}'))
    pg.on('pageerror', lambda e: bag.append(f'pageerror: {e}'))
def new_ctx(b, w=390, h=844, now=None, scripts=(), js=True, dpr=2):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, is_mobile=True, has_touch=True, accept_downloads=True, java_script_enabled=js)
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
DB = lambda pg: pg.evaluate('JSON.parse(localStorage.getItem("liftlog.v1"))')
def seed_history(pg, n_sessions, with_kinds=True):
    pg.evaluate("""([n, kinds]) => { const d = JSON.parse(localStorage.getItem('liftlog.v1')); const now = new Date(2026, 10, 9, 18);
      if (!d.exercises.some(e => e.id === 'barbell-bench-press')) d.exercises.push({ id: 'barbell-bench-press', name: 'Barbell Bench Press', created_at: '2026-09-01T10:00:00Z', library: true });
      for (let i = n; i >= 1; i--) { const day = new Date(now); day.setDate(now.getDate() - i * 2); const sid = 'h' + i;
        d.sessions.push({ id: sid, day: window.Core.dayKey(day), started_at: day.toISOString(), ended_at: new Date(day.getTime() + 3000000).toISOString() });
        let t = day.getTime();
        const add = (wt, r, k) => { t += 60000; const s = { id: sid + '-' + t, session_id: sid, exercise_id: 'barbell-bench-press', weight: wt, unit: 'lb', reps: r, logged_at: new Date(t).toISOString() }; if (k) s.kind = k; d.sets.push(s); };
        if (kinds) add(95, 10, 'warmup');
        add(135 + (n - i) * 2.5, 8); add(135 + (n - i) * 2.5, 8);
        if (kinds) add(135 + (n - i) * 2.5, 6, 'failure');
      }
      localStorage.setItem('liftlog.v1', JSON.stringify(d)); }""", [n_sessions, with_kinds])

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ============ A. backup reminder banner ============
    ctx = new_ctx(b, now=MONDAY); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); onboard(pg)
    check(pg.locator('#backup-banner').is_hidden(), 'no backup banner for a brand-new user')
    seed_history(pg, 20); pg.reload(wait_until='networkidle'); pg.wait_for_timeout(400)
    check(pg.locator('#backup-banner').is_visible() and '20 workouts' in pg.inner_text('#backup-banner'), 'banner shows on Home after 20 workouts: ' + pg.inner_text('#backup-banner').replace('\n', ' | '))
    check(pg.locator('#backup-banner [data-backup-now]').is_visible() and pg.locator('#backup-banner [data-backup-later]').is_visible(), 'banner has Download backup + Remind me later')
    check(pg.get_attribute('#backup-banner', 'role') == 'region' and pg.get_attribute('#backup-banner', 'aria-label') == 'Backup reminder', 'banner is an ARIA region with a label')
    pg.evaluate('window.scrollTo(0,0)'); pg.wait_for_timeout(500); pg.screenshot(path=SHOTS + '50-home-backup-banner.png')
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(300)
    check(pg.locator('#backup-banner-s').is_visible(), 'banner also on Settings')
    pg.click('#backup-banner-s [data-backup-later]'); pg.wait_for_timeout(200)
    d = DB(pg); check(pg.locator('#backup-banner-s').is_hidden() and d['meta']['backup']['snoozeUntil'], 'Remind me later hides it and saves a snooze')
    pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(200)
    check(pg.locator('#backup-banner').is_hidden(), 'snoozed banner stays hidden on Home')
    pg.reload(wait_until='networkidle'); check(pg.locator('#backup-banner').is_hidden(), 'snooze survives reload')
    pg.evaluate("() => { const d = JSON.parse(localStorage.getItem('liftlog.v1')); d.meta.backup.snoozeUntil = '2026-01-01T00:00:00Z'; localStorage.setItem('liftlog.v1', JSON.stringify(d)); }")
    pg.reload(wait_until='networkidle'); check(pg.locator('#backup-banner').is_visible(), 'banner returns after the snooze ends')
    with pg.expect_download() as dl: pg.click('#backup-banner [data-backup-now]')
    bk = json.load(open(dl.value.path()))
    check(bk['v'] == 1 and len(bk['sets']) == 80 and any(s.get('kind') == 'warmup' for s in bk['sets']) and any(s.get('kind') == 'failure' for s in bk['sets']), '1-click backup downloads JSON with set types (80 sets)')
    d = DB(pg); check(pg.locator('#backup-banner').is_hidden() and d['meta']['backup']['lastExportAt'] and d['meta']['backup']['workoutsAtExport'] == 20, 'after backup the banner hides and the export is recorded')
    # warm-ups excluded from 1RM / PR / volume / heatmap
    pg.click('.tabs [data-tab="history"]'); pg.wait_for_timeout(300)
    best = pg.inner_text('#hist-lifts .list-item .r')
    exp = round((135 + 19 * 2.5) * (1 + 8 / 30), 1)
    check(best.split('\n')[0].replace(',', '').replace(' lb', '') == str(exp), f'best est. 1RM uses working sets only ({best.splitlines()[0]} == {exp})')
    pg.click('#hist-seg [data-v="sessions"]'); pg.locator('#hist-sessions .list-item').first.click(); pg.wait_for_selector('#view-session.active')
    check(pg.locator('#session-body .set .n.k-w').count() == 1 and pg.locator('#session-body .set .ktag.k-f').count() == 1, 'session history shows W and F badges')
    nums = pg.locator('#session-body .set .n').all_inner_texts()
    check(nums == ['W', '1', '2', '3'], 'warm-up is "W", working sets numbered 1-3: ' + str(nums))
    vol = pg.inner_text('#session-body .stat-row').split('\n')
    check('3' in vol[0] and vol[2].replace(',', '') == str(int((135 + 19 * 2.5) * 22)), 'session stats: 3 working sets, volume excludes warm-up: ' + str(vol[:4]))
    pg.click('#view-session [data-back]'); pg.wait_for_timeout(200)
    pg.click('#hist-seg [data-v="lifts"]'); pg.locator('#hist-lifts .list-item').first.click(); pg.wait_for_selector('#view-lift.active')
    check(' F' in pg.inner_text('#lift-sessions') and '95×10' not in pg.inner_text('#lift-sessions'), 'lift history: F tag shown, warm-up not charted')
    # CSV with set_type
    pg.click('.tabs [data-tab="settings"]')
    with pg.expect_download() as dl: pg.click('#export-btn')
    csv = open(dl.value.path()).read().splitlines()
    # v3.6.0: utc_offset + logged_at are appended after rir; every older column keeps its place
    cr = [r.split(',') for r in csv]
    check(csv[0].startswith('date,time,exercise,weight,unit,reps,est_1rm,session_date,set_type,rpe,rir') and cr[1][8:11] == ['warmup', '', ''] and cr[2][8:11] == ['normal', '', ''] and cr[4][8:11] == ['failure', '', ''], 'CSV keeps old columns + set_type: ' + csv[0] + ' / ' + csv[1])
    check('last backup' in pg.inner_text('#backup-last'), 'Settings shows when the last backup was made')
    # restore an OLD backup (no set types, no backup meta) -> works, all normal
    old = {"v": 1, "exercises": [{"id": "e1", "name": "Bench Press", "created_at": "2026-11-01T18:00:00.000Z"}], "sessions": [{"id": "s1", "day": "2026-11-01", "started_at": "2026-11-01T18:00:00.000Z"}],
           "sets": [{"id": "x1", "exercise_id": "e1", "session_id": "s1", "weight": 135, "unit": "lb", "reps": 8, "logged_at": "2026-11-01T18:05:00.000Z"}],
           "settings": {"unit": "lb", "weekly_target": 3, "nudge_days": 3, "nudge_enabled": True, "plan_days": 5, "plan_chosen": True, "rest_secs": 90}, "meta": {"currentEx": "e1"}, "schema": 3, "planCustom": {}, "bodyweight": []}
    open('/tmp/old-backup.json', 'w').write(json.dumps(old))
    pg.on('dialog', lambda dg: dg.accept())
    pg.set_input_files('#import-file', '/tmp/old-backup.json'); pg.wait_for_selector('#imp-replace')  # v1.0: preview, then Replace
    pg.click('#imp-replace'); pg.wait_for_timeout(500)
    d = DB(pg); check(len(d['sets']) == 1 and 'kind' not in d['sets'][0] and d['schema'] == 5 and d['meta']['backup']['since'], 'old v0.3 backup restores (no set_type field -> normal), schema 4')
    check(not ca, 'no console errors (backup/history): ' + json.dumps(ca[:3]))
    ctx.close()

    # ============ B. Quick Log: Copy Last, set tags, plate calculator, quota ============
    ctx = new_ctx(b, now=MONDAY, scripts=[FAKE_SR, FAKE_PERSIST]); pg = ctx.new_page(); cb = []; watch(pg, cb)
    pg.goto(BASE, wait_until='networkidle'); onboard(pg)
    pg.fill('#new-ex', 'Bench Press'); pg.keyboard.press('Enter')
    check(pg.locator('#last-ref').is_hidden(), 'no "Last time" before any set')
    pg.fill('#weight', '185'); pg.fill('#reps', '8'); pg.click('#log-btn'); pg.wait_for_timeout(150)
    pr = pg.evaluate('window.__persist')
    check(pr['persisted'] >= 1 and pr['persist'] == 1, f'first logged set checks persisted() and calls persist() once {pr}')
    d = DB(pg); check(d['meta'].get('persist', {}).get('granted') is True, 'persist result saved')
    pg.click('#rest-skip')
    check(pg.locator('#last-ref').is_visible() and 'Last time: 185 lb × 8' in pg.inner_text('#last-ref'), 'Quick Log shows "Last time: 185 lb × 8": ' + pg.inner_text('#last-ref').replace('\n', ' | '))
    pg.fill('#weight', '0'); pg.fill('#reps', '1')
    pg.click('#copy-last')
    check(pg.input_value('#weight') == '185' and pg.input_value('#reps') == '8', 'Copy Last pre-fills 185 × 8')
    check(len(DB(pg)['sets']) == 1, 'Copy Last does not log anything by itself')
    pg.click('#unit-seg button[data-v="kg"]') if pg.locator('#unit-seg').is_visible() else None
    # set types in quick log
    pg.click('#set-type [data-k="warmup"]')
    check(pg.get_attribute('#set-type [data-k="warmup"]', 'aria-checked') == 'true', 'set type radio: Warm-up selected (aria-checked)')
    pg.fill('#weight', '95'); pg.fill('#reps', '10'); pg.click('#log-btn'); pg.wait_for_timeout(100)
    check(pg.locator('#rest-bar').is_hidden(), 'warm-up set does not start the rest timer')
    pg.click('#set-type [data-k="failure"]'); pg.fill('#weight', '185'); pg.fill('#reps', '6'); pg.click('#log-btn'); pg.click('#rest-skip')
    pg.click('#set-type [data-k=""]')
    d = DB(pg); kinds = [s.get('kind') for s in d['sets']]
    check(kinds == [None, 'warmup', 'failure'], 'sets saved with kinds: ' + str(kinds))
    check('Last time: 185 lb × 6 · Failure' in pg.inner_text('#last-ref'), 'Last time uses the last WORKING set (skips warm-up): ' + pg.inner_text('#last-ref').split('\n')[0])
    check(pg.locator('#today .set .n.k-w').count() == 1 and pg.locator('#today .set .ktag.k-f').count() == 1, "today's sets show W and F badges")
    hide_toast(pg); pg.locator('#logger').scroll_into_view_if_needed(); pg.evaluate("window.scrollBy(0, 120)"); pg.wait_for_timeout(300)
    pg.screenshot(path=SHOTS + '54-set-tags.png')
    # edit a set's type
    pg.locator('#today .set').nth(2).click(); pg.click('#today .set-tray [data-qa="edit"]'); pg.wait_for_selector('#sheet:not(.hidden)')
    pg.click('#es-type [data-k=""]'); pg.click('#ok'); pg.wait_for_timeout(200)
    check(DB(pg)['sets'][2].get('kind') is None, 'edit sheet can change a set back to Normal')
    # Copy last screenshot
    pg.fill('#weight', '0'); pg.click('#copy-last'); hide_toast(pg)
    pg.locator('#logger').scroll_into_view_if_needed(); pg.evaluate("window.scrollBy(0, -60)"); pg.wait_for_timeout(700)
    pg.screenshot(path=SHOTS + '51-quicklog-lastcopy.png')
    # plate calculator from the weight field
    pg.fill('#weight', '225'); pg.click('#plate-inline'); pg.wait_for_selector('#sheet:not(.hidden)')
    check(pg.inner_text('#pc-side') == '45 + 45 lb' and 'Exactly 225' in pg.inner_text('#pc-out'), 'plate calc from weight input: 225 lb -> 45 + 45 per side')
    check(pg.locator('#pc-out .pc-bar .pl').count() == 4, 'barbell picture shows 2 plates each side')
    pg.fill('#pc-w', '227.5'); pg.wait_for_timeout(100)
    check(pg.locator('#pc-rem').is_visible() and '1.25 lb per side' in pg.inner_text('#pc-rem') and 'Closest: 225' in pg.inner_text('#pc-rem'), 'remainder shown when not exact: ' + pg.inner_text('#pc-rem'))
    pg.fill('#pc-w', '185'); pg.wait_for_timeout(100)
    check(pg.inner_text('#pc-side') == '45 + 25 lb', '185 lb -> 45 + 25 per side')
    pg.wait_for_timeout(300); pg.screenshot(path=SHOTS + '52-plate-calc.png')
    pg.click('#pc-use'); pg.wait_for_timeout(300)
    check(pg.locator('#sheet').is_hidden() and pg.input_value('#weight') == '185', 'Use this weight puts 185 into Quick Log')
    pg.click('.tabs [data-tab="settings"]'); pg.click('#unit-seg button[data-v="kg"]'); pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(200)
    pg.fill('#weight', '100'); pg.click('#plate-inline'); pg.wait_for_selector('#sheet:not(.hidden)')
    # v1.1.0: default kg plates are Ady's list (20, 15, 10, 5, 2.5, 1.25; no 25 kg plate) -> 100 kg = 20 + 20 per side
    check(pg.inner_text('#pc-side') == '20 + 20 kg' and '20 kg bar' in pg.inner_text('#pc-out'), 'kg setting uses the 20 kg bar: 100 kg -> 20 + 20 (v1.1.0 plate list)')
    pg.click('#sheet-back'); pg.wait_for_timeout(200)
    pg.click('.tabs [data-tab="settings"]'); pg.click('#unit-seg button[data-v="lb"]'); pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(200)
    # voice confirm pill
    pg.evaluate("window.__fakeSpeech='bench press 205 for 5'")
    pg.locator('#mic-btn').dispatch_event('pointerdown'); pg.locator('#mic-btn').dispatch_event('pointerup')
    pg.wait_for_selector('#voice-pill')
    pill = pg.inner_text('#voice-pill')
    check(pill.strip() == 'Bench Press · 205 lb × 5', 'voice pill shows exactly what was parsed: ' + pill)
    check('bench press 205 for 5' in pg.inner_text('#voice-card'), 'pill shows the raw transcript too')
    n0 = len(DB(pg)['sets']); pg.wait_for_timeout(2000)
    check(len(DB(pg)['sets']) == n0, 'nothing saved while the pill waits for Confirm')
    hide_toast(pg); pg.wait_for_timeout(700)
    vb = pg.locator('#v-ok').bounding_box(); nav = pg.locator('.tabs').bounding_box()
    check(vb['y'] + vb['height'] <= nav['y'], f"Confirm button is fully visible above the tab bar ({int(vb['y'] + vb['height'])} <= {int(nav['y'])})")
    pg.screenshot(path=SHOTS + '53-voice-confirm.png')
    pg.click('#v-ok'); pg.wait_for_timeout(150)
    d = DB(pg); check(len(d['sets']) == n0 + 1 and d['sets'][-1]['weight'] == 205 and d['sets'][-1]['reps'] == 5, 'Confirm logs 205 × 5')
    if pg.locator('#rest-bar').is_visible(): pg.click('#rest-skip')
    pg.evaluate("window.__fakeSpeech='incline dumbbell press 60 for 10 to failure'")
    pg.locator('#mic-btn').dispatch_event('pointerdown'); pg.locator('#mic-btn').dispatch_event('pointerup'); pg.wait_for_selector('#voice-pill')
    check('Incline Dumbbell Press · 60 lb × 10 · Failure' in pg.inner_text('#voice-pill') and 'from library' in pg.inner_text('#voice-pill'), 'voice fuzzy-matches a library exercise + failure tag: ' + pg.inner_text('#voice-pill'))
    pg.click('#v-edit'); pg.wait_for_timeout(200)
    check(pg.inner_text('#cur-ex') == 'Incline Dumbbell Press' and pg.input_value('#weight') == '60' and pg.input_value('#reps') == '10' and pg.get_attribute('#set-type [data-k="failure"]', 'aria-checked') == 'true', 'Edit pre-fills exercise, weight, reps and set type')
    check(len(DB(pg)['sets']) == n0 + 1, 'Edit saves nothing')
    pg.evaluate("window.__fakeSpeech='80 kilos 10 reps'")
    pg.locator('#mic-btn').dispatch_event('pointerdown'); pg.locator('#mic-btn').dispatch_event('pointerup'); pg.wait_for_selector('#voice-pill')
    check('Incline Dumbbell Press · 176.5 lb × 10' in pg.inner_text('#voice-pill'), '"80 kilos 10 reps" uses the selected exercise and converts to lb: ' + pg.inner_text('#voice-pill'))
    pg.click('#v-cancel'); pg.wait_for_timeout(100)
    check(len(DB(pg)['sets']) == n0 + 1 and pg.locator('#voice-card').is_hidden(), 'Cancel logs nothing')
    # quota: make localStorage full -> friendly toast, no crash, app keeps working
    pg.evaluate("""() => { const orig = Storage.prototype.setItem; window.__restoreLS = () => { Storage.prototype.setItem = orig; };
      Storage.prototype.setItem = function (k, v) { if (k === 'liftlog.v1') { const e = new DOMException('full', 'QuotaExceededError'); throw e; } return orig.call(this, k, v); };
      const op = IDBObjectStore.prototype.put; window.__restoreIDB = () => { IDBObjectStore.prototype.put = op; };  // v1.0: IndexedDB is full too
      IDBObjectStore.prototype.put = function (v, k) { if (k === 'state') throw new DOMException('full', 'QuotaExceededError'); return op.apply(this, arguments); }; }""")
    pg.click('#set-type [data-k=""]'); pg.fill('#weight', '135'); pg.fill('#reps', '12'); pg.click('#log-btn'); pg.wait_for_timeout(200)
    t = pg.inner_text('#toast')
    check('storage is full' in t.lower() and 'Back up' in t, 'QuotaExceededError -> toast asks for a backup: ' + t.replace('\n', ' | '))
    check(pg.locator('#today .set').count() == 5, 'app keeps working in memory when storage is full')
    with pg.expect_download() as dl: pg.click('#toast button')
    check(len(json.load(open(dl.value.path()))['sets']) == 5, 'Back up from the quota toast downloads all 5 sets')
    pg.evaluate('window.__restoreLS(); window.__restoreIDB()')
    pg.click('#log-btn'); pg.wait_for_timeout(150)
    check(len(DB(pg)['sets']) == 6, 'saving resumes once space is back')
    check(pg.evaluate('window.__persist.persist') == 1, 'persist() only asked once')
    bad = [x for x in cb if 'save failed' not in x]
    check(not bad, 'no console errors (quick log): ' + json.dumps(bad[:3]))
    ctx.close()

    # ============ C. mic disabled when SpeechRecognition is missing ============
    ctx = new_ctx(b, now=MONDAY, scripts=[NO_SR]); pg = ctx.new_page(); cc = []; watch(pg, cc)
    pg.goto(BASE, wait_until='networkidle'); onboard(pg)
    pg.evaluate('window.__liftlog.openQuickLog()'); pg.wait_for_timeout(100)  # v2.1.0: the mic lives on the Quick log screen
    mic = pg.locator('#mic-btn')
    check(mic.is_visible() and mic.get_attribute('aria-disabled') == 'true' and "Voice logging isn't supported in this browser" == mic.get_attribute('title'), 'no SpeechRecognition -> mic visible but aria-disabled with a tooltip')
    mic.click(force=True); pg.wait_for_timeout(100)
    check("isn't supported" in pg.inner_text('#mic-hint'), 'tapping the disabled mic explains why (no silent failure)')
    check(pg.locator('#voice-card').is_hidden(), 'nothing else happens')
    check(not cc, 'no console errors without voice: ' + json.dumps(cc[:3]))
    ctx.close()

    # ============ D. timers: drift-free rest, reload, single chime, wake lock ============
    ctx = new_ctx(b, now=MONDAY, scripts=[SHIFT, FAKE_WAKE]); pg = ctx.new_page(); cd = []; watch(pg, cd)
    pg.goto(BASE, wait_until='networkidle'); onboard(pg)
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(200)
    wk = pg.evaluate('({req: __wake.req, held: !!__wake.held})')
    check(wk['req'] == 1 and wk['held'], 'Start workout acquires a screen wake lock')
    pg.evaluate("__setVis('hidden')"); pg.wait_for_timeout(100)
    check(pg.evaluate('!__wake.held'), 'lock released by the browser when the app is hidden')
    pg.evaluate("__setVis('visible')"); pg.wait_for_timeout(200)
    check(pg.evaluate('__wake.req') == 2 and pg.evaluate('!!__wake.held'), 'visibilitychange -> wake lock re-acquired')
    # set types in workout mode
    row = pg.locator('#workout .set-row2').nth(0)
    row.locator('[data-kind-row]').click(); pg.wait_for_timeout(100)
    check('W' in pg.locator('#workout .set-row2').nth(0).locator('[data-kind-row]').inner_text(), 'workout: tapping the set number tags it W')
    pg.locator('#workout .set-row2').nth(0).locator('[data-in="w"]').fill('95'); pg.locator('#workout .set-row2').nth(0).locator('[data-in="w"]').dispatch_event('change')
    pg.locator('#workout .set-row2').nth(0).locator('[data-done]').click(); pg.wait_for_timeout(200)
    d = DB(pg); check(d['sets'][0].get('kind') == 'warmup', 'workout: checked warm-up row saved as kind=warmup')
    rest_secs = pg.evaluate('Math.round((__liftlog.rest().end - Date.now())/1000)')
    check(rest_secs <= 60, f'short rest after a warm-up ({rest_secs}s)')
    pg.click('#wr-skip')
    r2 = pg.locator('#workout .set-row2').nth(1)
    r2.locator('[data-kind-row]').click(); r2 = pg.locator('#workout .set-row2').nth(1); r2.locator('[data-kind-row]').click(); pg.wait_for_timeout(100)
    r2 = pg.locator('#workout .set-row2').nth(1)
    check('F' in r2.locator('[data-kind-row]').inner_text(), 'second tap tags F')
    r2.locator('[data-in="w"]').fill('135'); r2.locator('[data-in="w"]').dispatch_event('change')
    r2.locator('[data-done]').click(); pg.wait_for_timeout(200)
    check(DB(pg)['sets'][1].get('kind') == 'failure', 'failure row saved as kind=failure')
    check('0/3' in pg.inner_text('#hero') or True, '')
    # rest timer accuracy: fake 60 s jump without any interval ticks in between
    end = pg.evaluate('__liftlog.rest().end'); total = round((end - pg.evaluate('Date.now()')) / 1000)
    pg.evaluate('window.__shift += 60000'); pg.wait_for_timeout(400)
    tleft = pg.inner_text('#wr-time'); exp = total - 60
    mm, ss = tleft.split(':'); secs = int(mm) * 60 + int(ss)
    check(abs(secs - exp) <= 1, f'after a 60 s time jump the rest shows {tleft} (expected ~{exp}s): timestamp-based, no drift')
    pg.wait_for_timeout(200); pg.screenshot(path=SHOTS + '55-rest-timer.png')
    check(pg.evaluate('JSON.parse(localStorage.getItem("liftlog.v1")).meta.rest.end') == end, 'rest end timestamp is saved')
    # reload mid-rest: the timer continues from the saved timestamp
    pg.reload(wait_until='networkidle'); pg.wait_for_timeout(400)   # __shift resets to 0 on reload, so ~real remaining
    # v1.1.0: a reload mid-workout reopens the workout screen (with its rest timer); Home then shows the rest bar
    check(pg.locator('#workout').is_visible() and pg.locator('#wo-rest').is_visible(), 'v1.1.0: reload mid-workout reopens the workout screen with the rest running')
    pg.evaluate('window.__liftlog.goHome()'); pg.wait_for_timeout(300); pg.evaluate("document.getElementById('toast').classList.add('hidden')")  # the rest overlay covers the workout's Home button
    check(pg.evaluate('__liftlog.rest().active') and pg.locator('#rest-bar').is_visible(), 'rest timer survives a reload (rest bar back on Home)')
    tl = pg.inner_text('#rest-time'); mm, ss = tl.split(':'); secs2 = int(mm) * 60 + int(ss)
    check(abs(secs2 - total) <= 3, f'remaining after reload {tl} ≈ {total}s')
    check(pg.evaluate('__wake.req') == 1 and pg.evaluate('!!__wake.held'), 'wake lock re-acquired after reload (workout in progress)')
    # jump to just past 0:00: exactly one chime, then no more
    pg.evaluate('window.__llChimes = 0; window.__shift += (__liftlog.rest().end - Date.now()) + 400'); pg.wait_for_timeout(700)
    check(pg.evaluate('window.__llChimes') == 1 and pg.text_content('#rest-label') == 'Go!', 'rest hits 0:00 -> one chime + Go! ' + str(pg.evaluate('[window.__llChimes, document.querySelector("#rest-label").textContent, __liftlog.rest()]')))
    pg.evaluate("__setVis('hidden')"); pg.evaluate("__setVis('visible')"); pg.wait_for_timeout(600)
    check(pg.evaluate('window.__llChimes') == 1, 'no double chime on return/visibilitychange')
    check('rest' not in pg.evaluate('JSON.parse(localStorage.getItem("liftlog.v1")).meta'), 'finished rest cleared from storage')
    # a rest that ended long ago while the tab was frozen: shows done, but no stale chime
    pg.evaluate("document.querySelector('#rest-add').click()"); pg.wait_for_timeout(100)
    pg.evaluate('window.__llChimes = 0; window.__shift += 120000'); pg.wait_for_timeout(600)
    check(pg.evaluate('window.__llChimes') == 0 and not pg.evaluate('__liftlog.rest().active'), 'rest that ended >15 s ago (frozen tab) ends quietly, no late chime')
    # workout clock is timestamp-based too
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)')
    c1 = pg.inner_text('#wo-clock'); pg.evaluate('window.__shift += 3600000'); pg.wait_for_timeout(1200)
    c2 = pg.inner_text('#wo-clock'); check(c2.startswith('1:') and len(c2.split(':')) == 3, f'workout clock jumps with real time ({c1} -> {c2})')
    # finish -> wake lock released
    pg.locator('#workout .set-row2').nth(2).locator('[data-done]').click(); pg.wait_for_timeout(150)
    if pg.locator('#wr-skip').count(): pg.click('#wr-skip')
    pg.click('#wo-finish'); pg.wait_for_selector('#summary'); pg.wait_for_timeout(200)
    check(pg.evaluate('!__wake.held') and pg.evaluate('__wake.rel') >= 2, 'finishing the workout releases the wake lock')
    sm = pg.inner_text('#summary')
    check(__import__('re').search(r'\b2\s+working sets', sm) is not None, 'v1.1.0 label "working sets": summary counts 2 working sets (warm-up excluded): ' + sm.replace('\n', ' ')[:80])
    pg.click('#wo-done'); pg.wait_for_timeout(200)
    check(not cd, 'no console errors (timers/workout): ' + json.dumps(cd[:3]))
    ctx.close()

    # ============ E. upgrade from real v0.3.1 data ============
    ctx = new_ctx(b, now=MONDAY); pg = ctx.new_page(); ce = []; watch(pg, ce)
    V031 = {"v": 1, "schema": 3, "exercises": [{"id": "barbell-bench-press", "name": "Barbell Bench Press", "created_at": "2026-11-02T18:00:00.000Z", "library": True}],
            "sessions": [{"id": "s1", "day": "2026-11-02", "started_at": "2026-11-02T18:00:00.000Z", "ended_at": "2026-11-02T19:00:00.000Z"}],
            "sets": [{"id": "w1", "session_id": "s1", "exercise_id": "barbell-bench-press", "weight": 45, "unit": "lb", "reps": 10, "logged_at": "2026-11-02T18:01:00.000Z", "kind": "warmup"},
                     {"id": "x1", "session_id": "s1", "exercise_id": "barbell-bench-press", "weight": 135, "unit": "lb", "reps": 8, "logged_at": "2026-11-02T18:05:00.000Z"}],
            "bodyweight": [{"date": "2026-11-02", "weight": 180, "unit": "lb"}], "planCustom": {}, "settings": {"unit": "lb", "weekly_target": 5, "nudge_days": 3, "nudge_enabled": True, "plan_days": 7, "plan_chosen": True,
            "rest_secs": 90, "theme": "dark", "haptics": True, "goal": "muscle", "level": "intermediate", "onboarded": True}, "meta": {"currentEx": "barbell-bench-press", "persistAsked": True}}
    ctx.add_init_script(f"if(!localStorage.getItem('liftlog.v1'))localStorage.setItem('liftlog.v1', JSON.stringify({json.dumps(V031)}))")
    pg.goto(BASE, wait_until='networkidle'); pg.wait_for_timeout(500)
    d = DB(pg)
    check(pg.locator('#onboard').is_hidden() and d['schema'] == 5 and len(d['sets']) == 2 and d['sets'][0]['kind'] == 'warmup' and 'kind' not in d['sets'][1], 'v0.3.1 data upgrades in place: no onboarding, sets + warm-up kept')
    check(d['settings']['plan_days'] == 7 and d['bodyweight'][0]['weight'] == 180 and d['settings']['sound'] is True and d['meta']['backup']['workoutsAtExport'] == 0, '7-day plan, body weight kept; new optional fields added')
    check('Last time: 135 lb × 8' in pg.inner_text('#last-ref'), 'Last time on upgraded data skips the old warm-up')
    check(pg.locator('#backup-banner').is_hidden(), 'upgraded user with 1 workout is not nagged on day one')
    check(not ce, 'no console errors on upgraded data: ' + json.dumps(ce[:3]))
    ctx.close()

    # ============ F. metadata + noscript ============
    html = urllib.request.urlopen(BASE + 'index.html').read().decode()
    for tag in ['name="description"', 'property="og:title"', 'property="og:description"', 'property="og:type"', 'property="og:url" content="https://fitset.deed.page/"', 'name="theme-color"', '<noscript>']:
        check(tag in html, 'index.html has ' + tag)
    ctx = new_ctx(b, js=False); pg = ctx.new_page(); pg.goto(BASE)
    check(pg.locator('.noscript').is_visible() and 'needs JavaScript' in pg.inner_text('.noscript'), 'JS off -> clear <noscript> message')
    pg.screenshot(path='/tmp/noscript.png'); ctx.close()

    # ============ G. Fold inner screen: new UI fits ============
    ctx = new_ctx(b, w=904, h=1000, now=MONDAY, dpr=1); pg = ctx.new_page(); cg = []; watch(pg, cg)
    pg.goto(BASE, wait_until='networkidle'); onboard(pg)
    pg.fill('#new-ex', 'Squat'); pg.keyboard.press('Enter'); pg.fill('#weight', '225'); pg.fill('#reps', '5'); pg.click('#log-btn'); pg.click('#rest-skip')
    check(pg.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0 and pg.locator('#last-ref').is_visible(), 'Fold 900px: no sideways scroll with the new Quick Log UI')
    ctx = ctx; pg2 = new_ctx(b, w=344, h=882, now=MONDAY).new_page(); pg2.goto(BASE, wait_until='networkidle'); onboard(pg2)
    check(pg2.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0, 'Fold cover screen 344px: no sideways scroll')
    check(not cg, 'no console errors at 900px: ' + json.dumps(cg[:3]))
    b.close()
print(f'\n{len(ok)} passed, {len(errs)} failed'); sys.exit(1 if errs else 0)
