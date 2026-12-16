"""Lift Log end-to-end tests + screenshots (Playwright + Chrome). Serve app/ on :8931 first."""
import json, sys
from playwright.sync_api import sync_playwright
import ql_shim  # v2.1.0: Quick log is its own screen now (see tests/ql_shim.py)
BASE = 'http://127.0.0.1:8931/'
SHOTS = '/workspace/gym-app/screenshots/'
FAKE_SR = """
window.__fakeSpeech = '';
class FakeSR { constructor(){ this.onresult=null; this.onend=null; this.onerror=null; }
  start(){ setTimeout(()=>{ const t=window.__fakeSpeech; const ev={results:[[{transcript:t}]]}; ev.results[0].isFinal=true; this.onresult&&this.onresult(ev); setTimeout(()=>this.onend&&this.onend(),30); },60); }
  stop(){} abort(){} }
window.webkitSpeechRecognition = FakeSR; window.SpeechRecognition = FakeSR;
"""
# the real deed.page badge, injected so we can check it never covers a button
BADGE = """window.addEventListener('DOMContentLoaded',()=>{document.documentElement.classList.add('has-badge');
 const mk=(t,b,attr)=>{const a=document.createElement('a');a.setAttribute(attr,'');a.textContent=t;a.style.cssText='all:initial;position:fixed;right:10px;bottom:'+b+'px;z-index:2147483647;box-sizing:border-box;display:inline-block;padding:4px 8px;border-radius:6px;background:rgba(22,20,15,.78);color:#f6f3ec;font:500 11px/1.3 ui-sans-serif,system-ui,sans-serif';document.body.appendChild(a);};
 mk('Published with deed.page',10,'data-deed-badge'); mk('Report',38,'data-deed-report');});"""
OVERLAP_JS = """() => {
  const badges=[...document.querySelectorAll('[data-deed-badge],[data-deed-report]')].map(b=>b.getBoundingClientRect());
  const vis=el=>{const r=el.getBoundingClientRect(); if(!r.width||!r.height) return null; const cs=getComputedStyle(el); if(cs.visibility==='hidden'||cs.display==='none') return null;
    if(r.bottom<0||r.top>innerHeight) return null; return r;};
  const hits=[];
  for(const el of document.querySelectorAll('button, a:not([data-deed-badge]):not([data-deed-report]), input')){
    if(el.closest('.hidden')) continue;
    // only check fixed bars (nav, workout bar, rest bar); scrolling content can pass under the badge
    if(!el.closest('.navwrap,.wo-bar,.rest-bar,.ob-foot,.vw-ctrl')) continue;
    const r=vis(el); if(!r) continue;
    for(const b of badges){ if(r.left<b.right&&r.right>b.left&&r.top<b.bottom&&r.bottom>b.top) hits.push((el.id||el.className||el.tagName)+':'+(el.innerText||'').trim().slice(0,20)); }
  }
  return hits; }"""
errs = []; ok = []
def check(cond, msg):
    (ok if cond else errs).append(msg); print(('PASS ' if cond else 'FAIL ') + msg)

def onboard(pg, days=5, unit='lb', shot=None):
    pg.wait_for_selector('#onboard:not(.hidden)')
    pg.click('#onboard [data-goal="muscle"]'); pg.click('#ob-next')
    pg.click(f'#onboard [data-days="{days}"]')
    if shot: pg.wait_for_timeout(450); pg.screenshot(path=shot)
    pg.click('#ob-next')
    pg.click('#onboard [data-level="intermediate"]'); pg.click('#ob-next')
    pg.click(f'#onboard [data-unit="{unit}"]'); pg.click('#ob-next')
    pg.wait_for_selector('#onboard', state='hidden')
    pg.wait_for_function('history.state && history.state.d === 0')  # onboarding steps are popped off history
    pg.evaluate("document.getElementById('toast').classList.add('hidden')")

def new_ctx(b, w=390, h=844, now=None, badge=False, dpr=2):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, is_mobile=True, has_touch=True, accept_downloads=True)
    ctx.add_init_script(FAKE_SR)
    if now: ctx.add_init_script(f"window.__liftlogNow = {now};")
    if badge: ctx.add_init_script(BADGE)
    return ctx

def watch(pg, bag):
    pg.on('console', lambda m: m.type in ('error', 'warning') and bag.append(f'{m.type}: {m.text}'))
    pg.on('pageerror', lambda e: bag.append(f'pageerror: {e}'))

MONDAY = "new Date(2026, 10, 9, 18, 0, 0).getTime()"   # Mon Nov 9 2026, 6pm

