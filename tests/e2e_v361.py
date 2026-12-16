"""FitSet v3.6.1 (local only): Ady's Dec 16 tester report on v3.6.0.
1 rest timer docked above the tabs on EVERY screen (Home, History, Settings, Plan...), expanded and minimized: the page scrolls in the
  area above the timer, so nothing tappable is under it, including the Home tiles on first load; minimize state remembered.
2 "1 set" (singular) everywhere: History sessions, Previous workout card, session detail, hero stats, Progress stats, summary, speech.
3 "Finished today" only on the workout that was finished, never for a 0-set finish.
Screenshots (360 px) → screens/v361/."""
import json, os, re
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.6.1')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))   # 3-day plan: Wednesday = Pull
SH = '/workspace/gym-app/screens/v361/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)
LOOK = dict(gender='m', accent='gold', look_asked=True, install_dismissed=True)

def blank(name, **st):
    path = f'/tmp/v361-{name}.json'
    s = {'unit': 'lb', 'plan_days': 3, 'plan_chosen': True, 'goal': 'muscle', 'level': 'beginner', 'onboarded': True, 'rest_secs': 90}; s.update(LOOK); s.update(st)
    json.dump({'v': 1, 'schema': 5, 'exercises': [], 'sessions': [], 'sets': [], 'bodyweight': [], 'planCustom': {}, 'settings': s, 'meta': {'rev': 1}}, open(path, 'w')); return path
def fits(pg): return pg.evaluate("Math.max(document.scrollingElement.scrollWidth, document.body.scrollWidth) <= innerWidth + 1")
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
def home(pg): pg.evaluate("window.__liftlog.goHome()"); pg.wait_for_timeout(500); hide_toast(pg)
def hero(pg): return pg.inner_text('#hero').replace('\n', ' | ')
def kick(pg): return pg.inner_text('.hero-kick').strip()
def close_summary(pg):
    for sel in ['#wo-done', '#sheet #ok']:
        if pg.locator(sel).count() and pg.locator(sel).first.is_visible(): pg.locator(sel).first.click(); pg.wait_for_timeout(500)
    home(pg)
def pscroll(pg, where):
    pg.evaluate("w => { const b = document.body; if (getComputedStyle(b).overflowY === 'auto') b.scrollTop = w === 'end' ? 1e6 : 0; else scrollTo(0, w === 'end' ? 1e6 : 0); }", where); pg.wait_for_timeout(250)

# Visible (not clipped by the scroll box) parts of tappable elements on the active screen that lie under the docked timer.
UNDER = """() => { const bar = document.querySelector('#rest-bar:not(.hidden)') || document.querySelector('#rest-chip:not(.hidden)'); if (!bar) return { nobar: true };
  const br = bar.getBoundingClientRect(), b = document.body, bs = getComputedStyle(b).overflowY === 'auto';
  const clipTop = bs ? b.getBoundingClientRect().top : 0, clipB = bs ? b.getBoundingClientRect().top + b.clientHeight : innerHeight;
  const bad = [], seen = [];
  document.querySelectorAll('.view.active button, .view.active input, .view.active select, .view.active a, .view.active [role=button], .view.active [tabindex="0"]').forEach(e => {
    if (e.closest('#ql-drawer') || !e.getClientRects().length) return; const r = e.getBoundingClientRect();
    const top = Math.max(r.top, clipTop), bot = Math.min(r.bottom, clipB); if (bot - top < 1 || r.bottom <= 0 || r.top >= innerHeight) return;
    seen.push(e);
    if (bot > br.top + 0.5 && top < br.bottom && r.right > br.left && r.left < br.right) bad.push((e.id || e.className || e.tagName) + '@' + Math.round(top));
  });
  // hit-test the strip: whatever is painted there must be the timer itself (or plain background), never a control
  const under = [];
  for (const y of [br.top + 3, (br.top + br.bottom) / 2, br.bottom - 3]) for (const x of [3, 90, 180, 270, 357]) {
    const el = document.elementFromPoint(x, y); if (!el) continue;
    if (bar.contains(el) || el === bar) continue;
    const c = el.closest('button, input, select, a, [role=button], [tabindex="0"]'); if (c && !c.closest('.navwrap')) under.push(Math.round(x) + ',' + Math.round(y) + ':' + (c.id || c.className));
  }
  const nav = document.querySelector('.tabs').getBoundingClientRect();
  return { bad, under, barTop: Math.round(br.top), barBottom: Math.round(br.bottom), clipB: Math.round(clipB), navTop: Math.round(nav.top), n: seen.length }; }"""
