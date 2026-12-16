"""FitSet v3.3.5: launch intro rebuilt. Proves, frame by frame (360 px, Android UA, 4x CPU, simulated Android splash):
- ONE logo: our first frame continues Android's own splash (same icon, same size, same spot): no gap, no smaller second logo
- NO blink: Home never re-animates after the hand-off; screen luminance never dips after the fade starts
- fun intro: springy spin, glow ring, sparkles, name bounce; ~1.5-2 s; reduced motion = plain fade; CSS failsafe without JS
- no reload on a normal open when a new version is found (it waits); Check for updates still applies it
- coming back to the app does not re-render (re-animate) today's exercise cards
Serve app/ on :8931 first."""
import os, json, subprocess, shutil, time, re, threading, http.server, functools, socketserver
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.3.5')
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.join(HERE, '..', 'app')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SMALL = (360, 780)

def rec(name, *flags):
    out = f'/tmp/v335-{name}.mp4'
    r = subprocess.run(['python3', os.path.join(HERE, 'intro_record.py'), out, BASE, *flags], capture_output=True, text=True, timeout=240)
    if r.returncode: print(r.stdout[-800:], r.stderr[-1500:])
    return json.load(open(out.replace('.mp4', '.json')))

# ---------- 1. installed-app launch (Android standalone), with the native splash simulated ----------
d = rec('standalone')
R = d['rows']; native_w = R[0]['chevW']
print('native logo width', native_w)
check(d['version'] == EXP, f'app is {EXP} ({d["version"]})')
check(not d['errors'], f'no JS errors during the launch: {d["errors"]}')
hand = [r for r in R if -0.3 <= r['t'] <= 0.42]  # native splash, its 300 ms fade, and the hold
gaps = [r for r in hand if r['chevW'] == 0]
check(native_w > 60 and not gaps, f'logo never disappears between Android splash and our intro (gaps at {[r["t"] for r in gaps][:5]})')
off = [r for r in hand if abs(r['chevW'] - native_w) > 0.1 * native_w]
check(not off, f'our first frames show the logo at the SAME size as Android splash (no smaller second logo): {[(r["t"], r["chevW"]) for r in off][:5]}')
first = next(r for r in R if r['logoW'])
check(first['logoW'] == 128, f'our logo is 128 px (= Android splash icon 128dp) on its first painted frame ({first["logoW"]})')
# once the logo is gone it never comes back
gone_at = next((i for i, r in enumerate(R) if r['t'] > 0.5 and r['chevW'] == 0), None)
check(gone_at is not None and all(r['chevW'] == 0 for r in R[gone_at:]), 'the logo shows in one continuous run and never reappears')
# the fun bit actually moves: logo grows past and back to full size (spring) while spinning
sizes = [r['logoW'] for r in R if r['logoW'] and 0.4 <= r['t'] <= 1.2]
settle = [r['logoW'] for r in R if r['logoW'] and 1.25 <= r['t'] <= 1.45]
check(max(sizes) >= 150 and settle and set(settle) == {128}, f'springy spin: logo overshoots while spinning, then settles at full size (peak {max(sizes)} px, settled {set(settle)})')
# fade: starts, ends, total length
fs = next(r for r in R if r['sp'] is not None and 0 <= r['sp'] < 0.98)
fe = next(r for r in R if r['sp'] == -1 and r['t'] > fs['t'])
print('fade', fs['t'], '->', fe['t'])
check(1.4 <= fs['t'] <= 2.0 and fe['t'] - fs['t'] <= 0.5 and fe['t'] <= 2.3, f'intro is ~1.5-2 s with one short fade ({fs["t"]:.2f}s -> {fe["t"]:.2f}s)')
after = [r for r in R if r['t'] >= fs['t']]
check(all(r['home'] == 1 for r in after if r['home'] is not None), 'Home stays fully opaque through and after the hand-off (no re-animation = no blink)')
dips = [(a['t'], a['lum'], b2['lum']) for a, b2 in zip(after, after[1:]) if b2['lum'] < a['lum'] - 1.0]
check(not dips, f'screen brightness only rises during the fade and never dips after it (no dark blink): {dips[:4]}')
final = R[-1]['lum']
check(abs(max(r['lum'] for r in after) - final) < 1.5, f'no flash brighter than the settled Home (max {max(r["lum"] for r in after):.1f}, final {final:.1f})')
bgs = {s['bg'] for s in d['samples'] if s['sp'] != -1}
check(bgs <= {'rgb(9, 9, 11)'}, f'page background is the manifest colour #09090b behind the intro: {bgs}')

