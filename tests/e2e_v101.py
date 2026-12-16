"""Lift Log v1.0.1 end-to-end tests (Playwright + Chrome) for the 4 polish items and 16 fixes. Serve app/ on :8931 first.
Screenshots: 70-settings-data.png (resolved storage status), 71-image-placeholder.png (offline picture fallback), 72-rest-timer.png."""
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

def leave_wo(pg):  # v1.0.4: back during a workout now asks first (in-app); choose "Leave · keep it running"
    pg.wait_for_timeout(250)
    if pg.locator('#lv-leave').is_visible(): pg.click('#lv-leave'); pg.wait_for_timeout(300)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # ===== POLISH 1 + FIX 12: Settings → Data status resolves at load (missing / hanging persisted(), Enable protection) =====
    ctx, pg, ca = fresh(b, now=MON)
    t = pg.evaluate("[document.getElementById('persist-status').textContent, document.getElementById('storage-status').textContent]")
    check('Checking' not in t[0] and 'Checking' not in t[1] and 'IndexedDB' in t[1], 'status rows resolved on load, before Settings is opened: ' + ' | '.join(t))
    pg.click('.tabs [data-tab="settings"]'); pg.locator('#persist-status').scroll_into_view_if_needed(); pg.evaluate('window.scrollBy(0,-120)'); pg.wait_for_timeout(300)
    check(re.match(r'(Protected|Standard)', pg.inner_text('#persist-status')) is not None, 'Storage protection shows Protected / Standard: ' + pg.inner_text('#persist-status'))
    pg.screenshot(path=SHOTS + '70-settings-data.png')
    check(not ca, 'no console errors (status): ' + json.dumps(ca[:3])); ctx.close()
    HANG = "if (navigator.storage) { navigator.storage.persisted = () => new Promise(() => {}); }"
    ctx = new_ctx(b, now=MON, scripts=[HANG]); pg = ctx.new_page(); pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    t0 = time.time(); pg.wait_for_function("!/Checking/.test(document.getElementById('persist-status').textContent)", timeout=4000)
    check(time.time() - t0 < 2.5 and 'Standard' in pg.inner_text('#persist-status'), f'hanging persisted() → falls back after a timeout ({(time.time() - t0) * 1000:.0f} ms): ' + pg.inner_text('#persist-status'))
    ctx.close()
    NONE = "if (navigator.storage) { delete StorageManager.prototype.persisted; delete StorageManager.prototype.persist; }"
    ctx = new_ctx(b, now=MON, scripts=[NONE]); pg = ctx.new_page(); pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg); pg.wait_for_timeout(200)
    check("can’t protect" in pg.inner_text('#persist-status') and pg.locator('#persist-btn').is_hidden(), 'persisted() missing → "Standard: this browser can’t protect storage", no button')
    ctx.close()
    NOTYET = "window.__persistCalls = 0; if (navigator.storage) { let g = false; navigator.storage.persisted = async () => g; navigator.storage.persist = async () => { window.__persistCalls++; if (window.__persistCalls > 1) g = true; return g; }; }  // the automatic ask is declined, the tap is granted"
    ctx = new_ctx(b, now=MON, scripts=[NOTYET]); pg = ctx.new_page(); ca = []; watch(pg, ca); pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(300)
    check('Standard' in pg.inner_text('#persist-status') and pg.locator('#persist-btn').is_visible(), 'FIX 12: "Not yet protected" shows an Enable protection button')
    pg.click('#persist-btn'); pg.wait_for_timeout(400)
    check(pg.evaluate('window.__persistCalls') >= 2 and 'Protected' in pg.inner_text('#persist-status') and pg.locator('#persist-btn').is_hidden(), 'Enable protection calls persist() and the status updates to Protected')
    ctx.close()

    # ===== FIX 3 (library search), FIX 9 (Same again), FIX 8 (edit → reps box), FIX 15 (counts), FIX 6 (baseline), FIX 11 (no overlap) =====
    ctx, pg, ca = fresh(b, now=MON)
    pg.fill('#new-ex', 'bench'); pg.wait_for_timeout(200)
    libs = pg.locator('#ex-suggest [data-lib]').all_inner_texts()
    check(any('Barbell Bench Press' in x for x in libs), 'FIX 3: typing "bench" (no history) lists the built-in library: ' + ' / '.join(x.split('\n')[0] for x in libs))
    pg.click('#ex-suggest [data-lib="barbell-bench-press"]'); pg.wait_for_timeout(200)
    check(pg.inner_text('#cur-ex') == 'Barbell Bench Press' and any(e['id'] == 'barbell-bench-press' for e in MEM(pg)['exercises']), 'picking a library result selects it (library id, so pictures + form tips work)')
    pg.fill('#new-ex', 'romanian deadlift'); pg.wait_for_timeout(150)
    check(pg.locator('#ex-suggest [data-lib="romanian-deadlift"]').count() == 1, 'library search by full name works too'); pg.fill('#new-ex', '')
    log(pg, 95, 10, 'warmup'); skip_rest(pg)
    log(pg, 135, 8); hide_toast(pg)
    # FIX 11: nothing covers the Log set button or the nav (rest bar + toast are up now)
    pg.evaluate("document.getElementById('toast').classList.remove('hidden')")
    r = pg.evaluate("""() => Object.fromEntries(['#log-btn', '#rest-bar', '#toast', '.tabs'].map(s => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return [s, { x: b.x, y: b.y, width: b.width, height: b.height }]; }))""")
    check(not overlap(r['#rest-bar'], r['.tabs']) and not overlap(r['#toast'], r['.tabs']) and not overlap(r['#toast'], r['#rest-bar']), 'FIX 11: rest bar, toast and bottom nav never overlap')
    check(not overlap(r['#log-btn'], r['#rest-bar']) and not overlap(r['#log-btn'], r['#toast']) and not overlap(r['#log-btn'], r['.tabs']), 'FIX 11: the Log set button is not covered right after logging')
    pg.screenshot(path='/tmp/v101-overlap.png'); hide_toast(pg)
    first = pg.evaluate("document.querySelector('#toast span') && document.querySelector('#toast span').textContent")
    skip_rest(pg)
    log(pg, 100, 12, 'warmup'); skip_rest(pg)
    n0 = len(MEM(pg)['sets']); pg.click('#set-type [data-k="warmup"]'); pg.click('#same-btn'); pg.wait_for_timeout(200)
    last = MEM(pg)['sets'][-1]
    check(len(MEM(pg)['sets']) == n0 + 1 and last['weight'] == 135 and last['reps'] == 8 and last.get('kind') is None, f'FIX 9: Same again copies the last WORKING set (135×8), not the warm-up: {last["weight"]}×{last["reps"]} {last.get("kind")}')
    skip_rest(pg); hide_toast(pg)
    gh = pg.inner_text('#today .group-h small')
    check('2 sets + 2 warm-ups' in gh and '2 sets + 2 warm-ups' in pg.inner_text('#last-session'), 'FIX 15: sets = working sets, warm-ups counted separately: ' + gh)
    # FIX 8: edit the latest set → Quick Log reps box follows
    pg.locator('#today .set').last.click(); pg.click('#today [data-qa="edit"]'); pg.wait_for_selector('#sheet:not(.hidden) #er')
    pg.fill('#er', '6'); pg.click('#sheet #ok'); pg.wait_for_timeout(200)
    check(pg.input_value('#reps') == '6' and MEM(pg)['sets'][-1]['reps'] == 6, 'FIX 8: editing a set updates the Reps box to the new number')
    pg.locator('#today .set').last.click(); pg.click('#today [data-qa="r+"]'); pg.wait_for_timeout(100)
    check(pg.input_value('#reps') == '7', 'FIX 8: the tray +rep updates the Reps box too'); pg.locator('#today .set').last.click()
    # FIX 5 + FIX 6: history counts finished workouts only; finishing records a baseline for a first-time exercise
    pg.click('.tabs [data-tab="history"]'); pg.click('#hist-seg [data-v="sessions"]'); pg.wait_for_timeout(200)
    check(pg.inner_text('#hist-stats .stat b') == '0' and pg.locator('#hist-sessions [data-session]').count() == 0 and pg.locator('#hist-open').is_visible(), 'FIX 5: an unfinished workout is not counted in History')
    pg.click('.tabs [data-tab="home"]'); pg.click('#finish-btn'); pg.wait_for_selector('#sheet:not(.hidden) #ok')
    summ = pg.inner_text('#sheet')
    check(pg.locator('#sheet [data-baseline="barbell-bench-press"]').count() == 1 and 'No PRs today' not in summ and 'baseline' in summ.lower(), 'FIX 6: first time → baseline record instead of "No PRs today"')
    check(first and first.startswith('📌 Baseline'), 'FIX 6: the first working set is announced as a baseline: ' + str(first))
    pg.click('#sheet #ok'); pg.click('.tabs [data-tab="history"]'); pg.click('#hist-seg [data-v="sessions"]'); pg.wait_for_timeout(200)
    hs = pg.inner_text('#hist-sessions [data-session] .r')
    check(pg.inner_text('#hist-stats .stat b') == '1' and pg.locator('#hist-open').count() == 0 and '2' in hs and 'W' in hs, 'FIX 5: after Finish it counts (1 workout); list shows working sets + warm-ups: ' + hs.replace('\n', ' '))
    pg.locator('#hist-sessions [data-session]').first.click(); pg.wait_for_timeout(300)
    check('+ 2 warm-ups' in pg.inner_text('#session-body .stat-row') and '2 sets + 2 warm-ups' in pg.inner_text('#session-body .group-h'), 'FIX 15: session view uses the same rule')
    check(not ca, 'no console errors (logging fixes): ' + json.dumps(ca[:3])); ctx.close()

    # ===== FIX 16: lb → kg → lb is lossless =====
    ctx, pg, ca = fresh(b, now=MON)
    pick(pg, 'Barbell Bench Press'); pg.fill('#weight', '135'); pg.fill('#reps', '5'); pg.click('#log-btn'); pg.wait_for_timeout(150); skip_rest(pg); hide_toast(pg)
    vals = []
    for _ in range(3):
        pg.click('#unit-quick'); pg.wait_for_timeout(100); vals.append(pg.input_value('#weight')); pg.click('#unit-quick'); pg.wait_for_timeout(100); vals.append(pg.input_value('#weight'))
    s0 = MEM(pg)['sets'][0]
    check(vals == ['61', '135'] * 3 and s0['weight'] == 135 and s0['unit'] == 'lb', 'FIX 16: 135 lb → 61 kg → 135 lb (×3), stored set untouched: ' + str(vals))
    pg.click('#unit-quick'); pg.wait_for_timeout(100)
    check(pg.locator('#today .set').first.inner_text().strip().endswith('61×5'), 'kg view shows 61×5 (display only, rounded to 0.5 kg)')
    pg.locator('#today .set').first.click(); pg.click('#today [data-qa="edit"]'); pg.wait_for_selector('#sheet #ok'); pg.click('#sheet #ok'); pg.wait_for_timeout(150)
    s0 = MEM(pg)['sets'][0]; check(s0['weight'] == 135 and s0['unit'] == 'lb', 'saving an edit without changing the weight keeps 135 lb exactly (no 134.5)')
    pg.click('#unit-quick'); pg.wait_for_timeout(100)
    pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)')
    w0 = pg.locator('#workout .set-row2').nth(1).locator('[data-in="w"]').input_value()
    pg.click('#wo-back'); leave_wo(pg); pg.click('#unit-quick'); pg.click('#unit-quick'); pg.wait_for_timeout(100); pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)')
    w1 = pg.locator('#workout .set-row2').nth(1).locator('[data-in="w"]').input_value()
    check(w0 == w1, f'workout rows survive lb → kg → lb unchanged ({w0} → {w1})')
    check(not ca, 'no console errors (units): ' + json.dumps(ca[:3])); ctx.close()

    # ===== FIX 4 + POLISH 2: rest timer pause/resume, −15 s, expand; keep-alive + chime on the audio clock =====
    CAP = """window.__ms = {}; if (navigator.mediaSession) { const o = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession);
      navigator.mediaSession.setActionHandler = (a, f) => { window.__ms[a] = f; try { o(a, f); } catch (e) {} }; }
      HTMLMediaElement.prototype.play = function () { window.__played = (window.__played || 0) + 1; return Promise.resolve(); };"""
    ctx, pg, ca = fresh(b, now=MON, scripts=[CAP])
    pick(pg, 'Leg Press'); pg.fill('#weight', '200'); pg.fill('#reps', '10'); pg.click('#log-btn'); pg.wait_for_timeout(300); hide_toast(pg)
    k = pg.evaluate('window.__llKeep && window.__llKeep()'); rest = pg.evaluate('window.__liftlog.rest()')
    check(k and k['on'] and k['chimeAt'] == rest['end'] and k['state'] == 'running', f'POLISH 2: silent keep-alive runs and the 0:00 chime is scheduled on the audio clock: {k}')
    check(pg.locator('#rest-pause').is_visible() and pg.locator('#rest-minus').is_visible(), 'FIX 4: rest bar has −15s and Pause buttons')
    e0 = rest['end']; pg.click('#rest-minus'); e1 = pg.evaluate('window.__liftlog.rest().end')
    check(14000 <= e0 - e1 <= 16000 and pg.evaluate('window.__llKeep().chimeAt') == e1, f'−15s takes 15 s off and moves the scheduled chime ({(e0 - e1) / 1000:.1f} s)')
    pg.click('#rest-pause'); t1 = pg.inner_text('#rest-time'); pg.wait_for_timeout(1600); t2 = pg.inner_text('#rest-time')
    check(t1 == t2 and pg.evaluate('window.__liftlog.rest().paused') > 0 and 'Resume' in pg.inner_text('#rest-pause') and pg.evaluate('window.__llKeep().chimeAt') is None, f'Pause freezes the countdown ({t1} → {t2}) and cancels the chime')
    pg.reload(wait_until='networkidle'); ready(pg); pg.wait_for_timeout(1200)
    check(pg.inner_text('#rest-time') == t2 and pg.evaluate('window.__liftlog.rest().paused') > 0, 'a paused rest stays paused across a reload')
    pg.click('#rest-pause'); pg.wait_for_timeout(1300)
    check(pg.inner_text('#rest-time') != t2 and pg.evaluate('window.__liftlog.rest().paused') is None, 'Resume continues the countdown')
    pg.click('#rest-open'); pg.wait_for_selector('#rest-full'); pg.wait_for_timeout(300)
    check(pg.locator('#rest-full #rf-time').is_visible() and pg.locator('#rest-full [data-rf="pause"]').count() == 1, 'FIX 4: tapping the timer bar opens the full timer view')
    pg.screenshot(path=SHOTS + '72-rest-timer.png')
    pg.click('#rest-full [data-rf="skip"]'); pg.wait_for_timeout(300)
    check(not pg.evaluate('window.__liftlog.rest().active') and not pg.evaluate('window.__llKeep().on') and pg.locator('#rest-full').count() == 0, 'Skip ends the rest, stops the keep-alive and closes the full view')
    pg.evaluate("window.__llChimes = 0"); pg.click('#log-btn'); pg.wait_for_timeout(200); hide_toast(pg)
    pg.evaluate("document.querySelector('#rest-minus').click(); for (let i = 0; i < 7; i++) document.querySelector('#rest-minus').click()")
    pg.wait_for_timeout(2600)
    check(not pg.evaluate('window.__liftlog.rest().active') and pg.evaluate('window.__llChimes') == 1 and not pg.evaluate('window.__llKeep().on'), 'rest reaching 0:00 chimes once and stops the keep-alive')
    # lock-screen on: media session stays active and pause/play pause/resume the rest
    pg.click('.tabs [data-tab="settings"]'); pg.locator('#lock-on').check(force=True); pg.click('.tabs [data-tab="home"]')
    pg.click('#log-btn'); pg.wait_for_timeout(1200); hide_toast(pg)
    md = pg.evaluate('window.__liftlog.media()')
    check(md['on'] and pg.evaluate("navigator.mediaSession.playbackState") == 'playing' and pg.evaluate('window.__llKeep().on'), 'lock-screen timer on: Media Session playing + keep-alive during the countdown')
    pg.evaluate("window.__ms.pause()"); pg.wait_for_timeout(200)
    check(pg.evaluate('window.__liftlog.rest().paused') > 0 and pg.evaluate("navigator.mediaSession.playbackState") == 'paused' and pg.evaluate('window.__liftlog.media().on'), 'lock-screen Pause pauses the rest (session stays up)')
    pg.evaluate("window.__ms.play()"); pg.wait_for_timeout(200)
    check(pg.evaluate('window.__liftlog.rest().paused') is None and pg.evaluate("navigator.mediaSession.playbackState") == 'playing', 'lock-screen Play resumes it')
    pg.evaluate("window.__ms.nexttrack()"); pg.wait_for_timeout(200)
    check(not pg.evaluate('window.__liftlog.media().on') and not pg.evaluate('window.__llKeep().on'), 'Skip from the lock screen stops the media session and keep-alive')
    check(not ca, 'no console errors (rest timer): ' + json.dumps(ca[:3])); ctx.close()

    # ===== POLISH 3 + FIX 1/2/14: backup, import, snapshots carry everything; erase confirm + snapshot; restore works =====
    ctx, pg, ca = fresh(b, now=MON)
    pick(pg, 'My Landmine Press'); log(pg, 60, 10); skip_rest(pg); hide_toast(pg)
    pg.click('.tabs [data-tab="history"]'); pg.click('#prog-tabs [data-pt="body"]'); pg.fill('#bw-input', '181.5'); pg.click('#bw-save'); pg.wait_for_timeout(150); pg.click('.tabs [data-tab="settings"]')  # v2.1.0: body weight lives in Progress › Body
    pg.click('#effort-seg [data-v="rpe"]'); pg.click('#theme-seg [data-v="light"]')
    pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(200)
    pg.evaluate("""() => { const d = window.__liftlog.db; d.planCustom['5'] = d.planCustom['5'] || {}; d.planCustom['5']['1'] = { title: 'My push', exercises: [{ id: 'barbell-bench-press', sets: 4, reps: '6-8', superset: 'a' }, { id: 'incline-dumbbell-press', sets: 3, reps: '8-10', superset: 'a' }] }; d.settings.plan_days = 5; window.__liftlog.save(); }""")
    ref = MEM(pg)
    parts = lambda d: {'sets': d['sets'], 'sessions': d['sessions'], 'exercises': d['exercises'], 'bodyweight': d['bodyweight'], 'planCustom': d['planCustom'],
                       'settings': {k: d['settings'][k] for k in ('unit', 'plan_days', 'goal', 'level', 'theme', 'effort', 'rest_secs', 'weekly_target')}}
    check(any(e['name'] == 'My Landmine Press' for e in ref['exercises']) and ref['bodyweight'] and ref['planCustom'].get('5'), 'test data has a custom exercise, body weight, custom plan and settings')
    pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(200)
    with pg.expect_download() as dl: pg.click('#export-json')
    bk = json.load(open(dl.value.path()))
    check(parts(bk) == parts(ref), 'POLISH 3: full JSON backup = workout history + My exercises + body weight + plan + settings')
    snap = pg.evaluate("window.__liftlog.flush().then(() => LLStore.snapshot('Test', JSON.stringify(window.__liftlog.db), {})).then(r => LLStore.getSnapshot(r.id)).then(r => JSON.parse(r.json))")
    check(parts(snap) == parts(ref), 'POLISH 3: a snapshot holds all of it too')
    open('/tmp/v101-backup.json', 'w').write(json.dumps(bk))
    # FIX 14: erase → in-app "Are you sure?" mentioning the snapshot; snapshot really saved; FIX 1: restore it
    pg.click('#wipe-btn'); pg.wait_for_selector('#cf-msg'); msg = pg.inner_text('#cf-msg')
    check('Are you sure?' in msg and 'snapshot' in msg, 'FIX 14: Erase asks "Are you sure?" and says a backup snapshot is saved first')
    pg.click('#cf-no'); pg.wait_for_timeout(200); check(len(MEM(pg)['sets']) == len(ref['sets']), 'Cancel erases nothing')
    pg.click('#wipe-btn'); pg.wait_for_selector('#cf-yes'); pg.click('#cf-yes'); pg.wait_for_timeout(700)
    snaps = pg.evaluate('window.__liftlog.snapshots()')
    check(len(MEM(pg)['sets']) == 0 and snaps and snaps[0]['reason'] == 'Before erasing everything', 'erase saves the snapshot first, then erases')
    pg.wait_for_selector('#snap-list .snap'); check(pg.locator('#snap-list .snap').count() >= 1 and 'Before erasing' in pg.inner_text('#snap-list'), 'FIX 2: Settings lists the snapshots right away')
    pg.click(f'#snap-list [data-restore="{snaps[0]["id"]}"]'); pg.wait_for_selector('#cf-yes'); pg.click('#cf-yes'); pg.wait_for_timeout(800)
    check(parts(MEM(pg)) == parts(ref), 'FIX 1: Restore actually restores that snapshot (history, exercises, body weight, plan, settings)')
    ctx.close()
    # Replace + Merge into a brand-new phone
    for mode in ('replace', 'merge'):
        ctx, pg, ca = fresh(b, now=MON)
        pg.click('.tabs [data-tab="settings"]'); pg.set_input_files('#import-file', '/tmp/v101-backup.json'); pg.wait_for_selector('#imp-' + mode)
        pg.click('#imp-' + mode); pg.wait_for_timeout(700)
        got = parts(MEM(pg))
        if mode == 'replace': check(got == parts(ref), 'POLISH 3: Replace import brings back everything exactly')
        else:
            same = {k: got[k] == parts(ref)[k] for k in ('sets', 'sessions', 'bodyweight', 'planCustom')}
            check(all(same.values()) and any(e['name'] == 'My Landmine Press' for e in got['exercises']), 'POLISH 3: Merge into a fresh phone brings history, My exercises, body weight and the plan: ' + json.dumps(same))
        pg.reload(wait_until='networkidle'); ready(pg)
        check(parts(MEM(pg))['sets'] == parts(ref)['sets'], f'{mode}: imported data survives a reload')
        check(not ca, f'no console errors ({mode}): ' + json.dumps(ca[:3])); ctx.close()

    # ===== FIX 2: snapshots saved while on localStorage still show after IndexedDB opens; no stale "No snapshots yet" =====
    ctx, pg, ca = fresh(b, now=MON)
    pick(pg, 'Squat'); log(pg, 185, 5); skip_rest(pg)
    pg.evaluate("""() => localStorage.setItem('liftlog.snaps', JSON.stringify([{ id: 'snap-ls1', at: new Date(Date.now() - 3600e3).toISOString(), reason: 'Saved on localStorage', bytes: 10, hash: 'x', workouts: 1, sets: 1, json: localStorage.getItem('liftlog.v1') }]))""")
    pg.click('.tabs [data-tab="settings"]')
    for _ in range(5): pg.evaluate("document.querySelector('.tabs [data-tab=home]').click(); document.querySelector('.tabs [data-tab=settings]').click()")
    pg.wait_for_timeout(800)
    check('Saved on localStorage' in pg.inner_text('#snap-list') and 'No snapshots yet' not in pg.inner_text('#snap-list'), 'FIX 2: snapshot list reads IndexedDB + localStorage and never shows a stale empty state')
    ctx.close()

    # ===== FIX 13: an IndexedDB hiccup with a good localStorage copy shows no "blocking storage" warning =====
    ctx, pg, ca = fresh(b, now=MON)
    pg.evaluate("""() => { const o = IDBObjectStore.prototype.put; let n = 0; IDBObjectStore.prototype.put = function (...a) { if (n++ < 1) throw new DOMException('closing', 'InvalidStateError'); return o.apply(this, a); }; }""")
    pick(pg, 'Deadlift'); log(pg, 225, 5); pg.wait_for_timeout(500)
    toasts = pg.inner_text('#toast')
    idb = pg.evaluate("window.__liftlog.flush().then(() => new Promise(res => { const r = indexedDB.open('liftlog'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('state'); g.onsuccess = () => res(JSON.parse(g.result.json).sets.length); }; }))")
    check('blocking storage' not in toasts and idb == 1, f'FIX 13: no false "blocking storage" toast; the write is retried and lands in IndexedDB ({idb} set)')
    ctx.close()

    # ===== FIX 10: Goal & level opens a compact editor =====
    ctx, pg, ca = fresh(b, now=MON)
    pg.click('.tabs [data-tab="settings"]'); pg.click('#redo-onboard'); pg.wait_for_selector('#sheet:not(.hidden) .gl-opt')
    check(pg.locator('#onboard').is_hidden() and pg.locator('#sheet .gl-opt').count() == 7, 'FIX 10: Goal & level opens a compact sheet, not the 4-step wizard')
    pg.click('#sheet [data-goal="strength"]'); pg.click('#sheet [data-level="advanced"]'); pg.click('#gl-save'); pg.wait_for_timeout(200)
    st = MEM(pg)['settings']
    check(st['goal'] == 'strength' and st['level'] == 'advanced' and st['plan_days'] == 5 and 'Get stronger' in pg.inner_text('#goal-line'), 'saving updates goal + level only (plan untouched): ' + pg.inner_text('#goal-line'))
    check(not ca, 'no console errors (goal): ' + json.dumps(ca[:3])); ctx.close()

    # ===== FIX 7: times use the device's local time (no-DST and DST zones) =====
    for tz, local in (('America/Dawson_Creek', datetime(2026, 11, 14, 7, 5)), ('America/Los_Angeles', datetime(2026, 7, 14, 7, 5)), ('America/Los_Angeles', datetime(2026, 11, 14, 7, 5)), ('Europe/Berlin', datetime(2026, 3, 30, 7, 5))):
        iso = local.replace(tzinfo=ZoneInfo(tz)).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
        ctx = new_ctx(b, tz=tz); pg = ctx.new_page(); pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg)
        pick(pg, 'Curl'); log(pg, 30, 10); skip_rest(pg); hide_toast(pg)
        pg.evaluate("iso => { const d = window.__liftlog.db; d.sets[0].logged_at = iso; window.__liftlog.save(); }", iso)
        pg.click('.tabs [data-tab="home"]'); pg.locator('#today .set').first.click(); pg.click('#today [data-qa="edit"]'); pg.wait_for_selector('#sheet .set-time')
        shown = pg.inner_text('#sheet .set-time'); pg.click('#sheet-back')
        pg.click('.tabs [data-tab="settings"]')
        with pg.expect_download() as dl: pg.click('#export-btn')
        csvt = open(dl.value.path()).read().splitlines()[1].split(',')[1]
        check(shown.replace('\u202f', ' ') == '7:05 AM' and csvt == '07:05', f'FIX 7: a set logged at 7:05 local shows 7:05 AM in {tz} ({local:%b %d}, {iso}): "{shown}", CSV {csvt}')
        ctx.close()

    # ===== POLISH 4: offline picture fallback (images unreachable) =====
    ctx = new_ctx(b, now=MON, service_workers='block'); pg = ctx.new_page(); ca = []; watch(pg, ca)  # pictures not cached + no signal
    ctx.route(re.compile(r'.*/images/exercises(-lg)?/.*'), lambda route: route.abort())
    pg.goto(BASE, wait_until='networkidle'); ready(pg); onboard(pg); pg.evaluate('window.__liftlog.openQuickLog()'); pg.wait_for_timeout(800)  # v2.1.0: today's plan list is on the Quick log screen
    phs = pg.locator('#today-plan .img-ph')
    check(phs.count() >= 3 and pg.evaluate("[...document.querySelectorAll('#today-plan img.img-bad')].every(i => getComputedStyle(i).visibility === 'hidden')"), f'POLISH 4: broken pictures are hidden and replaced by text placeholders ({phs.count()})')
    check(len(phs.first.inner_text().strip()) > 3 and 'offline' in phs.first.inner_text().lower(), 'placeholder shows the exercise name: ' + phs.first.inner_text().replace('\n', ' · '))
    pg.evaluate('window.scrollTo(0, document.querySelector("#today-plan").offsetTop - 140)'); pg.wait_for_timeout(300)
    pg.screenshot(path=SHOTS + '71-image-placeholder.png')
    pg.locator('#today-plan [data-zoom]:visible').first.click(); pg.wait_for_timeout(800)
    check(pg.locator('#viewer .img-ph').count() >= 1, 'dynamically rendered viewer images fall back too (after trying the small copy)')
    inline = pg.evaluate("[...document.querySelectorAll('[onerror]')].length")
    check(inline == 0, 'no inline onerror handlers (CSP-safe; attached in JS)')
    ctx.close()

    b.close()

print(f'\n{len(ok)} passed, {len(errs)} failed')
for e in errs: print('  FAIL', e)
sys.exit(1 if errs else 0)
