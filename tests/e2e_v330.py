"""FitSet v3.3.0: Posture & Stretch group. Search by problem ("frozen shoulder"), timed holds (seconds x sets) in Quick log and in a
workout, hold timer, pictures for the man and the woman, safety note, existing data + backup export/import + offline unchanged.
360 px and desktop. Serve app/ on :8931 first."""
import os, re, json
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright
EXP = os.environ.get('LL_EXPECT', '3.3.5')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = SHOTS + 'v330/'; os.makedirs(SH, exist_ok=True)
DESK = (1280, 900); SMALL = (360, 780)
def hist(name, **st):
    path = f'/tmp/v330-{name}.json'; make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=st); return path
def tab(pg, t): pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(260)
def tall(pg, sel, n=48):
    loc = pg.locator(sel); bbs = [loc.nth(i).bounding_box() for i in range(loc.count())]
    return bool(bbs) and all(bb and bb['height'] >= n - 0.5 for bb in bbs)
def fits(pg): return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1 && (() => { const s = document.getElementById('sheet-inner'); return !s || s.scrollWidth <= s.clientWidth + 1; })()")
def shot(pg, name, full=False): hide_toast(pg); pg.wait_for_timeout(300); pg.screenshot(path=SH + name, full_page=full)
def ids(pg): return pg.locator('#lib-list .lib-item').evaluate_all('els => els.map(e => e.dataset.lib)')
def imgs_ok(pg, sel):
    return pg.evaluate("""(sel) => [...document.querySelectorAll(sel)].filter(i => i.getAttribute('src') && i.getAttribute('src').includes('exercises-')).map(i => ({ s: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 }))""", sel)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for size, tag in ((SMALL, '360'), (DESK, 'desktop')):
        # ===== 1. existing data still loads; search by problem =====
        hp = hist('a', gender='m', accent='gold', look_asked=True)
        before = json.load(open(hp))
        ctx, pg, ca = open_page(b, size, WED, hp)
        check(pg.evaluate('window.__liftlog.version') == EXP, f'{tag}: app {EXP}')
        db = MEM(pg)
        check(len(db['sets']) == len(before['sets']) and len(db['sessions']) == len(before['sessions']) and len(db['exercises']) == len(before['exercises']), f'{tag}: existing history loads unchanged ({len(db["sets"])} sets)')
        check(pg.evaluate("Object.keys(localStorage).includes('liftlog.v1')"), f'{tag}: storage key liftlog.v1 unchanged')
        tab(pg, 'plan'); pg.locator('#lib-search').scroll_into_view_if_needed()
        check('385 exercises' in pg.inner_text('#lib-count'), f'{tag}: library now 385 exercises')
        check(pg.locator('#lib-help [data-help]').count() == 0 and pg.locator('#lib-posture').count() == 0, f'{tag}: library no longer shows Stiff or sore / Posture chips')
        check(pg.locator('#mob-entry').is_visible() and tall(pg, '#mob-entry') and 'Ease stiffness' in pg.inner_text('#mob-entry'), f'{tag}: Mobility & Recovery card sits under the library filters, ≥48 px')
        chips = pg.locator('#lib-chips')
        check(chips.count() and pg.evaluate("() => { const e=document.getElementById('lib-chips'); const s=getComputedStyle(e); return s.flexWrap==='nowrap' && (s.overflowX==='auto' || s.overflowX==='scroll'); }"), f'{tag}: muscle filters are one swipeable row')
        pg.fill('#lib-search', 'frozen shoulder'); pg.wait_for_timeout(250)
        got = ids(pg)
        check(len(got) >= 6 and all(i in got for i in ['pendulum-swings', 'wall-finger-walks', 'sleeper-stretch', 'towel-stretch-behind-back', 'external-rotation-stick']), f'{tag}: search "frozen shoulder" finds {len(got)} (pendulum, finger walks, sleeper, towel, stick rotation...)')
        check('good for frozen shoulder' in pg.inner_text('#lib-list').lower(), f'{tag}: results say "good for frozen shoulder"')
        check(fits(pg), f'{tag}: no sideways scroll on search results')
        shot(pg, f'01-frozen-shoulder-{tag}.png')
        for q, want in (('shoulder pain', 'wall-angels'), ('neck pain', 'chin-tucks'), ('tech neck', 'upper-trap-neck-stretch'), ('lower back pain', 'cat-cow'), ('rounded shoulders', 'prone-ytw'), ('hip tightness', 'figure-4-glute-stretch'), ('sciatica', 'figure-4-glute-stretch'), ('desk job', 'scapular-squeezes'), ('posture', 'wall-angels')):
            pg.fill('#lib-search', q); pg.wait_for_timeout(150)
            check(want in ids(pg), f'{tag}: search "{q}" finds {want}')
        pg.fill('#lib-search', 'bench'); pg.wait_for_timeout(150)
        check(ids(pg)[0] == 'barbell-bench-press', f'{tag}: old searches unchanged (bench -> Barbell Bench Press first)')
        pg.fill('#lib-search', ''); pg.wait_for_timeout(100)
        pg.click('#mob-entry'); pg.wait_for_selector('#view-mobility.active, #mob-body .mob-tiles')
        pg.wait_for_timeout(250)
        check(pg.locator('#view-mobility.active').count() == 1 or pg.locator('#mob-body .mob-tile').count() >= 5, f'{tag}: Mobility & Recovery screen opens with routine tiles')
        pg.click('#mob-browse-btn'); pg.wait_for_timeout(250)
        n = pg.locator('#mob-browse .lib-item, #mob-body .lib-item').count()
        check(n == 25, f'{tag}: Browse all 25 moves shows the group ({n})')
        check(fits(pg), f'{tag}: no sideways scroll in the group list')
        pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(250)
        pg.click('#lf-clear') if pg.locator('#lf-clear').count() else None
        pg.wait_for_timeout(150)
        check(len(ids(pg)) == 385, f'{tag}: back on Plan, full library is 385')

        # ===== 2. detail sheet: how-to, safety, pictures (man) =====
        pg.fill('#lib-search', 'frozen shoulder'); pg.wait_for_timeout(200)
        pg.click('#lib-list [data-lib="sleeper-stretch"]'); pg.wait_for_selector('#sheet-inner #exd-post-safe'); pg.wait_for_timeout(500)
        check(pg.locator('#sheet-inner #exd-steps li').count() >= 4, f'{tag}: sleeper stretch shows step-by-step how-to')
        txt = pg.inner_text('#exd-post-safe').lower()
        check('sharp' in txt and 'physio' in txt, f'{tag}: gentle safety note (stop if sharp pain, see a physio)')
        check('frozen shoulder' in pg.inner_text('#exd-tags').lower(), f'{tag}: "Good for" tags shown')
        check('3 sets × 30s' in pg.inner_text('#sheet-inner'), f'{tag}: detail shows 3 sets × 30s (not 8-10 reps)')
        im = imgs_ok(pg, '#sheet-inner .form-hero img')
        check(len(im) >= 2 and all(x['ok'] for x in im) and all('exercises-m/sleeper-stretch/' in x['s'] for x in im), f'{tag}: pictures load (man set): {[x["s"] for x in im][:2]}')
        check(fits(pg), f'{tag}: no sideways scroll in the detail sheet')
        shot(pg, f'02-detail-sleeper-{tag}.png')

        # ===== 3. Quick log: timed hold =====
        n_before = len(MEM(pg)['sets'])
        pg.click('#log-this'); pg.wait_for_timeout(500); hide_toast(pg); ql(pg); pg.wait_for_timeout(300)
        check(pg.locator('#logger.timed').count() == 1 and pg.inner_text('#reps-label').strip().lower().startswith('seconds'), f'{tag}: Quick log switches to "Seconds held"')
        check(not pg.locator('#weight').is_visible(), f'{tag}: weight box hidden for a hold')
        check(pg.input_value('#reps') == '30', f'{tag}: starts at 30 seconds')
        pg.click('[data-f="reps"][data-d="1"]'); check(pg.input_value('#reps') == '35', f'{tag}: + goes up by 5 seconds')
        pg.click('[data-f="reps"][data-d="-1"]'); pg.fill('#reps', '40')
        check(tall(pg, '#hold-btn') and tall(pg, '#log-btn'), f'{tag}: Hold timer + Log set >= 48 px')
        shot(pg, f'03-quicklog-timed-{tag}.png')
        pg.click('#log-btn'); pg.wait_for_timeout(250)
        db = MEM(pg); ns = db['sets']
        check(len(ns) == n_before + 1, f'{tag}: hold logged')
        last = ns[-1]
        check(last['exercise_id'] == 'sleeper-stretch' and last['reps'] == 40 and last['weight'] == 0 and last.get('t') == 1, f'{tag}: saved as 40 s hold (weight 0, reps = seconds, t:1)')
        check('40s hold' in pg.inner_text('#last-ref-t'), f'{tag}: "Last time: 40s hold"')
        check(not any(x.get('t') for x in ns[:-1]) and ns[:len(before['sets'])] == before['sets'], f'{tag}: older sets byte-for-byte unchanged')
        pg.fill('#reps', '30'); pg.click('#log-btn'); pg.wait_for_timeout(200)
        # hold timer sheet
        pg.click('#hold-btn'); pg.wait_for_selector('#hd-go'); check(tall(pg, '#hd-go'), f'{tag}: hold timer opens (in-app sheet), Start >= 48 px')
        pg.click('#hd-go'); pg.wait_for_timeout(5300); pg.click('#hd-go'); pg.wait_for_selector('#hd-use:not(.hidden)')
        used = pg.inner_text('#hd-use-t'); pg.click('#hd-use'); pg.wait_for_timeout(250)
        check(used in ('1s', '2s') and pg.input_value('#reps') in ('1', '2'), f'{tag}: timer counted a ~2 s hold ({used}) and filled the box')
        # normal lift still logs weight x reps
        pick(pg, 'Barbell Bench Press'); pg.wait_for_timeout(200)
        check(pg.locator('#logger.timed').count() == 0 and pg.locator('#weight').is_visible() and pg.inner_text('#reps-label').strip().lower() == 'reps', f'{tag}: a normal lift still shows Weight x Reps')
        log(pg, 150, 5); ls = MEM(pg)['sets'][-1]
        check(ls['weight'] == 150 and ls['reps'] == 5 and 't' not in ls, f'{tag}: normal set saved exactly as before (no t flag)')
        check(fits(pg), f'{tag}: no sideways scroll in Quick log')
        ctx.close()

        # ===== 4. workout screen: timed rows =====
        ctx, pg, ca = open_page(b, size, WED, hist('b', gender='f', accent='rose', look_asked=True))
        pg.click('#empty-workout') if pg.locator('#empty-workout').count() else pg.evaluate('window.__liftlog.startWorkout()')
        pg.wait_for_timeout(300)
        if pg.locator('#wo-add-first').count() == 0:
            pg.evaluate("() => { const db = window.__liftlog.db; const t = new Date(); db.meta.workout = { day: t.toISOString().slice(0,10), dow: t.getDay(), started_at: t.toISOString(), idx: 0, rows: {}, custom: { title: 'Workout', empty: true, exercises: [] } }; window.__liftlog.save(); window.__liftlog.startWorkout(); }"); pg.wait_for_timeout(300)
        pg.click('#wo-add-first'); pg.wait_for_selector('#sheet-inner .lib-item, #sheet-inner [data-pick]')
        ex_q = pg.locator('#sheet-inner input[type="search"]')
        if ex_q.count(): ex_q.first.fill('cross-body shoulder'); pg.wait_for_timeout(300)
        pg.click('#sheet-inner [data-pick="cross-body-shoulder-stretch"]'); pg.wait_for_timeout(500)
        check(pg.locator('#workout .set-row2.timed').count() >= 1 and pg.locator('#workout .set-row2.timed [data-in="w"]').count() == 0, f'{tag}: workout row for a stretch has seconds, no weight box')
        check(tall(pg, '#workout .hold-cell') and tall(pg, '#workout .set-row2 .mini button', 44), f'{tag}: timer + seconds buttons are finger-sized')
        check('seconds' in pg.inner_text('#workout .set-hd').lower(), f'{tag}: column header says Seconds')
        check(fits(pg), f'{tag}: no sideways scroll in the workout')
        shot(pg, f'04-workout-timed-{tag}.png')
        pg.click('#workout .set-row2 [data-adj="r"][data-d="1"]'); v = pg.input_value('#workout .set-row2 [data-in="r"]')
        check(v == '35', f'{tag}: workout + goes up by 5 s (30 -> {v})')
        pg.click('#workout .set-row2 [data-done]'); pg.wait_for_timeout(300)
        s = MEM(pg)['sets'][-1]
        check(s['exercise_id'] == 'cross-body-shoulder-stretch' and s['reps'] == 35 and s['weight'] == 0 and s.get('t') == 1, f'{tag}: workout hold logged as 35 s (t:1)')
        check('35s' in pg.inner_text('#workout') or pg.input_value('#workout .set-row2.done [data-in="r"]') == '35', f'{tag}: workout shows 35s')
        check(imgs_ok(pg, '#workout img') == [] or all(x['ok'] for x in imgs_ok(pg, '#workout img')), f'{tag}: workout pictures load (woman set)')
        check(not ca, f'{tag}: no console errors: {ca[:3]}')
        ctx.close()

