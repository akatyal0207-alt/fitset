"""Lift Log v3.2.0: optional Google/Guest/email sign-in, admin dashboard + privacy page,
Firebase config present, offline boot, service worker does not intercept auth, 3.1.0 data
survives, Add to Home Screen + logo from v3.1.1 kept. Serve app/ on :8931 first."""
import os, re, urllib.request
from datetime import datetime
from pathlib import Path
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.2.1')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = SHOTS + 'v320/'; os.makedirs(SH, exist_ok=True)
APP = Path('/workspace/gym-app/app')
SMALL = (360, 780)

def hist(name, **st):
    path = f'/tmp/v320-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=st)
    return path

def tab(pg, t):
    pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(260)

def shot(pg, name, full=False):
    try: hide_toast(pg)
    except Exception: pass
    pg.wait_for_timeout(200); pg.screenshot(path=SH + name, full_page=full)

def app_bytes():
    total = 0
    for root, dirs, files in os.walk(APP):
        dirs[:] = [d for d in dirs if d not in ('.git',)]
        for f in files:
            total += os.path.getsize(os.path.join(root, f))
    return total

def get(path):
    return urllib.request.urlopen(BASE + path).read()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ===== 1. Version, size, Firebase config, SW precache + auth bypass =====
    index = (APP / 'index.html').read_text()
    appjs = (APP / 'app.js').read_text()
    sw = (APP / 'sw.js').read_text()
    cfg = (APP / 'firebase-config.js').read_text()
    check(f"const VERSION = '{EXP}'" in appjs, f'app.js version is {EXP}')
    check(f"const VERSION = 'liftlog-v{EXP}'" in sw, f'service worker cache is liftlog-v{EXP}')
    check(f"var V = '{EXP}'" in index and f'FitSet v{EXP}' in index, f'index.html boot guard and Settings version are {EXP}')
    for needle in ['lift-log-891cf', 'AIzaSyC1Q5bhDTGUrwKl_pHMoK41Vpf7_jh0K7w', 'akatyal0207@gmail.com', '400793290564', '1:400793290564:web:1c9987d37d54c5a8643911']:
        check(needle in cfg and 'PASTE_HERE' not in cfg, f'firebase-config.js contains real value ({needle[:24]})')
    for f in ['signin.css', 'auth-core.js', 'firebase-loader.js', 'auth.js', 'usage.js', 'signin-ui.js', 'firebase-config.js', 'privacy.html']:
        check(f"'{f}'" in sw, f'service worker precaches {f}')
    # admin must not be precached
    shell = sw.split('const IMAGES')[0]
    check("'admin.html'" not in shell and "'admin.js'" not in shell, 'admin files are not precached')
    check('gstatic' in sw and 'firebaseapp' in sw and 'googleapis' in sw, 'SW bypasses Firebase / Google hosts')
    check('admin.(html|js|css)' in sw or r'admin\.(html|js|css)' in sw, 'SW does not intercept admin.html')
    size = app_bytes()
    check(size < 22 * 1048576, f'app size {size/1048576:.2f} MiB is under 22 MiB')
    print(f'app size: {size/1048576:.2f} MiB')

    # ===== 2. privacy.html + admin.html (static + browser) =====
    priv = get('privacy.html').decode()
    for needle in ['Workouts stay on your phone', 'Guest', 'Google Firebase', 'do not sell']:
        check(needle in priv, f'privacy.html mentions {needle!r}')
    check('css/signin.css' not in priv and 'signin.css' in priv, 'privacy.html loads signin.css from the app root')
    adm = get('admin.html').decode()
    check('Private dashboard' in adm and 'Continue with Google' in adm, 'admin.html has the private login screen')
    check('src="firebase-config.js"' in adm and 'src="js/' not in adm, 'admin.html loads scripts from the app root')
    check('src="admin.js"' in adm and 'admin.css' in adm, 'admin.html includes admin.js and admin.css')
    admin_js = (APP / 'admin.js').read_text()
    for needle in ['Total users', 'Returning', 'New today', 'Time spent', 'createdAt', 'visitCount', 'lastSeenAt', 'daily records', 'Turn on alerts', 'new-badge']:
        blob = adm + admin_js
        check(needle in blob, f'admin dashboard includes {needle!r}')

    ctx = new_ctx(b, size=COVER)
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE + 'privacy.html', wait_until='networkidle')
    check('Workouts stay on your phone' in pg.inner_text('body'), 'privacy page renders in the browser')
    check(pg.locator('a[href="./"]').count() >= 1, 'privacy page links back to FitSet')
    shot(pg, '01-privacy.png')
    check(not ca, f'privacy.html has no console errors: {ca[:3]}')
    ctx.close()

    ctx = new_ctx(b, size=COVER)
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE + 'admin.html', wait_until='networkidle')
    check(pg.locator('#login:not(.hidden)').count() == 1, 'admin shows the login screen when signed out')
    check(pg.locator('#btn-login').is_visible() and 'Continue with Google' in pg.inner_text('#login'), 'admin Continue with Google is visible')
    # Config is real, so the “not set up” note should be hidden / empty
    note = pg.inner_text('#cfg-note') if pg.locator('#cfg-note').count() else ''
    check('isn’t configured' not in note and 'isn\'t configured' not in note, f'admin sees a real Firebase config (note={note!r})')
    shot(pg, '02-admin-login.png')
    check(not ca, f'admin.html has no console errors: {ca[:3]}')
    ctx.close()

    # ===== 3. App boot, storage keys, Settings Account card, v3.1.1 install UI kept =====
    ctx, pg, ca = open_page(b, COVER, WED, hist('home', gender='f', accent='rose', look_asked=True, install_dismissed=True))
    check(pg.evaluate('window.__liftlog.version') == EXP, f'running app version is {EXP}')
    keys = pg.evaluate('Object.keys(localStorage)')
    check('liftlog.v1' in keys, f'existing storage key liftlog.v1 is still used: {keys}')
    # workouts from the seeded 3.1.0-shaped history survived
    nsets = pg.evaluate("(JSON.parse(localStorage.getItem('liftlog.v1')||'{}').sets||[]).length")
    check(nsets > 10, f'seeded workout sets survived boot ({nsets})')
    st = pg.evaluate("JSON.parse(localStorage.getItem('liftlog.v1')).settings")
    check(st.get('gender') == 'f' and st.get('accent') == 'rose' and st.get('install_dismissed') is True,
          f'settings from the previous version survived: {st}')
    check(pg.evaluate("(() => { const i = document.querySelector('.brand-ic.logo img'); return i && i.complete && i.naturalWidth > 0; })()"),
          'v3.1.1 logo still shows in the app bar')
    hero = pg.inner_text('#hero')
    check("Start today’s workout" in hero or "Start today's workout" in hero, "Start today’s workout is still the Home CTA")
    # install card is hidden because install_dismissed, but Settings row remains
    tab(pg, 'settings')
    check(pg.locator('#install-row').is_visible() and 'Add to Home Screen' in pg.inner_text('#install-row'),
          'v3.1.1 Add to Home Screen Settings row is still present')
    check(pg.locator('.set-group', has_text='Account').count() >= 1, 'Settings has an Account group')
    card = pg.locator('#account-card')
    check(card.count() == 1, 'Settings has #account-card')
    ct = card.inner_text()
    check('Continue with Google' in ct and 'Try without an account' in ct, f'Account card offers Google and Guest: {ct[:200]!r}')
    check('Email' in ct and 'Privacy' in ct, f'Account card offers email sign-in and a privacy link: {ct[:240]!r}')
    check(pg.locator('#account-card a[href="privacy.html"]').count() == 1, 'Account card links to privacy.html')
    overflow = pg.evaluate('document.scrollingElement.scrollWidth <= innerWidth + 1')
    check(overflow, 'Settings with Account card has no horizontal overflow on cover')
    shot(pg, '03-settings-account.png')
    check(not ca, f'no console errors on boot/settings: {ca[:3]}')
    ctx.close()

    # narrow screen overflow
    ctx, pg, ca = open_page(b, SMALL, WED, hist('360', gender='m', accent='navy', look_asked=True, install_dismissed=True))
    tab(pg, 'settings')
    overflow = pg.evaluate('document.scrollingElement.scrollWidth <= innerWidth + 1')
    check(overflow, 'Settings has no horizontal overflow at 360px')
    check(not ca, f'no console errors at 360px: {ca[:3]}')
    ctx.close()

    # ===== 4. Optional sign-in / guest gate (forced on in this test only) =====
    ctx = new_ctx(b, size=COVER, now=WED, scripts=['window.LIFTLOG_FORCE_AUTH_UI = true; window.LIFTLOG_SKIP_FIREBASE = true;'])
    seed_history(ctx, hist('gate', gender='m', accent='navy', look_asked=True, install_dismissed=True))
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); hide_all(pg)
    pg.wait_for_timeout(400)
    gate = pg.locator('#account-gate:not(.hidden)')
    check(gate.count() == 1, 'account gate appears for an onboarded user when auth UI is forced')
    gt = gate.inner_text() if gate.count() else ''
    check('Continue with Google' in gt and 'Try without an account' in gt, f'gate offers Google and Guest: {gt[:240]!r}')
    shot(pg, '04-account-gate.png')
    pg.click('#ll-btn-guest'); pg.wait_for_timeout(500)
    # Firebase is skipped on purpose — guest should fail softly, not crash the app
    still = pg.evaluate("window.__liftlog && window.__liftlog.version")
    check(still == EXP, 'app still runs after tapping Try without an account without a live Firebase SDK')
    nsets2 = pg.evaluate("(JSON.parse(localStorage.getItem('liftlog.v1')||'{}').sets||[]).length")
    check(nsets2 > 10, f'workouts were not cleared by the guest attempt ({nsets2})')
    check(not any('pageerror' in x for x in ca), f'guest tap produced no pageerror: {ca[:4]}')
    ctx.close()

    # ===== 5. Offline boot (no Firebase / no remote), no console errors, data intact =====
    ctx, pg, ca = open_page(b, COVER, WED, hist('off', gender='f', accent='rose', look_asked=True, install_dismissed=True))
    sets_before = pg.evaluate("(JSON.parse(localStorage.getItem('liftlog.v1')||'{}').sets||[]).length")
    # Block every remote host; keep the local test server. Also pretend the browser is offline.
    pg.evaluate("Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); window.dispatchEvent(new Event('offline'));")
    def drop_remote(route):
        url = route.request.url
        if url.startswith(BASE.rstrip('/')) or url.startswith('http://127.0.0.1:8931'):
            return route.continue_()
        return route.abort()
    pg.route('**/*', drop_remote)
    ca.clear()
    pg.reload(wait_until='domcontentloaded')
    ready(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, 'app boots while remote network is blocked')
    check(pg.locator('#hero').is_visible(), 'Home is visible offline')
    hero = pg.inner_text('#hero')
    check("Start today’s workout" in hero or "Start today's workout" in hero, 'Home CTA still works offline')
    sets_after = pg.evaluate("(JSON.parse(localStorage.getItem('liftlog.v1')||'{}').sets||[]).length")
    check(sets_after == sets_before and sets_after > 10, f'workouts survived an offline reload ({sets_after})')
    # Filter aborted remote loads: Playwright reports them as failed requests, not always console errors.
    serious = [x for x in ca if 'pageerror' in x or (x.startswith('error:') and 'Failed to load' not in x and 'ERR_' not in x and 'net::' not in x)]
    check(not serious, f'offline boot has no app errors: {serious[:4]} / all={ca[:6]}')
    shot(pg, '05-offline-home.png')
    ctx.close()

    # ===== 6. Fresh onboard still works (gate suppressed in normal Playwright) =====
    ctx, pg, ca = open_page(b, COVER, WED, None, fresh_onboard=True)
    check(pg.evaluate("window.__liftlog.db.settings.onboarded === true"), 'fresh onboarding still completes')
    check(pg.locator('#account-gate.hidden').count() == 1 or not pg.locator('#account-gate:not(.hidden)').count(),
          'account gate does not block Playwright onboarding by default')
    check("Start today’s workout" in pg.inner_text('#hero') or "Start today's workout" in pg.inner_text('#hero'),
          'Home is reachable after a fresh setup')
    check(not ca, f'no console errors after fresh onboard: {ca[:3]}')
    ctx.close()
    b.close()

finish('e2e_v320')