# ---------- 2. browser tab (no native splash): spins in small -> full with blur clearing ----------
d2 = rec('browser', '--browser')
R2 = d2['rows']
w2 = [r['logoW'] for r in R2 if r['logoW']]
check(w2 and w2[0] < 90 and 120 <= w2[-1] <= 136, f'in a browser tab the logo scales up small -> full ({w2[0] if w2 else 0} -> {w2[-1] if w2 else 0} px)')
fs2 = next(r for r in R2 if r['sp'] is not None and 0 <= r['sp'] < 0.98)
after2 = [r for r in R2 if r['t'] >= fs2['t']]
check(all(r['home'] == 1 for r in after2 if r['home'] is not None), 'browser tab: Home never re-animates after the hand-off')
check(not [1 for a, b2 in zip(after2, after2[1:]) if b2['lum'] < a['lum'] - 1.0], 'browser tab: no brightness dip after the fade starts')

# ---------- 3. reduced motion: plain fade, no spin / sparkles ----------
d3 = rec('reduced', '--reduce')
R3 = d3['rows']
w3 = {r['logoW'] for r in R3 if r['logoW']}
check(w3 == {128}, f'reduced motion: logo does not move or scale ({w3})')
fe3 = next((r for r in R3 if r['sp'] == -1 and r['t'] > 0.1), None)
check(fe3 is not None and fe3['t'] <= 1.2, f'reduced motion: short simple fade ({fe3 and fe3["t"]}s)')

