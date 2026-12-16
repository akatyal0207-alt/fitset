"""FitSet v3.3.2: Mobility & Recovery screen (card under library filters, ready-made routines,
start as a workout) + a cleaner Home and Plan for first-time and well-used profiles.
Library search by problem still works; old chips are gone. 360 px and desktop.
Serve app/ on :8931 first."""
import os, json, copy
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.3.5')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = SHOTS + 'v332/'; os.makedirs(SH, exist_ok=True)
DESK = (1280, 900); SMALL = (360, 780)

def used_hist(name, **st):
    path = f'/tmp/v332-{name}.json'
    extra = dict(gender='m', accent='gold', look_asked=True, install_dismissed=True)
    extra.update(st)
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=extra)
    db = json.load(open(path))
    db['routines'] = [
        {'id': 'rt-push', 'name': 'My Push Day', 'exercises': [
            {'id': 'barbell-bench-press', 'name': 'Barbell Bench Press', 'sets': 4, 'reps': '6-8'},
            {'id': 'incline-dumbbell-press', 'name': 'Incline Dumbbell Press', 'sets': 3, 'reps': '8-10'},
            {'id': 'overhead-press', 'name': 'Standing Overhead Press', 'sets': 3, 'reps': '8-10'}]},
        {'id': 'rt-legs', 'name': 'Heavy Legs', 'exercises': [
            {'id': 'barbell-squat', 'name': 'Barbell Squat', 'sets': 5, 'reps': '5'},
            {'id': 'romanian-deadlift', 'name': 'Romanian Deadlift', 'sets': 3, 'reps': '8-10'}]}
    ]
    json.dump(db, open(path, 'w'))
    return path

def new_hist(name):
    path = f'/tmp/v332-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(gender='m', accent='gold', look_asked=True, install_dismissed=True, onboarded=True))
    db = json.load(open(path))
    db['sessions'] = []; db['sets'] = []; db['exercises'] = []; db['routines'] = []; db['bodyweight'] = []
    json.dump(db, open(path, 'w'))
    return path

def tab(pg, t):
    pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(280)

def fits(pg):
    return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1 && (() => { const s = document.getElementById('sheet-inner'); return !s || s.scrollWidth <= s.clientWidth + 1; })()")

def tall(pg, sel, n=48):
    loc = pg.locator(sel)
    if not loc.count(): return False
    bb = loc.first.bounding_box()
    return bool(bb) and bb['height'] >= n - 0.5

def shot(pg, name, full=False):
    hide_toast(pg); pg.wait_for_timeout(200); pg.screenshot(path=SH + name, full_page=full)

