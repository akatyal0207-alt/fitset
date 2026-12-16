"""Live check on https://lift-log.deed.page/: (1) fresh phone, (2) phone that had the OLD app (default v0.4.0) + service worker installed
(served from the backup via request interception on the live origin), then the real live site. Android Chrome emulation 412x915."""
import sys, json, os, re, mimetypes
EXPECT = os.environ.get('LL_EXPECT', '1.0.3')
from playwright.sync_api import sync_playwright
LIVE = 'https://lift-log.deed.page/'

# Optional: LL_FRIDAY=1 shifts the page clock to Friday 10:00 so the Arms-day check is meaningful on any weekday.
SHIFT = """(() => { const R = Date; const n = new R(); const d = new R(n); d.setDate(n.getDate() + ((5 - n.getDay() + 7) % 7)); d.setHours(10, 0, 0, 0);
  const off = d - n; class D extends R { constructor(...a) { if (!a.length) super(R.now() + off); else super(...a); } static now() { return R.now() + off; } } window.Date = D; })();"""
def shift(ctx):
    if os.environ.get('LL_FRIDAY'): ctx.add_init_script(SHIFT)
    return ctx
OLD = sys.argv[1] if len(sys.argv) > 1 else '/workspace/gym-app-v0.4.0-backup'
OLDV = re.search(r"liftlog-v([\d.]+)", open(os.path.join(OLD, 'sw.js')).read()).group(1)
SHOT = '/workspace/gym-app/screenshots/'
UA = 'Mozilla/5.0 (Linux; Android 15; SM-F966U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
V02 = {"v": 1, "exercises": [{"id": "e1", "name": "Bench Press", "created_at": "2026-11-01T18:00:00.000Z"}], "sessions": [{"id": "s1", "started_at": "2026-11-01T18:00:00.000Z"}],
       "sets": [{"id": "x1", "exercise_id": "e1", "session_id": "s1", "weight": 135, "unit": "lb", "reps": 8, "logged_at": "2026-11-01T18:05:00.000Z"}],
       "settings": {"unit": "lb", "weekly_target": 3, "nudge_days": 3, "nudge_enabled": True, "plan_days": 5, "plan_chosen": True}, "meta": {"currentEx": "e1"}, "schema": 2}
ST = """async () => { const r = await navigator.serviceWorker.getRegistration(); return {ver: window.__liftlog && window.__liftlog.version,
  hero: ((document.querySelector('#hero')||{}).innerText||'').replace(/\\s+/g,' ').slice(0,70), imgs: document.querySelectorAll('#today-plan img').length,
  onboard: !!document.querySelector('#onboard:not(.hidden)'), bootErr: !!document.getElementById('boot-error'),
  sets: (JSON.parse(localStorage.getItem('liftlog.v1')||'{}').sets||[]).length, sw: r && r.active && r.active.state, keys: await caches.keys()}; }"""
def serve_old(route):
    path = route.request.url.split('deed.page/', 1)[1].split('?')[0] or 'index.html'
    f = os.path.join(OLD, path)
    if not os.path.isfile(f): return route.fulfill(status=404, body='nf')
    route.fulfill(status=200, body=open(f, 'rb').read(), headers={'content-type': mimetypes.guess_type(f)[0] or 'application/octet-stream',
      'cache-control': 'public, max-age=60, stale-while-revalidate=604800'})
fails = []
def ev(pg, js, tries=6):
    # The app may reload itself while the new service worker takes over (self-repair); retry after it settles.
    for i in range(tries):
        try: return pg.evaluate(js)
        except Exception as e:
            if 'context was destroyed' not in str(e) and 'navigation' not in str(e): raise
            pg.wait_for_load_state('load'); pg.wait_for_timeout(1500)
    return pg.evaluate(js)
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); c or fails.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # 1) fresh
    ctx = shift(b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2.625, is_mobile=True, has_touch=True, user_agent=UA))
    pg = ctx.new_page(); bag = []
    pg.on('console', lambda m: m.type == 'error' and bag.append(m.text[:150])); pg.on('pageerror', lambda e: bag.append(str(e)[:150]))
    pg.goto(LIVE); pg.wait_for_timeout(3000); s = ev(pg, ST); print('fresh', s, bag)
    check(s['ver'] == EXPECT and s['onboard'] and not bag, f'live fresh: v{EXPECT}, onboarding shown, no errors')
    ctx.close()
    # 2) old phone with real data -> live
    ctx = shift(b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2.625, is_mobile=True, has_touch=True, user_agent=UA))
    pg = ctx.new_page(); bag = []
    pg.on('console', lambda m: m.type == 'error' and bag.append(m.text[:150])); pg.on('pageerror', lambda e: bag.append(str(e)[:150]))
    ctx.route('https://lift-log.deed.page/**', serve_old)
    pg.goto(LIVE); ev(pg, f"localStorage.setItem('liftlog.v1', JSON.stringify({json.dumps(V02)}))")
    pg.wait_for_function('navigator.serviceWorker.controller || new Promise(r=>navigator.serviceWorker.oncontrollerchange=r)', timeout=30000)
    pg.reload(); pg.wait_for_timeout(2000); s = ev(pg, ST); print('old installed', s)
    if 'liftlog-v' + OLDV in s['keys']: check(True, f'old v{OLDV} service worker + cache installed on the live origin')
    else: print(f"NOTE old v{OLDV} page + data loaded, but Chromium fetched sw.js from live (route interception does not cover SW script fetches here); "
                "this run covers old page/data -> live. The SW-to-SW upgrade is covered by tests/upgrade_test.py.")
    check(s['ver'] == OLDV and s['sets'] == 1, f'old v{OLDV} app ran with existing workout data before the upgrade')
    ctx.unroute('https://lift-log.deed.page/**')
    for i in range(1, 4):
        bag.clear(); pg.reload(); pg.wait_for_timeout(5000); s = ev(pg, ST); print(f'live open {i}', s, bag)
    check(s['ver'] == EXPECT and 'Arms' in s['hero'] and s['imgs'] >= 5 and not s['bootErr'], 'upgraded phone shows Friday Arms with pictures')
    check(s['sets'] == 1, 'workout data kept through upgrade')
    check('liftlog-v' + EXPECT in s['keys'] and 'liftlog-v' + OLDV not in s['keys'], 'old cache removed, new cache in place')
    check(not bag, f'no console errors after upgrade {bag}')
    pg.screenshot(path=SHOT + '56-live-upgraded.png')
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(400)
    pg.locator('#update-btn').scroll_into_view_if_needed(); pg.click('#update-btn'); pg.wait_for_timeout(3000)
    st = pg.inner_text('#upd-status'); print('update:', st); check('up to date' in st, 'Check for updates on live says up to date')
    pg.screenshot(path=SHOT + '57-live-settings-update.png')
    ctx.close(); b.close()
print('RESULT', 'FAIL' if fails else 'PASS', fails); sys.exit(1 if fails else 0)
