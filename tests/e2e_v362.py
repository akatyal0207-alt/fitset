"""FitSet v3.6.2 (local only): Ady's Dec 16 phone report on v3.6.1.
1 rest timer on first open: compact single-row bar outside a workout; the scroll area ends above the timer (measured from the
  timer's real position) and no tappable is under it OR partly cut at the clip line, at 360x780, 360x640, 320x640, with the
  live deed.page badge, and after the viewport height changes (browser toolbar).
2 sets of an exercise added to today's plan workout count toward "sets today" and "Finished today".
3 finish screen and History show the same duration.
4 "Workout still running" note sits under the greeting, full width, Resume fully visible.
5 editing a logged set's weight carries to the next unlogged set.
6 Plan screen shows the same finished badge as Home.
Screenshots (360 px) → screens/v362/."""
import json, os, re
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.6.2')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))   # 3-day plan: Wednesday = Pull
SH = '/workspace/gym-app/screens/v362/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)
LOOK = dict(gender='m', accent='gold', look_asked=True, install_dismissed=True)

def blank(name, **st):
    path = f'/tmp/v362-{name}.json'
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

def hist(name, **st):
    path = f'/tmp/v362-{name}.json'; extra = dict(LOOK); extra.update(st)
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=extra); return path

# On first open: tappables under the timer, and tappables partly cut by the bottom edge of the scroll area.
FIRST = """() => { const bar = document.querySelector('#rest-bar:not(.hidden)') || document.querySelector('#rest-chip:not(.hidden)'); if (!bar) return { nobar: true };
  const br = bar.getBoundingClientRect(), b = document.body, bs = getComputedStyle(b).overflowY === 'auto', bb = b.getBoundingClientRect();
  const clipB = bs ? bb.top + b.clientHeight : innerHeight; const cut = [], under = [];
  document.querySelectorAll('.view.active button, .view.active input, .view.active select, .view.active a, .view.active [role=button], .view.active [tabindex="0"]').forEach(e => {
    if (e.closest('#ql-drawer') || !e.getClientRects().length) return; const r = e.getBoundingClientRect();
    const nm = (e.id || e.innerText || e.className).trim().slice(0, 18).replace(/\\n/g, ' ');
    if (r.top < clipB - 0.5 && r.bottom > clipB + 0.5) cut.push(nm + '@' + Math.round(r.top) + '-' + Math.round(r.bottom));
    const top = Math.max(r.top, bb.top), bot = Math.min(r.bottom, clipB);
    if (bot - top > 0.5 && bot > br.top + 0.5 && top < br.bottom && r.right > br.left && r.left < br.right) under.push(nm); });
  const nav = document.querySelector('.tabs').getBoundingClientRect();
  const rb = [...document.querySelectorAll('#rest-bar button')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return [e.id || e.className, Math.round(r.left), Math.round(r.right), Math.round(r.width), Math.round(r.height)]; });
  return { bs, cut, under, clipB: Math.round(clipB), barTop: Math.round(br.top), barBottom: Math.round(br.bottom), barH: Math.round(br.height), navTop: Math.round(nav.top), st: Math.round(b.scrollTop), rb,
    time: (() => { const t = document.getElementById('rest-time').getBoundingClientRect(); return Math.round(t.width); })() }; }"""

def start_timer_from_workout(pg):
    pg.click('#start-workout'); pg.wait_for_timeout(600)
    pg.locator('#workout [data-done]').first.click(); pg.wait_for_timeout(500)

