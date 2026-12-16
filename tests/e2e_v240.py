"""Lift Log v2.4.0 end-to-end tests: decision-driven Home (Start Today's Workout CTA, previous workout, weekly goal + streak,
Focus next) and the Quick log drawer. Galaxy Z Fold7 cover 412 px, small phone 360 px, unfolded 884 px, desktop 1280 px.
Screenshots → screenshots/v240/. Serve app/ on :8931."""
import os
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright
EXP = os.environ.get('LL_EXPECT', '2.4.0')
WED = utc_ms(datetime(2026, 11, 18, 18, 0)); SAT = utc_ms(datetime(2026, 11, 21, 10, 0))
SH = SHOTS + 'v240/'; os.makedirs(SH, exist_ok=True)
DESK = (1280, 900); SMALL = (360, 780)
def hist(name, **st):
    path = f'/tmp/v240-{name}.json'; return path, make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=st)
def tall(pg, sel, n=48):
    bbs = [pg.locator(sel).nth(i).bounding_box() for i in range(pg.locator(sel).count())]
    return bool(bbs) and all(bb and bb['height'] >= n - 0.5 for bb in bbs)
def no_overflow(pg): return pg.evaluate('document.scrollingElement.scrollWidth <= innerWidth + 1')
def drawer_fits(pg): return pg.evaluate("(() => { const d = document.getElementById('ql-drawer'); return d.scrollWidth <= d.clientWidth + 1; })()")
def is_open(pg): return pg.evaluate("window.__liftlog.nav.view === 'log' && document.documentElement.classList.contains('ql-open') && document.getElementById('ql-drawer').getClientRects().length > 0")
def is_closed(pg): return pg.evaluate("window.__liftlog.nav.view === 'home' && !document.documentElement.classList.contains('ql-open') && document.getElementById('ql-drawer').getClientRects().length === 0 && !document.querySelector('#view-home .launch').inert")
def shot(pg, name, full=False):
    hide_toast(pg); pg.wait_for_timeout(350); pg.screenshot(path=SH + name, full_page=full)
