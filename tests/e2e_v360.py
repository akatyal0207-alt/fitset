"""FitSet v3.6.0 (local only): Ady's tester list.
1 rest timer docked above the tabs everywhere outside a workout + minimize chip · 2 a rest you picked survives goal changes ·
3 in-progress workout listed in History → Sessions (note kept) · 4 Finish + share card agree: PRs exclude baselines ·
5 fitset-YYYY-MM-DD.json/.csv (old liftlog-*.json still imports) · 6 CSV utc_offset + logged_at (ISO with offset), date/time kept ·
7 weekly ring counts finished workouts only · 8 Home progress strip (finished only, empty state, no fake numbers) ·
10 first tap on "Try without an account" works (fake Firebase that enforces the users/{uid} rules) ·
11 the Now strip follows typed reps/weight (display only) · 12 "Exported 1 set" and other counts.
Screenshots (360 px) → screens/v360/."""
import json, os, re, csv, io, time
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.6.0')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = '/workspace/gym-app/screens/v360/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)
LOOK = dict(gender='m', accent='gold', look_asked=True, install_dismissed=True)

def hist(name, **st):
    path = f'/tmp/v360-{name}.json'; extra = dict(LOOK); extra.update(st)
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=extra); return path
def blank(name, **st):
    path = f'/tmp/v360-{name}.json'
    s = {'unit': 'lb', 'plan_days': 5, 'plan_chosen': True, 'goal': 'muscle', 'level': 'beginner', 'onboarded': True, 'rest_secs': 90}; s.update(LOOK); s.update(st)
    json.dump({'v': 1, 'schema': 5, 'exercises': [], 'sessions': [], 'sets': [], 'bodyweight': [], 'planCustom': {}, 'settings': s, 'meta': {'rev': 1}}, open(path, 'w')); return path
def fits(pg): return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1")
def box(pg, sel):
    return pg.evaluate("s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return {top: b.top, bottom: b.bottom, left: b.left, right: b.right, w: b.width, h: b.height}; }", sel)
def tall(pg, sel, n=48):
    b2 = box(pg, sel); return bool(b2) and b2['h'] >= n - 0.5 and b2['w'] >= n - 0.5
def shot(pg, n):
    hide_toast(pg); pg.evaluate("(() => { const b = document.getElementById('pr-burst'); if (b) b.classList.add('hidden'); const c = document.getElementById('confetti'); if (c) c.style.visibility = 'hidden'; })()")
    pg.wait_for_timeout(250); pg.screenshot(path=SH + n); return SH + n
def dismiss_gate(pg):
    pg.evaluate("""() => { try { localStorage.setItem('liftlog.auth.asked', '1'); } catch (e) {}
      const g = document.getElementById('account-gate'); if (g && !g.classList.contains('hidden')) { g.classList.add('hidden'); g.innerHTML = ''; }
      document.documentElement.classList.remove('ll-acc-open'); }""")
def db(pg): return pg.evaluate("JSON.parse(localStorage.getItem('liftlog.v1'))")
def tab(pg, t): pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(450); hide_toast(pg)
def ring_txt(pg): return pg.inner_text('#week-strip .ring .rt div').split('\n')[0].strip()