def leave_wo(pg):  # v1.0.4: back during a workout now asks first (in-app); choose "Leave · keep it running"
    pg.wait_for_timeout(250)
    if pg.locator('#lv-leave').is_visible(): pg.click('#lv-leave'); pg.wait_for_timeout(300)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ================= 1. core logging flows (quick log) =================
    ctx = new_ctx(b); pg = ctx.new_page(); console = []; watch(pg, console)
    pg.goto(BASE, wait_until='networkidle')
    check(pg.locator('#onboard').is_visible(), 'first open shows onboarding')
    check(pg.locator('#ob-back').count() == 0, 'onboarding step 1 has no back button (nothing to go back to)')
    pg.click('#ob-next')
    check(pg.locator('#ob-back').is_visible(), 'onboarding step 2 has a back button')
    pg.go_back(); pg.wait_for_timeout(200)
    check(pg.locator('#onboard [data-goal]').count() == 4 and pg.url.rstrip('/') == BASE.rstrip('/'), 'phone back on onboarding goes to the previous step, stays in the app')
    pg.click('#ob-next'); pg.click('#ob-back'); pg.wait_for_timeout(200)
    check(pg.locator('#onboard [data-goal]').count() == 4, 'onboarding back button returns to the goal step')
    onboard(pg, 5, 'lb')
    d = pg.evaluate('JSON.parse(localStorage.getItem("liftlog.v1")).settings')
    check(d['onboarded'] and d['plan_days'] == 5 and d['goal'] == 'muscle' and d['level'] == 'intermediate' and d['unit'] == 'lb' and d['weekly_target'] == 3, 'onboarding saves goal, days, level, units (weekly goal stays 3, v2.0.0): ' + json.dumps({k: d[k] for k in ['goal', 'plan_days', 'level', 'unit', 'weekly_target', 'rest_secs']}))
    check(pg.locator('#view-home').is_visible(), 'opens on Home after onboarding')
    check(pg.locator('#hero #start-workout').is_visible() or pg.locator('#hero.rest').count() == 1, 'hero card with Start workout (or rest day) is shown')
    pg.evaluate('window.__liftlog.openQuickLog()'); pg.wait_for_timeout(100)  # v2.1.0: the mic lives on the Quick log screen
    check(pg.locator('#mic-btn').is_visible(), 'mic visible when SpeechRecognition exists')
    db = lambda: pg.evaluate('JSON.parse(localStorage.getItem("liftlog.v1"))')
    pg.fill('#new-ex', 'Bench Press'); pg.keyboard.press('Enter')
    check(pg.locator('#cur-ex').inner_text() == 'Bench Press', 'add new exercise inline')
    pg.fill('#weight', '185'); pg.fill('#reps', '8'); pg.click('#log-btn')
    pg.click('#same-btn')
    d = db(); check(len(d['sets']) == 2 and d['sets'][1]['weight'] == 185 and d['sets'][1]['reps'] == 8, 'log set + same again -> 2 sets of 185x8')
    check(len(d['sessions']) == 1, 'auto-session created once')
    check(pg.locator('#rest-bar').is_visible(), 'rest timer bar appears after logging a set')
    pg.click('#rest-skip')
    pg.fill('#new-ex', 'bench')
    check('Already in your list' in pg.locator('#ex-suggest').inner_text(), 'fuzzy match suggests existing "Bench Press" for "bench"')
    pg.keyboard.press('Enter')
    check(len(db()['exercises']) == 1, 'Enter on "bench" picks existing, no duplicate')
    pg.click('#logger .step[data-f="weight"][data-d="1"]')
    check(pg.input_value('#weight') == '190', 'weight stepper +5 lb')
    pg.click('#log-btn'); check(len(db()['sets']) == 3, 'third set logged')
    pg.click('#undo-btn')
    d = db(); check(len(d['sets']) == 2 and all(s['weight'] == 185 for s in d['sets']), 'undo removes last set')
    if pg.locator('#rest-bar').is_visible(): pg.click('#rest-skip')
    pg.locator('#today .set').first.click()  # v1.0: tap opens the quick-action tray; Edit opens the sheet
    check(pg.locator('#today .set-tray').count() == 1, 'tap set -> quick-action tray')
    pg.click('#today .set-tray [data-qa="edit"]')
    check(pg.locator('#sheet').is_visible() and pg.locator('#sheet-back').is_visible(), 'edit-set sheet opens with a back button')
    pg.fill('#er', '10'); pg.click('#ok')
    check(db()['sets'][0]['reps'] == 10, 'tap set -> edit reps saved')
    # voice
    pg.evaluate("window.__fakeSpeech='squat 225 5 reps 3 sets'")
    pg.locator('#mic-btn').dispatch_event('pointerdown'); pg.locator('#mic-btn').dispatch_event('pointerup')
    pg.wait_for_selector('#voice-card:not(.hidden)')
    card = pg.locator('#voice-card').inner_text()
    check('Squat' in card and '225' in card and '3 sets' in card, 'voice card shows parsed result: ' + card.replace('\n', ' | '))
    pg.wait_for_timeout(1800)
    check(len(db()['sets']) == 2, 'v0.4: voice does NOT save before Confirm (no auto-commit)')
    pg.click('#v-ok')
    d = db(); check(len([s for s in d['sets'] if s['reps'] == 5 and s['weight'] == 225]) == 3, 'voice saved 3 squat sets after Confirm')
    pg.evaluate("window.__fakeSpeech='bench 195 for 6'")
    pg.locator('#mic-btn').dispatch_event('pointerdown'); pg.locator('#mic-btn').dispatch_event('pointerup')
    pg.wait_for_selector('#voice-card:not(.hidden)'); pg.click('#v-ok')
    d = db(); check(len(d['exercises']) == 2 and any(s['weight'] == 195 for s in d['sets']), 'voice "bench" maps to existing Bench Press (no dup)')
    pg.reload(wait_until='networkidle')
    check(pg.locator('#today .set').count() == 6, 'sets persist across reload (6)')
    check('Today: 6 sets' in pg.inner_text('#last-session'), 'today summary line')
    check(pg.locator('#onboard').is_hidden(), 'onboarding does not show again after reload')
    pg.click('#finish-btn'); pg.wait_for_selector('#sheet:not(.hidden) #ok'); pg.click('#sheet #ok'); pg.wait_for_timeout(300)  # v1.0.1: History lists finished workouts

    # ================= 2. back + home navigation =================
    pg.click('.tabs button[data-tab="history"]')
    check(pg.locator('#view-history').is_visible() and pg.locator('#view-history [data-back]').is_visible() and pg.locator('#view-history [data-home]').is_visible(), 'History has back + home buttons in the top bar')
    check(pg.locator('#hist-lifts .list-item').count() == 2, 'history lists 2 lifts')
    pg.locator('#hist-lifts .list-item').first.click()
    pg.wait_for_selector('#view-lift.active')
    check(pg.locator('#chart svg').count() == 1, 'lift chart renders')
    check(pg.locator('#view-lift [data-back]').is_visible() and pg.locator('#view-lift [data-home]').is_visible(), 'lift detail has back + home')
    pg.click('#view-lift [data-back]'); pg.wait_for_selector('#view-history.active')
    check(True, 'lift detail back button returns to History')
    pg.locator('#hist-lifts .list-item').first.click(); pg.wait_for_selector('#view-lift.active')
    pg.go_back(); pg.wait_for_selector('#view-history.active')
    check(True, 'phone back on lift detail returns to History')
    pg.click('#hist-seg button[data-v="sessions"]')
    pg.locator('#hist-sessions .list-item').first.click(); pg.wait_for_selector('#view-session.active')
    check(pg.locator('#session-body .set').count() == 6, 'session drill-down shows 6 sets')
    pg.locator('#session-body .set').first.click(); pg.click('#session-body .set-tray [data-qa="edit"]'); pg.wait_for_selector('#sheet:not(.hidden)')
    pg.click('#sheet [data-home]'); pg.wait_for_timeout(400)
    check(pg.locator('#view-home').is_visible() and pg.locator('#sheet').is_hidden(), 'Home button inside a sheet on a sub-screen closes it and goes Home')
    check(pg.evaluate('history.state && history.state.d') == 0, 'after Home, history depth is back to 0 (no stale back entries)')
    pg.go_back(); pg.wait_for_timeout(300)
    # going back from home depth 0 leaves to about:blank in a fresh tab; reopen and continue
    pg.goto(BASE, wait_until='networkidle')
    pg.click('.tabs button[data-tab="settings"]')
    pg.click('.tabs button[data-tab="plan"]')
    pg.go_back(); pg.wait_for_timeout(300)
    check(pg.locator('#view-home').is_visible(), 'phone back from a tab (Plan) goes Home, not out of the app')
    pg.click('.tabs button[data-tab="settings"]')
    pg.click('#view-settings [data-home]'); pg.wait_for_timeout(300)
    check(pg.locator('#view-home').is_visible() and pg.locator('.tabs button[data-tab="home"]').get_attribute('class') == 'on', 'Home button in a top bar returns Home; Home tab highlighted')
    pg.click('.tabs button[data-tab="settings"]')
    pg.click('#manage-ex'); pg.wait_for_selector('#sheet:not(.hidden)')
    check(pg.locator('#ex-manage .ex-edit').count() == 2, 'settings sub-page (My exercises) opens')
    pg.go_back(); pg.wait_for_timeout(300)
    check(pg.locator('#sheet').is_hidden() and pg.locator('#view-settings').is_visible(), 'phone back closes the settings sub-page, stays on Settings')
    pg.click('#plates-btn') if pg.locator('#plates-btn').is_visible() else None
    pg.click('.tabs button[data-tab="home"]'); pg.wait_for_timeout(200)
    pg.click('#plates-btn'); pg.wait_for_selector('#sheet:not(.hidden)')
    pg.click('#sheet-back'); pg.wait_for_timeout(300)
    check(pg.locator('#sheet').is_hidden() and pg.locator('#view-home').is_visible(), 'calculator sheet back button closes it')
    # settings: csv + kg
    pg.click('.tabs button[data-tab="settings"]')
    with pg.expect_download() as dl:
        pg.click('#export-btn')
    csv = open(dl.value.path()).read()
    check(csv.startswith('date,time,exercise,weight,unit,reps') and csv.count('\n') == 7, 'CSV export has header + 6 rows')
    pg.click('#unit-seg button[data-v="kg"]')
    pg.click('.tabs button[data-tab="home"]'); pg.wait_for_timeout(200)
    check('kg' in pg.text_content('.unit-label'), 'kg setting applies')
    pg.click('.tabs button[data-tab="settings"]'); pg.click('#unit-seg button[data-v="lb"]')
    pg.click('#theme-seg button[data-v="light"]')
    check(pg.evaluate("document.documentElement.dataset.theme") == 'light', 'light theme toggle works')
    pg.click('#theme-seg button[data-v="dark"]')
    # offline
    pg.goto(BASE, wait_until='networkidle')
    pg.wait_for_function('navigator.serviceWorker.controller !== null', timeout=10000) if not pg.evaluate('!!navigator.serviceWorker.controller') and pg.reload() is None else None
    ctx.set_offline(True)
    pg.reload(wait_until='load')
    check(pg.locator('#view-home').is_visible() and pg.locator('#today .set').count() == 6, 'works offline after first load (service worker)')
    ctx.set_offline(False)
    check(not console, 'no console errors/warnings: ' + json.dumps(console))
    ctx.close()

    # ================= 3. migration from v0.2 data =================
    ctx = new_ctx(b); pg = ctx.new_page(); c2 = []; watch(pg, c2)
    pg.goto(BASE, wait_until='networkidle')
    pg.evaluate("""() => localStorage.setItem('liftlog.v1', JSON.stringify({v:1, exercises:[{id:'barbell-bench-press',name:'Barbell Bench Press',created_at:'2026-10-01T10:00:00Z',library:true}],
      sessions:[{id:'s1',day:'2026-10-01',started_at:'2026-10-01T10:00:00Z'}], sets:[{id:'x1',session_id:'s1',exercise_id:'barbell-bench-press',weight:135,unit:'lb',reps:8,logged_at:'2026-10-01T10:05:00Z'}],
      bodyweight:[], planCustom:{}, settings:{unit:'lb',weekly_target:3,nudge_days:3,nudge_enabled:true,plan_days:7,plan_chosen:true,rest_secs:90}, meta:{currentEx:'barbell-bench-press'}}))""")
    pg.reload(wait_until='networkidle')
    d = pg.evaluate('JSON.parse(localStorage.getItem("liftlog.v1"))')
    check(pg.locator('#onboard').is_hidden() and d['settings']['onboarded'] and d['settings']['plan_days'] == 7 and len(d['sets']) == 1 and d['schema'] == 5, 'v0.2 data migrates: no onboarding, plan + sets kept')
    check(not c2, 'no console errors on migrated data: ' + json.dumps(c2))
    ctx.close()

    # ================= 4. Monday plan + viewer + workout mode =================
    ctx = new_ctx(b, now=MONDAY, badge=True); pg = ctx.new_page(); c3 = []; watch(pg, c3)
    pg.goto(BASE, wait_until='networkidle')
    onboard(pg, 5, 'lb', shot=SHOTS + '24-onboarding.png')
    pg.wait_for_function("() => document.querySelectorAll('#plan-ex-list .ex-card').length === 5")
    cards = pg.locator('#plan-ex-list .ex-card')
    muscles = cards.evaluate_all("els => els.map(e => e.getAttribute('data-muscle'))")
    check(muscles.count('chest') == 3 and muscles.count('biceps') == 2, 'Monday has 3 chest + 2 biceps: ' + str(muscles))
    names = cards.locator('.meta b').all_inner_texts()
    check(names[0] == 'Barbell Bench Press' and 'Hammer Curl' in names[-1], 'Monday starts with bench, ends with hammer curl')
    for i in range(5):
        sr = cards.nth(i).locator('.sr').inner_text()
        check('×' in sr and cards.nth(i).locator('.form-anim img').count() == 2, f'exercise {i+1} has sets×reps and two form frames: {sr}')
    check('Chest + Biceps' in pg.inner_text('#hero') and 'monday' in pg.inner_text('#hero').lower(), 'hero shows Monday · Chest + Biceps')
    hero = pg.inner_text('#hero')
    check('exercises' in hero and 'minutes' in hero and pg.locator('#start-workout').is_visible(), 'hero shows exercises, est. minutes and a Start workout button')
    check(pg.locator('#week-strip .ring svg').count() == 1 and pg.locator('#week-strip .wk-d').count() == 7, 'weekly progress ring + 7-day strip')
    check('Back + Triceps' in pg.inner_text('#peek'), 'tomorrow peek shows Tuesday · Back + Triceps')
    check('Add your first exercise below' not in pg.inner_text('body'), 'no stale empty hint when a plan is showing')
    hits = pg.evaluate(OVERLAP_JS); check(not hits, 'deed.page badge covers no nav button on Home: ' + str(hits))
    pg.wait_for_function("() => [...document.querySelectorAll('#plan-ex-list .form-anim img.f0')].every(i => i.complete && i.naturalWidth > 0)")
    # --- enlarge viewer ---
    pg.locator('#plan-ex-list .ex-card').nth(0).locator('[data-zoom]').click()
    pg.wait_for_selector('#viewer:not(.hidden)')
    pg.wait_for_function("() => { const i=document.getElementById('vw-f0'); return i && i.complete && i.naturalWidth > 0 }")
    nat = pg.evaluate("document.getElementById('vw-f0').naturalWidth")
    src = pg.evaluate("document.getElementById('vw-f0').getAttribute('src')")
    check(nat >= 720 and 'exercises-lg' in src, f'viewer uses the large image (v2.2.0: 720 px, was 800) ({nat}px wide, {src})')
    pg.wait_for_timeout(400)  # let the zoom-in animation finish
    box = pg.locator('#vw-stage').bounding_box()
    check(box['width'] >= 360, f'viewer picture is big ({int(box["width"])}px wide on a 390px phone)')
    vt = pg.inner_text('#viewer')
    check('Barbell Bench Press' in vt and '3 sets × 8-10 reps' in vt and 'how to do it' in vt.lower(), 'viewer shows name, sets × reps and form cues')
    f1 = lambda: pg.evaluate("document.getElementById('vw-f1').classList.contains('off')")
    a = f1(); pg.wait_for_timeout(1250); bb = f1()
    check(a != bb, 'viewer animation plays (start/end frames alternate)')
    pg.click('#vw-play'); s1 = f1(); pg.wait_for_timeout(1300)
    check(f1() == s1 and pg.get_attribute('#vw-play', 'aria-label') == 'Play', 'pause stops the animation')
    pg.click('#vw-play'); pg.click('#vw-speed')
    check(pg.inner_text('#vw-speed-t') in ('½×', '0.5×'), 'speed toggle changes speed: ' + pg.inner_text('#vw-speed-t'))
    pg.click('#vw-speed'); pg.click('#vw-speed')
    pg.wait_for_timeout(600)
    pg.screenshot(path=SHOTS + '21-viewer.png')
    hits = pg.evaluate(OVERLAP_JS); check(not hits, 'badge covers no viewer control: ' + str(hits))
    pg.go_back(); pg.wait_for_timeout(300)
    check(pg.locator('#viewer').is_hidden() and pg.locator('#view-home').is_visible() and pg.url.startswith(BASE), 'phone back closes the viewer and stays in the app')
    pg.locator('#plan-ex-list [data-zoom]').nth(1).click(); pg.wait_for_selector('#viewer:not(.hidden)')
    pg.click('#vw-back'); pg.wait_for_timeout(300)
    check(pg.locator('#viewer').is_hidden(), 'viewer back button closes it')
    pg.locator('#plan-ex-list [data-zoom]').nth(2).click(); pg.wait_for_selector('#viewer:not(.hidden)')
    # swipe down on the picture closes
    st = pg.locator('#vw-stage').bounding_box(); x = st['x'] + st['width'] / 2; y = st['y'] + 60
    pg.evaluate(f"""() => {{ const s=document.getElementById('vw-stage'); const o={{bubbles:true,pointerId:7,pointerType:'touch',isPrimary:true}};
      s.dispatchEvent(new PointerEvent('pointerdown',{{...o,clientX:{x},clientY:{y}}}));
      s.dispatchEvent(new PointerEvent('pointermove',{{...o,clientX:{x},clientY:{y+80}}}));
      s.dispatchEvent(new PointerEvent('pointerup',{{...o,clientX:{x},clientY:{y+160}}})); }}""")
    pg.wait_for_timeout(300)
    check(pg.locator('#viewer').is_hidden(), 'swipe down on the picture closes the viewer')
    pg.locator('#plan-ex-list [data-zoom]').nth(0).click(); pg.wait_for_selector('#viewer:not(.hidden)')
    pg.click('#vw-close'); pg.wait_for_timeout(300)
    check(pg.locator('#viewer').is_hidden() and pg.evaluate('history.state.d') <= 1, 'viewer Close button closes it and cleans history')  # v2.1.0: opened from the Quick log screen (depth 1)
    # form sheet → enlarge from inside it → back twice
    pg.locator('#plan-ex-list .form-btn').first.click(); pg.wait_for_selector('#sheet:not(.hidden)')
    check('how to do it' in pg.inner_text('#sheet').lower() and 'common mistakes' in pg.inner_text('#sheet').lower(), 'Form sheet shows cues and mistakes')
    pg.locator('#sheet [data-zoom]').first.click(); pg.wait_for_selector('#viewer:not(.hidden)')
    pg.go_back(); pg.wait_for_timeout(300)
    check(pg.locator('#viewer').is_hidden() and pg.locator('#sheet').is_visible(), 'back from viewer opened inside Form returns to the Form sheet')
    pg.go_back(); pg.wait_for_timeout(300)
    check(pg.locator('#sheet').is_hidden() and pg.locator('#view-home').is_visible(), 'second back closes the Form sheet')
    pg.evaluate('window.scrollTo(0,0)'); pg.wait_for_timeout(500)
    pg.screenshot(path=SHOTS + '20a-home-first-day.png')

    # --- workout mode ---
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)')
    check(pg.inner_text('#wo-name') == 'Barbell Bench Press' and pg.locator('#workout .set-row2').count() == 3, 'workout opens on exercise 1 with 3 set rows')
    check(pg.locator('#workout .form-anim.xl img').count() == 2 and pg.locator('#workout .wo-next').count() == 1 and 'Incline Dumbbell Press' in pg.inner_text('#workout .wo-next'), 'big picture + up-next preview shown')
    row = pg.locator('#workout .set-row2').nth(0)
    for _ in range(5): row.locator('[data-adj="w"][data-d="1"]').click()
    pg.wait_for_timeout(100)
    check(row.locator('[data-in="w"]').input_value() == '25', 'weight +/- stepper in a set row')
    row.locator('[data-in="w"]').fill('135'); row.locator('[data-in="w"]').dispatch_event('change')
    row.locator('[data-done]').click(); pg.wait_for_timeout(300)
    d = pg.evaluate('JSON.parse(localStorage.getItem("liftlog.v1"))')
    check(len(d['sets']) == 1 and d['sets'][0]['weight'] == 135 and d['sets'][0]['exercise_id'] == 'barbell-bench-press', 'checking a set logs it (135 lb bench)')
    check(pg.locator('#wo-rest').is_visible() and pg.locator('#wo-rest svg circle').count() >= 2, 'auto rest timer with ring countdown appears')
    check('set 2' in pg.inner_text('#wo-rest'), 'rest screen says what is next: ' + pg.inner_text('#wo-rest .rs-next'))
    t1 = pg.inner_text('#wr-time'); pg.click('#wr-plus30'); t2 = pg.inner_text('#wr-time')  # v2.1.0 rest dock: −15s / +30s
    check(t1 != t2, f'+30s changes the countdown ({t1} -> {t2})')
    pg.screenshot(path=SHOTS + '22b-rest.png')
    pg.click('#wr-skip'); pg.wait_for_timeout(200)
    check(pg.locator('#wo-rest').count() == 0, 'skip closes the rest timer')
    check(pg.locator('#workout .set-row2').nth(1).locator('[data-in="w"]').input_value() == '135', 'next set row takes the weight you just did')
    pg.locator('#workout .set-row2').nth(1).locator('[data-done]').click(); pg.click('#wr-skip')
    pg.wait_for_timeout(200)
    pg.screenshot(path=SHOTS + '22-workout.png')
    hits = pg.evaluate(OVERLAP_JS); check(not hits, 'badge covers no workout button: ' + str(hits))
    pg.locator('#workout .set-row2').nth(1).locator('[data-done]').click(); pg.wait_for_timeout(200)
    check(len(pg.evaluate('JSON.parse(localStorage.getItem("liftlog.v1")).sets')) == 1, 'un-checking a set removes it')
    pg.locator('#workout .set-row2').nth(1).locator('[data-done]').click(); pg.click('#wr-skip')
    pg.locator('#workout .set-row2').nth(2).locator('[data-done]').click(); pg.wait_for_timeout(250)
    check(pg.inner_text('#wo-name') == 'Incline Dumbbell Press', 'finishing all sets moves on to the next exercise')
    check('Incline Dumbbell Press' in pg.inner_text('#wo-rest'), 'rest screen previews the next exercise')
    pg.click('#wr-skip')
    # tap picture in workout opens viewer; back returns to workout
    pg.locator('#workout [data-zoom]').first.click(); pg.wait_for_selector('#viewer:not(.hidden)')
    pg.go_back(); pg.wait_for_timeout(300)
    check(pg.locator('#viewer').is_hidden() and pg.locator('#workout').is_visible(), 'viewer from workout: back returns to the workout')
    # minimise with phone back; hero says resume
    pg.go_back(); pg.wait_for_timeout(300); leave_wo(pg)
    check(pg.locator('#workout').is_hidden() and 'Resume workout' in pg.inner_text('#hero'), 'back minimises the workout; Home shows Resume workout')
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)')
    check(pg.inner_text('#wo-name') == 'Incline Dumbbell Press', 'resume continues at the same exercise')
    pg.click('#workout [data-home]'); pg.wait_for_timeout(300)
    check(pg.locator('#workout').is_hidden() and pg.locator('#view-home').is_visible(), 'Home button in workout returns Home')
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)')
    pg.locator('#workout .set-row2').nth(0).locator('[data-done]').click(); pg.click('#wr-skip')
    pg.click('#wo-finish'); pg.wait_for_selector('#summary')
    sm = pg.inner_text('#summary')
    check('Workout complete' in sm and 'sets' in sm and pg.locator('#confetti').is_visible(), 'finish shows summary with stats + confetti')
    pg.wait_for_timeout(500); pg.screenshot(path=SHOTS + '22c-summary.png')
    pg.click('#wo-done'); pg.wait_for_timeout(300)
    d = pg.evaluate('JSON.parse(localStorage.getItem("liftlog.v1"))')
    check(pg.locator('#workout').is_hidden() and d['meta']['workout']['finished'] and d['sessions'][0].get('ended_at'), 'Done closes workout, session marked finished')
    check(len(d['sets']) == 4, '4 working sets saved from workout mode')
    # --- plan ---
    pg.click('.tabs button[data-tab="plan"]'); pg.wait_for_selector('#week-plan .week-day')
    check(pg.locator('#week-plan .week-day').count() == 7, 'week plan lists 7 days')
    week = pg.inner_text('#week-plan')
    check('Chest + Biceps' in week and 'Rest' in week, 'week plan shows split and rest days')
    pg.wait_for_selector('#confetti', state='hidden'); pg.wait_for_timeout(500); pg.evaluate("document.getElementById('toast').classList.add('hidden')")
    pg.screenshot(path=SHOTS + '23-plan.png')
    pg.locator('#week-plan .week-day').nth(1).click(); pg.wait_for_selector('#sheet:not(.hidden)')
    check('Back + Triceps' in pg.inner_text('#sheet-title') and pg.locator('#sheet .wd-row').count() >= 5, 'plan day detail opens (Tuesday)')
    pg.locator('#sheet [data-swap]').first.click(); pg.wait_for_timeout(200)
    check('Replace' in pg.inner_text('#sheet-title'), 'swap opens as a sub-page')
    pg.go_back(); pg.wait_for_timeout(300)
    check('Back + Triceps' in pg.inner_text('#sheet-title') and pg.locator('#sheet').is_visible(), 'back from swap returns to the day detail')
    pg.locator('#sheet [data-swap]').first.click(); pg.wait_for_timeout(200)
    pg.locator('#sw-list [data-id="seated-cable-row"]').click(); pg.wait_for_timeout(300)
    check('Back + Triceps' in pg.inner_text('#sheet-title') and 'Seated Cable Row' in pg.locator('#sheet .wd-row').nth(3).inner_text() or 'Seated' in pg.inner_text('#sheet'), 'swapping an exercise returns to the day with the new one')
    pg.go_back(); pg.wait_for_timeout(300)
    check(pg.locator('#sheet').is_hidden() and pg.locator('#view-plan').is_visible(), 'back closes the day detail, stays on Plan')
    pg.click('#plan-seg2 button[data-v="7"]')
    check('7 days' in pg.inner_text('#plan-len-label') and 'Full Body' in pg.inner_text('#week-plan'), 'switch to 7-day plan from Plan screen')
    pg.click('#plan-seg2 button[data-v="5"]')
    check(not c3, 'no console errors in plan/viewer/workout run: ' + json.dumps(c3))
    ctx.close()

    # ================= 5. Fold inner screen (~900px) =================
    ctx = new_ctx(b, w=904, h=1000, now=MONDAY, badge=True, dpr=1); pg = ctx.new_page(); c4 = []; watch(pg, c4)
    pg.goto(BASE, wait_until='networkidle'); onboard(pg)
    ov = pg.evaluate('document.documentElement.scrollWidth - innerWidth')
    cols = pg.evaluate("getComputedStyle(document.getElementById('plan-ex-list')).gridTemplateColumns.split(' ').length")
    check(ov <= 0 and cols == 2, f'Fold inner screen: no sideways scroll, 2-column exercise grid (overflow={ov}, cols={cols})')
    hits = pg.evaluate(OVERLAP_JS); check(not hits, 'badge covers no nav button at 900px: ' + str(hits))
    pg.wait_for_timeout(900)
    pg.screenshot(path=SHOTS + '25-fold-home.png')
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(300)
    pg.screenshot(path=SHOTS + '26-fold-workout.png')
    check(not c4, 'no console errors at 900px: ' + json.dumps(c4))
    ctx.close()

    # ================= 6b. Home in use (seeded history) =================
    ctx = new_ctx(b, now="new Date(2026, 10, 11, 17, 30, 0).getTime()", badge=True); pg = ctx.new_page(); c5 = []; watch(pg, c5)
    pg.goto(BASE, wait_until='networkidle'); onboard(pg)
    pg.evaluate("""() => {
      const d = JSON.parse(localStorage.getItem('liftlog.v1'));
      const P = window.Core; const now = new Date(2026, 10, 11, 17, 30, 0);
      const ws = P.weekStart(now); let seq = 0;
      for (let wk = 3; wk >= 0; wk--) for (let dow = 1; dow <= 5; dow++) {
        const day = new Date(ws); day.setDate(ws.getDate() - wk * 7 + (dow - 1)); day.setHours(18, 0, 0, 0);
        if (day >= new Date(2026, 10, 11, 0, 0, 0)) continue;
        const sid = 'seed' + (seq++); const key = P.dayKey(day);
        d.sessions.push({ id: sid, day: key, started_at: day.toISOString(), ended_at: new Date(day.getTime() + 52 * 60000).toISOString() });
        const plan = P.planForWeekday(day.getDay(), 5, {});
        let t = day.getTime();
        for (const e of plan.exercises) {
          if (!d.exercises.some(x => x.id === e.id)) d.exercises.push({ id: e.id, name: e.name, created_at: day.toISOString(), library: true });
          const base = { 'barbell-squat': 185, 'romanian-deadlift': 155, 'leg-press': 270, 'lying-leg-curl': 70, 'standing-calf-raise': 135 }[e.id] || 60;
          const top = P.parseRepTarget(e.reps).max || 10;
          for (let i = 0; i < e.sets; i++) { t += 150000; d.sets.push({ id: sid + e.id + i, session_id: sid, exercise_id: e.id, weight: base + (3 - wk) * 5, unit: 'lb', reps: wk === 0 ? top : top - 1, logged_at: new Date(t).toISOString() }); }
        }
      }
      localStorage.setItem('liftlog.v1', JSON.stringify(d)); }""")
    pg.reload(wait_until='networkidle'); pg.wait_for_timeout(900)
    check('Legs' in pg.inner_text('#hero') and pg.locator('#streak.hot, #streak .hot, .streak-pill.hot').count() == 1, 'Wednesday shows Legs, streak flame is lit')
    check('Last:' in pg.inner_text('#plan-ex-list') and pg.locator('#week-strip .wk-d.done').count() == 2, 'last-session numbers on cards; Mon + Tue ticked in the week strip')
    pg.screenshot(path=SHOTS + '20-home.png')
    pg.click('.tabs button[data-tab="history"]'); pg.wait_for_timeout(500); pg.screenshot(path=SHOTS + '28-history.png')
    pg.locator('#hist-lifts .list-item').first.click(); pg.wait_for_timeout(500); pg.screenshot(path=SHOTS + '29-lift-chart.png')
    pg.click('.tabs button[data-tab="settings"]'); pg.wait_for_timeout(500); pg.screenshot(path=SHOTS + '30-settings.png')
    check(not c5, 'no console errors with seeded history: ' + json.dumps(c5))
    ctx.close()

    # ================= 6. light theme shot + phone overflow =================
    ctx = new_ctx(b, now=MONDAY, badge=True); pg = ctx.new_page()
    pg.goto(BASE, wait_until='networkidle'); onboard(pg)
    check(pg.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0, 'no sideways scroll at 390px')
    pg.click('#theme-btn'); pg.wait_for_timeout(400)
    pg.screenshot(path=SHOTS + '27-home-light.png')
    ctx.close()
    b.close()
print(f'\n{len(ok)} passed, {len(errs)} failed'); sys.exit(1 if errs else 0)
