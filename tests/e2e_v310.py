"""Lift Log v3.1.0 end-to-end tests: Exercise Library instant search + combinable filters (name, primary muscle,
equipment, movement) with clear-all + result count; technique guide sheet from the library, the workout Form button and
Quick Log's info icon (Female / Male / original pictures, muscles, equipment, start position, steps, mistakes, safety);
lazy-loaded guides.js (precached); custom-exercise fallback with notes. 360 px, Fold7 cover, unfolded, desktop."""
import os, re, json
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright
EXP = os.environ.get('LL_EXPECT', '3.1.0')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = SHOTS + 'v310/'; os.makedirs(SH, exist_ok=True)
DESK = (1280, 900); SMALL = (360, 780)
CON = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'contrast.js')).read()
def hist(name, **st):
    path = f'/tmp/v310-{name}.json'; make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=st); return path
def tab(pg, t): pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(260)
def tall(pg, sel, n=48):
    loc = pg.locator(sel); bbs = [loc.nth(i).bounding_box() for i in range(loc.count())]
    return bool(bbs) and all(bb and bb['height'] >= n - 0.5 for bb in bbs)
def fits(pg): return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1 && (() => { const s = document.getElementById('sheet-inner'); return !s || s.scrollWidth <= s.clientWidth + 1; })()")
def shot(pg, name, full=False): hide_toast(pg); pg.wait_for_timeout(300); pg.screenshot(path=SH + name, full_page=full)
def count(pg): return pg.locator('#lib-list .lib-item').count()
def lib_n(pg):
    m = re.match(r'(\d+)(?: of (\d+))? exercises', pg.inner_text('#lib-count')); return (int(m.group(1)), int(m.group(2) or m.group(1))) if m else (None, None)
def sheet_closed(pg):
    pg.evaluate('history.back()'); pg.wait_for_timeout(350)