# fake Firebase compat SDK that behaves like the live project: anonymous sign-in fires onAuthStateChanged right away,
# Firestore calls take a few ms, and the users/{uid} rules reject an "update" that changes guestNumber or createdAt.
FAKE_FB = r"""
window.LIFTLOG_LOAD_FIREBASE = true; window.LIFTLOG_FORCE_AUTH_UI = true;
(() => {
  const docs = new Map(), log = window.__fakeFS = { denied: 0, writes: [], guestNumbers: [] };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const deny = () => { log.denied++; const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; return e; };
  const INC = n => ({ __inc: n });
  const apply = (path, data, merge) => {
    const cur = docs.get(path);
    if (/^users\/[^/]+$/.test(path) && cur && !merge && (data.guestNumber !== cur.guestNumber || data.createdAt !== cur.createdAt)) throw deny();
    const out = merge && cur ? Object.assign({}, cur) : {};
    for (const [k, v] of Object.entries(data)) out[k] = v && v.__inc != null ? (+(cur && cur[k]) || 0) + v.__inc : v;
    docs.set(path, out); log.writes.push(path);
  };
  const snap = path => ({ exists: docs.has(path), data: () => docs.get(path) && Object.assign({}, docs.get(path)) });
  const ref = path => ({ path, id: path.split('/').pop(),
    async get() { await wait(25); return snap(path); },
    async set(d, o) { await wait(25); apply(path, d, !!(o && o.merge)); },
    collection: n => col(path + '/' + n) });
  let auto = 0;
  const col = path => ({ doc: id => ref(path + '/' + id), async add(d) { await wait(10); apply(path + '/e' + (++auto), d, false); return ref(path + '/e' + auto); } });
  const fs = { enablePersistence: async () => {}, collection: n => col(n), doc: p => ref(p),
    batch() { const q = []; return { set: (r, d, o) => q.push([r.path, d, !!(o && o.merge)]), async commit() { await wait(10); q.forEach(x => apply(...x)); } }; },
    async runTransaction(fn) { await wait(20); const ops = []; const tx = { get: async r => snap(r.path), set: (r, d) => ops.push([r.path, d, false]), update: (r, d) => ops.push([r.path, d, true]) };
      const v = await fn(tx); ops.forEach(x => apply(...x)); if (/counters/.test(ops.map(o => o[0]).join())) log.guestNumbers.push(v); return v; } };
  const listeners = [];
  const auth = { currentUser: null,
    onAuthStateChanged(fn) { listeners.push(fn); setTimeout(() => fn(auth.currentUser), 0); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    async getRedirectResult() { return { user: null }; }, isSignInWithEmailLink: () => false,
    async signInAnonymously() { await wait(30); const u = { uid: 'anon-1', isAnonymous: true, providerData: [], email: null, displayName: null, getIdToken: async () => 'tok' };
      auth.currentUser = u; listeners.slice().forEach(fn => fn(u)); return { user: u }; },
    async signOut() { auth.currentUser = null; listeners.slice().forEach(fn => fn(null)); } };
  const firestore = () => fs; firestore.FieldValue = { increment: INC, serverTimestamp: () => Date.now() };
  const authFn = () => auth; authFn.GoogleAuthProvider = function () { this.setCustomParameters = () => {}; };
  window.firebase = { apps: [], initializeApp(c) { const a = { options: c }; this.apps.push(a); return a; }, auth: authFn, firestore };
})();
"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ===== 8 (empty) + 12: brand-new user =====
    ctx, pg, ca = open_page(b, SMALL, WED, blank('new')); dismiss_gate(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'app is {EXP}')
    check(pg.evaluate("navigator.serviceWorker ? fetch('sw.js').then(r => r.text()).then(t => t.includes(\"'liftlog-v" + EXP + "'\")) : true"), f'SW cache is liftlog-v{EXP}')
    ps = pg.inner_text('#progress-strip')
    check(pg.get_attribute('#progress-strip', 'data-state') == 'empty' and 'Log your first workout to see progress here' in ps, f'8: empty state for a new user: {ps!r}')
    check(not re.search(r'\d', ps), '8: empty state shows no numbers at all')
    check(fits(pg), '8: no sideways scroll at 360 (empty state)')
    pg.evaluate("document.getElementById('progress-strip').scrollIntoView({block: 'center'})")
    shot(pg, '01-home-empty-state-360.png')
    pg.evaluate("scrollTo(0, 0)")
    # 4: first-ever lift = baseline; Finish screen and share card agree
    pick(pg, 'Barbell Bench Press'); log(pg, 135, 8)
    check(pg.get_attribute('#progress-strip', 'data-state') == 'empty', '8: an unfinished workout does not fill the strip')
    hide_toast(pg); skip_rest(pg)
    pg.click('#finish-big'); pg.wait_for_selector('#summary'); pg.wait_for_timeout(400)
    sp = pg.inner_text('#sum-prs').replace('★', '').strip()
    summ = pg.inner_text('#summary')
    fc = pg.inner_text('#flex-card .fc-grid')
    m = re.search(r'PRs\s*\n?\s*(\d+)', fc, re.I)
    check(sp == '0' and 'baseline' in summ.lower(), f'4: Finish says 0 PRs + a baseline (sum-prs={sp!r})')
    check(m and m.group(1) == '0', f'4: share card says PRs 0 too (card: {fc!r})')
    pg.evaluate("document.querySelector('#flex-card').scrollIntoView({block: 'center'})")
    shot(pg, '06-finish-baseline-share-card-360.png')
    pg.evaluate("document.querySelector('#summary').scrollIntoView({block: 'start'})")
    shot(pg, '06b-finish-baseline-top-360.png')
    pg.evaluate("window.__llLastFlex = null; navigator.share = undefined; navigator.clipboard.writeText = async t => { window.__flexTxt = t; };")
    pg.click('#flex-share'); pg.wait_for_timeout(900)
    ft = pg.evaluate('window.__flexTxt || ""')
    check('PR' not in ft and '1 set ·' in ft, f'4 + 12: shared text has no PR line for a baseline and says "1 set": {ft!r}')
    pg.click('#sheet #ok'); pg.wait_for_timeout(300)
    check(pg.get_attribute('#progress-strip', 'data-state') == 'data' and '135' in pg.inner_text('#progress-strip') and 'first time' in pg.inner_text('#progress-strip'), '8: after Finish the strip shows the real top set (first time)')
    # 12 + 5: export one set
    tab(pg, 'settings')
    with pg.expect_download() as dl: pg.click('#export-btn')
    pg.wait_for_timeout(300)
    t1 = pg.inner_text('#toast')
    check('Exported 1 set' in t1 and 'sets' not in t1, f'12: toast says "Exported 1 set": {t1!r}')
    check(re.fullmatch(r'fitset-2026-11-18\.csv', dl.value.suggested_filename or ''), f'5: CSV is fitset-YYYY-MM-DD.csv ({dl.value.suggested_filename})')
    csvp = dl.value.path(); txt = open(csvp).read(); rows = list(csv.reader(io.StringIO(txt)))
    hd = rows[0]
    check(hd[:2] == ['date', 'time'] and hd[-2:] == ['utc_offset', 'logged_at'] and hd[9:11] == ['rpe', 'rir'], f'6: CSV keeps date,time and appends utc_offset,logged_at: {hd}')
    r1 = rows[1]; s0 = db(pg)['sets'][0]
    exp_off = pg.evaluate("t => { const m = -new Date(t).getTimezoneOffset(), a = Math.abs(m); return (m < 0 ? '-' : '+') + String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0'); }", s0['logged_at'])
    check(r1[0] == '2026-11-18' and r1[1] == '18:00' and r1[-2] == exp_off and re.fullmatch(r'2026-11-18T18:00:\d\d' + re.escape(exp_off), r1[-1]), f'6: CSV row has the time with its offset ({exp_off}, this device zone): {r1}')
    check(pg.evaluate("t => Date.parse(t)", r1[-1]) == pg.evaluate("t => Math.floor(Date.parse(t) / 1000) * 1000", s0['logged_at']), '6: logged_at is the moment the set was saved (to the second)')
    rt = pg.evaluate("t => { const r = Core.parseWorkoutCSV(t, {}); return r.ok ? { n: r.workouts.length, sets: r.workouts[0].sets.length, start: r.workouts[0].start, fmt: r.format } : r; }", txt)
    check(rt.get('fmt') == 'liftlog' and rt.get('n') == 1 and rt.get('sets') == 1 and rt.get('start') == pg.evaluate("t => Math.floor(Date.parse(t) / 1000) * 1000", s0['logged_at']), f'6: the new CSV still imports (same moment): {rt}')
    old_csv = 'date,time,exercise,weight,unit,reps,est_1rm,session_date,set_type,rpe,rir\n2026-11-10,17:19,Barbell Bench Press,135,lb,8,171,2026-11-10,,,\n'
    ro = pg.evaluate("t => { const r = Core.parseWorkoutCSV(t, {}); return r.ok ? { n: r.workouts.length, start: r.workouts[0].start } : r; }", old_csv)
    check(ro.get('n') == 1 and ro.get('start') == utc_ms(datetime(2026, 11, 10, 17, 19)), f'6: an old CSV without the new columns still imports: {ro}')
    with pg.expect_download() as dl2: pg.click('#bk-now')
    pg.wait_for_timeout(300)
    jn = dl2.value.suggested_filename or ''
    check(re.fullmatch(r'fitset-2026-11-18\.json', jn), f'5: backup is fitset-YYYY-MM-DD.json ({jn})')
    bj = json.load(open(dl2.value.path()))
    check(bj.get('v') == 1 and bj.get('schema') == 5 and len(bj.get('sets', [])) == 1, f'5: backup contents unchanged (v1, schema 5): v={bj.get("v")} schema={bj.get("schema")}')
    check(isinstance(bj.get('snapshots'), list), '5: snapshots still in the Full backup')
    # import an old liftlog-*.json file
    old = json.load(open(hist('oldfile'))); oldp = '/tmp/liftlog-2026-11-01.json'; json.dump(old, open(oldp, 'w'))
    pg.set_input_files('#import-file', oldp); pg.wait_for_selector('#imp-replace'); pg.click('#imp-replace'); pg.wait_for_timeout(900)
    d1 = db(pg)
    check(len(d1['sets']) == len(old['sets']) and d1['v'] == 1 and d1['schema'] == 5, f'5: an old liftlog-2026-11-01.json still imports ({len(d1["sets"])} sets)')
    tab(pg, 'settings')
    pg.evaluate("document.getElementById('toast').classList.add('hidden')")
    with pg.expect_download() as dl3: pg.click('#export-btn')
    pg.wait_for_timeout(300); n = len(d1['sets'])
    check(f'Exported {n} sets' in pg.inner_text('#toast'), f'12: many sets → "Exported {n} sets"')
    check(not ca, f'new user: no console errors {ca[:3]}')
    ctx.close()

    # ===== 8 (data) + 7 + 3 + 1: Wednesday with history (Mon + Tue finished this week) =====
    ctx, pg, ca = open_page(b, SMALL, WED, hist('main')); dismiss_gate(pg)
    hello = pg.inner_text('#hello')
    check(hello.startswith('Good'), f'Home greeting still there: {hello!r}')
    check(pg.locator('#ql-home-mic').count() == 1, 'v3.5.3 Home Quick log mic still there')
    check(ring_txt(pg) == '2/3', f'7: weekly ring counts the 2 finished workouts ({ring_txt(pg)})')
    st = pg.get_attribute('#progress-strip', 'data-state'); pst = pg.inner_text('#progress-strip')
    lifts = pg.locator('#progress-strip .ps-lift')
    check(st == 'data' and lifts.count() == 3, f'8: strip shows 3 main lifts ({st}, {lifts.count()})')
    bench = pg.inner_text('#progress-strip [data-ps-lift="barbell-bench-press"]') if pg.locator('#progress-strip [data-ps-lift="barbell-bench-press"]').count() else ''
    check('145' in bench and '× 10' in bench and '▲ 5' in bench, f'8: bench top set 145 × 10, up 5 lb from the last bench day: {bench!r}')
    check(pg.locator('#progress-strip .ps-lift .ps-spark').count() == 3 and pg.locator('#ps-vol .ps-spark').count() == 1, '8: inline SVG sparklines for lifts and weekly volume')
    vol_expected = pg.evaluate("""() => { const d = window.__liftlog.db; const ws = new Date(2026, 10, 16).getTime(); let v = 0;
        for (const s of d.sets) { if (s.kind === 'warmup') continue; const t = new Date(s.logged_at).getTime(); if (t >= ws) v += s.weight * s.reps; } return v; }""")
    vtxt = pg.inner_text('#ps-vol')
    check(f'{vol_expected:,}' in vtxt or f'{vol_expected/1000:.1f}k' in vtxt, f'8: weekly volume is the real working-set volume ({vol_expected}) → {vtxt!r}')
    g1 = {k: box(pg, s) for k, s in (('tiles', '#start-paths'), ('ql', '#ql-launch'), ('strip', '#progress-strip'))}
    check(g1['strip']['top'] >= g1['tiles']['bottom'] and g1['strip']['top'] >= g1['ql']['bottom'], f'8: the strip sits below the tiles and Quick log (they do not move): {g1}')
    tiles_top_with = g1['tiles']['top']
    pg.evaluate("document.getElementById('progress-strip').style.display = 'none'"); tiles_top_without = box(pg, '#start-paths')['top']; pg.evaluate("document.getElementById('progress-strip').style.display = ''")
    check(abs(tiles_top_with - tiles_top_without) < 1, f'8: start tiles are not pushed down by the strip ({tiles_top_with} vs {tiles_top_without})')
    check(fits(pg), '8: no sideways scroll at 360 with the strip')
    pg.evaluate("document.getElementById('progress-strip').scrollIntoView({block: 'center'})")
    shot(pg, '02-home-progress-strip-360.png')
    pg.evaluate("scrollTo(0, 0)")
    # 7: an unfinished workout does not count; Finish does
    pick(pg, 'Barbell Bench Press'); log(pg, 300, 1)
    pg.evaluate("window.__liftlog.goHome()"); pg.wait_for_timeout(500); hide_toast(pg)
    check(ring_txt(pg) == '2/3', f'7: logging a set (not finished) keeps the ring at 2/3 ({ring_txt(pg)})')
    bench2 = pg.inner_text('#progress-strip [data-ps-lift="barbell-bench-press"]')
    check('300' not in bench2 and '145' in bench2, f'8: an unfinished 300 lb set does not show in the strip: {bench2!r}')
    # 1: rest timer docked on Home (rest is running after the set)
    check(pg.evaluate('window.__liftlog.rest().active'), '1: a rest timer is running')
    nav = box(pg, '.tabs'); rb = box(pg, '#rest-bar')
    check(pg.locator('#rest-bar').is_visible() and rb['bottom'] <= nav['top'] + 0.5 and nav['top'] - rb['bottom'] <= 24, f'1: Home: rest bar docked right on top of the tabs ({rb["bottom"]:.0f} vs nav {nav["top"]:.0f})')
    check(abs(rb['w'] - nav['w']) <= 2, f'1: the dock is as wide as the tabs ({rb["w"]:.0f} vs {nav["w"]:.0f})')
    def reserved(pg):
        pg.evaluate("() => { const b = document.body; if (getComputedStyle(b).overflowY === 'auto') b.scrollTop = 1e6; else scrollTo(0, document.scrollingElement.scrollHeight); }"); pg.wait_for_timeout(200)  # v3.6.1: body scrolls while the rest timer is docked
        return pg.evaluate("""() => { const bar = document.querySelector('#rest-bar:not(.hidden)') || document.querySelector('#rest-chip:not(.hidden)'); const top = bar.getBoundingClientRect().top;
          const v = document.querySelector('.view.active'); let low = 0; v.querySelectorAll('button, input, select, a, .card, .list-item').forEach(e => { const r = e.getBoundingClientRect(); if (r.height && e.offsetParent && !e.closest('#ql-drawer')) low = Math.max(low, r.bottom); });
          return { top, low }; }""")
    rv = reserved(pg)
    check(rv['low'] <= rv['top'] + 0.5, f'1: Home: scrolled to the end, nothing sits under the rest bar ({rv})')
    pg.evaluate("() => { document.body.scrollTop = 0; scrollTo(0, 0); }"); pg.wait_for_timeout(150)
    shot(pg, '03-rest-docked-home-360.png')
    # 3: History → Sessions lists the in-progress workout, note kept
    tab(pg, 'history'); pg.click('#hist-seg [data-v="sessions"]'); pg.wait_for_timeout(300); hide_toast(pg)
    check(pg.locator('#hist-open').is_visible() and 'One workout is in progress' in pg.inner_text('#hist-open'), '3: "One workout is in progress" note kept')
    ip = pg.locator('#hist-sessions [data-open-session]')
    check(ip.count() == 1 and 'In progress' in ip.first.inner_text() and 'Barbell Bench Press' in ip.first.inner_text(), f'3: the in-progress workout is listed in Sessions, marked "In progress"')
    check(pg.locator('#hist-sessions [data-session]').count() >= 10, '3: finished sessions are still listed')
    first_two = pg.evaluate("[...document.querySelectorAll('#hist-sessions .list-item')].slice(0, 2).map(e => e.dataset.openSession ? 'open' : 'done')")
    check(first_two == ['open', 'done'], f'3: in-progress row first, finished ones after: {first_two}')
    rv = reserved(pg); check(rv['low'] <= rv['top'] + 0.5, f'1: History: nothing sits under the rest bar at the end ({rv})')
    pg.evaluate("document.querySelector('#hist-seg').scrollIntoView({block: 'start'}); scrollBy(0, -70)"); pg.wait_for_timeout(150)
    shot(pg, '05-history-in-progress-360.png')
    ip.first.click(); pg.wait_for_timeout(400)
    check(pg.evaluate("window.__liftlog.nav.view") == 'session', '3: tapping the in-progress row opens it')
    pg.go_back(); pg.wait_for_timeout(300)
    # 1: Settings: Weekly goal + Goal & level never stuck under the bar; minimize to a chip
    tab(pg, 'settings')
    rv = reserved(pg); check(rv['low'] <= rv['top'] + 0.5, f'1: Settings: nothing sits under the rest bar at the end ({rv})')
    for sel, name in (('#goal-seg', 'Weekly goal buttons'), ('#redo-onboard', 'Goal & level')):
        pg.evaluate(f"document.querySelector('{sel}').scrollIntoView({{block: 'end'}})"); pg.wait_for_timeout(200)
        gb, bar = box(pg, sel), box(pg, '#rest-bar')
        check(gb['bottom'] <= bar['top'] + 0.5, f'1: Settings: {name} scroll fully clear of the rest bar ({gb["bottom"]:.0f} ≤ {bar["top"]:.0f})')
    pg.evaluate("document.querySelector('#goal-seg').scrollIntoView({block: 'end'})"); pg.wait_for_timeout(200)
    shot(pg, '04-rest-docked-settings-360.png')
    check(tall(pg, '#rest-min'), '1: minimize button ≥48 px')
    check(all(tall(pg, s) for s in ('#rest-minus', '#rest-add', '#rest-pause', '#rest-skip', '#rest-open')) and pg.locator('#rb-presets .rp').count() == 3, '1: −15s / +30s / Pause / Skip / open + 3 presets all still there, ≥48 px')
    rb1 = box(pg, '#rest-bar'); check(rb1['left'] >= 0 and rb1['right'] <= 360 and fits(pg), '1: dock fits 360 px, no sideways scroll')
    pg.click('#rest-min'); pg.wait_for_timeout(300)
    check(not pg.locator('#rest-bar').is_visible() and pg.locator('#rest-chip').is_visible() and pg.evaluate('window.__liftlog.rest().active'), '1: minimize → small chip, the rest keeps running')
    check(tall(pg, '#rest-chip'), '1: chip ≥48 px tall')
    t_a = pg.inner_text('#rc-time'); pg.wait_for_timeout(1300); t_b = pg.inner_text('#rc-time')
    check(t_a != t_b, f'1: chip counts down ({t_a} → {t_b})')
    pg.evaluate("document.querySelector('#goal-seg').scrollIntoView({block: 'end'})"); pg.wait_for_timeout(200)
    gb, chip = box(pg, '#goal-seg'), box(pg, '#rest-chip')
    check(gb['bottom'] <= chip['top'] + 0.5, f'1: minimized: Weekly goal buttons clear of the chip ({gb["bottom"]:.0f} ≤ {chip["top"]:.0f})')
    shot(pg, '04b-rest-minimized-settings-360.png')
    tab(pg, 'home')
    check(pg.locator('#rest-chip').is_visible() and not pg.locator('#rest-bar').is_visible(), '1: minimized stays minimized on Home')
    pg.click('#rest-chip'); pg.wait_for_timeout(300)
    check(pg.locator('#rest-bar').is_visible() and not pg.locator('#rest-chip').is_visible(), '1: tapping the chip shows the dock again')
    pg.click('#rest-skip'); pg.wait_for_timeout(300)
    check(not pg.evaluate('window.__liftlog.rest().active') and not pg.locator('#rest-bar').is_visible() and not pg.locator('#rest-chip').is_visible(), '1: Skip still ends the rest (bar and chip gone)')
    # 7: finish → the ring counts it
    pg.evaluate("window.__liftlog.openQuickLog()"); pg.wait_for_timeout(300)
    pg.click('#finish-big'); pg.wait_for_selector('#summary'); pg.wait_for_timeout(300); pg.click('#sheet #ok'); pg.wait_for_timeout(300)
    pg.evaluate("window.__liftlog.goHome()"); pg.wait_for_timeout(400)
    check(ring_txt(pg) == '3/3', f'7: after Finish the ring counts it ({ring_txt(pg)})')
    bench3 = pg.inner_text('#progress-strip [data-ps-lift="barbell-bench-press"]')
    check('300' in bench3, f'8: after Finish the strip uses the new top set: {bench3!r}')
    check(not ca, f'history user: no console errors {ca[:3]}')
    ctx.close()

    # ===== 1 (inside a workout) + 11: the Now strip follows typing =====
    ctx, pg, ca = open_page(b, SMALL, WED, hist('wo', wo_view={'narrow': 'focus'})); dismiss_gate(pg)
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(400)
    rin = pg.locator('#set-card .set-row2 [data-in="r"]').first; win = pg.locator('#set-card .set-row2 [data-in="w"]').first
    before = pg.inner_text('#wn-target'); sets0 = len(db(pg)['sets']); wo0 = json.dumps(db(pg)['meta'].get('wo') or db(pg)['meta'].get('workout') or {})
    rin.click(); pg.keyboard.press('Control+A'); pg.keyboard.type('13'); pg.wait_for_timeout(150)
    live = pg.inner_text('#wn-target')
    check(live.endswith('× 13') and live != before, f'11: typing reps updates the Now strip right away ({before!r} → {live!r})')
    win.click(); pg.keyboard.press('Control+A'); pg.keyboard.type('205'); pg.wait_for_timeout(150)
    live2 = pg.inner_text('#wn-target')
    check(live2.startswith('205') and live2.endswith('× 13'), f'11: typing weight updates it too ({live2!r})')
    check(len(db(pg)['sets']) == sets0, '11: nothing is logged while typing')
    check('205' in (pg.get_attribute('#wo-log-next', 'aria-label') or ''), '11: the Log set button label follows too')
    pg.click('#wo-log-next'); pg.wait_for_timeout(400)
    d2 = db(pg); last = d2['sets'][-1]
    check(len(d2['sets']) == sets0 + 1 and last['weight'] == 205 and last['reps'] == 13, f'11: completing the set saves what was typed ({last["weight"]}×{last["reps"]})')
    check(not pg.locator('#rest-bar').is_visible() and not pg.locator('#rest-chip').is_visible() and pg.locator('#wo-rest').count() == 1, '1: inside a workout the rest stays docked in the workout (no floating bar/chip)')
    check(not ca, f'workout: no console errors {ca[:3]}')
    ctx.close()

    # ===== 2: a rest you picked survives goal changes =====
    ctx, pg, ca = open_page(b, SMALL, WED, hist('goal', goal='strength', rest_secs=150)); dismiss_gate(pg)
    tab(pg, 'settings')
    def set_goal(g):
        pg.click('#redo-onboard'); pg.wait_for_selector('#gl-save'); pg.click(f'#sheet [data-goal="{g}"]'); pg.click('#gl-save'); pg.wait_for_timeout(300)
    rest = lambda: db(pg)['settings']['rest_secs']
    for _ in range(4): pg.click('.mini-step button[data-s="rest"][data-d="-15"]'); pg.wait_for_timeout(80)
    check(rest() == 90 and pg.inner_text('#rest-val') == '90s', f'2: rest set to 90 s ({rest()})')
    set_goal('muscle'); check(rest() == 90, f'2: switching goal away keeps 90 ({rest()})')
    set_goal('strength'); check(rest() == 90 and pg.inner_text('#rest-val') == '90s', f'2: switching back to Get stronger keeps 90 (was reset to 150 before) ({rest()})')
    ctx.close()
    ctx, pg, ca = open_page(b, SMALL, WED, hist('goal2', goal='muscle', rest_secs=90)); dismiss_gate(pg)
    tab(pg, 'settings'); set_goal('strength')
    check(db(pg)['settings']['rest_secs'] == 150, '2: never changed the rest → the goal still sets its default (90 → 150)')
    # old-style user: rest 90 picked while on strength (no flag saved yet)
    ctx.close()
    ctx, pg, ca = open_page(b, SMALL, WED, hist('goal3', goal='strength', rest_secs=90)); dismiss_gate(pg)
    tab(pg, 'settings'); set_goal('muscle'); set_goal('strength')
    check(db(pg)['settings']['rest_secs'] == 90, '2: a 90 s rest saved before this version also survives strength → muscle → strength')
    check(not ca, f'goal: no console errors {ca[:3]}')
    ctx.close()

    # ===== 10: first tap on "Try without an account" works =====
    ctx = new_ctx(b, size=SMALL, now=WED, scripts=[FAKE_FB]); seed_history(ctx, hist('gate'))
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); hide_all(pg); pg.wait_for_timeout(600)
    gate = pg.locator('#account-gate:not(.hidden)')
    check(gate.count() == 1 and pg.locator('#ll-btn-guest').is_visible(), '10: account gate shows (fake Firebase that enforces the rules)')
    pg.click('#ll-btn-guest'); pg.wait_for_timeout(1500)
    fs = pg.evaluate('window.__fakeFS')
    status = pg.evaluate("(() => { const s = document.querySelector('#account-gate .ll-acc-status, #ll-status'); return s ? s.className + ' | ' + s.textContent : ''; })()")
    check(pg.locator('#account-gate:not(.hidden)').count() == 0, f'10: one tap gets you in (gate closed). status={status!r}')
    check('err' not in status and 'permission' not in status.lower(), '10: no error shown on the first tap')
    check(fs['denied'] == 0, f'10: no permission-denied from Firestore ({fs["denied"]})')
    check(len(fs['guestNumbers']) == 1, f'10: exactly one guest number taken ({fs["guestNumbers"]})')
    prof = pg.evaluate("window.LiftLogAuth.profile()")
    check(prof and prof.get('kind') == 'guest' and prof.get('guestNumber') == 1, f'10: guest profile saved once ({prof and prof.get("displayName")})')
    check(len(db(pg)['sets']) > 10, '10: workouts untouched')
    check(not [x for x in ca if 'pageerror' in x], f'10: no page errors {ca[:3]}')
    ctx.close()

    # ===== looks: girl + boy themes at 360 with the strip and the dock =====
    for look, acc in (('f', 'rose'), ('m', 'navy')):
        ctx, pg, ca = open_page(b, SMALL, WED, hist('look' + look, gender=look, accent=acc)); dismiss_gate(pg)
        pick(pg, 'Barbell Bench Press'); log(pg, 135, 8); pg.evaluate("window.__liftlog.goHome()"); pg.wait_for_timeout(400)
        check(pg.locator('#progress-strip .ps-lift').count() == 3 and pg.locator('#rest-bar').is_visible() and fits(pg), f'{acc}: strip + docked rest bar, no sideways scroll')
        acc_col = pg.evaluate("getComputedStyle(document.querySelector('#progress-strip .ps-spark')).color")
        ref_col = pg.evaluate("(() => { const d = document.createElement('i'); d.style.color = 'var(--accent)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; })()")
        check(acc_col == ref_col, f'{acc}: sparkline uses the theme accent ({acc_col} = {ref_col})')
        pg.evaluate("document.getElementById('progress-strip').scrollIntoView({block: 'center'})")
        shot(pg, f'07-home-strip-{acc}-360.png')
        pg.evaluate("document.documentElement.dataset.text = 'large'"); pg.wait_for_timeout(250)
        rbx = box(pg, '#rest-bar'); ro = pg.evaluate("(() => { const e = document.querySelector('#rest-open .rest-time'); return e.scrollWidth <= e.clientWidth + 1; })()")
        check(fits(pg) and rbx['left'] >= 0 and rbx['right'] <= 360 and ro and tall(pg, '#rest-min'), f'{acc} Large text: dock fits 360 px, time not cut, minimize ≥48 px')
        check(pg.locator('#progress-strip .ps-lift').count() == 3 and box(pg, '#progress-strip')['right'] <= 360, f'{acc} Large text: strip fits 360 px')
        pg.evaluate("scrollTo(0, 0)"); shot(pg, f'07b-home-rest-dock-{acc}-large-360.png')
        ctx.close()
    b.close()
finish('e2e_v360')
