"""Startup robustness: fresh / v0.1 data / v0.2 data at 412 and 900 wide, boot-error screen + Reset keeps data, Check for updates."""
import sys, json, os
EXPECT = os.environ.get('LL_EXPECT', '1.0.3')  # app version under test
from playwright.sync_api import sync_playwright
import ql_shim  # v2.1.0: Quick log is its own screen now (see tests/ql_shim.py)
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8931/'
SHOT = sys.argv[2] if len(sys.argv) > 2 else '/tmp/rob'
UA = 'Mozilla/5.0 (Linux; Android 15; SM-F966U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
FRI = 'new Date(2026,10,13,16,0,0).getTime()'
sys.path.insert(0, '/workspace/gym-app/tests')
V01 = {"v": 1, "exercises": [{"id": "e1", "name": "Bench Press", "created_at": "2026-11-01T18:00:00.000Z"}], "sessions": [{"id": "s1", "started_at": "2026-11-01T18:00:00.000Z"}],
       "sets": [{"id": "x1", "exercise_id": "e1", "session_id": "s1", "weight": 135, "unit": "lb", "reps": 8, "logged_at": "2026-11-01T18:05:00.000Z"}],
       "settings": {"unit": "lb", "weekly_target": 3, "nudge_days": 3, "nudge_enabled": True}, "meta": {"currentEx": "e1"}}
V02 = json.loads(json.dumps(V01)); V02["settings"].update({"plan_days": 5, "plan_chosen": True, "rest_secs": 90}); V02["planCustom"] = {}; V02["bodyweight"] = []; V02["schema"] = 2
fails = []
def check(c, m): print(('PASS ' if c else 'FAIL ') + m); c or fails.append(m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w, h in [(412, 915), (904, 1000)]:
        for name, data in [('fresh', None), ('v01', V01), ('v02', V02)]:
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)
            ctx.add_init_script(f'window.__liftlogNow = {FRI};')
            if data: ctx.add_init_script(f"if(!localStorage.getItem('liftlog.v1'))localStorage.setItem('liftlog.v1', JSON.stringify({json.dumps(data)}))")
            pg = ctx.new_page(); bag = []
            pg.on('console', lambda m: m.type == 'error' and bag.append(m.text[:150])); pg.on('pageerror', lambda e: bag.append(str(e)[:150]))
            pg.goto(BASE); pg.wait_for_timeout(1500)
            s = pg.evaluate("""() => ({ver: window.__liftlog && window.__liftlog.version, ob: !!document.querySelector('#onboard:not(.hidden)'),
              hero: (document.querySelector('#hero').innerText||'').replace(/\\s+/g,' ').slice(0,60), imgs: document.querySelectorAll('#today-plan img').length,
              err: !!document.getElementById('boot-error'), sets: (JSON.parse(localStorage.getItem('liftlog.v1')||'{}').sets||[]).length})""")
            if s['ob']:  # finish onboarding quickly
                for sel in ['[data-goal="muscle"]', None, '[data-days="5"]', None, '[data-level="intermediate"]', None, '[data-unit="lb"]', None]:
                    pg.click('#onboard ' + sel if sel else '#ob-next')
                pg.wait_for_selector('#onboard', state='hidden'); pg.wait_for_timeout(500)
                s.update(pg.evaluate("() => ({hero2: (document.querySelector('#hero').innerText||'').replace(/\\s+/g,' ').slice(0,60), imgs: document.querySelectorAll('#today-plan img').length})"))
            print(w, name, s)
            check(s['ver'] == EXPECT and not s['err'], f'{w} {name}: v{EXPECT} boots')
            check('Arms' in (s.get('hero2') or s['hero']) and s['imgs'] >= 5, f'{w} {name}: Friday Arms with pictures')
            check(s['sets'] == (1 if data else 0), f'{w} {name}: data kept')
            check(name != 'v02' or not s['ob'], f'{w} {name}: v0.2 user skips onboarding')
            check(not bag, f'{w} {name}: no console errors {bag}')
            if w == 412 and name == 'v02':
                pg.screenshot(path=f'{SHOT}-home.png')
                # Check for updates
                pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(300)
                pg.locator('#update-btn').scroll_into_view_if_needed(); pg.click('#update-btn'); pg.wait_for_timeout(2500)
                st = pg.inner_text('#upd-status'); print('update status:', st)
                check('up to date' in st, 'Check for updates says up to date')
                pg.screenshot(path=f'{SHOT}-settings.png')
            ctx.close()
    # forced startup crash -> friendly error -> Reset keeps data (SW blocked so the route can intercept plan.js)
    ctx = b.new_context(viewport={'width': 412, 'height': 915}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA, service_workers='block')
    ctx.add_init_script(f"if(!localStorage.getItem('liftlog.v1'))localStorage.setItem('liftlog.v1', JSON.stringify({json.dumps(V02)}))")
    pg = ctx.new_page()
    crash = {'on': True}
    pg.route('**/plan.js*', lambda r: r.fulfill(body='throw new Error("simulated crash")', content_type='text/javascript') if crash['on'] else r.continue_())
    pg.goto(BASE); pg.wait_for_timeout(2500)
    auto = pg.evaluate("() => sessionStorage.getItem('ll.autoreset')")
    check(auto == '1' and pg.locator('#boot-error').is_visible(), 'startup crash: one silent auto-fix, then friendly error screen')
    pg.screenshot(path=f'{SHOT}-booterror.png')
    crash['on'] = False
    pg.click('#boot-reset'); pg.wait_for_timeout(3000)
    s2 = pg.evaluate("() => ({ver: window.__liftlog && window.__liftlog.version, sets: (JSON.parse(localStorage.getItem('liftlog.v1')||'{}').sets||[]).length, err: !!document.getElementById('boot-error')})")
    check(s2['ver'] == EXPECT and s2['sets'] == 1 and not s2['err'], f'Reset & reload recovers and keeps workouts {s2}')
    ctx.close()
    b.close()
print('RESULT', 'FAIL' if fails else 'PASS', fails); sys.exit(1 if fails else 0)
