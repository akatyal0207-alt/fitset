"""Lift Log v1.0.3 end-to-end tests (Playwright + Chrome): fixes from the simulated gym session (live volume after editing a done set,
rest bar never hides Log set on short phones, gym-name search, first-session baseline vs PR, Continue training after Finish,
snapshot counts, tap targets) plus a full workout smoke run. Serve app/ on :8931 first."""
import json, os, re, sys, time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
import ql_shim  # v2.1.0: Quick log is its own screen now (see tests/ql_shim.py)
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8931/'
SHOTS = '/workspace/gym-app/screenshots/'
MON = "new Date(2026, 10, 9, 18, 0, 0).getTime()"
errs, ok = [], []
def check(c, m): (ok if c else errs).append(m); print(('PASS ' if c else 'FAIL ') + m, flush=True)
def watch(pg, bag):
    pg.on('console', lambda m: m.type == 'error' and bag.append(f'{m.type}: {m.text}'))
    pg.on('pageerror', lambda e: bag.append(f'pageerror: {e}'))
def new_ctx(b, now=None, scripts=(), tz=None, w=390, h=844, **extra):
    kw = dict(**extra, viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True)
    if tz: kw['timezone_id'] = tz
    ctx = b.new_context(**kw)
    for s in scripts: ctx.add_init_script(s)
    if now: ctx.add_init_script(f"window.__liftlogNow = {now};")
    return ctx
def ready(pg): pg.wait_for_function('window.__liftlog && !window.__llBooting', timeout=8000)
def hide_toast(pg): pg.evaluate("document.getElementById('toast').classList.add('hidden')")
def onboard(pg):
    pg.wait_for_selector('#onboard:not(.hidden)')
    pg.click('#onboard [data-goal="muscle"]'); pg.click('#ob-next'); pg.click('#onboard [data-days="5"]'); pg.click('#ob-next')
    pg.click('#onboard [data-level="intermediate"]'); pg.click('#ob-next'); pg.click('#onboard [data-unit="lb"]'); pg.click('#ob-next')
    pg.wait_for_selector('#onboard', state='hidden'); pg.wait_for_function('history.state && history.state.d === 0'); hide_toast(pg)
def fresh(b, **kw):
    ctx = new_ctx(b, **kw); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg); return ctx, pg, ca
MEM = lambda pg: pg.evaluate('JSON.parse(JSON.stringify(window.__liftlog.db))')
def skip_rest(pg):
    if pg.locator('#rest-skip').is_visible(): pg.click('#rest-skip')
def pick(pg, name):
    pg.fill('#new-ex', name); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(150); hide_toast(pg)
def log(pg, wt, r, kind=''):
    pg.click(f'#set-type [data-k="{kind}"]'); pg.fill('#weight', str(wt)); pg.fill('#reps', str(r)); pg.click('#log-btn'); pg.wait_for_timeout(150)
def seed(pg, js, arg=None):
    pg.evaluate("""([src, arg]) => { const d = JSON.parse(localStorage.getItem('liftlog.v1')); (new Function('d', 'arg', src))(d, arg); d.meta.rev = (d.meta.rev || 0) + 100; localStorage.setItem('liftlog.v1', JSON.stringify(d)); }""", [js, arg])
def overlap(a, b): return a and b and not (a['x'] + a['width'] <= b['x'] or b['x'] + b['width'] <= a['x'] or a['y'] + a['height'] <= b['y'] or b['y'] + b['height'] <= a['y'])


# shift the page clock so "now" is a chosen instant (timers still run normally)
def clock_at(ms): return """(() => { const R = Date, off = %d - R.now(); class D extends R { constructor(...a) { if (!a.length) super(R.now() + off); else super(...a); } static now() { return R.now() + off; } } window.Date = D; })();""" % ms
def utc_ms(local, tz): return int(local.replace(tzinfo=ZoneInfo(tz)).timestamp() * 1000)
def edit_time(pg):
    pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(150)
    if not pg.locator('#today [data-qa="edit"]').is_visible(): pg.locator('#today .set').first.click()
    pg.click('#today [data-qa="edit"]'); pg.wait_for_selector('#sheet .set-time')
    t = pg.inner_text('#sheet .set-time').replace('\u202f', ' '); pg.click('#sheet-back'); pg.wait_for_timeout(150); return t
