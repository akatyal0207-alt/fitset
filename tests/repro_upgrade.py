import sys, json, urllib.request
from playwright.sync_api import sync_playwright
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8940
OLD = sys.argv[2] if len(sys.argv) > 2 else '/workspace/gym-app-v0.2.1-backup'
NEW = sys.argv[3] if len(sys.argv) > 3 else '/workspace/gym-app/app'
SHOT = sys.argv[4] if len(sys.argv) > 4 else '/tmp/repro'
BASE = f'http://127.0.0.1:{PORT}/'
UA = 'Mozilla/5.0 (Linux; Android 15; SM-F966U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
def root(d): urllib.request.urlopen(BASE + '__root?d=' + d).read()
def state(pg):
    return pg.evaluate("""() => ({ver: window.__liftlog && window.__liftlog.version, hero: (document.querySelector('#hero')||{}).innerText?.slice(0,80),
      icons: document.querySelectorAll('i[data-icon] svg').length, ctrl: !!navigator.serviceWorker.controller,
      onboard: !!document.querySelector('#onboard:not(.hidden)'), err: !!document.querySelector('#boot-error:not(.hidden)')})""")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
    pg = ctx.new_page(); bag = []
    pg.on('console', lambda m: m.type in ('error', 'warning') and bag.append(f'{m.type}: {m.text}'))
    pg.on('pageerror', lambda e: bag.append(f'pageerror: {e}'))
    root(OLD)
    pg.goto(BASE); pg.wait_for_function('navigator.serviceWorker.controller || new Promise(r=>navigator.serviceWorker.oncontrollerchange=r)', timeout=20000)
    pg.reload(); pg.wait_for_timeout(1500)
    print('OLD', state(pg), pg.evaluate('caches.keys()'))
    # pick a plan like a v0.2 user would
    pg.evaluate("""() => { const d = JSON.parse(localStorage.getItem('liftlog.v1')) || {v:1, exercises:[], sessions:[], sets:[], settings:{}, meta:{}}; d.settings.plan_chosen = true; d.settings.plan_days = 5; localStorage.setItem('liftlog.v1', JSON.stringify(d)); }""")
    root(NEW); bag.clear()
    for i in range(1, 4):
        pg.reload(); pg.wait_for_timeout(2500)
        print(f'NEW load {i}', state(pg), pg.evaluate('caches.keys()'), bag[:6]); bag.clear()
        pg.screenshot(path=f'{SHOT}-{i}.png')
    b.close()
