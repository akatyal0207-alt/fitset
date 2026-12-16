"""FitSet v3.4.0: Home start paths (Bodyweight, Dumbbell, Stretching, Pain relief),
rest-day Ease stiffness primary, Mobility card moved up, HELP chips on Mobility.
Library search, themes, units, splash, and storage stay intact. 360 px and desktop.
Serve app/ on :8931 first."""
import os, json
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.4.1')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SAT = utc_ms(datetime(2026, 11, 21, 18, 0))
SH = '/workspace/gym-app/screens/v340/'
os.makedirs(SH, exist_ok=True)
DESK = (1280, 900); SMALL = (360, 780)

def used_hist(name, **st):
    path = f'/tmp/v340-{name}.json'
    extra = dict(gender='m', accent='gold', look_asked=True, install_dismissed=True)
    extra.update(st)
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=extra)
    return path

def new_hist(name):
    path = f'/tmp/v340-{name}.json'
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

def labels(pg):
    return pg.locator('#start-paths .start-path').evaluate_all("els => els.map(e => e.innerText)")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ----- first-time training day -----
    ctx, pg, ca = open_page(b, SMALL, WED, new_hist('new-train'))
    check(pg.evaluate('window.__liftlog.version') == EXP, 'new: app ' + EXP)
    check(pg.locator('#start-workout').is_visible() and 'Start' in pg.inner_text('#start-workout'), 'new: Start today’s workout is the primary Home action')
    check(tall(pg, '#start-workout', 56), 'new: Start workout is ≥56 px')
    labs = ' '.join(labels(pg)).lower()
    check(all(x in labs for x in ('bodyweight', 'dumbbell', 'stretching', 'pain relief')), f'new: four start paths on Home: {labs!r}')
    check('no weights' in labs and 'pain relief' in labs and 'stiff or sore' in labs, 'new: Bodyweight says no weights; Pain relief says stiff or sore')
    check(pg.locator('#start-paths .start-path').count() == 4 and tall(pg, '#start-paths .start-path', 72), 'new: four start tiles are large enough')
    tt = pg.evaluate("['hero','start-paths','ql-launch'].map(id => ({id, top: document.getElementById(id).getBoundingClientRect().top}))")
    check(tt[0]['top'] < tt[1]['top'] < tt[2]['top'], f'new: training-day visual order is still hero → tiles → Quick log ({tt})')
    check(pg.locator('#unit-quick').is_visible() and pg.locator('#theme-btn').is_visible(), 'new: kg/lb switch and theme button still on Home')
    check(fits(pg), 'new: no sideways scroll on first-time Home')
    check(pg.evaluate("Object.keys(localStorage).includes('liftlog.v1')"), 'new: storage key liftlog.v1 unchanged')
    shot(pg, '01-after-home-train-firsttime-360.png')
    # Bodyweight path
    pg.click('[data-start-path="bodyweight"]'); pg.wait_for_selector('#view-path.active, #path-start'); pg.wait_for_timeout(250)
    check('Bodyweight' in pg.inner_text('#path-title') and pg.locator('#path-start').is_visible(), 'new: Bodyweight opens a starter with Start this workout')
    check(tall(pg, '#path-start', 56) and 'incline-push-up' in (pg.locator('#path-body [data-path-ex]').evaluate_all("els => els.map(e => e.dataset.pathEx)") or []), 'new: beginner moves include incline push-up; Start ≥56 px')
    check(fits(pg), 'new: no sideways scroll on Bodyweight path')
    shot(pg, '02-after-bodyweight-path-360.png')
    pg.click('#path-start'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(350)
    wo = pg.evaluate("() => { const w = window.__liftlog.db.meta.workout; return w && w.custom && { title: w.custom.title, path: w.custom.path, n: (w.custom.exercises||[]).length }; }")
    check(wo and wo['path'] == 'bodyweight' and wo['n'] >= 4, f'new: Bodyweight starts as a custom workout: {wo}')
    if pg.locator('#wo-back').count():
        pg.click('#wo-back'); pg.wait_for_timeout(200)
        if pg.locator('#lv-leave').count():
            pg.click('#lv-leave'); pg.wait_for_timeout(200)
    ctx.close()

    # ----- first-time rest day + pain relief -----
    ctx, pg, ca = open_page(b, SMALL, SAT, new_hist('new-rest'))
    check(pg.locator('#hero.rest').count() == 1, 'rest: Saturday is a rest-day hero')
    check(pg.locator('#start-workout').count() == 0, 'rest: no Start today’s workout')
    check(pg.locator('#home-mobility').is_visible() and 'Ease stiffness' in pg.inner_text('#home-mobility'), 'rest: Ease stiffness is the primary action')
    check(tall(pg, '#home-mobility', 56), 'rest: Ease stiffness is ≥56 px')
    check(pg.locator('#empty-workout').is_visible() and tall(pg, '#empty-workout'), 'rest: Empty workout is still reachable ≥48 px')
    check(pg.locator('[data-peek-plan]').is_visible() and tall(pg, '[data-peek-plan]'), 'rest: See the week still ≥48 px')
    # v3.4.1: Quick log is above the four tiles and on the first 360×780 screen
    ql = pg.locator('#ql-launch').bounding_box()
    check(ql and ql['y'] + ql['height'] <= 780, f'rest: #ql-launch bottom is within the first 780 px at 360 wide ({ql})')
    check(in_view(pg, '#quick-anyway') and in_view(pg, '#home-mobility'), 'rest: Quick log and Ease stiffness are on the first screen')
    tile_ok = pg.evaluate("""() => [...document.querySelectorAll('#start-paths .start-path')].map(e => { const r=e.getBoundingClientRect(); return {t:(e.querySelector('b')||e).textContent.trim(), ok:r.bottom>80 && r.top<innerHeight-60 && r.width>0}; })""")
    for row in tile_ok:
        check(row['ok'], f'rest: {row["t"]} tile is still on the first screen')
    check(len(tile_ok)==4, f'rest: four tiles checked ({len(tile_ok)})')
    tops = pg.evaluate("['hero','ql-launch','start-paths'].map(id => ({id, top: document.getElementById(id).getBoundingClientRect().top}))")
    check(tops[0]['top'] < tops[1]['top'] < tops[2]['top'], f'rest: visual order is hero → Quick log → four tiles ({tops})')
    check(fits(pg), 'rest: no sideways scroll on rest-day Home')
    shot(pg, '03-after-home-rest-360.png', full=True)
    pg.click('[data-start-path="pain"]'); pg.wait_for_selector('#mob-body .mob-tile'); pg.wait_for_timeout(250)
    check('Pain relief' in pg.inner_text('#mob-title') or 'Pain relief' in pg.inner_text('#view-mobility'), 'pain: screen title is Pain relief')
    chips = pg.locator('#mob-help .chip').all_inner_texts()
    check(any('frozen shoulder' in c.lower() for c in chips), f'pain: Frozen shoulder chip is on the Pain relief screen: {chips}')
    check(all(tall(pg, f'#mob-help .chip >> nth={i}') for i in range(min(3, pg.locator('#mob-help .chip').count()))), 'pain: problem chips are ≥48 px')
    check(pg.locator('#mob-body .mob-tile').count() == 7, 'pain: all 7 routines still listed')
    check(fits(pg), 'pain: no sideways scroll on Pain relief')
    shot(pg, '04-after-pain-relief-360.png', full=True)
    pg.click('#mob-help .chip', has_text='Frozen shoulder') if False else None
    pg.locator('#mob-help .chip').filter(has_text='Frozen shoulder').click()
    pg.wait_for_selector('#mob-start'); pg.wait_for_timeout(250)
    check('Frozen shoulder' in pg.inner_text('#mob-title'), 'pain: Frozen shoulder chip opens the routine')
    check(pg.locator('#mob-body .mob-move').count() == 6 and tall(pg, '#mob-start', 56), 'pain: 6 moves and Start this routine ≥56 px')
    shot(pg, '05-after-frozen-shoulder-360.png', full=True)
    ctx.close()

    # ----- well-used profile: keep existing Home pieces, Plan card moved up, search still works -----
    for size, tag in ((SMALL, '360'), (DESK, 'desktop')):
        hp = used_hist(tag)
        before = json.load(open(hp))
        ctx, pg, ca = open_page(b, size, WED, hp)
        db = MEM(pg)
        check(pg.evaluate('window.__liftlog.version') == EXP, f'{tag}: app {EXP}')
        check(len(db['sets']) == len(before['sets']), f'{tag}: history loads unchanged ({len(db["sets"])} sets)')
        check(pg.evaluate("Object.keys(localStorage).includes('liftlog.v1')"), f'{tag}: storage key liftlog.v1 unchanged')
        check(pg.evaluate("JSON.parse(localStorage.getItem('liftlog.v1')).schema === 5 && JSON.parse(localStorage.getItem('liftlog.v1')).v === 1"), f'{tag}: backup shape v:1 schema 5 unchanged')
        check(pg.locator('#start-workout').is_visible() and tall(pg, '#start-workout', 56), f'{tag}: returning Home still has Start today’s workout')
        check(pg.locator('#empty-workout').is_visible() and tall(pg, '#empty-workout'), f'{tag}: Empty workout still reachable')
        check(pg.locator('#start-paths .start-path').count() == 4, f'{tag}: four start paths still on Home')
        check(pg.locator('#quick-anyway').is_visible() and pg.locator('#week-strip .wk-d').count() == 7 and pg.locator('#dash #d-last').count() == 1, f'{tag}: Quick log, week strip and previous workout still on Home')
        check(pg.locator('#unit-quick').is_visible() and pg.locator('#theme-btn').is_visible(), f'{tag}: units and theme still on Home')
        check(fits(pg), f'{tag}: no sideways scroll on a well-used Home')
        shot(pg, f'06-after-home-used-{tag}.png', full=True)

        tab(pg, 'plan')
        pg.wait_for_timeout(200)
        order = pg.evaluate("() => { const p=document.getElementById('view-plan'); return ['week-plan','mob-entry','programs','lib-search'].map(id => { const e=document.getElementById(id); return e && p.contains(e) ? id : null; }).filter(Boolean); }")
        check(order.index('mob-entry') < order.index('programs') and order.index('mob-entry') > order.index('week-plan'), f'{tag}: Mobility card sits under the week, above Programs ({order})')
        check(pg.locator('#lib-posture').count() == 0 and pg.locator('#lib-help [data-help]').count() == 0, f'{tag}: library does not show the old help chips')
        check('385 exercises' in pg.inner_text('#lib-count') or 'of 385' in pg.inner_text('#lib-count') or pg.inner_text('#lib-count').startswith('385'), f'{tag}: library still 385 ({pg.inner_text("#lib-count")})')
        pg.fill('#lib-search', 'frozen shoulder'); pg.wait_for_timeout(250)
        ids = pg.locator('#lib-list .lib-item').evaluate_all('els => els.map(e => e.dataset.lib)')
        check(len(ids) >= 6 and 'sleeper-stretch' in ids and 'pendulum-swings' in ids, f'{tag}: search frozen shoulder still finds the moves ({ids[:8]})')
        check('good for frozen shoulder' in pg.inner_text('#lib-list').lower(), f'{tag}: results still say good for frozen shoulder')
        check(fits(pg), f'{tag}: no sideways scroll on Plan')
        shot(pg, f'07-after-plan-{tag}.png', full=(tag=='360'))
        # Stretching tile from Home still opens 7 routines
        tab(pg, 'home'); pg.wait_for_timeout(200)
        pg.click('[data-start-path="stretch"]'); pg.wait_for_selector('#mob-body .mob-tile'); pg.wait_for_timeout(200)
        check(pg.locator('#mob-body .mob-tile').count() == 7 and pg.locator('#mob-help .chip').count() >= 7, f'{tag}: Stretching opens Mobility with 7 routines and problem chips')
        ctx.close()

    # ----- dumbbell path + browse into library -----
    ctx, pg, ca = open_page(b, SMALL, WED, new_hist('db'))
    pg.click('[data-start-path="dumbbell"]'); pg.wait_for_selector('#path-start'); pg.wait_for_timeout(200)
    check('Dumbbell' in pg.inner_text('#path-title') and 'goblet-squat' in str(pg.locator('#path-body [data-path-ex]').evaluate_all("els => els.map(e => e.dataset.pathEx)")), 'dumbbell: starter lists goblet squat')
    pg.click('#path-browse'); pg.wait_for_timeout(400)
    check(pg.locator('#view-plan.active').count() == 1 or pg.locator('#lib-search').is_visible(), 'dumbbell: Browse more opens the Exercise library')
    check('dumbbell' in (pg.inner_text('#lib-filters') + pg.inner_text('#lib-result') + pg.inner_text('#lib-count')).lower() or int(pg.evaluate("document.querySelectorAll('#lib-list .lib-item').length")) < 385, 'dumbbell: library is filtered, not the full 385')
    ctx.close()

    print(f'\nPASS {len(ok)}  FAIL {len(errs)}')
    if errs:
        print('FAILED: ' + '; '.join(errs)); raise SystemExit(1)