def server(root, port):
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', port), functools.partial(Q, directory=root)); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start(); return srv

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ---------- 4. DOM checks: inline real icon, failsafe, no html.splashing animation overrides ----------
    hp = '/tmp/v335-dom.json'
    make_history(hp, end=datetime(2026, 11, 17), weeks=1, extra_settings=dict(gender='m', look_asked=True, install_dismissed=True, onboarded=True))
    ctx = new_ctx(b, size=SMALL, now=WED); seed_history(ctx, hp); pg = ctx.new_page(); ca = []; watch(pg, ca)
    reqs = []; pg.on('request', lambda r: reqs.append(r.url))
    pg.goto(BASE, wait_until='domcontentloaded')
    info = pg.evaluate("""() => { const i = document.querySelector('#splash .sp-logo img'); const css = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules] } catch (e) { return [] } });
      return { data: !!i && i.src.startsWith('data:image/'), n: i ? i.naturalWidth : 0, sparks: document.querySelectorAll('#splash .sp-spark').length, ring: !!document.querySelector('#splash .sp-ring'),
        word: (document.querySelector('#splash .sp-word') || {}).textContent, kf: css.filter(r => r.type === 7).map(r => r.name),
        override: css.some(r => r.selectorText && /html\\.splashing .*(\\.view|\\.ex-card)/.test(r.selectorText)) } }""")
    print(info)
    check(info['data'] and info['n'] >= 256, 'intro logo is the real app icon, inlined (painted on the first frame, no network)')
    check(info['sparks'] >= 5 and info['ring'] and info['word'] == 'FitSet', 'intro has sparkles, a glow ring and the FitSet name')
    check(all(k in info['kf'] for k in ('spIn', 'spPop', 'spSpark', 'spWord', 'spFailsafe')), 'spin-in, pop, sparkle, word-bounce and failsafe animations exist')
    check(not info['override'], 'no html.splashing animation override left (removing it restarted Home\'s entrance = the v3.3.4 blink)')
    ready(pg)
    # resume: coming back to the app must not rebuild today's cards
    pg.evaluate("() => { const c = document.querySelector('#plan-ex-list .ex-card'); if (c) c.__mark = 1; }")
    pg.evaluate("() => { Object.defineProperty(document, 'hidden', {value: false, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); }")
    pg.wait_for_timeout(200)
    kept = pg.evaluate("() => { const c = document.querySelector('#plan-ex-list .ex-card'); return c ? c.__mark === 1 : null; }")
    check(kept is True, f'coming back to the app keeps today\'s cards as they are (no re-render flash) ({kept})')
    check(pg.locator('#plan-ex-list .ex-card').count() > 0, 'today\'s exercise cards still show')
    check(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), 'no sideways scroll at 360 px')
    check(not ca, f'no console errors: {ca}')
    ctx.close()

    # CSS failsafe: page without the hide script still clears the intro
    ctx = new_ctx(b, size=SMALL, now=WED); seed_history(ctx, hp); pg = ctx.new_page()
    def strip(route):
        r = route.fetch(); body = r.text()
        body2 = re.sub(r'<script>\s*/\* v3\.3\.4/3\.3\.5: one fade.*?</script>', '', body, flags=re.S)
        route.fulfill(response=r, body=body2, headers={**r.headers, 'content-type': 'text/html'})
    pg.route(re.compile(r'.*/(index\.html)?(\?.*)?$'), strip)
    pg.goto(BASE, wait_until='domcontentloaded'); pg.wait_for_timeout(3000)
    vis = pg.evaluate("(() => { const s = document.getElementById('splash'); return s ? getComputedStyle(s).visibility + '/' + getComputedStyle(s).opacity : 'gone'; })()")
    check(vis in ('hidden/0', 'gone'), f'CSS failsafe hides the intro even if its script never runs ({vis})')
    ctx.close()

    # ---------- 5. service worker: a new version found on a normal open waits; no reload ----------
    tmp = '/tmp/v335-swapp'; shutil.rmtree(tmp, ignore_errors=True); shutil.copytree(APP, tmp, ignore=shutil.ignore_patterns('images'))
    os.makedirs(os.path.join(tmp, 'images'), exist_ok=True)
    srv = server(tmp, 0); U = 'http://127.0.0.1:%d/' % srv.server_address[1]
    swp = os.path.join(tmp, 'sw.js'); sw0 = open(swp).read()
    open(swp, 'w').write(re.sub(r"\nconst IMAGES = \[.*?\];", "\nconst IMAGES = [];", sw0, flags=re.S))
    ctx = new_ctx(b, size=SMALL, now=WED); seed_history(ctx, hp); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(U); ready(pg)
    pg.wait_for_function('navigator.serviceWorker.controller', timeout=30000)
    pg.reload(); ready(pg); pg.wait_for_timeout(500)
    ctl0 = pg.evaluate("navigator.serviceWorker.controller.scriptURL")
    sw1 = open(swp).read().replace("liftlog-v" + EXP, "liftlog-v9.9.9")
    open(swp, 'w').write(sw1)
    pg.evaluate("window.__stay = 1")
    pg.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
    pg.wait_for_function("navigator.serviceWorker.getRegistration().then(r => !!r.waiting)", timeout=30000)
    pg.wait_for_timeout(2500)
    st = pg.evaluate("navigator.serviceWorker.getRegistration().then(r => ({waiting: !!r.waiting, stay: window.__stay === 1}))")
    check(st['waiting'], 'new version installs quietly and WAITS (no automatic take-over)')
    check(st['stay'], 'no page reload on a normal open when an update is found (no blink)')
    check(pg.locator('#splash').count() == 0, 'no intro replay from an update')
    # the user-started update still applies right away (reload once, no intro replay)
    pg.evaluate("() => { const b = document.querySelector('[data-tab=settings]') || document.querySelector('.tabs button:last-child'); b && b.click(); }")
    pg.wait_for_timeout(400)
    pg.locator('#update-btn').scroll_into_view_if_needed(); pg.click('#update-btn')
    pg.wait_for_function("window.__stay !== 1", timeout=20000); ready(pg)
    cache = pg.evaluate("caches.keys()")
    check('liftlog-v9.9.9' in cache, f'Check for updates still applies the new version straight away ({cache})')
    check(pg.locator('#splash').count() == 0, 'the update reload does not replay the intro')
    ctx.close(); srv.shutdown()
    b.close()

finish('e2e_v335')
