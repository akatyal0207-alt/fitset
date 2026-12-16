"""v3.1.0 live check on https://lift-log.deed.page/ (test browser only): fresh load works + serves the expected version,
then demo history (seeded into this test browser's own storage) for screenshots → screenshots/v310/live/."""
import os, sys, json
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('LL_BASE', 'https://lift-log.deed.page/')
from llhelp import *
from playwright.sync_api import sync_playwright
EXP = os.environ.get('LL_EXPECT', '3.1.0'); LIVE = os.environ['LL_BASE']
SH = SHOTS + 'v310/live/'; os.makedirs(SH, exist_ok=True)
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
def tab(pg, t): pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(300)
def shot(pg, n): hide_toast(pg); pg.wait_for_timeout(400); pg.screenshot(path=SH + n)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # 1. fresh phone
    ctx = new_ctx(b, COVER); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(LIVE + '?fresh=' + str(os.getpid()), wait_until='networkidle'); ready(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'F1 live serves {EXP}')
    check(pg.locator('#onboard').is_visible(), 'F2 fresh load shows the welcome / setup')
    pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller || false", timeout=30000) if pg.evaluate("!!navigator.serviceWorker") else None
    pg.reload(wait_until='networkidle'); ready(pg)
    keys = pg.evaluate("caches.keys()")
    check(f'liftlog-v{EXP}' in keys, f'F3 service worker cache liftlog-v{EXP} installed ({keys})')
    st = pg.evaluate("fetch('guides.js', {cache: 'no-store'}).then(r => r.status)")
    check(st == 200, f'F4 guides.js served ({st})')
    check(not ca, f'F5 fresh load: no console errors ({ca[:2]})'); ctx.close()
    # 2. screenshots with demo history (this test browser only)
    for g, nm in (('f', 'female'), ('m', 'male')):
        path = f'/tmp/live310-{g}.json'; make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings={'gender': g, 'accent': 'rose' if g == 'f' else 'navy', 'look_asked': True})
        ctx, pg, ca = open_page(b, COVER, WED, path)
        check(pg.evaluate('window.__liftlog.version') == EXP, f'{nm}: live {EXP}')
        if g == 'f':
            shot(pg, '01-home.png')
            pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(500)
            check(pg.locator('#wo-now').is_visible(), 'live: workout Now strip'); shot(pg, '02-workout-now-strip.png')
            if pg.locator('#coach-why').count(): pg.locator('#coach-why').scroll_into_view_if_needed()
            check(pg.locator('#coach-why').count() == 1 and len(pg.inner_text('#coach-why')) > 20, 'live: coach why'); shot(pg, '03-coach-why.png')
            pg.evaluate('history.back()'); pg.wait_for_timeout(400)
            if pg.locator('#lv-discard').is_visible(): pg.click('#lv-discard'); pg.wait_for_timeout(400)
            tab(pg, 'plan'); pg.locator('#lib-search').scroll_into_view_if_needed()
            pg.click('#lib-chips [data-m="chest"]'); pg.select_option('[data-lf="equipment"]', 'dumbbell'); pg.select_option('[data-lf="move"]', 'push'); pg.wait_for_timeout(300)
            pg.mouse.move(200, 400); pg.mouse.wheel(0, 320); pg.wait_for_timeout(500)
            check('of' in pg.inner_text('#lib-count'), f'live: library filters ({pg.inner_text("#lib-count")})'); shot(pg, '04-library-filters.png')
            pg.click('#lf-clear'); pg.wait_for_timeout(200)
        tab(pg, 'plan'); pg.fill('#lib-search', 'bench press'); pg.wait_for_timeout(300)
        pg.click('#lib-list [data-lib="barbell-bench-press"]'); pg.wait_for_selector('#sheet-inner #tg'); pg.wait_for_function("!document.querySelector('#tg-loading')", timeout=10000); pg.wait_for_timeout(800)
        src = pg.get_attribute('#sheet-inner .form-hero img', 'src') or ''
        check(f'exercises-{g}/' in src and pg.locator('#tg-kind.full').count() == 1, f'live: technique guide {nm} ({src})')
        shot(pg, f'0{5 if g == "f" else 6}-technique-guide-{nm}.png')
        pg.evaluate('history.back()'); pg.wait_for_timeout(300)
        if g == 'f':
            tab(pg, 'history'); pg.click('#prog-tabs [data-pt="muscles"]'); pg.wait_for_timeout(400); shot(pg, '07-progress-muscles.png')
        check(not ca, f'{nm}: no console errors ({ca[:2]})'); ctx.close()
    b.close()
finish('live_v310')