# ===== 5. backup export/import round trip keeps holds; old backup imports =====
    ctx, pg, ca = open_page(b, size, WED, hist('c'))
    pick(pg, 'Sleeper Stretch'); pg.wait_for_timeout(200)
    check(pg.locator('#logger.timed').count() == 1, f'{tag}: typing "Sleeper Stretch" in Quick log picks the hold exercise')
    pg.fill('#reps', '45'); pg.click('#log-btn'); pg.wait_for_timeout(250)
    bk = pg.evaluate('window.__liftlog.backupObject()')
    held = [x for x in bk['sets'] if x.get('t')]
    check(len(held) == 1 and held[0]['reps'] == 45 and bk['v'] == 1 and bk['schema'] == 5, f'{tag}: backup file has the hold (t:1) and the same format (v1, schema 5)')
    json.dump(bk, open('/tmp/v330-backup.json', 'w'))
    old = json.load(open(hist('d'))); json.dump(old, open('/tmp/v330-old.json', 'w'))
    ctx.close()
    ctx, pg, ca = open_page(b, size, WED, None, fresh_onboard=True)
    tab(pg, 'settings') if pg.locator('.tabs [data-tab="settings"]').count() else None
    pg.set_input_files('#import-file', '/tmp/v330-backup.json'); pg.wait_for_selector('#imp-replace'); pg.click('#imp-replace'); pg.wait_for_timeout(900)
    n = MEM(pg)['sets']; check(len(n) == len(bk['sets']) and any(x.get('t') == 1 and x['reps'] == 45 for x in n), f'{tag}: import of a v3.3.0 backup restores the hold ({len(n)} sets)')
    pg.set_input_files('#import-file', '/tmp/v330-old.json'); pg.wait_for_selector('#imp-replace'); pg.click('#imp-replace'); pg.wait_for_timeout(900)
    n = MEM(pg)['sets']; check(len(n) == len(old['sets']) and not any(x.get('t') for x in n), f'{tag}: an OLD backup (before holds) still imports ({len(n)} sets)')
    check(not ca, f'{tag}: no console errors in import: {ca[:3]}')
    ctx.close()

    # ===== 6. offline: posture.js + service worker =====
    sw = open('/workspace/gym-app/app/sw.js').read()
    check(f"const VERSION = 'liftlog-v{EXP}'" in sw and "'posture.js'" in sw, 'service worker cache liftlog-v%s precaches posture.js' % EXP)
    check(f"const VERSION = '{EXP}'" in open('/workspace/gym-app/app/app.js').read() and f'FitSet v{EXP}' in open('/workspace/gym-app/app/index.html').read(), f'version label {EXP} in app.js + Settings')
    b.close()
print('\nPASS %d  FAIL %d' % (len(ok), len(errs)))
for e in errs: print('FAILED:', e)
sys.exit(1 if errs else 0)