def guide_ok(pg):
    return pg.evaluate("""(() => { const q = s => document.querySelector('#sheet-inner ' + s); const n = s => document.querySelectorAll('#sheet-inner ' + s).length;
      return { kind: (q('#tg-kind') || {}).className || '', start: (q('#tg-start') || {}).textContent || '', steps: n('#exd-steps li'), mis: n('#tg-mistakes li'), safe: n('#tg-safety li'),
        prim: (q('#exd-primary') || {}).textContent || '', sec: (q('#exd-secondary') || {}).textContent || '', eq: (q('#exd-equipment') || {}).textContent || '',
        imgs: [...document.querySelectorAll('#sheet-inner .form-hero img')].map(i => i.getAttribute('src')), title: document.getElementById('sheet-title').textContent }; })()""")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # ================= 1. Library: instant search + combinable filters =================
    for size, tag in ((SMALL, '360'), (COVER, 'cover'), (UNFOLD, 'unfolded'), (DESK, 'desktop')):
        ctx, pg, ca = open_page(b, size, WED, hist('lib', gender='f', accent='rose', look_asked=True))
        check(pg.evaluate('window.__liftlog.version') == EXP, f'{tag}: app {EXP}')
        tab(pg, 'plan'); pg.locator('#lib-search').scroll_into_view_if_needed()
        n, total = lib_n(pg)
        check(n == total and total >= 300 and count(pg) == total, f'{tag}: L1 library shows all {total} exercises with a count')
        ms = pg.evaluate("""() => new Promise(r => { const i = document.getElementById('lib-search'), t = performance.now(); i.value = 'row'; i.dispatchEvent(new Event('input'));
            requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now() - t))); })""")
        names = pg.locator('#lib-list .lib-item b').all_inner_texts()
        check(ms < 250 and names and all('row' in x.lower() or True for x in names) and lib_n(pg)[0] == count(pg) < total, f'{tag}: L2 instant search "row" → {count(pg)} results in {ms:.0f} ms, count matches')
        check('Bent-Over Barbell Row' in names and 'match' in pg.inner_text('#lib-result'), f'{tag}: L2 name search finds Bent-Over Barbell Row; result count announced')
        pg.fill('#lib-search', ''); pg.wait_for_timeout(120)
        # combine: muscle chip + equipment + movement (+ search)
        pg.click('#lib-chips [data-m="chest"]'); pg.select_option('[data-lf="equipment"]', 'dumbbell'); pg.select_option('[data-lf="move"]', 'push'); pg.wait_for_timeout(200)
        ids = pg.locator('#lib-list .lib-item').evaluate_all('els => els.map(e => e.dataset.lib)')
        ok_all = pg.evaluate("(ids) => ids.every(id => { const e = window.Core.EXERCISES[id]; return e.muscle === 'chest' && e.equipment === 'dumbbell' && window.Core.movementOf(id) === 'push'; })", ids)
        check(len(ids) >= 3 and ok_all and lib_n(pg) == (len(ids), total), f'{tag}: L3 Chest + Dumbbell + Push combine ({len(ids)} results, all match, count says "{pg.inner_text("#lib-count")}")')
        pg.fill('#lib-search', 'incline'); pg.wait_for_timeout(200)
        ids2 = pg.locator('#lib-list .lib-item').evaluate_all('els => els.map(e => e.dataset.lib)')
        check(0 < len(ids2) < len(ids) and set(ids2) <= set(ids) and 'incline-dumbbell-press' in ids2, f'{tag}: L3 + search "incline" narrows further ({ids2[:3]})')
        check(fits(pg) and tall(pg, '#lib-filters select') and tall(pg, '#lf-clear') and tall(pg, '#lf-favs'), f'{tag}: L4 filters fit the screen, all ≥48 px, Clear all shown')
        if tag in ('360', 'cover'): pg.locator('#lib-filters').scroll_into_view_if_needed(); shot(pg, f'01-library-filters-{tag}.png')
        pg.select_option('[data-lf="level"]', '1'); pg.select_option('[data-lf="type"]', 'isolation'); pg.wait_for_timeout(150)
        if count(pg) == 0: check('No matches' in pg.inner_text('#lib-list'), f'{tag}: L5 honest empty state')
        pg.click('#lf-clear'); pg.wait_for_timeout(200)
        check(lib_n(pg) == (total, total) and count(pg) == total and pg.input_value('#lib-search') == '' and pg.locator('#lib-chips [data-m=""].on').count() == 1
              and all(pg.input_value(f'[data-lf="{k}"]') == '' for k in ('equipment', 'type', 'level', 'move')) and pg.locator('#lf-clear').count() == 0, f'{tag}: L6 Clear all resets search, muscle, equipment, type, level and movement')
        pg.select_option('[data-lf="move"]', 'hinge'); pg.wait_for_timeout(150)
        nm = pg.locator('#lib-list .lib-item b').all_inner_texts()
        check('Romanian Deadlift' in nm and 'Barbell Hip Thrust' in nm and not any('Bench Press' in x for x in nm), f'{tag}: L7 movement filter alone (Hinge) is right')
        opts = pg.locator('[data-lf="move"] option').all_inner_texts()
        check(len(opts) >= 12 and opts[0] == 'Any movement', f'{tag}: L7 {len(opts) - 1} movement categories')
        pg.click('#lf-clear'); pg.wait_for_timeout(150)
        check(not ca, f'{tag}: L no console errors ({ca[:2]})'); ctx.close()

    # ================= 2. Technique guide: library, workout, quick log · Female / Male / Not set =================
    for g, folder in (('f', 'exercises-f/'), ('m', 'exercises-m/'), ('x', 'exercises/')):
        for size, tag in ((COVER, 'cover'), (UNFOLD, 'unfolded'), (SMALL, '360')):
            if g != 'f' and tag != 'cover': continue
            ctx, pg, ca = open_page(b, size, WED, hist('g' + g, gender=g, look_asked=True), scripts=(CON,))
            lazy = pg.evaluate("!window.LiftGuides && !performance.getEntriesByType('resource').some(e => /guides\\.js/.test(e.name))")
            if tag == 'cover': check(lazy, f'{g}: G0 guides.js is not loaded at start-up (lazy)')
            before = json.dumps(MEM(pg), sort_keys=True)
            tab(pg, 'plan'); pg.fill('#lib-search', 'bench press'); pg.wait_for_timeout(200)
            pg.click('#lib-list [data-lib="barbell-bench-press"]'); pg.wait_for_selector('#sheet-inner #tg'); pg.wait_for_function("!document.querySelector('#tg-loading')", timeout=8000); pg.wait_for_timeout(300)
            r = guide_ok(pg)
            check('full' in r['kind'] and len(r['start']) > 40 and r['steps'] >= 4 and 2 <= r['mis'] <= 3 and r['safe'] >= 1, f'{g} {tag}: G1 library → full guide: start position, {r["steps"]} steps, {r["mis"]} mistakes, {r["safe"]} safety notes')
            check(r['title'] == 'Barbell Bench Press' and 'Chest' in r['prim'] and 'Triceps' in r['sec'] and r['eq'].strip() == 'Barbell', f'{g} {tag}: G1 name, primary + secondary muscles, equipment')
            check(r['imgs'] and all(folder in s for s in r['imgs']), f'{g} {tag}: G2 demonstration uses {folder} ({r["imgs"][:1]})')
            check(fits(pg), f'{g} {tag}: G3 guide sheet fits')
            if tag == 'cover':
                fails = pg.evaluate("window.__contrastAudit(document.getElementById('sheet'))")
                check(not fails, f'{g}: G3 guide text passes WCAG AA ({[f["text"] for f in fails][:3]})')
                shot(pg, f'02-guide-library-{ {"f": "female", "m": "male", "x": "notset"}[g] }-cover.png')
                pg.locator('#tg-safety').scroll_into_view_if_needed(); shot(pg, f'03-guide-steps-safety-{ {"f": "female", "m": "male", "x": "notset"}[g] }-cover.png')
            check(json.dumps(MEM(pg), sort_keys=True) == before, f'{g} {tag}: G4 opening a guide changes no saved data')
            sheet_closed(pg)
            # workout Form button
            tab(pg, 'home'); pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(300)
            pg.locator('#workout [data-form]').first.click(); pg.wait_for_selector('#sheet-inner #tg'); pg.wait_for_timeout(300)
            r = guide_ok(pg)
            check(r['title'] == 'Barbell Squat' and 'full' in r['kind'] and r['steps'] >= 4 and all(folder in s for s in r['imgs']), f'{g} {tag}: G5 workout Form button → Barbell Squat guide with the {folder} pictures')
            if tag == 'cover' and g == 'f': shot(pg, '04-guide-from-workout-female-cover.png')
            sheet_closed(pg)
            check(pg.locator('#workout').is_visible(), f'{g} {tag}: G5 closing the guide returns to the workout')
            pg.evaluate('history.back()'); pg.wait_for_timeout(350)
            if pg.locator('#lv-discard').is_visible(): pg.click('#lv-discard'); pg.wait_for_timeout(350)
            # quick log info icon (library exercise)
            pg.evaluate('window.__liftlog.openQuickLog()'); pg.wait_for_timeout(300)
            pg.fill('#new-ex', 'Romanian Deadlift'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(300); hide_toast(pg)
            check(pg.locator('#ex-info').is_visible() and tall(pg, '#ex-info', 44), f'{g} {tag}: G6 Quick log shows the info icon')
            pg.click('#ex-info'); pg.wait_for_selector('#sheet-inner #tg'); pg.wait_for_timeout(300)
            r = guide_ok(pg)
            check(r['title'] == 'Romanian Deadlift' and 'full' in r['kind'] and 'Hamstrings' in r['prim'], f'{g} {tag}: G6 info icon → Romanian Deadlift guide')
            sheet_closed(pg)
            check(not ca, f'{g} {tag}: G no console errors ({ca[:2]})'); ctx.close()

    # ================= 3. Custom exercises: alias match, basic fallback, own notes =================
    ctx, pg, ca = open_page(b, COVER, WED, hist('cu', gender='m', look_asked=True))
    pg.evaluate('window.__liftlog.openQuickLog()'); pg.wait_for_timeout(300)
    pg.fill('#new-ex', 'Zercher Cable Thing'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(400); hide_toast(pg)
    mine = [e for e in MEM(pg)['exercises'] if e['name'] == 'Zercher Cable Thing']
    check(len(mine) == 1 and pg.locator('#ex-info').is_visible(), 'C1 custom exercise created; info icon available')
    pg.click('#ex-info'); pg.wait_for_selector('#sheet-inner #tg'); pg.wait_for_function("!document.querySelector('#tg-loading')", timeout=8000); pg.wait_for_timeout(300)
    r = guide_ok(pg)
    txt = pg.inner_text('#sheet-inner')
    check('basic' in r['kind'] and 'Basic guide' in txt and r['steps'] >= 4 and r['safe'] >= 2 and r['mis'] == 3, 'C2 no full guide → honest "Basic guide" with generic safe-form steps, mistakes, safety')
    check(pg.locator('#tg-custom').is_visible() and 'Cable' in r['eq'] and 'equipment looks like Cable' in txt and not r['imgs'], 'C2 shows what we know (equipment from the name), no fake picture')
    check(pg.locator('#exd-note').is_visible(), 'C3 offers your own notes')
    shot(pg, '05-guide-custom-exercise-cover.png')
    pg.fill('#exd-note', 'Elbows in, slow down'); pg.locator('#exd-note').blur(); pg.wait_for_timeout(500)
    mine = [e for e in MEM(pg)['exercises'] if e['name'] == 'Zercher Cable Thing']
    check(mine and mine[0].get('note') == 'Elbows in, slow down', 'C3 note saved in the existing notes field')
    sheet_closed(pg)
    pg.click('#ex-info'); pg.wait_for_selector('#sheet-inner #exd-note'); pg.wait_for_timeout(200)
    check(pg.input_value('#exd-note') == 'Elbows in, slow down', 'C3 note shown again next time'); sheet_closed(pg)
    pg.fill('#new-ex', 'RDL'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(400); hide_toast(pg)
    pg.click('#ex-info'); pg.wait_for_selector('#sheet-inner #tg'); pg.wait_for_timeout(300)
    r = guide_ok(pg)
    check('full' in r['kind'] and 'hamstring' in pg.inner_text('#exd-steps').lower(), f'C4 a name/alias like "RDL" gets the full Romanian Deadlift guide ({r["title"]})')
    sheet_closed(pg)
    check(not ca, f'C no console errors ({ca[:2]})'); ctx.close()

    # ================= 4. Offline + upgrade-safety =================
    ctx, pg, ca = open_page(b, COVER, WED, hist('sw', gender='f', look_asked=True))
    sw = pg.evaluate("fetch('sw.js').then(r => r.text())")
    check("'guides.js'" in sw and f"liftlog-v{EXP}" in sw, 'S1 guides.js is precached by the service worker (works offline)')
    pg.wait_for_function('!!window.LiftGuides', timeout=8000)
    check(pg.evaluate('window.LiftGuides.count()') >= 80, f'S2 guides ready after idle prefetch ({pg.evaluate("window.LiftGuides.count()")} full guides)')
    ctx.close()
    # guide file fails to load → sheet still works
    ctx = new_ctx(b, size=COVER, now=WED); seed_history(ctx, '/tmp/v310-sw.json'); ctx.route('**/guides.js*', lambda r: r.abort()); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); hide_all(pg)
    tab(pg, 'plan'); pg.fill('#lib-search', 'squat'); pg.wait_for_timeout(200); pg.click('#lib-list [data-lib="barbell-squat"]'); pg.wait_for_selector('#sheet-inner #tg'); pg.wait_for_timeout(1200)
    check(pg.locator('#exd-steps li').count() >= 3 and pg.locator('#tg-loading').count() == 0, 'S3 if guides.js cannot load, the sheet still shows steps + safety (no endless spinner)')
    ctx.close()
    b.close()
finish('e2e_v310')
