"""Upgrade path test: install each stage's code in order on one origin (same browser profile, SW kept), then open the final
stage several times. Usage: upgrade_test.py PORT SHOT_PREFIX DIR1 DIR2 ... [--data v01|v02] [--now ms]"""
import sys, json, os, urllib.request
EXPECT = os.environ.get('LL_EXPECT', '1.0.3')
from playwright.sync_api import sync_playwright
args = sys.argv[1:]; data = None; now = None
if '--data' in args: i = args.index('--data'); data = args[i+1]; del args[i:i+2]
if '--now' in args: i = args.index('--now'); now = args[i+1]; del args[i:i+2]
WAIT = 0
if '--wait' in args: i = args.index('--wait'); WAIT = int(args[i+1]); del args[i:i+2]
PORT, SHOT, stages = int(args[0]), args[1], args[2:]
BASE = f'http://127.0.0.1:{PORT}/'
UA = 'Mozilla/5.0 (Linux; Android 15; SM-F966U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
V01 = {"v": 1, "exercises": [{"id": "e1", "name": "Bench Press", "created_at": "2026-11-01T18:00:00.000Z"}], "sessions": [{"id": "s1", "started_at": "2026-11-01T18:00:00.000Z"}],
       "sets": [{"id": "x1", "exercise_id": "e1", "session_id": "s1", "weight": 135, "unit": "lb", "reps": 8, "logged_at": "2026-11-01T18:05:00.000Z"}],
       "settings": {"unit": "lb", "weekly_target": 3, "nudge_days": 3, "nudge_enabled": True}, "meta": {"currentEx": "e1"}}
V02 = json.loads(json.dumps(V01)); V02["settings"].update({"plan_days": 5, "plan_chosen": True, "rest_secs": 90}); V02["planCustom"] = {}; V02["bodyweight"] = []; V02["schema"] = 2
def root(d): urllib.request.urlopen(BASE + '__root?d=' + d).read()
ST = """() => ({ver: window.__liftlog && window.__liftlog.version, hero: ((document.querySelector('#hero')||{}).innerText||'').replace(/\\s+/g,' ').slice(0,70),
  imgs: document.querySelectorAll('#today-plan img, #hero img').length, icons: document.querySelectorAll('i[data-icon] svg').length,
  onboard: !!document.querySelector('#onboard:not(.hidden)'), bootErr: !!document.getElementById('boot-error'), sets: (JSON.parse(localStorage.getItem('liftlog.v1')||'{}').sets||[]).length})"""
fails = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
    if now: ctx.add_init_script(f'window.__liftlogNow = {now};')
    pg = ctx.new_page(); bag = []
    pg.on('console', lambda m: m.type == 'error' and bag.append(f'console: {m.text[:160]}'))
    pg.on('pageerror', lambda e: bag.append(f'pageerror: {str(e)[:160]}'))
    for n, d in enumerate(stages):
        if n and WAIT: pg.wait_for_timeout(WAIT)  # let max-age=60 expire so only stale-while-revalidate can serve old files
        root(d); last = n == len(stages) - 1
        if n == 0:
            pg.goto(BASE)
            if data: pg.evaluate(f"localStorage.setItem('liftlog.v1', JSON.stringify({json.dumps(V01 if data == 'v01' else V02)}))")
            if len(stages) > 1:
                pg.wait_for_function('navigator.serviceWorker.controller || new Promise(r=>navigator.serviceWorker.oncontrollerchange=r)', timeout=30000)
        for i in range(1, (4 if last else 3)):
            bag.clear()
            pg.reload(); pg.wait_for_timeout(3500)
            s = pg.evaluate(ST); keys = pg.evaluate('caches.keys()')
            s['sw'] = pg.evaluate("navigator.serviceWorker.getRegistrations().then(rs=>rs.map(r=>[r.active&&r.active.state, !!r.waiting, !!r.installing].join('/')).join(',')) ")
            s['swver'] = pg.evaluate("fetch('sw.js',{cache:'no-store'}).then(r=>r.text()).then(t=>(t.match(/liftlog-v[\\d.]+/)||[])[0])")
            print(f'stage {n} ({d.split("/")[-1] or d}) open {i}:', s, keys, bag[:4])
            if last:
                pg.screenshot(path=f'{SHOT}-{i}.png')
                good = s['ver'] == EXPECT and not s['bootErr'] and (s['onboard'] or s['imgs'] > 0)
                if i >= 2 and not good: fails += 1
                if i >= 2 and data and s['sets'] != 1: fails += 1; print('DATA LOST')
    b.close()
print('RESULT', 'FAIL' if fails else 'PASS'); sys.exit(1 if fails else 0)