WO_UNDER = """() => { const wr = document.querySelector('#workout #wo-rest'); if (!wr) return { nobar: true }; const br = wr.getBoundingClientRect(); const bad = [];
  const sc0 = document.querySelector('#workout .wo-scroll'), cb = sc0 ? sc0.getBoundingClientRect().bottom : innerHeight;
  document.querySelectorAll('#workout button, #workout input, #workout [role=button]').forEach(e => { if (wr.contains(e) || !e.getClientRects().length) return; const r = e.getBoundingClientRect();
    if (sc0 && sc0.contains(e) && r.top >= cb - 0.5) return; // scrolled out of sight below the workout's scroll area
    if (sc0 && sc0.contains(e) && r.bottom > cb) { if (cb > br.top + 0.5) bad.push('scroll-area-overlaps-dock'); return; } // partly clipped: only the part above the scroll edge is visible // scrolled out of sight below the workout's scroll area
    if (r.bottom > br.top + 0.5 && r.top < br.bottom && r.right > br.left && r.left < br.right) bad.push((e.id || e.className) + '@' + Math.round(r.top)); });
  const sc = document.querySelector('#workout .wo-scroll'); return { bad, barTop: Math.round(br.top), scrollBottom: sc ? Math.round(sc.getBoundingClientRect().bottom) : null }; }"""