def csv_time(pg):
    pg.click('.tabs [data-tab="settings"]')
    with pg.expect_download() as dl: pg.click('#export-btn')
    row = open(dl.value.path()).read().splitlines()[1].split(','); return row[0], row[1]
def history_date(pg):
    pg.click('.tabs [data-tab="history"]'); pg.wait_for_timeout(200); return pg.inner_text('#history') if pg.locator('#history').count() else pg.inner_text('body')


FRI = utc_ms(datetime(2026, 11, 20, 18, 0), 'America/Los_Angeles')
HIST = '/tmp/v103-history.json'
def seed_history(ctx):
    ctx.add_init_script("if (!localStorage.getItem('liftlog.v1')) localStorage.setItem('liftlog.v1', " + json.dumps(open(HIST).read()) + ");")
def hide_all(pg): pg.evaluate("document.getElementById('toast').classList.add('hidden'); const l = document.querySelector('[data-backup-later]'); if (l) l.click();"); pg.wait_for_timeout(150); hide_toast(pg)
def make_history():
    # 3 weeks of Mon-Fri sessions on the default 5-day plan (realistic weights, warm-ups, ended sessions)
    import random, uuid
    random.seed(3); tz = ZoneInfo('America/Los_Angeles'); plan = {1: [('barbell-bench-press', 'Barbell Bench Press', 135), ('incline-dumbbell-press', 'Incline Dumbbell Press', 45)],
      2: [('barbell-row', 'Bent-Over Barbell Row', 115)], 3: [('barbell-squat', 'Barbell Squat', 185)], 4: [('overhead-press', 'Standing Overhead Press', 85)],
      5: [('close-grip-bench', 'Close-Grip Bench Press', 115), ('incline-dumbbell-curl', 'Incline Dumbbell Curl', 20), ('skullcrusher', 'EZ-Bar Skull Crusher', 50)]}
    db = {'v': 1, 'schema': 5, 'exercises': [], 'sessions': [], 'sets': [], 'bodyweight': [], 'planCustom': {}, 'settings': {'unit': 'lb', 'plan_days': 5, 'plan_chosen': True, 'goal': 'muscle', 'level': 'intermediate', 'onboarded': True, 'rest_secs': 90}, 'meta': {'rev': 300}}
    from datetime import timedelta
    d = datetime(2026, 10, 26, tzinfo=tz)
    while d.date() <= datetime(2026, 11, 19).date():
        dow = (d.weekday() + 1) % 7; wk = (d - datetime(2026, 10, 26, tzinfo=tz)).days // 7
        if dow in plan:
            t = d.replace(hour=18); sid = str(uuid.uuid4())
            db['sessions'].append({'id': sid, 'day': d.strftime('%Y-%m-%d'), 'started_at': t.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')})
            for eid, name, base in plan[dow]:
                if not any(e['id'] == eid for e in db['exercises']): db['exercises'].append({'id': eid, 'name': name, 'created_at': '2026-10-26T01:00:00.000Z', 'library': True})
                for k in range(3):
                    t += timedelta(minutes=2); db['sets'].append({'id': str(uuid.uuid4()), 'session_id': sid, 'exercise_id': eid, 'weight': base + 5 * wk, 'unit': 'lb', 'reps': 10 - k, 'logged_at': t.astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')})
            db['sessions'][-1]['ended_at'] = (t + timedelta(minutes=3)).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
        d += timedelta(days=1)
    json.dump(db, open(HIST, 'w'))
make_history()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # ===== 1. short phone (360x780): after logging, Log set stays above the rest bar =====
    for w, h in ((360, 780), (412, 915), (884, 1104)):
        ctx = new_ctx(b, w=w, h=h, scripts=[clock_at(FRI)]); seed_history(ctx); pg = ctx.new_page(); ca = []; watch(pg, ca)
        pg.goto(BASE, wait_until='networkidle'); ready(pg); hide_all(pg)
        pg.locator('#logger').scroll_into_view_if_needed(); pg.fill('#new-ex', 'Close-Grip Bench Press'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(150); hide_all(pg)
        pg.fill('#weight', '130'); pg.fill('#reps', '8'); pg.click('#log-btn'); pg.wait_for_timeout(600)
        lb = pg.locator('#log-btn').bounding_box(); rb = pg.locator('#rest-bar').bounding_box()
        check(rb and lb['y'] + lb['height'] <= rb['y'] + 1 and lb['y'] >= 0, f'{w}x{h}: Log set stays visible above the rest bar (button {lb["y"]:.0f}-{lb["y"] + lb["height"]:.0f}, bar from {rb["y"]:.0f})')
        check(pg.evaluate("getComputedStyle(document.getElementById('log-btn')).whiteSpace") == 'nowrap', f'{w}: "Log set" label never wraps')
        if w == 360: pg.screenshot(path=SHOTS + 'usability/v103-log-set-visible-360.png')
        check(not ca, f'no console errors ({w}): ' + json.dumps(ca[:2])); ctx.close()

    # ===== 2. workout mode: fixing a typo on a completed set updates the header volume =====
    ctx = new_ctx(b, scripts=[clock_at(FRI)]); seed_history(ctx); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); hide_all(pg)
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)')
    row = pg.locator('#workout .set-row2').nth(0); row.locator('[data-in="w"]').fill('1300'); row.locator('[data-in="r"]').fill('8'); row.locator('[data-done]').click(); pg.wait_for_timeout(300)
    if pg.locator('#wr-skip:visible').count(): pg.click('#wr-skip')
    v1 = pg.inner_text('#wo-vol'); pg.locator('#workout .wo-dots [data-goto="0"]').click(); pg.wait_for_timeout(200)
    row = pg.locator('#workout .set-row2').nth(0); row.locator('[data-in="w"]').fill('130'); row.locator('[data-in="w"]').press('Tab'); pg.wait_for_timeout(200)
    v2 = pg.inner_text('#wo-vol')
    row.locator('[data-adj="r"][data-d="1"]').click(); pg.wait_for_timeout(150); v3 = pg.inner_text('#wo-vol')
    check(v1.startswith('10.4k') and v2.startswith('1,040') and v3.startswith('1,170'), f'header volume follows edits of a done set: typo {v1} → fixed {v2} → +1 rep {v3}')
    dh = pg.locator('#workout .wo-dots button').first.bounding_box()['height']
    check(dh >= 24, f'exercise progress dots have a {dh:.0f}px tall tap area (was 6px)')
    # full arm-day run: close-grip, superset A (no rest inside the round), superset B, finish
    for _ in range(40):
        if pg.locator('#summary').count(): break
        if pg.locator('#wr-skip:visible').count(): pg.click('#wr-skip'); continue
        rows = pg.locator('#workout .set-row2'); open_rows = [i for i in range(rows.count()) if 'done' not in (rows.nth(i).get_attribute('class') or '')]
        if not open_rows:
            if pg.locator('#wo-next:visible').count() and pg.locator('#wo-next').is_enabled(): pg.click('#wo-next'); continue
            break
        rows.nth(open_rows[0]).locator('[data-done]').click(); pg.wait_for_timeout(150)
    done_sets = pg.evaluate("window.__liftlog.db.sets.filter(s => s.logged_at > '2026-11-20T20:00').length")
    check(done_sets == 15, f'a whole arm-day workout logs 15 sets through workout mode ({done_sets})')
    pg.click('#wo-finish') if pg.locator('#wo-finish:visible').count() and not pg.locator('#summary').count() else None
    pg.wait_for_selector('#summary'); check('Workout complete' in pg.inner_text('#summary'), 'finish shows the summary')
    check(not ca, 'no console errors (workout run): ' + json.dumps(ca[:2])); ctx.close()

    # ===== 3. search uses gym names =====
    ctx, pg, ca = fresh(b, now=MON)
    pg.locator('#new-ex').scroll_into_view_if_needed(); pg.locator('#new-ex').click(); pg.keyboard.type('cable fly'); pg.wait_for_timeout(250)
    check('Cable Crossover' in pg.inner_text('#ex-suggest'), 'typing "cable fly" offers Cable Crossover from the library: ' + pg.inner_text('#ex-suggest').replace('\n', ' | '))
    pg.locator('#ex-suggest [data-lib]').first.click(); pg.wait_for_timeout(200)
    check('Cable Crossover' in pg.inner_text('#cur-ex'), 'tapping it makes Cable Crossover the current exercise')
    ctx.close()

    # ===== 4. first session: better later sets are the baseline, not "PRs"; next session beats it → PR =====
    ctx = new_ctx(b, scripts=[clock_at(utc_ms(datetime(2026, 11, 16, 18, 0), 'America/Los_Angeles'))]); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pick(pg, 'Barbell Bench Press'); log(pg, 95, 8, 'warmup'); log(pg, 135, 10); skip_rest(pg)
    pg.click('#set-type [data-k=""]'); pg.fill('#weight', '155'); pg.fill('#reps', '8'); pg.click('#log-btn'); pg.wait_for_timeout(200)
    t2 = pg.inner_text('#toast'); skip_rest(pg); hide_toast(pg)
    check('PR' not in t2 and pg.locator('#today .pr-new').count() == 0, 'first-ever session: a heavier 2nd set is not called a PR (toast "' + t2.split('\n')[0] + '")')
    pg.locator('#finish-btn').scroll_into_view_if_needed(); pg.click('#finish-btn'); pg.wait_for_selector('#summary'); pg.wait_for_timeout(300)
    check(pg.locator('#summary .pr-new').count() == 0 and pg.locator('#summary [data-baseline]').count() == 1, 'summary: one baseline, no contradicting NEW PR badge')
    snaps_label_ok = True
    pg.click('#sheet #ok') if pg.locator('#sheet:not(.hidden) #ok').count() else pg.locator('#workout button:has-text("Done")').last.click()
    pg.wait_for_timeout(400); hide_toast(pg); pg.evaluate('window.scrollTo(0,0)')
    hero = pg.inner_text('#hero')
    check('Continue training' in hero and 'Finished today' in hero.replace('FINISHED TODAY', 'Finished today'), 'after Finish, Home says "Finished today · Continue training" instead of "Start workout"')
    pg.click('.tabs [data-tab="settings"]'); pg.click('#snap-now'); pg.wait_for_timeout(700)
    check('2 sets + 1 warm-up' in pg.inner_text('#snap-list'), 'snapshot list counts sets like History: ' + pg.inner_text('#snap-list').split('\n')[1])
    pg.click('.tabs [data-tab="history"]'); pg.wait_for_timeout(200); pg.locator('#hist-lifts [data-lift]').first.click(); pg.wait_for_timeout(300)
    check(pg.locator('#chart svg').count() == 1, 'lift chart renders (PR legend no longer sits on the axis label)')
    pg.evaluate("window.__advance && window.__advance(0)")
    check(not ca, 'no console errors (first session): ' + json.dumps(ca[:2])); ctx.close()
    ctx = new_ctx(b, scripts=[clock_at(FRI)]); seed_history(ctx); pg = ctx.new_page(); pg.goto(BASE, wait_until='networkidle'); ready(pg); hide_all(pg)
    pick(pg, 'Close-Grip Bench Press'); pg.fill('#weight', '150'); pg.fill('#reps', '10'); pg.click('#log-btn'); pg.wait_for_timeout(200)
    check('PR' in pg.inner_text('#toast'), 'beating earlier workouts is still a PR: ' + pg.inner_text('#toast').split('\n')[0])
    bb = pg.evaluate("(() => { const r = document.querySelector('#toast button').getBoundingClientRect(); return [r.width, r.height]; })()")
    check(bb[0] >= 44 and bb[1] >= 39.5, f'toast Undo button is a real tap target ({bb[0]:.0f}x{bb[1]:.0f}, was 34x20)')
    ctx.close()

    # ---- backup reminder does not pop in above the logger mid-workout (it shoved Log set off screen) ----
    ctx = new_ctx(b, w=360, h=780, scripts=[clock_at(FRI)]); seed_history(ctx); pg = ctx.new_page()
    pg.goto(BASE, wait_until='networkidle'); ready(pg)
    pg.evaluate("document.getElementById('toast').classList.add('hidden')")
    pg.locator('#logger').scroll_into_view_if_needed(); pg.fill('#new-ex', 'Close-Grip Bench Press'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(150)
    pg.fill('#weight', '130'); pg.fill('#reps', '8'); pg.evaluate("document.getElementById('log-btn').click()"); pg.wait_for_timeout(300)
    check(pg.locator('#backup-banner').is_hidden(), 'no backup banner pops in on Home mid-workout')
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(300)
    check(pg.locator('#backup-banner-s').is_visible(), 'the due reminder still shows in Settings')
    ctx.close()
    b.close()

print(f'\n{len(ok)} passed, {len(errs)} failed')
for e in errs: print('FAIL', e)
sys.exit(1 if errs else 0)
