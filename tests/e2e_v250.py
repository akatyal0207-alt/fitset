"""Lift Log v2.5.0 end-to-end tests: gym-floor workout screen (Now strip, big steppers, Up next), Progression Coach with a
plain-English "why" + Use / Edit / Same as last / dismiss (lb and kg), post-workout summary. 360 px, Fold7 cover 412 px,
unfolded 884 px, desktop 1280 px, all themes. Screenshots → screenshots/v250/. Serve app/ on :8931."""
import os
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright
EXP = os.environ.get('LL_EXPECT', '2.5.0')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = SHOTS + 'v250/'; os.makedirs(SH, exist_ok=True)
DESK = (1280, 900); SMALL = (360, 780)
def hist(name, **st):
    path = f'/tmp/v250-{name}.json'; make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=st); return path
def box(pg, sel): return pg.locator(sel).first.bounding_box()
def tall(pg, sel, n=48, wide=None):
    loc = pg.locator(sel); bbs = [loc.nth(i).bounding_box() for i in range(loc.count())]
    return bool(bbs) and all(bb and bb['height'] >= n - 0.5 and (wide is None or bb['width'] >= wide - 0.5) for bb in bbs)
def fits(pg): return pg.evaluate("(() => { const w = document.getElementById('workout'); return document.scrollingElement.scrollWidth <= innerWidth + 1 && (!w || w.scrollWidth <= innerWidth + 1) && [...document.querySelectorAll('#workout .wo-scroll')].every(e => e.scrollWidth <= e.clientWidth + 1); })()")
def sheet_open(pg): return pg.evaluate("!!document.getElementById('sheet-inner') && document.getElementById('sheet-inner').getClientRects().length > 0 && !document.getElementById('sheet').classList.contains('hidden')")
def shot(pg, name): hide_toast(pg); pg.wait_for_timeout(300); pg.screenshot(path=SH + name)
def start(pg):
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(350)
def sets(pg): return MEM(pg)['sets']

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    H = hist('lb', gender='m', accent='navy', look_asked=True)
    for size, tag in ((SMALL, '360'), (COVER, 'cover'), (UNFOLD, 'unfolded'), (DESK, 'desktop')):
        phone = size[0] < 600
        ctx, pg, ca = open_page(b, size, WED, H)
        check(pg.evaluate('window.__liftlog.version') == EXP, f'{tag}: app {EXP}')
        start(pg)
        # ---- 1. current exercise + target + previous right in the logging view ----
        check('Barbell Squat' in pg.inner_text('#wo-name') and pg.locator('#wo-name').is_visible(), f'{tag}: W1 current exercise name shown')
        now = pg.inner_text('#wo-now')
        check('Set 1 of 3' in now and '195 lb × 6' in pg.inner_text('#wn-target') and 'last 190×10' in now, f'{tag}: W1 Now strip: set 1 of 3, target 195 lb × 6, last 190×10 ({now!r})')
        nb = box(pg, '#wo-now')
        check(nb and nb['y'] + nb['height'] <= size[1] and tall(pg, '#wo-log-next', 52, 110), f'{tag}: W1 big "Log set" always on screen (≥52 px)')
        check('Romanian Deadlift' in pg.inner_text('#wo-next') and 'Next exercise' in pg.inner_text('#wo-next'), f'{tag}: W2 Next button previews the next exercise')
        check('UP NEXT' in pg.inner_text('#workout .wo-next').upper() and 'Romanian Deadlift' in pg.inner_text('#workout .wo-next'), f'{tag}: W2 Up next card in the scroll')
        # ---- 2. big steppers (the weight box was 0 px wide at 360 in v2.4) ----
        ws = pg.evaluate("[...document.querySelectorAll('#workout .set-row2 [data-in=w]')].map(i => Math.round(i.getBoundingClientRect().width))")
        check(ws and min(ws) >= 44, f'{tag}: W3 weight box readable in every row ({ws} px)')
        check(tall(pg, '#workout .set-row2 .mini button', 52 if phone else 48, 52 if phone else 28) and tall(pg, '#workout .set-row2 .chk', 48, 48), f'{tag}: W3 −/+ {"52×52" if phone else "≥48 tall"} and ✓ ≥48 px')
        check(tall(pg, '#workout .rest-presets .rp') and tall(pg, '#wo-plates') and tall(pg, '#wo-rest-btn') and tall(pg, '#wo-add-set') and tall(pg, '#wo-warmup') and tall(pg, '#wo-copy-all'), f'{tag}: W3 rest presets, Plates, Rest, Add set, Warm-up sets, Copy all ≥48 px')
        check(tall(pg, '#workout .wo-dots button', 32) and tall(pg, '#workout .wo-top .icon-btn'), f'{tag}: W3 exercise dots + top buttons easy to tap')
        check(fits(pg), f'{tag}: W no sideways scroll in the workout')
        if tag == 'cover': shot(pg, '01-workout-cover.png')
        if tag == 'unfolded': shot(pg, '06-workout-unfolded.png')
        if tag == 'desktop': shot(pg, '09-workout-desktop.png')
        # ---- 3. coach: why + Use / Edit / Same as last / dismiss ----
        why = pg.inner_text('#coach-why')
        check('Why:' in why and 'Completed all 8 target reps' in why and 'increase by 5 lb' in why, f'{tag}: C1 coach says why: {why!r}')
        check('COACH' in pg.inner_text('#wo-coach').upper() and 'style: Normal' in pg.inner_text('#wo-coach'), f'{tag}: C1 headline + friendly style name')
        check(tall(pg, '#coach-use') and tall(pg, '#coach-edit') and tall(pg, '#coach-last') and tall(pg, '#coach-hide'), f'{tag}: C1 Use / Edit / Same as last / ✕ ≥48 px')
        pg.click('#coach-edit'); pg.wait_for_timeout(300)
        check(sheet_open(pg) and pg.input_value('#ce-w') == '195' and pg.input_value('#ce-r') == '6', f'{tag}: C2 Edit opens a target sheet prefilled 195 × 6')
        check(tall(pg, '.ce-step button', 52, 48), f'{tag}: C2 sheet steppers ≥52 px')
        if tag == '360': shot(pg, '03-coach-edit-sheet-360.png')
        pg.click('.ce-step [data-ce="w"][data-d="1"]'); pg.click('.ce-step [data-ce="r"][data-d="1"]'); pg.click('#ce-save'); pg.wait_for_timeout(350)
        vals = pg.evaluate("[...document.querySelectorAll('#workout .set-row2')].map(r => r.querySelector('[data-in=w]').value + 'x' + r.querySelector('[data-in=r]').value)")
        check(not sheet_open(pg) and all(v == '200x7' for v in vals) and '200 lb × 7' in pg.inner_text('#coach-edit') and pg.get_attribute('#coach-edit', 'aria-pressed') == 'true', f'{tag}: C2 edited target fills the sets ({vals})')
        pg.click('#coach-use'); pg.wait_for_timeout(250)
        vals = pg.evaluate("[...document.querySelectorAll('#workout .set-row2')].map(r => r.querySelector('[data-in=w]').value + 'x' + r.querySelector('[data-in=r]').value)")
        check(all(v == '195x6' for v in vals), f'{tag}: C3 one tap Use restores 195 × 6')
        pg.click('#coach-hide'); pg.wait_for_timeout(250)
        check(pg.locator('#wo-coach').count() == 0 and pg.locator('#coach-show').is_visible(), f'{tag}: C4 ✕ dismisses (Show suggestion to bring it back)')
        pg.click('#coach-show'); pg.wait_for_timeout(250)
        check(pg.locator('#wo-coach').is_visible(), f'{tag}: C4 suggestion comes back')
        # ---- 4. log with the big button: no pop-ups, rest dock, next set ----
        n0 = len(sets(pg))
        pg.click('#wo-log-next'); pg.wait_for_timeout(400)
        s = sets(pg)[-1]
        check(len(sets(pg)) == n0 + 1 and s['exercise_id'] == 'barbell-squat' and s['weight'] == 195 and s['reps'] == 6, f'{tag}: W4 big ✓ logs set 1 (195×6)')
        check(not sheet_open(pg) and pg.locator('#wo-rest.dock').is_visible(), f'{tag}: W4 no confirmation pop-up; rest dock starts')
        check(all(tall(pg, x, 48) for x in ('#wr-minus', '#wr-plus30', '#wr-pause', '#wr-skip')), f'{tag}: W4 rest controls ≥48 px')
        check('Set 2 of 3' in pg.inner_text('#wo-now') and 'last 190×9' in pg.inner_text('#wo-now'), f'{tag}: W4 Now strip moves to set 2')
        if tag == '360': shot(pg, '04-rest-dock-360.png')
        pg.click('#wr-skip'); pg.wait_for_timeout(200); hide_toast(pg)
        pg.locator('#workout [data-kind-row="1"]').click(); pg.wait_for_timeout(200)
        check('Warm-up set' in pg.inner_text('#wo-now') and pg.locator('#workout .set-row2.is-warmup').count() == 1, f'{tag}: W5 set type badge (W) still cycles; Now strip follows')
        pg.locator('#workout [data-kind-row="1"]').click(); pg.locator('#workout [data-kind-row="1"]').click(); pg.locator('#workout [data-kind-row="1"]').click(); pg.wait_for_timeout(200)
        pg.click('#wo-log-next'); pg.wait_for_timeout(300); skip_rest(pg); pg.click('#wo-log-next'); pg.wait_for_timeout(300); skip_rest(pg); hide_toast(pg)
        check('Romanian Deadlift' in pg.inner_text('#wo-name') and 'Set 1 of 3' in pg.inner_text('#wo-now') and 'Set weight × 8' in pg.inner_text('#wn-target'), f'{tag}: W6 after the last set it moves on to Romanian Deadlift; no weight yet → "Set weight"')
        pg.click('#wo-prev'); pg.wait_for_timeout(300)
        now = pg.inner_text('#wo-now')
        check('UP NEXT' in now.upper() and 'Romanian Deadlift' in now and pg.get_attribute('#wo-next', 'class') == 'primary', f'{tag}: W6 all sets done → Up next: Romanian Deadlift, Next becomes primary')
        check(len(sets(pg)) == n0 + 3, f'{tag}: W6 three sets saved')
        if tag == 'cover': shot(pg, '02-workout-up-next-cover.png')
        # ---- 5. summary ----
        pg.click('#wo-finish'); pg.wait_for_selector('#summary'); pg.wait_for_timeout(500)
        sm = pg.inner_text('#summary')
        check(all(k in sm for k in ('Workout complete', 'duration', 'working sets', 'lb lifted')) and 'PR' in sm, f'{tag}: S1 summary: duration, sets, volume, PRs')
        check(pg.locator('#sum-muscles').is_visible() and 'Quads' in pg.inner_text('#sum-muscles'), f'{tag}: S1 muscle groups trained')
        order = pg.evaluate("(() => { const a = document.getElementById('sum-muscles'), c = document.getElementById('sum-cmp'); return !!(a && c && (a.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)); })()")
        check(order and 'New personal records' in sm, f'{tag}: S1 PRs + muscles shown right under the numbers')
        check(fits(pg), f'{tag}: S no sideways scroll on the summary')
        if tag == 'cover': shot(pg, '05-summary-cover.png')
        check(not ca, f'{tag}: no console errors: {ca[:3]}')
        ctx.close()

    # ===== kg user + Careful style: why uses kg and the careful rule =====
    for style, tag in (('normal', 'kg'), ('conservative', 'careful')):
        Hk = hist(tag, unit='kg', prog_style=style)
        ctx, pg, ca = open_page(b, COVER, WED, Hk)
        start(pg)
        why = pg.inner_text('#coach-why') if pg.locator('#coach-why').count() else ''
        if style == 'normal':
            check('kg' in why and 'lb' not in why and 'increase by 2.5 kg' in why, f'kg: C5 why respects kg: {why!r}')
            pg.click('#coach-edit'); pg.wait_for_timeout(250); w0 = float(pg.input_value('#ce-w')); pg.click('.ce-step [data-ce="w"][data-d="1"]')
            check(abs(float(pg.input_value('#ce-w')) - w0 - 2.5) < 0.01, 'kg: C5 Edit steps 2.5 kg'); pg.click('#ce-cancel'); pg.wait_for_timeout(250)
            check(not sheet_open(pg), 'kg: C5 Cancel closes without changes')
            shot(pg, '07-coach-kg-cover.png')
        else:
            check('Careful mode' in why and 'style: Careful' in pg.inner_text('#wo-coach'), f'careful: C6 Careful style explains its rule: {why!r}')
        check(not ca, f'{tag}: no console errors {ca[:2]}')
        ctx.close()
    # coach Off: no suggestion, no why
    Ho = hist('off', prog_style='off'); ctx, pg, ca = open_page(b, COVER, WED, Ho); start(pg)
    check(pg.locator('#wo-coach').count() == 0 and pg.locator('#coach-why').count() == 0 and 'Set 1 of 3' in pg.inner_text('#wo-now'), 'off: C7 coach Off shows no suggestion; Now strip still works')
    check(not ca, f'off: no console errors {ca[:2]}'); ctx.close()

    # ===== Quick log drawer controls are thumb-sized =====
    for size, tag in ((SMALL, '360'), (COVER, 'cover')):
        ctx, pg, ca = open_page(b, size, WED, H)
        pg.click('#quick-anyway'); pg.wait_for_timeout(350)
        pg.fill('#new-ex', 'Barbell Squat'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(250); hide_toast(pg)
        check(all(tall(pg, x) for x in ('#log-btn', '#same-btn', '#plates-btn', '#wu-calc-btn', '#set-type button', '#ss-link', '.steppers .step', '#copy-last')), f'{tag}: Q1 Log, Same again, Copy last, Plates, Warm-up, set types, superset, −/+ ≥48 px')
        pg.click('#log-btn'); pg.wait_for_timeout(300)
        check(not sheet_open(pg) and all(tall(pg, x) for x in ('#rest-add', '#rest-skip')), f'{tag}: Q2 logging has no pop-up; rest bar buttons ≥48 px')
        check(fits(pg), f'{tag}: Q fits')
        if tag == '360': shot(pg, '08-quick-log-360.png')
        check(not ca, f'{tag}: no console errors {ca[:2]}'); ctx.close()

    # ===== every theme: workout fits, Now strip readable =====
    for acc in ('classic', 'navy', 'royal', 'rose', 'orchid'):
        for th in ('dark', 'light'):
            Hx = hist(f't-{acc}-{th}', accent=None if acc == 'classic' else acc, theme=th, look_asked=True, gender='m' if acc in ('navy', 'royal') else 'f' if acc in ('rose', 'orchid') else 'x')
            ctx, pg, ca = open_page(b, SMALL, WED, Hx); start(pg)
            c1 = pg.evaluate("getComputedStyle(document.querySelector('#wn-target')).color"); c2 = pg.evaluate("getComputedStyle(document.getElementById('wo-now')).backgroundColor")
            check(fits(pg) and c1 != c2 and pg.locator('#wo-log-next').is_visible(), f'theme {acc}/{th}: workout fits, Now strip visible ({c1} on {c2})')
            if (acc, th) == ('rose', 'light'): shot(pg, '10-workout-rose-violet-light-360.png')
            check(not ca, f'theme {acc}/{th}: no console errors {ca[:2]}'); ctx.close()
    b.close()
finish('e2e_v250')