def open_ql(pg):
    pg.click('#quick-anyway'); pg.wait_for_function("document.documentElement.classList.contains('ql-open')"); pg.wait_for_timeout(350)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    H, HDB = hist('rose', gender='f', accent='rose', look_asked=True)
    for size, tag in ((COVER, 'cover'), (SMALL, '360'), (UNFOLD, 'unfolded'), (DESK, 'desktop')):
        ctx, pg, ca = open_page(b, size, WED, H)
        d = MEM(pg)
        check(pg.evaluate('window.__liftlog.version') == EXP, f'{tag}: app {EXP}')
        check(len(d['sets']) == len(HDB['sets']) and len(d['sessions']) == len(HDB['sessions']) and d['settings']['accent'] == 'rose' and d['settings']['gender'] == 'f', f'{tag}: v2.3 data + look load unchanged ({len(d["sets"])} sets)')
        # ---- 1. Start Today's Workout: first, primary, above the fold ----
        cta = pg.locator('#start-workout'); bb = cta.bounding_box()
        check('Start today’s workout' in cta.inner_text() and bb['y'] + bb['height'] <= size[1] - 60, f'{tag}: H1 "Start today’s workout" is visible without scrolling (bottom {bb["y"] + bb["height"]:.0f} px)')
        check(tall(pg, '#start-workout', 56) and tall(pg, '#empty-workout'), f'{tag}: H1 CTA ≥56 px, Empty workout ≥48 px')
        order = pg.evaluate("[...document.querySelector('#view-home .launch').children].filter(e => e.offsetParent && e.innerHTML.trim()).map(e => e.id)")
        # v3.6.0 item 8: the progress strip sits between the diet chart and the previous workout; the rest of the order is unchanged
        check(order[:8] == ['hero', 'start-paths', 'ql-launch', 'diet-launch', 'progress-strip', 'dash', 'week-strip', 'focus'], f'{tag}: H1 order: today → start paths → quick log → diet chart → (v3.6.0 progress) → previous → week → focus ({order})')
        check(pg.locator('#hero #quick-anyway').count() == 0 and pg.locator('#quick-anyway').count() == 1, f'{tag}: H1 one Quick log button only (no duplicate inside the hero)')
        # ---- 2. previous workout card ----
        last = pg.inner_text('#d-last')
        check('PREVIOUS WORKOUT' in last.upper() and 'Back' in last and 'Bent-Over Barbell Row' in last and 'sets' in last, f'{tag}: H2 previous workout card: title, sets, top lift')
        # ---- 3. weekly goal + streak ----
        check('/3' in pg.inner_text('#week-strip .rt') and 'streak' in pg.inner_text('#wk-streak').lower() and pg.locator('#week-strip .wk-d').count() == 7, f'{tag}: H3 weekly goal ring + streak + 7 days')
        days_top = pg.evaluate("new Set([...document.querySelectorAll('#week-strip .wk-d')].map(e => Math.round(e.getBoundingClientRect().top))).size")
        check(days_top == 1, f'{tag}: H3 the 7 day dots stay on one row')
        stop = pg.evaluate("getComputedStyle(document.querySelector('#week-strip linearGradient stop')).stopColor"); acc = pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent-t').trim()")
        check(stop != 'rgb(52, 211, 153)', f'{tag}: H3 ring colour follows the Rose Violet theme ({stop}, accent {acc})')
        # ---- 4. focus next ----
        fc = pg.inner_text('#focus')
        check('FOCUS NEXT' in fc.upper() and 'Barbell Squat' in fc and ' lb × ' in fc, f'{tag}: H4 Focus next shows the coach target for today’s lift: {fc[:120]!r}')
        check(tall(pg, '#focus .fc-row'), f'{tag}: H4 focus rows ≥48 px')
        check(no_overflow(pg), f'{tag}: H no sideways scroll on Home')
        dup = pg.evaluate("(() => { const c = {}; document.querySelectorAll('[id]').forEach(e => c[e.id] = (c[e.id] || 0) + 1); return Object.keys(c).filter(k => c[k] > 1); })()")
        check(not dup, f'{tag}: no duplicate element ids on the page {dup}')
        if tag == 'cover': shot(pg, '01-home-rose-violet-dark-cover.png'); shot(pg, '04-cover-412-full.png', full=True)
        if tag == '360': shot(pg, '06-home-360-full.png', full=True)
        if tag == 'unfolded': shot(pg, '05-unfolded-home.png', full=True)
        if tag == 'desktop': shot(pg, '07-desktop-home.png')
        pg.click('#focus [data-focus="lift"]'); pg.wait_for_timeout(400)
        check(pg.evaluate('window.__liftlog.nav.view') == 'lift' and 'Barbell Squat' in pg.inner_text('#lift-title'), f'{tag}: H4 tapping the lift opens its chart')
        pg.go_back(); pg.wait_for_timeout(400)
        # ---- 5. Quick log drawer ----
        check('Quick log any exercise' in pg.inner_text('#quick-anyway') and tall(pg, '#quick-anyway', 56), f'{tag}: Q compact "Quick log any exercise" bar ≥56 px')
        check(pg.locator('#new-ex').is_hidden() and pg.locator('#logger').is_hidden(), f'{tag}: Q the full Quick log form is not on Home')
        open_ql(pg)
        check(is_open(pg) and pg.locator('#new-ex').is_visible() and pg.evaluate("document.querySelector('#view-home .launch').inert"), f'{tag}: Q1 one tap opens the drawer; Home behind it is inert')
        bb = pg.locator('#ql-drawer').bounding_box()
        check(bb['y'] >= 0 and bb['y'] < 80 and abs(bb['y'] + bb['height'] - size[1]) <= 2, f'{tag}: Q1 drawer is a bottom sheet (top {bb["y"]:.0f})')
        check(tall(pg, '.ql-bar [data-back]') and 'Quick log' in pg.inner_text('.ql-bar'), f'{tag}: Q1 drawer title + 48 px close')
        check(no_overflow(pg) and drawer_fits(pg), f'{tag}: Q1 no sideways scroll inside the drawer')
        if tag == 'cover': shot(pg, '03-quick-log-drawer-open-cover.png')
        if tag == '360': shot(pg, '08-quick-log-drawer-360.png')
        if tag == 'unfolded': shot(pg, '09-quick-log-drawer-unfolded.png')
        n0 = len(MEM(pg)['sets'])
        pg.fill('#new-ex', 'Barbell Bench Press'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(200); hide_toast(pg)
        pg.fill('#weight', '135'); pg.fill('#reps', '5'); pg.click('#log-btn'); pg.wait_for_timeout(250)
        st = MEM(pg)['sets'][-1]
        check(len(MEM(pg)['sets']) == n0 + 1 and st['weight'] == 135 and st['reps'] == 5, f'{tag}: Q2 logging in the drawer saves the set')
        check(pg.locator('#rest-bar').is_visible() and pg.locator('#today .group').count() >= 1, f'{tag}: Q2 rest timer + Today’s sets show inside the drawer flow')
        rb = pg.locator('#rest-skip').bounding_box()
        check(rb and pg.evaluate("([x, y]) => !!document.elementFromPoint(x, y).closest('#rest-bar')", [rb['x'] + rb['width'] / 2, rb['y'] + rb['height'] / 2]), f'{tag}: Q2 rest bar sits above the drawer (tappable)')
        skip_rest(pg); hide_toast(pg)
        pg.click('.ql-bar [data-back]'); pg.wait_for_timeout(400)
        check(is_closed(pg), f'{tag}: Q3 ✕ closes the drawer')
        check('1 set today' in pg.inner_text('#quick-anyway'), f'{tag}: Q3 bar offers to continue: {pg.inner_text("#quick-anyway")!r}')
        open_ql(pg); pg.mouse.click(size[0] / 2, 8); pg.wait_for_timeout(400)
        check(is_closed(pg), f'{tag}: Q4 tapping the dimmed area closes the drawer')
        open_ql(pg); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        check(is_closed(pg), f'{tag}: Q4 Esc closes the drawer')
        open_ql(pg); pg.go_back(); pg.wait_for_timeout(400)
        check(is_closed(pg), f'{tag}: Q4 phone Back closes the drawer')
        open_ql(pg); pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(400)
        check(pg.evaluate('window.__liftlog.nav.view') == 'plan' and not pg.evaluate("document.documentElement.classList.contains('ql-open')"), f'{tag}: Q4 tab bar stays usable over the drawer')
        check(len(MEM(pg)['sets']) == n0 + 1, f'{tag}: Q nothing lost when closing')
        check(not ca, f'{tag}: no console errors: {ca[:3]}')
        ctx.close()

    # ===== all 5 themes × dark/light: Home fits, ring + CTA use the theme =====
    for acc in ('classic', 'navy', 'royal', 'rose', 'orchid'):
        for th in ('dark', 'light'):
            Hx, _ = hist(f'{acc}-{th}', gender='m' if acc in ('navy', 'royal') else 'f' if acc in ('rose', 'orchid') else 'x', accent=None if acc == 'classic' else acc, theme=th, look_asked=True)
            ctx, pg, ca = open_page(b, COVER, WED, Hx)
            got = (pg.evaluate("document.documentElement.dataset.accent || 'classic'"), pg.evaluate("document.documentElement.dataset.theme || 'dark'"))
            bg = pg.evaluate("getComputedStyle(document.getElementById('start-workout')).backgroundImage")
            check(got == (acc, th) and 'gradient' in bg and no_overflow(pg), f'theme {acc}/{th}: applied, gradient CTA, no sideways scroll')
            if acc == 'navy' and th == 'dark': shot(pg, '02-home-navy-gold-dark-cover.png')
            if acc == 'navy' and th == 'light': shot(pg, '10-home-navy-gold-light-cover.png')
            if acc == 'rose' and th == 'light': shot(pg, '11-home-rose-violet-light-cover.png')
            if acc == 'navy' and th == 'dark': open_ql(pg); shot(pg, '12-quick-log-drawer-navy-gold.png')
            check(not ca, f'theme {acc}/{th}: no console errors {ca[:2]}')
            ctx.close()

    # ===== rest day: focus points to the next training day; brand-new user gets a starter tip =====
    ctx, pg, ca = open_page(b, COVER, SAT, H)
    check(pg.locator('#hero.rest').count() == 1 and 'Quick log any exercise' in pg.inner_text('#quick-anyway'), 'rest day: rest hero + Quick log bar')
    fc = pg.inner_text('#focus')
    check('FOCUS NEXT' in fc.upper() and ('Monday' in fc or 'Tomorrow' in fc), f'rest day: focus looks ahead to the next workout: {fc[:100]!r}')
    check(no_overflow(pg) and not ca, f'rest day: fits, no console errors {ca[:2]}')
    ctx.close()
    ctx, pg, ca = open_page(b, COVER, WED, fresh_onboard=True)
    check('Your first workout' in pg.inner_text('#focus') and 'Start today’s workout' in pg.inner_text('#start-workout'), 'new user: CTA + "Your first workout" focus tip')
    check('Finish your first workout' in pg.inner_text('#d-last'), 'new user: previous-workout card explains itself')
    pg.click('#focus [data-focus="start"]'); pg.wait_for_selector('#workout:not(.hidden)')
    check(pg.locator('#workout').is_visible(), 'new user: focus tip starts the workout')
    check(not ca, f'new user: no console errors {ca[:2]}')
    ctx.close()
    # ===== active workout: Home shows Resume; Quick log bar hidden like before =====
    ctx, pg, ca = open_page(b, COVER, WED, H)
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(300)
    pg.go_back(); pg.wait_for_timeout(300)
    lv = pg.locator('text=Leave · keep it running')
    if lv.count(): lv.first.click(); pg.wait_for_timeout(400)
    check('Resume workout' in pg.inner_text('#start-workout') and pg.locator('#quick-anyway').count() == 0, 'workout running: CTA = Resume, no Quick log bar')
    check(not ca, f'workout running: no console errors {ca[:2]}')
    ctx.close()
    b.close()
finish('e2e_v240')
