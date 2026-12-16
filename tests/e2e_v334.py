"""FitSet v3.3.4: splash-to-Home handoff has no extra blink (no opacity bounce,
overlay stays up until the first Home render, one fade). 360 px.
Serve app/ on :8931 first."""
import os, json, time
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.3.5')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SMALL = (360, 780)

def new_hist(name):
    path = f'/tmp/v334-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=1, extra_settings=dict(gender='m', look_asked=True, install_dismissed=True, onboarded=True))
    db = json.load(open(path))
    db['sessions'] = []; db['sets'] = []; db['exercises'] = []; db['routines'] = []; db['bodyweight'] = []
    json.dump(db, open(path, 'w'))
    return path

def open_raw(b, size, now, hist, cpu=1, scripts=()):
    extra = {}
    ctx = new_ctx(b, size=size, now=now, scripts=scripts, **extra)
    if hist: seed_history(ctx, hist)
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    if cpu and cpu > 1:
        cdp = ctx.new_cdp_session(pg)
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': cpu})
    pg.goto(BASE, wait_until='domcontentloaded')
    return ctx, pg, ca

OP_JS = """
  window.__llOp = [];
  (function () {
    var t0 = performance.now();
    function tick() {
      var s = document.getElementById('splash');
      var op = s ? parseFloat(getComputedStyle(s).opacity) : -1;
      window.__llOp.push({t: Math.round(performance.now()-t0), op: op, ready: !!window.__llHomeReady});
      if (performance.now()-t0 < 2800) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })();
"""

def bounced(samples):
    min_before = 1
    for s in samples:
        if s['op'] < 0: continue
        if s['op'] < min_before - 0.05:
            min_before = s['op']
        if min_before < 0.4 and s['op'] > min_before + 0.25:
            return True, s
    return False, None

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # --- no opacity bounce, even with CPU throttle (the 3.3.3 glitch) ---
    ctx, pg, ca = open_raw(b, SMALL, WED, new_hist('bounce'), cpu=4, scripts=(OP_JS,))
    pg.wait_for_selector('#splash')
    check(pg.evaluate("document.documentElement.classList.contains('splashing')") or pg.locator('#splash').count()==1,
          'html.splashing or splash present on first paint')
    pg.wait_for_function("window.__llHomeReady === true", timeout=8000)
    # Home should be ready while splash is still covering (opacity near 1)
    covered = pg.evaluate("""() => {
      const s = document.getElementById('splash');
      const op = s ? parseFloat(getComputedStyle(s).opacity) : 0;
      const hero = document.getElementById('hero');
      return {op, hasHero: !!(hero && hero.innerText.trim())};
    }""")
    print('home-ready-under-splash', covered)
    check(covered['hasHero'], 'first Home render happens under the splash')
    check(covered['op'] > 0.85, f'splash still covers Home when it first renders (op={covered["op"]:.2f})')
    pg.wait_for_function("!document.getElementById('splash') || getComputedStyle(document.getElementById('splash')).opacity === '0'", timeout=4000)
    pg.wait_for_timeout(400)
    samples = pg.evaluate('window.__llOp || []')
    did, at = bounced(samples)
    print('samples', len(samples), 'bounce', did, at)
    check(not did, f'no extra blink: splash opacity must not jump back up after fading ({at})')
    ready(pg); hide_all(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, 'app ' + EXP)
    check(pg.locator('#start-workout').is_visible(), 'Home is steady after the handoff')
    check(pg.evaluate("!document.documentElement.classList.contains('splashing')"), 'splashing class is cleared')
    check(not ca, f'no console errors: {ca}')
    ctx.close()

    # --- tap skip still works and does not bounce ---
    ctx, pg, ca = open_raw(b, SMALL, WED, new_hist('skip'), scripts=(OP_JS,))
    pg.wait_for_selector('#splash')
    pg.click('#splash', force=True)
    pg.wait_for_function("!document.getElementById('splash') || getComputedStyle(document.getElementById('splash')).opacity==='0'", timeout=1500)
    pg.wait_for_timeout(400)
    samples = pg.evaluate('window.__llOp || []')
    did, at = bounced(samples)
    check(not did, f'skip fade does not bounce ({at})')
    ready(pg)
    ctx.close()

    # --- skipSplash (SW update reload path) does not play the intro ---
    ctx = new_ctx(b, size=SMALL, now=WED, scripts=("try{sessionStorage.setItem('ll.skipSplash','1')}catch(e){}",))
    seed_history(ctx, new_hist('sw'))
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='domcontentloaded')
    pg.wait_for_timeout(200)
    gone = pg.evaluate("!document.getElementById('splash')")
    check(gone, 'll.skipSplash skips the intro (SW update reload must not replay the splash)')
    ready(pg)
    check(pg.locator('#start-workout').is_visible(), 'Home is reachable after a skip-splash reload')
    ctx.close()

    # --- in-app tab switch still does not replay splash ---
    ctx, pg, ca = open_page(b, SMALL, WED, new_hist('tabs'))
    pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(200)
    pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(200)
    check(pg.locator('#splash').count() == 0, 'tab switches do not replay the splash')
    check(pg.locator('#start-workout').is_visible(), 'Home is intact after a tab switch')
    ctx.close()

    # --- pageshow from bfcache must not revive a splash ---
    ctx, pg, ca = open_page(b, SMALL, WED, new_hist('bf'))
    pg.evaluate("""() => { window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true})); }""")
    pg.wait_for_timeout(200)
    check(pg.locator('#splash').count() == 0, 'pageshow/bfcache does not replay the splash')
    ctx.close()
    b.close()

finish('e2e_v334')
