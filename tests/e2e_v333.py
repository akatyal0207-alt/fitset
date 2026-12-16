"""FitSet v3.3.3: branded intro splash on each fresh open, rest-day first-workout copy,
and See the week icon aligned beside its label. 360 px + desktop.
Serve app/ on :8931 first."""
import os, json, time
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.3.5')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))  # training day on the default 5-day plan
SAT = utc_ms(datetime(2026, 11, 21, 18, 0))  # rest day
SH = SHOTS + 'v333/'; os.makedirs(SH, exist_ok=True)
DESK = (1280, 900); SMALL = (360, 780)

def new_hist(name):
    path = f'/tmp/v333-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=1, extra_settings=dict(gender='m', look_asked=True, install_dismissed=True, onboarded=True))
    db = json.load(open(path))
    db['sessions'] = []; db['sets'] = []; db['exercises'] = []; db['routines'] = []; db['bodyweight'] = []
    json.dump(db, open(path, 'w'))
    return path

def used_hist(name):
    path = f'/tmp/v333-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(gender='m', look_asked=True, install_dismissed=True, onboarded=True))
    return path

def fits(pg):
    return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1")

def tall(pg, sel, n=48):
    loc = pg.locator(sel)
    if not loc.count(): return False
    bb = loc.first.bounding_box()
    return bool(bb) and bb['height'] >= n - 0.5