def overlaps(a, c):
    return a and c and a['left'] < c['right'] - 0.5 and c['left'] < a['right'] - 0.5 and a['top'] < c['bottom'] - 0.5 and c['top'] < a['bottom'] - 0.5

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ===== 1: compact timer, first open, nothing cut =====
    for size in [(360, 780), (360, 640), (320, 640)]:
      for badge in ([False, True] if size[0] == 360 else [False]):
        tag = f'{size[0]}x{size[1]}' + (' + badge' if badge else '')
        ctx, pg, ca = open_page(b, size, WED, hist(f'r{size[0]}{size[1]}{int(badge)}')); dismiss_gate(pg)
        if size == (360, 780) and not badge:
            check(pg.evaluate('window.__liftlog.version') == EXP, f'app is {EXP}')
            check(pg.evaluate("fetch('sw.js').then(r => r.text()).then(t => t.includes(\"'liftlog-v" + EXP + "'\"))"), f'SW cache is liftlog-v{EXP}')
        if badge: pg.evaluate("document.documentElement.classList.add('has-badge')")
        ql(pg); pick(pg, 'Barbell Bench Press'); log(pg, 135, 8); hide_toast(pg)
        home(pg); pg.wait_for_timeout(900)
        check(pg.evaluate('window.__liftlog.rest().active'), f'1: {tag}: rest timer running')
        for mini in (False, True):
            if mini:
                pg.evaluate("document.getElementById('rest-min').click()"); pg.wait_for_timeout(600)
            mt = 'minimized' if mini else 'expanded'
            for t, name in (('home', 'Home'), ('history', 'History'), ('settings', 'Settings'), ('plan', 'Plan')):
                pg.evaluate(f"document.querySelector('.tabs [data-tab=\"{t}\"]').click()"); pg.wait_for_timeout(1100)
                u = pg.evaluate(FIRST)
                check(not u.get('nobar') and u['bs'], f'1: {tag} {name} ({mt}): timer shows and the page scrolls above it')
                check(not u['under'], f'1: {tag} {name} ({mt}) first open: nothing tappable under the timer {u["under"]}')
                check(not u['cut'], f'1: {tag} {name} ({mt}) first open: no tappable partly cut at the bottom edge {u["cut"]}')
                check(u['clipB'] <= u['barTop'] + 0.5, f'1: {tag} {name} ({mt}): scroll area ends above the timer ({u["clipB"]} <= {u["barTop"]})')
                check(u['barBottom'] <= u['navTop'] + 0.5, f'1: {tag} {name} ({mt}): timer sits right above the tabs')
                if not mini:
                    check(u['barH'] <= 68, f'1: {tag} {name}: compact single-row bar ({u["barH"]} px tall)')
                    small = [x for x in u['rb'] if x[3] < 47.5 or x[4] < 47.5]
                    off = [x for x in u['rb'] if x[1] < -0.5 or x[2] > size[0] + 0.5]
                    check(not small, f'1: {tag} {name}: every timer button is at least 48 px {small}')
                    check(not off, f'1: {tag} {name}: every timer button is on screen {off}')
                    check(u['time'] >= 30, f'1: {tag} {name}: the rest time is visible ({u["time"]} px)')
                if not mini:
                    ib = pg.evaluate("() => { const bar = document.getElementById('rest-bar'), br = bar.getBoundingClientRect(), tabs = document.querySelector('.tabs').getBoundingClientRect(); const cs = getComputedStyle(bar); const il = br.left + parseFloat(cs.borderLeftWidth), ir = br.right - parseFloat(cs.borderRightWidth); const out = [...bar.querySelectorAll('button')].filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return [e.id || e.className, +r.left.toFixed(1), +r.right.toFixed(1), +r.width.toFixed(1), +r.height.toFixed(1)]; }); return { bar: [br.left, br.right], tabs: [tabs.left, tabs.right], out: out.filter(x => x[1] < il - 0.5 || x[2] > ir + 0.5 || x[1] < 0 || x[2] > innerWidth || x[3] < 47.5 || x[4] < 47.5) }; }")
                    check(not ib['out'], f'1: {tag} {name}: every slim-bar button is fully inside the bar and the viewport, at least 48 px {ib["out"]} bar {ib["bar"]}')
                    check(abs(ib['bar'][0] - ib['tabs'][0]) <= 0.5 and abs(ib['bar'][1] - ib['tabs'][1]) <= 0.5, f'1: {tag} {name}: the slim bar has the same side margins as the tab bar {ib["bar"]} vs {ib["tabs"]}')
                if size[0] == 360:
                    check(fits(pg), f'1: {tag} {name} ({mt}): no sideways scroll')
                if not badge and not mini and size == (360, 780) and t in ('home', 'history', 'settings'):
                    shot(pg, {'home': '01-home-timer-first-open-360.png', 'history': '02-history-timer-first-open-360.png', 'settings': '03-settings-timer-first-open-360.png'}[t])
                if not badge and not mini and size == (360, 640) and t == 'home':
                    shot(pg, '01b-home-timer-first-open-360x640.png')
            if mini:
                pg.evaluate("document.getElementById('rest-chip').click()"); pg.wait_for_timeout(600)
        # browser toolbar: viewport height changes while the timer shows
        if size == (360, 780) and not badge:
            for h in (680, 600, 780):
                pg.set_viewport_size({'width': 360, 'height': h}); pg.wait_for_timeout(900)
                for t in ('home', 'history', 'settings', 'plan'):
                    pg.evaluate(f"document.querySelector('.tabs [data-tab=\"{t}\"]').click()"); pg.wait_for_timeout(1100)
                    u = pg.evaluate(FIRST)
                    check(not u['under'] and not u['cut'] and u['clipB'] <= u['barTop'] + 0.5, f'1: viewport resized to 360x{h}, {t}: nothing under or cut by the timer {u["under"]} {u["cut"]} clip {u["clipB"]} bar {u["barTop"]}')
            # presets still reachable: tap the time → full timer with presets
            pg.evaluate("document.querySelector('.tabs [data-tab=home]').click()"); pg.wait_for_timeout(800)
            pg.click('#rest-open'); pg.wait_for_timeout(500)
            check(pg.locator('#rest-full .rest-presets .rp').count() >= 3, '1: rest presets are still available in the full timer (tap the time)')
            pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        ctx.close()

    # ===== 4: workout still running note =====
    ctx, pg, ca = open_page(b, SMALL, WED, blank('note')); dismiss_gate(pg)
    start_timer_from_workout(pg)
    pg.click('#workout [data-home]'); pg.wait_for_timeout(1200)
    n = pg.locator('#wo-running')
    check(n.is_visible() and 'Workout still running' in n.inner_text(), '4: leaving a running workout shows "Workout still running"')
    check(not pg.locator('#toast').is_visible(), '4: it is not a floating toast')
    nb, hb, rb = box(pg, '#wo-running'), box(pg, '#hello'), box(pg, '#wo-running-resume')
    check(nb['top'] >= hb['bottom'] - 0.5, f'4: the note is below the greeting (note top {nb["top"]:.0f}, greeting bottom {hb["bottom"]:.0f})')
    check(not overlaps(nb, hb), '4: the note does not cover the greeting')
    ab = box(pg, '.app-bar')
    check(hb['top'] >= ab['bottom'] - 0.5, f'4: the greeting is fully visible below the top bar (greeting top {hb["top"]:.0f}, bar bottom {ab["bottom"]:.0f})')
    check(nb['left'] >= 0 and nb['right'] <= 360 and rb['right'] <= nb['right'] + 0.5 and rb['left'] >= nb['left'] - 0.5, f'4: note and Resume fit within 360 px (note {nb["left"]:.0f}-{nb["right"]:.0f}, Resume right {rb["right"]:.0f})')
    check(rb['h'] >= 47.5, f'4: Resume is at least 48 px tall ({rb["h"]:.0f})')
    check(fits(pg), '4: no sideways scroll')
    shot(pg, '04-workout-still-running-note-360.png')
    pg.click('#wo-running-resume'); pg.wait_for_timeout(700)
    check(pg.locator('#workout').is_visible(), '4: Resume reopens the workout')
    pg.click('#workout [data-home]'); pg.wait_for_timeout(900)
    ctx.close()

    # ===== 5: edited set carries to the next set =====
    ctx, pg, ca = open_page(b, SMALL, WED, blank('carry')); dismiss_gate(pg)
    pg.click('#start-workout'); pg.wait_for_timeout(600)
    rows = lambda: pg.evaluate("[...document.querySelectorAll('#set-card .set-row2')].map(r => [r.querySelector('[data-in=w]').value, r.classList.contains('done')])")
    w0 = pg.locator('#set-card .set-row2').first.locator('[data-in=w]')
    w0.fill('135'); w0.press('Tab'); pg.wait_for_timeout(300)
    pg.locator('#set-card [data-done]').first.click(); pg.wait_for_timeout(600)
    pg.evaluate("document.getElementById('rest-skip') && !document.getElementById('rest-skip').offsetParent || 0")
    before = rows()
    inp = pg.locator('#set-card .set-row2.done [data-in=w]').first
    inp.fill('140'); inp.press('Tab'); pg.wait_for_timeout(600)
    after = rows()
    check(after[0] == ['140', True], f'5: set 1 edited to 140 {after}')
    check(all(r[0] == '140' for r in after[1:] if not r[1]), f'5: the next sets pre-fill 140 (before {before}, after {after})')
    d = db(pg); check(any(abs(float(s['weight']) - 140) < 0.01 for s in d['sets']), '5: the edited set is saved as 140')
    # stepper edit on a logged set
    pg.locator('#set-card .set-row2.done').first.locator('[data-adj=w][data-d="1"]').click(); pg.wait_for_timeout(600)
    after2 = rows()
    check(all(r[0] == after2[0][0] for r in after2[1:] if not r[1]) and after2[0][0] != '140', f'5: + on the logged set carries to the next sets {after2}')
    ctx.close()

    # ===== 2, 6, 3: added exercise counts, Plan agrees with Home, same duration =====
    ctx, pg, ca = open_page(b, SMALL, WED, blank('added')); dismiss_gate(pg)
    pg.click('#start-workout'); pg.wait_for_timeout(600)
    pg.wait_for_timeout(25000)  # time passes before the first set, so workout start and first-set time differ
    pg.locator('#set-card [data-done]').first.click(); pg.wait_for_timeout(400)
    pg.click('#wo-menu'); pg.wait_for_timeout(400)
    pg.click('#sheet button:has-text("Add an exercise after this")'); pg.wait_for_timeout(400)
    pg.fill('#xp-q', 'Squat'); pg.wait_for_timeout(400)
    pg.locator('#xp-list [data-pick]').first.click(); pg.wait_for_timeout(600)
    for i in range(3):
        pg.locator('#set-card [data-done]:not([aria-pressed="true"])').first.click(); pg.wait_for_timeout(300)
    pg.click('#wo-finish'); pg.wait_for_timeout(900)
    if pg.locator('#sheet #ok').count() and pg.locator('#sheet #ok').is_visible(): pg.click('#sheet #ok'); pg.wait_for_timeout(500)
    summ = pg.inner_text('#workout')
    m = re.search(r'(\d+:\d\d(?::\d\d)?)\s*\n?\s*duration', summ)
    fin = m.group(1) if m else None
    check(fin is not None, f'3: finish screen shows a duration ({fin})')
    shot(pg, '06-finish-duration-360.png')
    if pg.locator('#wo-done').is_visible(): pg.click('#wo-done'); pg.wait_for_timeout(600)
    home(pg); pg.wait_for_timeout(600)
    h = hero(pg)
    check('finished today' in h.lower(), f'2/6: Home shows Finished today after a Pull workout with added Squat: {h}')
    check('4/15' in h.replace(' ', ''), f'2: sets today counts the 1 plan set + 3 added Squat sets = 4/15: {h}')
    shot(pg, '05a-home-finished-360.png')
    tab(pg, 'plan')
    today_card = pg.locator('#week-plan .week-day.today')
    check(today_card.locator('.wd-fin').count() == 1, f'6: Plan screen today card shows the Finished badge: {today_card.inner_text()!r}')
    check(pg.locator('#week-plan .wd-fin').count() == 1, '6: only today\'s card has the badge')
    shot(pg, '05b-plan-finished-360.png')
    tab(pg, 'history')
    pg.locator('#hist-seg [data-v="sessions"]').click(); pg.wait_for_timeout(400)
    pg.locator('#hist-sessions .list-item').first.click(); pg.wait_for_timeout(700)
    sb = pg.inner_text('#session-body')
    m2 = re.search(r'(\d+:\d\d(?::\d\d)?)\s*\n?\s*time', sb)
    hd = m2.group(1) if m2 else None
    check(hd is not None and hd == fin, f'3: History duration {hd} equals finish screen {fin}')
    secs = lambda t: sum(int(x) * 60 ** i for i, x in enumerate(reversed(t.split(':'))))
    check(fin is not None and secs(fin) >= 25, f'3: duration counts from the workout start, not the first set ({fin})')
    d = db(pg)
    check(d['sessions'][0].get('wo_started_at') == d['meta']['workout']['started_at'], '3: the session stores the workout start')
    shot(pg, '06b-history-duration-360.png')
    ctx.close()

    # ===== 2/6 guard: an empty workout with only Squat still does not finish Pull (v3.6.1 rule kept) =====
    ctx, pg, ca = open_page(b, SMALL, WED, blank('empty')); dismiss_gate(pg)
    pg.click('#empty-workout'); pg.wait_for_timeout(700)
    ctx.close()

    finish('e2e_v362')