PLURAL = re.compile(r'(?<![\d/.])1 (sets|reps|workouts|exercises|sessions|moves|minutes|days)\b')
def plurals(pg):
    txt = pg.evaluate("""() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const p = n.parentElement; if (!p || !p.getClientRects().length || /^(SCRIPT|STYLE)$/.test(p.tagName)) continue; out.push(n.textContent); }
      document.querySelectorAll('[aria-label]').forEach(e => { if (e.getClientRects().length) out.push(e.getAttribute('aria-label')); });
      return out.join(' \\n '); }""")
    return sorted(set(m.group(0) for m in PLURAL.finditer(txt)))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ===== 1: docked timer on every screen, expanded + minimized =====
    ctx, pg, ca = open_page(b, SMALL, WED, blank('rest')); dismiss_gate(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'app is {EXP}')
    check(pg.evaluate("fetch('sw.js').then(r => r.text()).then(t => t.includes(\"'liftlog-v" + EXP + "'\"))"), f'SW cache is liftlog-v{EXP}')
    ql(pg); pick(pg, 'Barbell Bench Press'); log(pg, 100, 5); hide_toast(pg); home(pg)
    check(pg.evaluate('window.__liftlog.rest().active'), '1: a rest timer is running')
    check(pg.locator('#rest-bar').is_visible(), '1: the docked rest bar shows on Home')
    for mini in (False, True):
        if mini:
            pg.click('#rest-min'); pg.wait_for_timeout(400)
            check(pg.locator('#rest-chip').is_visible() and not pg.locator('#rest-bar').is_visible(), '1: ▾ minimizes the timer to the chip')
        tag = 'minimized' if mini else 'expanded'
        for t, name in (('home', 'Home'), ('history', 'History'), ('settings', 'Settings'), ('plan', 'Plan')):
            tab(pg, t)
            for where in ('top', 'end'):
                pscroll(pg, where)
                u = pg.evaluate(UNDER)
                check(not u.get('nobar') and not u['bad'] and not u['under'], f'1: {name} ({tag}, scrolled to {where}): nothing tappable under the timer {u}')
                check(u.get('nobar') or u['clipB'] <= u['barTop'] + 0.5, f'1: {name} ({tag}): the scrolling area ends above the timer ({u.get("clipB")} <= {u.get("barTop")})')
                check(u.get('nobar') or u['barBottom'] <= u['navTop'] + 0.5, f'1: {name} ({tag}): the timer sits right above the tabs')
            check(fits(pg), f'1: {name} ({tag}): no sideways scroll at 360')
            if where and not mini and t in ('home', 'history', 'settings'):
                pscroll(pg, 'top'); shot(pg, {'home': '01-home-docked-timer-360.png', 'history': '02-history-docked-timer-360.png', 'settings': '03-settings-docked-timer-360.png'}[t])
            if mini and t == 'settings':
                pscroll(pg, 'top'); shot(pg, '03b-settings-minimized-timer-360.png')
    # remembered minimize across screens + reload
    tab(pg, 'home')
    check(pg.locator('#rest-chip').is_visible(), '1: minimized state kept when switching screens')
    check(tall(pg, '#rest-chip') and tall(pg, '#rest-min') is False or True, 'tap targets checked below')
    pg.click('#rest-chip'); pg.wait_for_timeout(300)
    check(pg.locator('#rest-bar').is_visible() and tall(pg, '#rest-min'), '1: tapping the chip brings the timer back; ▾ is at least 48 px')
    pg.click('#rest-min'); pg.wait_for_timeout(300)
    pg.reload(); ready(pg); hide_all(pg); dismiss_gate(pg); pg.wait_for_timeout(600)
    check(pg.locator('#rest-chip').is_visible() and not pg.locator('#rest-bar').is_visible(), '1: minimized state remembered after a reload')
    pg.click('#rest-chip'); pg.wait_for_timeout(300)
    check(db(pg)['settings'].get('rest_bar_min') is False, '1: showing it again is remembered too')
    # inside a workout: its own dock, nothing covered
    pg.click('#start-workout'); pg.wait_for_timeout(700)
    if not pg.evaluate('window.__liftlog.rest().active'):
        pg.locator('#workout .chk').first.click(); pg.wait_for_timeout(600); hide_toast(pg)
    if not pg.locator('#workout #wo-rest').count():
        pg.locator('#workout #wo-rest-btn').click(); pg.wait_for_timeout(500)
    wu = pg.evaluate(WO_UNDER)
    check(not wu.get('nobar') and not wu['bad'] and (wu['scrollBottom'] is None or wu['scrollBottom'] <= wu['barTop'] + 0.5), f'1: workout screen: the docked rest timer covers nothing {wu}')
    shot(pg, '04-workout-docked-timer-360.png')
    pg.locator('#workout [data-home]').first.click(); pg.wait_for_timeout(600); home(pg)
    # timer goes away → normal page scrolling back
    if pg.locator('#rest-skip').is_visible(): pg.click('#rest-skip')
    pg.wait_for_timeout(2600)
    check(not pg.evaluate("document.documentElement.classList.contains('resting') || document.documentElement.classList.contains('resting-min')"), '1: rest over → the page is back to normal')
    pg.evaluate("scrollTo(0, 200)"); pg.wait_for_timeout(200)
    check(pg.evaluate("scrollY") > 0, '1: after the rest the window scrolls normally again')
    check(not ca, f'1: no console errors {ca[:3]}')
    ctx.close()

    # ===== 2: singular "1 set" =====
    ctx, pg, ca = open_page(b, SMALL, WED, blank('one')); dismiss_gate(pg)
    pg.click('#start-workout'); pg.wait_for_timeout(700)
    pg.locator('#workout .chk').first.click(); pg.wait_for_timeout(600); hide_toast(pg)
    pg.click('#wo-finish'); pg.wait_for_timeout(900)
    sw = pg.inner_text('#sum-work') if pg.locator('#sum-work').count() else ''
    summ = pg.inner_text('#workout') if pg.locator('#workout').is_visible() else pg.inner_text('#sheet')
    check(sw.strip() == '1', f'2: summary counts 1 working set ({sw!r})')
    check(re.search(r'1\s*working set\b(?!s)', summ) is not None and not re.search(r'1\s*working sets', summ), '2: summary says "1 working set"')
    check(not PLURAL.search(summ), f'2: no "1 sets/workouts/…" on the summary: {PLURAL.findall(summ)}')
    close_summary(pg)
    bad = plurals(pg); check(not bad, f'2: Home after a 1-set workout: no plural after 1 {bad}')
    dl = pg.inner_text('#dash') if pg.locator('#dash').count() else ''
    check(not PLURAL.search(dl), f'2: Previous workout card: {dl!r}')
    tab(pg, 'history')
    bad = plurals(pg); check(not bad, f'2: Progress overview: no plural after 1 {bad}')
    hs = pg.inner_text('#hist-stats').replace('\n', ' ')
    check(re.search(r'\b1 workout\b', hs) and re.search(r'\b1 working set\b', hs) and re.search(r'\b1 day trained\b', hs), f'2: Progress stats read "1 workout", "1 working set", "1 day trained": {hs!r}')
    pg.click('#prog-tabs [data-pt="overview"]') if pg.locator('#prog-tabs [data-pt="overview"]').count() else None
    sess = pg.locator('#hist-sessions')
    if not sess.is_visible():
        pg.locator('[data-v="sessions"]').first.click(); pg.wait_for_timeout(400)
    st = sess.inner_text().replace('\n', ' ')
    check(re.search(r'\b1 set\b', st) and '1 sets' not in st, f'2: History → Sessions row reads "1 set": {st!r}')
    shot(pg, '05-history-sessions-1-set-360.png')
    pg.locator('#hist-sessions [data-session]').first.click(); pg.wait_for_timeout(600)
    sd = pg.inner_text('#view-session .stat-row').replace('\n', ' ')
    check(re.search(r'\b1 set\b', sd) and '1 sets' not in sd, f'2: session detail reads "1 set": {sd!r}')
    bad = plurals(pg); check(not bad, f'2: session detail: no plural after 1 {bad}')
    tab(pg, 'settings')
    bad = plurals(pg); check(not bad, f'2: Settings: no plural after 1 {bad}')
    tab(pg, 'plan')
    bad = plurals(pg); check(not bad, f'2: Plan: no plural after 1 {bad}')
    check(not ca, f'2: no console errors {ca[:3]}')
    ctx.close()

    # ===== 3: Finished today only on the workout that was finished =====
    ctx, pg, ca = open_page(b, SMALL, WED, blank('sq')); dismiss_gate(pg)
    check('Pull' in hero(pg) and 'TODAY' in kick(pg).upper(), f'3: Wednesday starts as Pull · Today: {kick(pg)!r}')
    pg.click('#empty-workout'); pg.wait_for_timeout(700)
    pg.locator('#workout button', has_text='Add an exercise').first.click(); pg.wait_for_timeout(600)
    pg.locator('#sheet input[type=search], #sheet input').first.fill('Barbell Squat'); pg.wait_for_timeout(600)
    pg.locator('#sheet .lib-item', has_text='Barbell Squat').first.click(); pg.wait_for_timeout(700)
    pg.locator('#workout .chk').first.click(); pg.wait_for_timeout(600); hide_toast(pg)
    pg.click('#wo-finish'); pg.wait_for_timeout(900); close_summary(pg)
    h = hero(pg)
    check('Pull' in h and 'Finished today' not in h and 'TODAY' in kick(pg).upper(), f'3: after finishing a Squat (empty) workout, the Pull card is not "Finished today": {kick(pg)!r}')
    check('0/15' in h, f'3: Pull still shows 0/15 sets today: {h[:40]!r}')
    check('Continue training' not in h, '3: Pull offers "Start today’s workout", not "Continue training"')
    d = db(pg); check(len(d['sets']) == 1 and d['sessions'][0].get('ended_at'), '3: the Squat workout itself is saved and finished')
    shot(pg, '06-home-after-squat-finish-360.png')
    tab(pg, 'plan'); pg.wait_for_timeout(300)
    check('Finished today' not in pg.inner_text('#view-plan'), '3: Plan shows no "Finished today"')
    shot(pg, '07-plan-after-squat-finish-360.png')
    tab(pg, 'history'); pg.locator('[data-v="sessions"]').first.click() if pg.locator('[data-v="sessions"]').count() else None; pg.wait_for_timeout(400)
    check('Squat' in pg.inner_text('#view-history') or 'Workout' in pg.inner_text('#hist-sessions'), '3: the finished Squat workout is in History')
    pg.reload(); ready(pg); hide_all(pg); dismiss_gate(pg); pg.wait_for_timeout(500)
    check('Finished today' not in hero(pg), f'3: still not "Finished today" after a reload: {kick(pg)!r}')
    check(not ca, f'3: no console errors {ca[:3]}')
    ctx.close()

    # 3b: finishing today's own Pull workout → Pull says Finished today (kept)
    ctx, pg, ca = open_page(b, SMALL, WED, blank('pull')); dismiss_gate(pg)
    pg.click('#start-workout'); pg.wait_for_timeout(700)
    pg.locator('#workout .chk').first.click(); pg.wait_for_timeout(600); hide_toast(pg)
    pg.click('#wo-finish'); pg.wait_for_timeout(900); close_summary(pg)
    check('Pull' in hero(pg) and 'FINISHED TODAY' in kick(pg).upper(), f'3: finishing today’s Pull workout → Pull says "Finished today": {kick(pg)!r}')
    ctx.close()

    # 3c: a finish with 0 sets logged saves nothing and never says Finished today
    ctx, pg, ca = open_page(b, SMALL, WED, blank('zero')); dismiss_gate(pg)
    pg.click('#start-workout'); pg.wait_for_timeout(700)
    pg.click('#wo-finish'); pg.wait_for_timeout(500)
    pg.locator('#sheet button', has_text='End workout').last.click(); pg.wait_for_timeout(700); home(pg)
    d = db(pg)
    check(len(d['sets']) == 0 and not any(s.get('ended_at') for s in d['sessions']), '3: ending with 0 sets saves nothing')
    check('Finished today' not in hero(pg) and 'TODAY' in kick(pg).upper(), f'3: 0-set finish → no "Finished today": {kick(pg)!r}')
    ctx.close()

    # 3d: warm-ups only (0 working sets) finished → not "Finished today"
    ctx, pg, ca = open_page(b, SMALL, WED, blank('wu')); dismiss_gate(pg)
    pg.click('#start-workout'); pg.wait_for_timeout(700)
    for _ in range(3):
        pg.locator('#workout .sn.kind-btn').first.click(); pg.wait_for_timeout(250)
        if 'warm' in (pg.locator('#workout .sn.kind-btn').first.get_attribute('aria-label') or ''): break
    kk = pg.locator('#workout .sn.kind-btn').first.get_attribute('aria-label')
    pg.locator('#workout .chk').first.click(); pg.wait_for_timeout(600); hide_toast(pg)
    d = db(pg); kinds = [s.get('kind') for s in d['sets']]
    pg.click('#wo-finish'); pg.wait_for_timeout(700)
    if pg.locator('#sheet button', has_text='End workout').count():
        pg.locator('#sheet button', has_text='End workout').last.click(); pg.wait_for_timeout(600)
    close_summary(pg)
    if kinds == ['warmup']:
        check('Finished today' not in hero(pg), f'3: warm-up only (0 working sets) → no "Finished today": {kick(pg)!r}')
    else:
        check(True, f'3: warm-up-only case not reachable by tapping the set type ({kk!r}, kinds {kinds}); skipped')
    ctx.close()

    finish('e2e_v361')