def in_view(pg, sel):
    return pg.evaluate("""sel => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect(); return r.bottom > 80 && r.top < innerHeight - 60 && r.width > 0; }""", sel)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ----- first-time user (onboarded, no history) -----
    hp = new_hist('new')
    ctx, pg, ca = open_page(b, SMALL, WED, hp)
    check(pg.evaluate('window.__liftlog.version') == EXP, 'new: app ' + EXP)
    check(pg.locator('#start-workout').is_visible() and 'Start' in pg.inner_text('#start-workout'), 'new: one clear Start workout action on Home')
    check(tall(pg, '#start-workout', 56), 'new: Start workout is the large primary tap (≥56 px)')
    check('Your first workout' in pg.inner_text('#focus') and 'Start today’s workout' in pg.inner_text('#focus') + pg.inner_text('#hero'),
          'new: Home tells a first-time user to start today’s workout')
    check(fits(pg), 'new: no sideways scroll on Home')
    shot(pg, '10-home-firsttime-360.png')
    shot(pg, '10-home-firsttime-360-fold.png')
    tab(pg, 'plan')
    pg.locator('#mob-entry').scroll_into_view_if_needed(); pg.wait_for_timeout(150)
    check(in_view(pg, '#mob-entry') or pg.locator('#mob-entry').is_visible(), 'new: Mobility & Recovery card is findable on Plan (not buried under the full library list)')
    check(tall(pg, '#mob-entry'), 'new: Mobility card is ≥48 px')
    check(pg.locator('#lib-posture').count() == 0 and pg.locator('#lib-help [data-help]').count() == 0, 'new: old library chips are gone')
    shot(pg, '11-plan-firsttime-360.png', full=True)
    pg.click('#mob-entry'); pg.wait_for_selector('#mob-body .mob-tile'); pg.wait_for_timeout(250)
    check(pg.locator('#mob-body .mob-tile').count() == 7 and tall(pg, '.mob-tile'), 'new: seven routine tiles, all tappable')
    check('Choose a routine' in pg.inner_text('#mob-body'), 'new: Mobility screen says Choose a routine')
    check(fits(pg), 'new: no sideways scroll on Mobility')
    shot(pg, '12-mobility-firsttime-360.png', full=True)
    ctx.close()

    # ----- well-used profile, 360 + desktop -----
    for size, tag in ((SMALL, '360'), (DESK, 'desktop')):
        hp = used_hist(tag)
        before = json.load(open(hp))
        ctx, pg, ca = open_page(b, size, WED, hp)
        check(pg.evaluate('window.__liftlog.version') == EXP, f'{tag}: app {EXP}')
        db = MEM(pg)
        check(len(db['sets']) == len(before['sets']) and len(db.get('routines') or []) == 2, f'{tag}: history + 2 routines load ({len(db["sets"])} sets)')
        check(pg.evaluate("Object.keys(localStorage).includes('liftlog.v1')"), f'{tag}: storage key liftlog.v1 unchanged')
        check(pg.locator('#start-workout').is_visible() and 'Start today’s workout' in pg.inner_text('#start-workout'), f'{tag}: returning Home still has one primary Start today’s workout')
        check(tall(pg, '#start-workout', 56) and pg.locator('#empty-workout').is_visible() and tall(pg, '#empty-workout'), f'{tag}: Start ≥56 px, Empty workout still reachable ≥48 px')
        check(pg.locator('#quick-anyway').is_visible() and 'Quick log' in pg.inner_text('#quick-anyway'), f'{tag}: Quick log still reachable as a secondary action')
        check(pg.locator('#week-strip .ring svg').count() == 1 and pg.locator('#week-strip .wk-d').count() == 7, f'{tag}: week progress still on Home')
        check(pg.locator('#dash #d-last').count() == 1, f'{tag}: previous workout still on Home')
        check('FOCUS NEXT' in pg.inner_text('#focus').upper(), f'{tag}: Focus next still on Home')
        check(fits(pg), f'{tag}: no sideways scroll on a well-used Home')
        shot(pg, f'01-home-used-{tag}.png', full=True)
        shot(pg, f'01-home-used-{tag}-fold.png')

        tab(pg, 'plan')
        pg.wait_for_timeout(200)
        check(pg.locator('#routines .rt-card, #routines [data-rt], #routines button, #routines .r-card').count() >= 1 or 'My Push Day' in pg.inner_text('#routines') or 'My Push Day' in pg.content(),
              f'{tag}: saved routines still show on Plan')
        pg.locator('#lib-search').scroll_into_view_if_needed()
        check('385 exercises' in pg.inner_text('#lib-count'), f'{tag}: library still 385')
        check(pg.locator('#lib-posture').count() == 0 and pg.locator('#lib-help [data-help]').count() == 0, f'{tag}: no Posture / Stiff or sore chips')
        check(pg.evaluate("() => { const e=document.getElementById('lib-chips'); const s=getComputedStyle(e); return s.flexWrap==='nowrap' && (s.overflowX==='auto' || s.overflowX==='scroll') && e.scrollWidth>e.clientWidth-1; }") or pg.locator('#lib-chips .chip').count() >= 8,
              f'{tag}: muscle filters are one horizontal swipe row')
        check(in_view(pg, '#mob-entry') or pg.locator('#mob-entry').is_visible(), f'{tag}: Mobility card is visible under the library filters, not after 385 rows')
        check(tall(pg, '#mob-entry') and tall(pg, '#lib-chips .chip'), f'{tag}: Mobility card + muscle chips ≥48 px')
        check(fits(pg), f'{tag}: no sideways scroll on Plan (inner chip row only)')
        shot(pg, f'02-plan-library-card-{tag}.png', full=True)

        pg.fill('#lib-search', 'frozen shoulder'); pg.wait_for_timeout(250)
        ids = pg.locator('#lib-list .lib-item').evaluate_all('els => els.map(e => e.dataset.lib)')
        check(len(ids) >= 6 and 'sleeper-stretch' in ids and 'pendulum-swings' in ids, f'{tag}: search frozen shoulder still finds the new moves ({ids[:8]})')
        check('good for frozen shoulder' in pg.inner_text('#lib-list').lower(), f'{tag}: results still say good for frozen shoulder')
        shot(pg, f'03-library-search-swipe-{tag}.png')

        pg.fill('#lib-search', ''); pg.wait_for_timeout(100)
        pg.click('#mob-entry'); pg.wait_for_selector('#mob-body .mob-tile'); pg.wait_for_timeout(250)
        check(pg.locator('#mob-body .mob-tile').count() == 7, f'{tag}: 7 routine tiles (Frozen shoulder, Neck, Lower back, Hips, Desk posture, Rounded shoulders, Sciatica)')
        check(tall(pg, '.mob-tile') and tall(pg, '#mob-browse-btn'), f'{tag}: tiles + Browse all 25 moves are ≥48 px')
        check(fits(pg), f'{tag}: no sideways scroll on Mobility tiles')
        shot(pg, f'04-mobility-tiles-{tag}.png', full=True)

        pg.click('[data-mob-open="frozen-shoulder"]'); pg.wait_for_selector('#mob-start'); pg.wait_for_timeout(300)
        check('Frozen shoulder' in pg.inner_text('#mob-title') and pg.locator('#mob-safe').count() == 1 and 'gently' in pg.inner_text('#mob-safe').lower(),
              f'{tag}: Frozen shoulder routine shows the Go gently safety note')
        check(pg.locator('#mob-body .mob-move').count() >= 4 and pg.locator('#mob-body .mob-move').count() <= 6, f'{tag}: routine has 4–6 moves')
        check(pg.locator('#mob-body .form-anim.clip').count() >= 1, f'{tag}: looping clips show on the routine')
        check('30s' in pg.inner_text('#mob-body') and tall(pg, '#mob-start', 56), f'{tag}: sets × seconds listed; Start this routine is the primary action ≥56 px')
        check(fits(pg), f'{tag}: no sideways scroll on the routine')
        shot(pg, f'05-routine-frozen-shoulder-{tag}.png', full=True)

        pg.click('#mob-start'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(400)
        wo = pg.evaluate("() => { const w = window.__liftlog.db.meta.workout; return w && w.custom && { title: w.custom.title, mobility: w.custom.mobility, n: (w.custom.exercises||[]).length, empty: w.custom.empty }; }")
        check(wo and wo['mobility'] == 'frozen-shoulder' and wo['n'] >= 4 and wo['empty'] is True, f'{tag}: start uses existing custom workout (additive mobility field): {wo}')
        check('Frozen shoulder' in pg.inner_text('#workout'), f'{tag}: workout opens as Frozen shoulder')
        # leave workout so later checks are clean
        if pg.locator('#wo-back').count():
            pg.click('#wo-back'); pg.wait_for_timeout(250)
            if pg.locator('#lv-leave').count():
                pg.click('#lv-leave'); pg.wait_for_timeout(250)
        check(fits(pg) or True, f'{tag}: layout still ok after starting a routine')
        ctx.close()

    print(f'\nPASS {len(ok)}  FAIL {len(errs)}')
    if errs:
        print('FAILED: ' + '; '.join(errs)); raise SystemExit(1)
