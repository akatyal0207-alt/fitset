"""Live check of FitSet v3.6.0 on https://fitset.deed.page/ at 360px, isolated test context (test history only)."""
import sys, json
sys.path.insert(0, '/workspace/gym-app/tests')
from llhelp import *
from playwright.sync_api import sync_playwright
from datetime import datetime
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = '/workspace/gym-app/screens/v360/'
p0 = '/tmp/v360-live.json'
make_history(p0, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(gender='m', accent='gold', look_asked=True, install_dismissed=True))
bad = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = new_ctx(b, size=(360, 780), now=WED); seed_history(ctx, p0)
    pg = ctx.new_page(); errs = []
    pg.on('response', lambda r: bad.append((r.status, r.url)) if r.status >= 400 else None)
    pg.on('requestfailed', lambda r: bad.append(('failed', r.url)))
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.goto('https://fitset.deed.page/', wait_until='networkidle'); ready(pg)
    pg.evaluate("""() => { try { localStorage.setItem('liftlog.auth.asked', '1'); } catch (e) {}
      const g = document.getElementById('account-gate'); if (g) { g.classList.add('hidden'); g.innerHTML = ''; }
      document.documentElement.classList.remove('ll-acc-open'); }""")
    hide_all(pg); pg.wait_for_timeout(600)
    print('version', pg.evaluate('window.__liftlog && window.__liftlog.version'))
    print('sw caches', pg.evaluate("caches.keys()"))
    print('strip state', pg.get_attribute('#progress-strip', 'data-state'), '| lifts', pg.locator('#progress-strip .ps-lift').count())
    print('strip text', pg.inner_text('#progress-strip').replace('\n', ' | '))
    print('ring', pg.inner_text('#week-strip .ring .rt div').replace('\n', ' '))
    print('hscroll', pg.evaluate("document.scrollingElement.scrollWidth > innerWidth + 1"))
    # start a rest by logging a set in Quick log, then go Home
    pick(pg, 'Barbell Bench Press'); log(pg, 135, 8)
    pg.evaluate("window.__liftlog.goHome()"); pg.wait_for_timeout(600); hide_toast(pg)
    pg.evaluate("(() => { const b = document.getElementById('pr-burst'); if (b) b.classList.add('hidden'); const c = document.getElementById('confetti'); if (c) c.style.visibility = 'hidden'; })()")
    g = pg.evaluate("""() => { const r = s => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.width)]; }; return { bar: r('#rest-bar'), nav: r('.tabs') }; }""")
    print('rest active', pg.evaluate('window.__liftlog.rest().active'), 'bar visible', pg.locator('#rest-bar').is_visible(), 'min btn', pg.locator('#rest-min').is_visible(), 'geom', json.dumps(g))
    pg.evaluate("scrollTo(0, 0)"); pg.wait_for_timeout(200)
    pg.screenshot(path=SH + 'live-home-360.png'); print('shot', SH + 'live-home-360.png')
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(500)
    pg.evaluate("scrollTo(0, document.scrollingElement.scrollHeight)"); pg.wait_for_timeout(300)
    print('settings rest docked', pg.evaluate("""() => { const bar = document.querySelector('#rest-bar').getBoundingClientRect(); const v = document.querySelector('.view.active'); let low = 0; v.querySelectorAll('button, input, .card, .list-item').forEach(e => { const r = e.getBoundingClientRect(); if (r.height && e.offsetParent) low = Math.max(low, r.bottom); }); return { barTop: Math.round(bar.top), lowest: Math.round(low) }; }"""))
    pg.screenshot(path=SH + 'live-settings-rest-360.png')
    print('hscroll settings', pg.evaluate("document.scrollingElement.scrollWidth > innerWidth + 1"))
    print('bad responses', bad[:10])
    print('console errors', errs[:6])
    b.close()
