"""v3.4.0 live check on https://fitset.deed.page/: version, SW cache, Home tiles,
rest-day Ease stiffness, Pain relief / Frozen shoulder, Plan Mobility placement,
library search, no console errors. Screenshots go to screens/v340/20-live-*.png.
Test-browser storage only; does not touch a real user's phone."""
import os, sys, json
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('LL_BASE', 'https://fitset.deed.page/')
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.4.0')
LIVE = os.environ['LL_BASE']
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SAT = utc_ms(datetime(2026, 11, 21, 18, 0))
SH = '/workspace/gym-app/screens/v340/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)

def new_hist(name):
    path = f'/tmp/live340-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(gender='m', accent='gold', look_asked=True, install_dismissed=True, onboarded=True))
    db = json.load(open(path))
    db['sessions'] = []; db['sets'] = []; db['exercises'] = []; db['routines'] = []; db['bodyweight'] = []
    json.dump(db, open(path, 'w'))
    return path

def used_hist(name):
    path = f'/tmp/live340-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(gender='m', accent='gold', look_asked=True, install_dismissed=True))
    return path

def tab(pg, t):
    pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(300)

def shot(pg, n, full=False):
    hide_toast(pg); pg.wait_for_timeout(400); pg.screenshot(path=SH + n, full_page=full)

def fits(pg):
    return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1")

def tall(pg, sel, n=48):
    bb = pg.locator(sel).first.bounding_box()
    return bool(bb) and bb['height'] >= n - 0.5

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # 1. fresh load: version + SW cache
    ctx = new_ctx(b, SMALL)
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(LIVE + '?fresh=' + str(os.getpid()), wait_until='networkidle'); ready(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'fresh: live serves {EXP}')
    check(pg.locator('#onboard').is_visible(), 'fresh: welcome / setup shows for a first visit')
    if pg.evaluate("!!navigator.serviceWorker"):
        pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller || false", timeout=30000)
    pg.reload(wait_until='networkidle'); ready(pg)
    keys = pg.evaluate("caches.keys()")
    check(f'liftlog-v{EXP}' in keys, f'fresh: service worker cache liftlog-v{EXP} installed ({keys})')
    check(not ca, f'fresh: no console errors ({ca[:3]})')
    ctx.close()

    # 2. first-time training day
    ctx, pg, ca = open_page(b, SMALL, WED, new_hist('train'))
    check(pg.evaluate('window.__liftlog.version') == EXP, f'train: live {EXP}')
    check(pg.locator('#start-workout').is_visible() and 'Start' in pg.inner_text('#start-workout'), 'train: Start today’s workout is the primary action')
    labs = ' '.join(pg.locator('#start-paths .start-path').evaluate_all("els => els.map(e => e.innerText)")).lower()
    check(all(x in labs for x in ('bodyweight', 'dumbbell', 'stretching', 'pain relief')), f'train: four Home tiles present ({labs!r})')
    check(pg.locator('#unit-quick').is_visible() and pg.locator('#theme-btn').is_visible(), 'train: kg/lb and theme still on Home')
    check(fits(pg), 'train: no sideways scroll')
    hint = pg.inner_text('#view-home')
    check('no weights' in hint.lower() or 'bodyweight' in labs, 'train: no-weights / Bodyweight path is visible')
    shot(pg, '20-live-home-train-firsttime-360.png')
    pg.click('[data-start-path="bodyweight"]'); pg.wait_for_selector('#path-start'); pg.wait_for_timeout(250)
    check('Bodyweight' in pg.inner_text('#path-title') and pg.locator('#path-start').is_visible(), 'train: Bodyweight path opens with Start this workout')
    shot(pg, '21-live-bodyweight-path-360.png')
    check(not ca, f'train: no console errors ({ca[:3]})')
    ctx.close()

    # 3. rest day + pain relief + frozen shoulder
    ctx, pg, ca = open_page(b, SMALL, SAT, new_hist('rest'))
    check(pg.locator('#hero.rest').count() == 1, 'rest: rest-day hero')
    check(pg.locator('#home-mobility').is_visible() and 'Ease stiffness' in pg.inner_text('#home-mobility'), 'rest: Ease stiffness is the primary action')
    check(tall(pg, '#home-mobility', 56), 'rest: Ease stiffness ≥56 px')
    shot(pg, '22-live-home-rest-360.png')
    pg.click('[data-start-path="pain"]'); pg.wait_for_selector('#mob-body .mob-tile'); pg.wait_for_timeout(250)
    check('Pain relief' in (pg.inner_text('#mob-title') + pg.inner_text('#view-mobility')), 'pain: screen titled Pain relief')
    chips = pg.locator('#mob-help .chip').all_inner_texts()
    check(any('frozen shoulder' in c.lower() for c in chips), f'pain: Frozen shoulder chip present ({chips})')
    check(pg.locator('#mob-body .mob-tile').count() == 7, 'pain: all 7 routines listed')
    shot(pg, '23-live-pain-relief-360.png')
    pg.locator('#mob-help .chip').filter(has_text='Frozen shoulder').click()
    pg.wait_for_selector('#mob-start'); pg.wait_for_timeout(250)
    check('Frozen shoulder' in pg.inner_text('#mob-title'), 'pain: Frozen shoulder routine opens')
    check(pg.locator('#mob-body .mob-move').count() == 6, 'pain: 6 Frozen shoulder moves')
    shot(pg, '24-live-frozen-shoulder-360.png')
    check(not ca, f'rest/pain: no console errors ({ca[:3]})')
    ctx.close()

    # 4. well-used profile: Plan placement + library search
    ctx, pg, ca = open_page(b, SMALL, WED, used_hist('used'))
    check(pg.evaluate('window.__liftlog.version') == EXP, f'used: live {EXP}')
    check(pg.locator('#start-paths .start-path').count() == 4, 'used: four start tiles still on Home')
    shot(pg, '25-live-home-used-360.png')
    tab(pg, 'plan'); pg.wait_for_timeout(250)
    order = pg.evaluate("() => { const p=document.getElementById('view-plan'); return ['week-plan','mob-entry','programs','lib-search'].map(id => { const e=document.getElementById(id); return e && p.contains(e) ? id : null; }).filter(Boolean); }")
    check(order.index('mob-entry') < order.index('programs') and order.index('mob-entry') > order.index('week-plan'), f'used: Mobility card under the week, above Programs ({order})')
    pg.fill('#lib-search', 'frozen shoulder'); pg.wait_for_timeout(300)
    ids = pg.locator('#lib-list .lib-item').evaluate_all('els => els.map(e => e.dataset.lib)')
    check(len(ids) >= 6 and 'sleeper-stretch' in ids and 'pendulum-swings' in ids, f'used: library search finds Frozen shoulder moves ({ids[:8]})')
    shot(pg, '26-live-plan-search-360.png', full=True)
    check(not ca, f'used: no console errors ({ca[:3]})')
    ctx.close()

    b.close()
finish('live_v340')
