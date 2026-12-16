"""v3.5.0 live check on https://fitset.deed.page/: version, SW cache liftlog-v3.5.0, FitSet AI surfaces degrade cleanly
(AI not configured until the console steps: pain card 'Coming soon' with no button, diet bar hidden, no Ask row),
existing Home/Quick log/search unchanged, no console errors, no AI network calls. 360px screenshots → screens/v350/live-*.
Test-browser storage only; does not touch a real user's phone."""
import os, sys
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('LL_BASE', 'https://fitset.deed.page/')
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.5.0')
LIVE = os.environ['LL_BASE']
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = '/workspace/gym-app/screens/v350/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)
def hist(name):
    path = f'/tmp/live350-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(gender='m', accent='gold', look_asked=True, install_dismissed=True))
    return path
def fits(pg): return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1")
def shot(pg, n): hide_toast(pg); pg.wait_for_timeout(300); pg.screenshot(path=SH + (os.environ.get('LL_SHOT_PREFIX', '') + n))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # 1. fresh load: version + SW cache
    ctx = new_ctx(b, SMALL)
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(LIVE + '?fresh=' + str(os.getpid()), wait_until='networkidle'); ready(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'fresh: live serves {EXP}')
    if pg.evaluate("!!navigator.serviceWorker"):
        pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller || false", timeout=30000)
    pg.reload(wait_until='networkidle'); ready(pg)
    keys = pg.evaluate("caches.keys()")
    check(f'liftlog-v{EXP}' in keys, f'fresh: service worker cache liftlog-v{EXP} installed ({keys})')
    check(pg.evaluate("caches.open('liftlog-v%s').then(c => c.match('ai.js?v=%s').then(r => !!r || c.keys().then(k => k.some(q => q.url.includes('ai.js')))))" % (EXP, EXP)), 'fresh: ai.js is in the offline cache')
    check(not ca, f'fresh: no console errors ({ca[:3]})')
    ctx.close()

    # 2. AI surfaces degrade cleanly; existing features unchanged
    ctx, pg, ca = open_page(b, SMALL, WED, hist('off'))
    reqs = []; pg.on('request', lambda r: reqs.append(r.url) if ('firebasevertexai' in r.url or 'firebase-ai' in r.url or 'recaptcha' in r.url) else None)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'off: live {EXP}')
    check(pg.evaluate('!!window.FitSetAI && !window.FitSetAI.configured()'), 'off: FitSet AI loaded, not configured yet (waiting on console steps)')
    check(pg.locator('#diet-launch').inner_html().strip() == '', 'off: Home diet bar hidden')
    check(pg.locator('#start-paths .start-path').count() == 4 and pg.locator('#quick-anyway').is_visible(), 'off: four tiles + Quick log unchanged')
    check(pg.locator('#home-search').is_visible(), 'off: Home search icon visible')
    check(fits(pg), 'off: Home no sideways scroll at 360')
    shot(pg, 'live-01-home-360.png')
    pg.click('#home-search'); pg.wait_for_timeout(500)
    check(pg.evaluate("document.activeElement && document.activeElement.id") == 'lib-search', 'off: search icon opens the library search')
    pg.fill('#lib-search', 'something for my knees I can do at home'); pg.wait_for_timeout(300)
    check(pg.locator('#lib-ai').inner_html().strip() == '', 'off: no Ask FitSet AI row')
    pg.fill('#lib-search', 'frozen shoulder'); pg.wait_for_timeout(300)
    check('Pendulum' in pg.inner_text('#lib-list'), 'off: normal search works (frozen shoulder → Pendulum)')
    check(fits(pg), 'off: search no sideways scroll at 360')
    shot(pg, 'live-02-search-360.png')
    pg.evaluate("window.__liftlog.openMobility('pain')"); pg.wait_for_selector('#ai-pain'); pg.wait_for_timeout(300)
    t = pg.inner_text('#ai-pain')
    check('Coming soon' in t and pg.locator('#aip-go').count() == 0, f'off: pain card says Coming soon, no dead button ({t!r})')
    check(pg.locator('#mob-body .mob-tile').count() == 7, 'off: all 7 pain routines still listed')
    check(fits(pg), 'off: pain screen no sideways scroll at 360')
    shot(pg, 'live-03-pain-coming-soon-360.png')
    pg.evaluate("window.__liftlog.openQuickLog && window.__liftlog.openQuickLog()"); pg.wait_for_timeout(400)
    check(pg.locator('#log-btn').count() == 1, 'off: Quick log opens')
    ks = pg.evaluate("Object.keys(localStorage).filter(k => k.startsWith('fitset.'))")
    check(not ks, f'off: no AI keys written while AI is off ({ks})')
    check(not reqs, f'off: no Gemini / App Check network calls ({reqs[:2]})')
    check(not ca, f'off: no console errors ({ca[:3]})')
    ctx.close()

    # 3. Large text header at 360
    ctx, pg, ca = open_page(b, SMALL, WED, hist('lg'))
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(260); pg.click('#text-seg [data-v="large"]'); pg.wait_for_timeout(150); pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(260)
    check(fits(pg), 'large text: Home header fits at 360')
    shot(pg, 'live-04-home-large-text-360.png')
    check(not ca, f'large text: no console errors ({ca[:3]})')
    ctx.close()
    b.close()

print(f'\nPASS {len(ok)}  FAIL {len(errs)}')
if errs:
    print('FAILED: ' + '; '.join(errs)); raise SystemExit(1)