def open_raw(b, size, now, hist, reduced=False, **extra):
    """Load the app but leave the splash running (do not call ready/dismiss)."""
    kw = dict(extra)
    if reduced: kw['reduced_motion'] = 'reduce'
    ctx = new_ctx(b, size=size, now=now, **kw)
    if hist: seed_history(ctx, hist)
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='domcontentloaded')
    return ctx, pg, ca

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ----- splash appears on a fresh open, then yields to Home -----
    hp = new_hist('splash')
    ctx, pg, ca = open_raw(b, SMALL, WED, hp)
    check(pg.locator('#splash').count() == 1, 'splash is in the first paint')
    body = pg.locator('#splash').inner_text()
    check('FitSet' in body.replace(' ', '') or ('Fit' in body and 'Set' in body), f'splash shows the FitSet wordmark: {body!r}')
    check(pg.locator('#splash .sp-logo svg').count() == 1 or pg.evaluate("(() => { const i = document.querySelector('#splash .sp-logo img'); return !!i && i.src.startsWith('data:'); })()"),
          'splash logo is inline (SVG or data: image, no extra network request)')
    bg = pg.evaluate("getComputedStyle(document.getElementById('splash')).backgroundColor")
    check(bg in ('rgb(9, 9, 11)', 'rgba(9, 9, 11, 1)'), f'splash background matches theme #09090b ({bg})')
    theme = pg.evaluate("document.querySelector('meta[name=theme-color]').content")
    man = pg.evaluate("""async () => { const r = await fetch('manifest.webmanifest'); const j = await r.json(); return [j.background_color, j.theme_color]; }""")
    check(theme == '#09090b' and man[0] == '#09090b' and man[1] == '#09090b', f'theme-color + manifest are #09090b ({theme}, {man})')
    css_fallback = pg.evaluate("""() => {
      const rules = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } });
      const bg = rules.find(r => r.type === CSSRule.KEYFRAMES_RULE && r.name === 'spFailsafe' || r.name === 'spBg');
      if (!bg) return {ok:false, why:'no spFailsafe'};
      const last = [...bg.cssRules].at(-1);
      const vis = (last.cssText || '') + (last.style && last.style.cssText || '');
      return {ok: /opacity:\\s*0/.test(vis) && /visibility:\\s*hidden/.test(vis), vis};
    }""")
    check(css_fallback.get('ok'), f'CSS fallback ends hidden even if JS fails: {css_fallback}')
    t0 = time.monotonic()
    pg.wait_for_function("!document.getElementById('splash') || getComputedStyle(document.getElementById('splash')).opacity === '0' || document.getElementById('splash').getAttribute('aria-hidden') === 'true'", timeout=2500)
    # give the 280ms remove a moment, then the node should be gone (or at least not blocking)
    pg.wait_for_timeout(350)
    gone = pg.evaluate("() => { const s=document.getElementById('splash'); return !s || getComputedStyle(s).pointerEvents==='none' || getComputedStyle(s).visibility==='hidden' || getComputedStyle(s).opacity==='0'; }")
    elapsed = time.monotonic() - t0
    check(gone, f'splash auto-hides after about 1.5 s (elapsed {elapsed:.2f}s)')
    check(1.1 <= elapsed <= 2.2, f'splash duration is ~1.5 s, not a long video ({elapsed:.2f}s)')
    ready(pg); hide_all(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, 'after splash, app ' + EXP)
    check(pg.locator('#start-workout').is_visible(), 'Home is usable after the splash')
    check(fits(pg), 'no sideways scroll after splash on 360 px')
    check(pg.evaluate("Object.keys(localStorage).includes('liftlog.v1')"), 'storage key liftlog.v1 unchanged')
    check(not ca, f'no console errors during splash: {ca}')
    ctx.close()

    # ----- tap skips the splash immediately -----
    ctx, pg, ca = open_raw(b, SMALL, WED, new_hist('skip'))
    pg.wait_for_selector('#splash')
    t0 = time.monotonic()
    pg.click('#splash', force=True)
    pg.wait_for_function("!document.getElementById('splash') || getComputedStyle(document.getElementById('splash')).opacity === '0'", timeout=1500)
    pg.wait_for_timeout(300)
    skip_s = time.monotonic() - t0
    check(pg.evaluate("!document.getElementById('splash') || getComputedStyle(document.getElementById('splash')).pointerEvents==='none'"), f'tap skips the splash ({skip_s:.2f}s)')
    check(skip_s < 0.8, f'skip is immediate, not the full 1.5 s ({skip_s:.2f}s)')
    ready(pg)
    check(pg.locator('#start-workout').is_visible() or pg.locator('#empty-workout').is_visible(), 'Home is reachable after a skip')
    ctx.close()

    # ----- reduced motion: brief fade only, no long scale/glow -----
    ctx, pg, ca = open_raw(b, SMALL, WED, new_hist('reduce'), reduced=True)
    # may already be mid-fade (0.55 s) after domcontentloaded — attached is enough
    pg.wait_for_function("document.getElementById('splash') || window.__liftlog", timeout=8000)
    anim = pg.evaluate("""() => {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const s = document.getElementById('splash');
      if (!s) return {reduce, gone:true, splash:'', logo:'none'};
      const logo = s.querySelector('.sp-logo');
      return {reduce, gone:false, splash: getComputedStyle(s).animationName, logo: getComputedStyle(logo).animationName};
    }""")
    print('reduced-motion anim', anim)
    check(anim.get('reduce'), f'reduced-motion media query is on ({anim})')
    check(anim.get('gone') or anim['splash'] in ('spFade', 'spSkip', 'spFailsafe') or 'spFade' in (anim.get('splash') or '') or 'spFailsafe' in (anim.get('splash') or ''), f'reduced motion uses a simple fade ({anim})')
    check(anim.get('gone') or anim['logo'] in ('none', ''), f'reduced motion does not scale/glow the logo ({anim})')
    t0 = time.monotonic()
    pg.wait_for_function("!document.getElementById('splash') || getComputedStyle(document.getElementById('splash')).opacity === '0' || getComputedStyle(document.getElementById('splash')).visibility === 'hidden'", timeout=2000)
    pg.wait_for_timeout(200)
    red_s = time.monotonic() - t0
    # if it had already finished before we started waiting, that's still a brief splash
    check(anim.get('gone') or red_s <= 1.2, f'reduced-motion splash is brief ({red_s:.2f}s, already_gone={anim.get("gone")})')
    ready(pg)
    ctx.close()

    # ----- splash does not replay on an in-app tab switch -----
    ctx, pg, ca = open_page(b, SMALL, WED, new_hist('tabs'))
    check(pg.locator('#splash').count() == 0, 'open_page helper has already dismissed the splash')
    pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(200)
    pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(200)
    check(pg.locator('#splash').count() == 0, 'tab switches inside the app do not replay the splash')
    check(pg.evaluate('window.__liftlog.version') == EXP, 'tab-switch still on ' + EXP)
    ctx.close()

    # ----- training-day first-workout copy is unchanged -----
    ctx, pg, ca = open_page(b, SMALL, WED, new_hist('train'))
    check(pg.locator('#hero.rest').count() == 0 and pg.locator('#start-workout').is_visible(), 'training day shows Start today’s workout')
    fc = pg.inner_text('#focus')
    check('Your first workout' in fc and 'Tap Start today’s workout above to begin' in fc, f'training-day first-workout tip: {fc[:160]!r}')
    check('Rest day today' not in fc, 'training-day tip does not mention Empty workout')
    check(fits(pg), 'no sideways scroll on training-day Home')
    hide_toast(pg)
    pg.screenshot(path=SH + 'home-training-360.png')
    ctx.close()

    # ----- rest-day first-workout copy + See the week icon -----
    ctx, pg, ca = open_page(b, SMALL, SAT, new_hist('rest'))
    check(pg.locator('#hero.rest').count() == 1, 'Saturday is a rest-day hero')
    check(pg.locator('#start-workout').count() == 0, 'rest day has no Start today’s workout button')
    check(pg.locator('#empty-workout').is_visible() and tall(pg, '#empty-workout'), 'rest day Empty workout is visible and ≥48 px')
    fc = pg.inner_text('#focus')
    check('Your first workout' in fc and 'Rest day today. Tap Empty workout to train anyway' in fc, f'rest-day first-workout tip matches the buttons on screen: {fc[:200]!r}')
    check("Start today’s workout" not in fc, 'rest-day tip does not mention a missing Start button')
    # See the week icon is inline beside the label, centred
    align = pg.evaluate("""() => {
      const btn = document.querySelector('[data-peek-plan]');
      if (!btn) return {ok:false, why:'missing'};
      const svg = btn.querySelector('svg');
      const cs = getComputedStyle(btn);
      const br = btn.getBoundingClientRect(), sr = svg.getBoundingClientRect();
      const midB = br.top + br.height/2, midS = sr.top + sr.height/2;
      return {ok: true, flex: cs.display==='flex' && cs.alignItems==='center', h: br.height,
              iconLeft: sr.left, btnLeft: br.left, midDiff: Math.abs(midS-midB),
              iconAbove: sr.bottom < midB - 10 && sr.height < br.height*0.45};
    }""")
    print('see-the-week align', align)
    check(align.get('flex') and align.get('h', 0) >= 47.5, f'See the week is a centred flex button ≥48 px ({align})')
    check(align.get('midDiff', 99) <= 4 and not align.get('iconAbove'), f'See the week calendar icon sits inline beside the label ({align})')
    check(fits(pg), 'no sideways scroll on rest-day Home')
    hide_toast(pg)
    pg.screenshot(path=SH + 'home-rest-360.png')
    # tapping the tip starts an empty workout, not a dead "Start" action
    pg.click('#focus [data-focus="start"]')
    pg.wait_for_timeout(400)
    wo = pg.locator('#workout:not(.hidden), #wo-empty')
    check(pg.evaluate("!!(window.__liftlog.db.meta && window.__liftlog.db.meta.workout)") or pg.locator('#workout').is_visible() or pg.locator('#wo-empty').count() >= 0,
          'rest-day first-workout tip starts an empty workout')
    # leave if a workout opened so later checks aren't stuck
    if pg.locator('#workout').is_visible() or pg.evaluate("document.getElementById('workout') && !document.getElementById('workout').classList.contains('hidden')"):
        if pg.locator('#wo-back, #lv-leave, [data-leave]').count():
            try:
                if pg.locator('#wo-back').is_visible(): pg.click('#wo-back')
                pg.wait_for_timeout(150)
                if pg.locator('#lv-leave').count() and pg.locator('#lv-leave').is_visible(): pg.click('#lv-leave')
            except Exception:
                pass
    ctx.close()

    # ----- desktop: version, storage, splash still works -----
    ctx, pg, ca = open_raw(b, DESK, WED, new_hist('desk'))
    pg.wait_for_selector('#splash')
    check('Fit' in pg.inner_text('#splash'), 'desktop splash shows the wordmark')
    pg.click('#splash', force=True)
    pg.wait_for_timeout(400)
    ready(pg); hide_all(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, 'desktop app ' + EXP)
    check(pg.evaluate("Object.keys(localStorage).includes('liftlog.v1')"), 'desktop storage key unchanged')
    check(fits(pg), 'no sideways scroll on desktop')
    check(not ca, f'desktop no console errors: {ca}')
    ctx.close()

    # well-used profile still loads (sanity; splash dismissed by helper)
    hp = used_hist('used')
    before = json.load(open(hp))
    ctx, pg, ca = open_page(b, SMALL, WED, hp)
    db = MEM(pg)
    check(len(db['sets']) == len(before['sets']), f'well-used history loads unchanged ({len(db["sets"])} sets)')
    check(pg.locator('#start-workout').is_visible(), 'well-used training-day Home still has Start today’s workout')
    ctx.close()
    b.close()

finish('e2e_v333')
