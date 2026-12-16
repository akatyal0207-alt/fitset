"""Live check of FitSet v3.5.3 on https://fitset.deed.page/: rest-day Home at 360px with the Home Quick log mic.
Uses a fresh isolated browser context (test history seeded only there); no user data touched."""
import sys, json
sys.path.insert(0, '/workspace/gym-app/tests')
from llhelp import *
from playwright.sync_api import sync_playwright
from datetime import datetime
SAT = utc_ms(datetime(2026, 11, 21, 18, 0))
SH = '/workspace/gym-app/screens/v353/'
path = '/tmp/v353-live-rest.json'
make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(gender='m', accent='gold', look_asked=True, install_dismissed=True))
bad = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = new_ctx(b, size=(360, 780), now=SAT)
    seed_history(ctx, path)
    pg = ctx.new_page(); errs = []
    pg.on('response', lambda r: bad.append((r.status, r.url)) if r.status >= 400 else None)
    pg.on('requestfailed', lambda r: bad.append(('failed', r.url)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('https://fitset.deed.page/', wait_until='networkidle'); ready(pg)
    try:
        if pg.locator('#account-gate:not(.hidden)').count():
            pg.evaluate("""() => { try { localStorage.setItem('liftlog.auth.asked', '1'); } catch (e) {}
              const g = document.getElementById('account-gate'); if (g) { g.classList.add('hidden'); g.innerHTML = ''; }
              document.documentElement.classList.remove('ll-acc-open'); }""")
    except Exception: pass
    hide_all(pg); pg.wait_for_timeout(800)
    print('version', pg.evaluate('window.__liftlog && window.__liftlog.version'))
    print('rest hero', pg.locator('#hero.rest').count())
    print('mic visible', pg.locator('#ql-home-mic').is_visible())
    g = pg.evaluate("""() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return {top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height)}; };
      return { hero: r('#hero'), ql: r('#quick-anyway'), mic: r('#ql-home-mic'), tiles: r('#start-paths') }; }""")
    print('geom', json.dumps(g))
    print('hscroll', pg.evaluate("document.scrollingElement.scrollWidth > innerWidth + 1"))
    hide_toast(pg); pg.wait_for_timeout(300)
    pg.screenshot(path=SH + 'live-home-mic-360.png')
    print('shot', SH + 'live-home-mic-360.png')
    print('bad responses', bad[:10])
    print('console errors', errs[:5])
    b.close()
