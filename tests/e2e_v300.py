"""Lift Log v3.0.0 end-to-end tests: Dark/Light/System themes + manual colour override, demonstrator pictures in every
view, gender is visual only, WCAG AA text contrast in all 10 theme combinations, honest Progress (dates, units, ranges,
short data), Muscles main/helper breakdown, on-screen keyboard guard, Text size Standard/Large, reduced motion, no
horizontal scroll at 360 px. 360 px, Fold7 cover 412 px, unfolded 884 px, desktop. Screenshots → screenshots/v300/."""
import os, re
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright
EXP = os.environ.get('LL_EXPECT', '3.0.0')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = SHOTS + 'v300/'; os.makedirs(SH, exist_ok=True)
DESK = (1280, 900); SMALL = (360, 780)
CON = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'contrast.js')).read()
FAKE_VV = """(() => { const t = new EventTarget(); t.offsetTop = 0; t.offsetLeft = 0; t.scale = 1; t._kb = 0;
 Object.defineProperty(t, 'height', { get() { return innerHeight - t._kb; } }); Object.defineProperty(t, 'width', { get() { return innerWidth; } });
 Object.defineProperty(window, 'visualViewport', { value: t, configurable: true }); window.__kbOpen = px => { t._kb = px; t.dispatchEvent(new Event('resize')); }; })();"""
def hist(name, weeks=3, **st):
    path = f'/tmp/v300-{name}.json'; make_history(path, end=datetime(2026, 11, 17), weeks=weeks, extra_settings=st); return path
def tab(pg, t): pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(260)
def tall(pg, sel, n=48):
    loc = pg.locator(sel); bbs = [loc.nth(i).bounding_box() for i in range(loc.count())]
    return bool(bbs) and all(bb and bb['height'] >= n - 0.5 for bb in bbs)
def fits(pg): return pg.evaluate("(() => { const w = document.getElementById('workout'); return document.scrollingElement.scrollWidth <= innerWidth + 1 && (!w || w.classList.contains('hidden') || w.scrollWidth <= w.clientWidth + 1); })()")
def shot(pg, name, full=False): hide_toast(pg); pg.wait_for_timeout(300); pg.screenshot(path=SH + name, full_page=full)
def start(pg): pg.click('#start-workout'); pg.wait_for_selector('#workout:not(.hidden)'); pg.wait_for_timeout(350)
def leave_workout(pg):
    pg.evaluate('history.back()'); pg.wait_for_timeout(350)
    if pg.locator('#lv-discard').is_visible(): pg.click('#lv-discard'); pg.wait_for_timeout(350)
def close_ql(pg):
    if pg.locator('.ql-x').is_visible(): pg.click('.ql-x'); pg.wait_for_timeout(350)
def S(pg): return MEM(pg)['settings']
ATTR = "[document.documentElement.dataset.theme || '', document.documentElement.dataset.accent || 'classic']"
PICS = """(g) => { const set = new Set(window.__liftlog_C.genderPicUrls(g).map(u => u.split('/')[2])); const bad = [], seen = [];
  for (const i of document.querySelectorAll('img')) { const r = i.getBoundingClientRect(); if (!r.width) continue; const s = i.getAttribute('src') || ''; const m = s.match(/images\\/(exercises(?:-[a-z]+)?)\\/([^/]+)\\//); if (!m) continue;
    seen.push(m[2]); if (set.has(m[2]) && m[1] !== 'exercises-' + g) bad.push(s);
    const fit = getComputedStyle(i).objectFit; if (fit === 'fill' && i.naturalWidth && Math.abs((r.width / r.height) / (i.naturalWidth / i.naturalHeight) - 1) > 0.04) bad.push('stretched ' + s); }
  return { n: seen.length, gendered: seen.filter(x => set.has(x)).length, bad }; }"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # ================= 1. Themes: Dark / Light / System, auto pairing + manual override =================
    H = hist('m', gender='m', accent='navy', look_asked=True)
    ctx, pg, ca = open_page(b, COVER, WED, H)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'app {EXP}')
    tab(pg, 'settings')
    check(pg.locator('#theme-seg button').all_inner_texts() == ['Dark', 'Light', 'System'] and tall(pg, '#theme-seg button'), 'T1 Theme: Dark / Light / System (≥48 px)')
    pg.emulate_media(color_scheme='light'); pg.click('#theme-seg [data-v="system"]'); pg.wait_for_timeout(200)
    check(S(pg)['theme'] == 'system' and pg.evaluate(ATTR)[0] == 'light', 'T2 System follows a light phone')
    pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(250)
    check(pg.evaluate(ATTR)[0] == 'dark' and S(pg)['theme'] == 'system', 'T2 System switches live when the phone goes dark (setting stays System)')
    check(pg.locator('#theme-seg [data-v="system"].on').count() == 1, 'T2 System button shows as chosen')
    pg.emulate_media(color_scheme='light'); pg.reload(); ready(pg); hide_all(pg)
    check(pg.evaluate(ATTR)[0] == 'light' and pg.evaluate("document.querySelector('meta[name=theme-color]').content") == '#f4f6fb', 'T3 System survives reload (light phone → light, bar colour matches)')
    pg.click('#theme-btn'); pg.wait_for_timeout(150)
    check(S(pg)['theme'] == 'dark' and pg.evaluate(ATTR)[0] == 'dark', 'T4 header sun/moon from System switches to the opposite of what you see')
    tab(pg, 'settings'); pg.click('#theme-seg [data-v="dark"]')
    # auto pairing
    pg.click('#gender-seg [data-v="f"]'); pg.wait_for_timeout(150)
    check(S(pg)['accent'] == 'rose' and pg.evaluate(ATTR)[1] == 'rose' and not S(pg).get('accent_manual'), 'T5 Female pairs Rose Violet automatically')
    check(pg.locator('#accent-match').is_hidden(), 'T5 no "Match my look" while already matched')
    pg.click('#accent-grid [data-a="royal"]'); pg.wait_for_timeout(150)
    check(S(pg)['accent'] == 'royal' and S(pg).get('accent_manual') is True, 'T6 picking another colour theme is remembered as your own choice')
    pg.click('#gender-seg [data-v="m"]'); pg.wait_for_timeout(150)
    check(S(pg)['accent'] == 'royal' and S(pg)['gender'] == 'm' and pg.evaluate(ATTR)[1] == 'royal', 'T6 switching Male keeps your manual Royal Blue')
    check(pg.locator('#accent-match').is_visible() and 'Navy Gold' in pg.inner_text('#accent-match') and tall(pg, '#accent-match'), 'T7 "Match my look (Navy Gold)" offered')
    shot(pg, '01-settings-theme-system-text-size-cover.png')
    pg.click('#accent-match'); pg.wait_for_timeout(150)
    check(S(pg)['accent'] == 'navy' and not S(pg)['accent_manual'] and pg.locator('#accent-match').is_hidden(), 'T7 Match my look → Navy Gold, pairing back on')
    pg.click('#theme-seg [data-v="light"]'); pg.click('#gender-seg [data-v="f"]'); pg.wait_for_timeout(150)
    check(S(pg)['theme'] == 'light' and S(pg)['accent'] == 'rose', 'T8 gender switch never touches Dark/Light/System')
    # fade only when motion is allowed
    pg.evaluate("window.__fades = 0; new MutationObserver(() => { if (document.documentElement.classList.contains('theme-fade')) window.__fades++; }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })")
    pg.click('#theme-seg [data-v="dark"]'); pg.wait_for_timeout(100)
    check(pg.evaluate('window.__fades') >= 1, 'T9 smooth colour cross-fade on theme change')
    pg.wait_for_timeout(500); check(not pg.evaluate("document.documentElement.classList.contains('theme-fade')"), 'T9 fade class cleans itself up')
    pg.reload(); ready(pg); hide_all(pg)
    st = S(pg); check(st['theme'] == 'dark' and st['gender'] == 'f' and st['accent'] == 'rose' and st['unit'] == 'lb', 'T10 all look settings survive a reload')
    check(not ca, f'T no console errors ({ca[:2]})'); ctx.close()
    # reduced motion: no fade
    ctx = new_ctx(b, size=COVER, now=WED, reduced_motion='reduce'); seed_history(ctx, H); pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(BASE, wait_until='networkidle'); ready(pg); hide_all(pg); tab(pg, 'settings')
    pg.evaluate("window.__fades = 0; new MutationObserver(() => { if (document.documentElement.classList.contains('theme-fade')) window.__fades++; }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })")
    pg.click('#theme-seg [data-v="light"]'); pg.click('#accent-grid [data-a="orchid"]'); pg.wait_for_timeout(150)
    check(pg.evaluate('window.__fades') == 0, 'M1 reduced motion: no theme cross-fade')
    tab(pg, 'home'); start(pg); pg.click('#wo-menu'); pg.wait_for_selector('#sheet:not(.hidden)')
    d = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.sheet-inner')).animationDuration)")
    check(d < 0.01, f'M1 reduced motion: sheets appear without sliding ({d}s)')
    ctx.close()

    # ================= 2. Contrast: WCAG AA in all 10 themes (cover) =================
    H2 = hist('con', gender='f', look_asked=True)
    ctx, pg, ca = open_page(b, COVER, WED, H2, scripts=(CON,))
    for th in ('dark', 'light'):
        for ac in ('classic', 'navy', 'royal', 'rose', 'orchid'):
            tab(pg, 'settings'); pg.click(f'#theme-seg [data-v="{th}"]'); pg.click(f'#accent-grid [data-a="{ac}"]'); pg.wait_for_timeout(450)
            fails = []
            for v in ('home', 'plan', 'history', 'settings'):
                tab(pg, v); pg.evaluate('window.scrollTo(0, 0)')
                for _ in range(4):
                    fails += [f"{v}:{f['sel'][:40]} '{f['text']}' {f['ratio']}" for f in pg.evaluate('window.__contrastAudit()')]
                    pg.evaluate('window.scrollBy(0, innerHeight * 0.8)'); pg.wait_for_timeout(70)
            tab(pg, 'history'); pg.click('#prog-tabs [data-pt="muscles"]'); pg.wait_for_timeout(200)
            fails += [f"muscles:{f['sel'][:40]} {f['ratio']}" for f in pg.evaluate('window.__contrastAudit()')]
            pg.click('#prog-tabs [data-pt="overview"]')
            tab(pg, 'home'); pg.evaluate('window.__liftlog.openQuickLog()'); pg.wait_for_timeout(300)
            fails += [f"ql:{f['sel'][:40]} {f['ratio']}" for f in pg.evaluate('window.__contrastAudit()')]
            close_ql(pg); start(pg)
            fails += [f"wo:{f['sel'][:40]} {f['ratio']}" for f in pg.evaluate("window.__contrastAudit(document.getElementById('workout'))")]
            leave_workout(pg)
            check(not fails, f'C1 WCAG AA text contrast ≥4.5:1 (≥3:1 large) · {th} {ac} ({sorted(set(fails))[:4]})')
    tab(pg, 'settings'); pg.click('#theme-seg [data-v="dark"]'); pg.click('#accent-grid [data-a="rose"]')
    check(not ca, f'C no console errors ({ca[:2]})'); ctx.close()

    # ================= 3. Demonstrator in every view · gender is visual only =================
    snap = {}
    for g in ('f', 'm', 'x'):
        Hg = hist('g' + g, gender=g, look_asked=True)
        ctx, pg, ca = open_page(b, COVER, WED, Hg)
        pg.evaluate("window.__liftlog_C = window.Core")
        res = {}
        res['home'] = pg.evaluate(PICS, g)
        start(pg); pg.wait_for_timeout(300)
        res['workout'] = pg.evaluate(PICS, g)
        rec = {'target': pg.inner_text('#wn-target'), 'why': pg.inner_text('#coach-why') if pg.locator('#coach-why').count() else '',
               'rows': pg.evaluate("[...document.querySelectorAll('#workout input')].map(i => i.value).join(',')")}
        pg.click('#wo-menu'); pg.wait_for_selector('#wo-menu-sheet'); pg.click('[data-wm="replace"]'); pg.wait_for_selector('#xp-alts'); pg.wait_for_timeout(250)
        res['alternatives'] = pg.evaluate(PICS, g)
        rec['alts'] = pg.locator('#xp-alts [data-pick]').evaluate_all('els => els.map(e => e.dataset.pick).join(",")')
        pg.evaluate('history.back()'); pg.wait_for_timeout(300); leave_workout(pg)
        pg.evaluate('window.__liftlog.openQuickLog()'); pg.wait_for_timeout(250)
        pg.fill('#new-ex', 'Barbell Squat'); pg.press('#new-ex', 'Enter'); pg.wait_for_timeout(300); hide_toast(pg)
        res['quick log'] = pg.evaluate(PICS, g)
        rec['ql'] = [pg.input_value('#weight'), pg.input_value('#reps'), pg.inner_text('#progress-badge') if pg.locator('#progress-badge').is_visible() else '']
        close_ql(pg); tab(pg, 'plan'); pg.wait_for_timeout(250)
        res['plan'] = pg.evaluate(PICS, g)
        rec['plan'] = pg.inner_text('#view-plan .week') if pg.locator('#view-plan .week').count() else pg.inner_text('#view-plan')[:600]
        pg.locator('#lib-list').scroll_into_view_if_needed(); pg.wait_for_timeout(400)
        res['library'] = pg.evaluate(PICS, g)
        snap[g] = rec
        if g != 'x':
            for v, r in res.items():
                check(r['n'] > 0 and not r['bad'], f'G1 {g}: {v} shows the {"woman" if g == "f" else "man"} demonstrator wherever one exists ({r["gendered"]}/{r["n"]} pictures, issues {r["bad"][:2]})')
        else:
            check(all(r['gendered'] == 0 or not r['bad'] for r in res.values()), 'G1 Not set: original pictures, nothing stretched')
        if g == 'f': shot(pg, '02-plan-library-female-cover.png')
        check(not ca, f'G {g}: no console errors ({ca[:2]})'); ctx.close()
    for k in ('target', 'why', 'rows', 'alts', 'ql', 'plan'):
        same = snap['f'][k] == snap['m'][k] == snap['x'][k]
        if not same:
            import difflib; print('\n'.join(list(difflib.unified_diff(str(snap['f'][k]).splitlines(), str(snap['m'][k]).splitlines(), lineterm=''))[:20]))
        check(same, f'G2 gender never changes {k} (f = m = not set: {str(snap["f"][k])[:60]!r})')
    # pure-function check: core suggestions take no gender input
    ctx, pg, ca = open_page(b, COVER, WED, H)
    same = pg.evaluate("""() => { const L = window.__liftlog; const out = []; for (const g of ['m', 'f', 'x']) { L.db.settings.gender = g;
        out.push(JSON.stringify([L.todayPlan(), L.planDays()])); } return out[0] === out[1] && out[1] === out[2]; }""")
    check(same, 'G2 plan + sets/reps identical for every gender'); ctx.close()

    # ================= 4. Progress: dates, units, ranges, honest short data, Muscles breakdown =================
    for size, tag in ((SMALL, '360'), (COVER, 'cover'), (UNFOLD, 'unfolded'), (DESK, 'desktop')):
        ctx, pg, ca = open_page(b, size, WED, hist('pr', gender='f', accent='rose', look_asked=True))
        tab(pg, 'history')
        check(pg.locator('#prog-range button').all_inner_texts() == ['7D', '30D', '90D', '6M', '1Y', 'All'], f'{tag}: P1 ranges 7D/30D/90D/6M/1Y/All')
        over = []
        for r in ('7d', '30d', '90d', '6m', '1y', 'all'):
            pg.click(f'#prog-range [data-r="{r}"]'); pg.wait_for_timeout(180)
            span = pg.inner_text('#prog-span')
            if not re.search(r'[A-Z][a-z]{2} \d+ – Nov 18', span): over.append(r + ':' + span)
            if not fits(pg): over.append(r + ':overflow')
            if r in ('90d', '6m', '1y') and 'your data starts Oct 30' not in span: over.append(r + ' not honest: ' + span)
        check(not over, f'{tag}: P2 every range shows its exact dates, says when data starts later, no overflow ({over[:2]})')
        pg.click('#prog-range [data-r="7d"]'); pg.wait_for_timeout(150)
        stx = pg.inner_text('#hist-stats')
        check('Nov 12 – Nov 18' in pg.inner_text('#prog-span') and 'days trained' in stx and 'per week' not in stx, f'{tag}: P3 7D shows days trained, not a misleading per-week rate')
        pg.click('#prog-range [data-r="90d"]'); pg.wait_for_timeout(150)
        check('working sets' in pg.inner_text('#hist-stats') and 'lb lifted' in pg.inner_text('#hist-stats'), f'{tag}: P4 stats say working sets + unit')
        check(re.search(r'last \d+ weeks · goal', pg.inner_text('#prog-over')) is not None and 'last' in pg.inner_text('#prog-over .pg-card:nth-child(2) .pg-h small') if pg.locator('#prog-over .pg-card').count() > 1 else True, f'{tag}: P5 chart headers say how many weeks they cover')
        e1 = pg.locator('.pr-row, #prog-over [class*=pr]').all_inner_texts()
        lifts = pg.locator('#view-history').inner_text()
        check(re.search(r'\d lb\s*\n?\s*best est\. 1RM', lifts) is not None and re.search(r'\d lb\s*\n?\s*(was|$)', lifts, re.M) is not None, f'{tag}: P6 est. 1RM values carry their unit (lb)')
        if tag == 'cover': shot(pg, '03-progress-overview-90d-cover.png')
        if tag == '360': shot(pg, '04-progress-overview-360.png', full=True)
        tab(pg, 'settings'); pg.click('#unit-seg [data-v="kg"]'); tab(pg, 'history'); pg.click('#prog-tabs [data-pt="overview"]'); pg.wait_for_timeout(250)
        check(re.search(r'\d kg\s*\n?\s*best est\. 1RM', pg.locator('#view-history').inner_text()) is not None and 'kg lifted' in pg.inner_text('#hist-stats'), f'{tag}: P6 switching to kg relabels 1RM + volume')
        tab(pg, 'settings'); pg.click('#unit-seg [data-v="lb"]'); tab(pg, 'history')
        # Muscles
        pg.click('#prog-tabs [data-pt="muscles"]'); pg.wait_for_timeout(250)
        rows = pg.evaluate("""[...document.querySelectorAll('#heatmap .hm-row')].map(r => { const i = r.querySelectorAll('.hm-bar i'); return { id: r.dataset.mg, b: r.querySelector('b').firstChild ? r.querySelector('b').firstChild.textContent : '', small: (r.querySelector('b small') || {}).textContent || '', pw: parseFloat(i[0].style.width), hw: parseFloat(i[1].style.width) }; })""")
        byid = {r['id']: r for r in rows}
        check('main muscle · 1 per set' in pg.inner_text('#heatmap') and 'helper · ½ per set' in pg.inner_text('#heatmap'), f'{tag}: P7 Muscles legend: main 1 per set, helper ½')
        ok_math = True
        for r in rows:
            m = re.match(r'(?:(\d+) main)?(?: \+ )?(?:(\d+) help)?', r['small']); pm = int(m.group(1) or 0); hm = int(m.group(2) or 0)
            val = float(r['b']) if r['b'] not in ('·', '') else 0
            if abs(val - (pm + hm * 0.5)) > 0.05: ok_math = False
        check(ok_math and rows, f'{tag}: P8 every muscle total = main sets + ½ × helper sets')
        mx = max(float(r['b']) for r in rows if r['b'] not in ('·', ''))
        check(byid['chest']['small'] == '6 main' and byid['chest']['b'] == '6' and byid['shoulders']['b'] == '4.5' and byid['shoulders']['small'] == '9 help'
              and abs(byid['shoulders']['hw'] - 4.5 / mx * 100) < 0.2 and byid['shoulders']['pw'] == 0, f'{tag}: P8 Chest 6 main; Shoulders 9 helper sets → 4.5 (bar drawn as ½ each)')
        table = pg.evaluate("Object.fromEntries([...document.querySelectorAll('#pt-muscles table tr, #pt-muscles .bal-row, #pt-muscles [data-mus]')].map(r => [r.innerText.split(/\\t|\\n/)[0].trim().toLowerCase(), r.innerText]))")
        ch = next((v for k, v in table.items() if k.startswith('chest')), '')
        check(not table or re.search(r'\b6\b', ch) is not None, f'{tag}: P9 balance table matches the bars (Chest 6)')
        check(fits(pg), f'{tag}: P10 Muscles tab fits')
        if tag in ('cover', '360'): shot(pg, f'05-progress-muscles-{tag}.png', full=(tag == '360'))
        # Body
        pg.click('#prog-tabs [data-pt="body"]'); pg.wait_for_timeout(250)
        check(' in' in pg.inner_text('#pt-body') or 'in\n' in pg.inner_text('#pt-body'), f'{tag}: P11 Body shows inch units')
        check(fits(pg), f'{tag}: P11 Body tab fits')
        check(not ca, f'{tag}: P no console errors ({ca[:2]})'); ctx.close()
    # body trend with entries: dated + unit
    H3 = hist('bw', gender='m', look_asked=True)
    ctx, pg, ca = open_page(b, COVER, WED, H3)
    pg.evaluate("""(() => { const d = window.__liftlog.db; d.bodyweights = d.bodyweights || []; })()""")
    tab(pg, 'history'); pg.click('#prog-tabs [data-pt="body"]'); pg.wait_for_timeout(200)
    if True:
        pg.fill('#bw-input', '180'); pg.click('#bw-save'); pg.wait_for_timeout(300); hide_toast(pg)
        bt = pg.inner_text('#body-trend') if pg.locator('#body-trend').count() else ''
        svg = pg.evaluate("[...document.querySelectorAll('#body-trend svg text')].map(t => t.textContent)")
        shot(pg, '11-progress-body-trend-cover.png')
        check(('182 lb' in bt or '180 lb' in bt) and (not svg or (any(re.match(r'[A-Z][a-z]{2} \d+', t) for t in svg) and any(t.endswith(' lb') for t in svg))), f'P12 weight trend dated and in lb ({bt[:60]!r} {svg})')
    pg.click('#prog-tabs [data-pt="overview"]')
    check(not ca, f'P12 no console errors ({ca[:2]})'); ctx.close()
    # empty history: honest
    ctx, pg, ca = open_page(b, COVER, WED, fresh_onboard=True)
    tab(pg, 'history'); pg.wait_for_timeout(200)
    check('no finished workouts yet' in pg.inner_text('#prog-span') and 'per week' not in pg.inner_text('#hist-stats') or pg.inner_text('#hist-stats').strip() == '', f'P13 empty: says no finished workouts, no invented rates ({pg.inner_text("#prog-span")!r})')
    shot(pg, '06-progress-empty-cover.png'); ctx.close()

    # ================= 5. Keyboard, text size, 360 px =================
    for large in (False, True):
        for size, tag in ((SMALL, '360'), (COVER, 'cover'), (UNFOLD, 'unfolded')):
            ctx, pg, ca = open_page(b, size, WED, hist('kb', gender='f', accent='rose', look_asked=True), scripts=(FAKE_VV,))
            L = 'large' if large else 'standard'
            if large:
                tab(pg, 'settings'); pg.click('#text-seg [data-v="large"]'); pg.wait_for_timeout(150); tab(pg, 'home')
            KB = 300 if size[0] < 600 else 380
            pg.evaluate('window.__liftlog.openQuickLog()'); pg.wait_for_timeout(350)
            for f in ('#weight', '#reps'):
                pg.focus(f); pg.evaluate(f'__kbOpen({KB})'); pg.wait_for_timeout(600)
                v = pg.evaluate(f"""(() => {{ const a = document.querySelector('{f}').getBoundingClientRect(), b = document.getElementById('log-btn').getBoundingClientRect(), lim = innerHeight - {KB}; return [a.top >= 0 && a.bottom <= lim, b.bottom <= lim + 1, document.documentElement.classList.contains('kb-open')]; }})()""")
                check(all(v), f'{tag} {L}: K1 keyboard open on Quick log {f}: field + Log set stay above it, tab bar steps aside ({v})')
                if f == '#reps' and tag == 'cover': shot(pg, f'07-keyboard-quicklog-{L}-cover.png')
                pg.evaluate("document.activeElement.blur(); __kbOpen(0)"); pg.wait_for_timeout(200)
            check(not pg.evaluate("document.documentElement.classList.contains('kb-open')") and pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--kb').trim()") == '0px', f'{tag} {L}: K2 keyboard closed → layout back to normal')
            check(fits(pg), f'{tag} {L}: K3 Quick log fits')
            close_ql(pg); start(pg)
            ins = pg.locator('#workout .set-row2 input, #workout input[inputmode]')
            n = ins.count(); bad = []
            for i in (0, n - 1):
                ins.nth(i).focus(); pg.evaluate(f'__kbOpen({KB})'); pg.wait_for_timeout(600)
                v = pg.evaluate(f"""(() => {{ const a = document.activeElement.getBoundingClientRect(), bar = document.querySelector('#workout .wo-bar').getBoundingClientRect(), lim = innerHeight - {KB}; return [a.top >= 0, a.bottom <= bar.top + 1, bar.bottom <= lim + 1, !!document.querySelector('#wo-log-next') && document.querySelector('#wo-log-next').getBoundingClientRect().bottom <= lim + 1]; }})()""")
                if not all(v): bad.append((i, v))
                if i == n - 1 and tag == 'cover': shot(pg, f'08-keyboard-workout-{L}-cover.png')
                pg.evaluate("document.activeElement.blur(); __kbOpen(0)"); pg.wait_for_timeout(200)
            check(n > 0 and not bad, f'{tag} {L}: K4 workout: the set you type in and Log set stay above the keyboard ({bad})')
            check(fits(pg), f'{tag} {L}: K5 workout fits')
            leave_workout(pg)
            over = []
            for v in ('home', 'plan', 'history', 'settings'):
                tab(pg, v)
                if not fits(pg): over.append(v)
            if size[0] == 360:
                tab(pg, 'history')
                for pt in ('body', 'muscles'):
                    pg.click(f'#prog-tabs [data-pt="{pt}"]'); pg.wait_for_timeout(150)
                    if not fits(pg): over.append(pt)
            check(not over, f'{tag} {L}: K6 no horizontal scroll anywhere ({over})')
            if large:
                tab(pg, 'settings')
                check(pg.evaluate("document.documentElement.dataset.text") == 'large' and S(pg)['text_size'] == 'large', f'{tag}: X1 Large text on + saved as settings.text_size')
                if tag == 'cover': shot(pg, '09-settings-large-text-cover.png'); tab(pg, 'home'); shot(pg, '10-home-large-text-cover.png'); tab(pg, 'settings')
                pg.reload(); ready(pg); hide_all(pg)
                check(pg.evaluate("document.documentElement.dataset.text") == 'large', f'{tag}: X2 Large text kept after reload (applied before paint)')
                tab(pg, 'settings'); pg.click('#text-seg [data-v="standard"]'); pg.wait_for_timeout(150)
                st = S(pg)
                check(pg.evaluate("document.documentElement.dataset.text") is None and st['text_size'] == 'standard' and st['gender'] == 'f' and st['accent'] == 'rose' and st['unit'] == 'lb', f'{tag}: X3 Standard again; other settings untouched')
            check(not ca, f'{tag} {L}: K no console errors ({ca[:2]})'); ctx.close()
    # large text makes things bigger
    ctx, pg, ca = open_page(b, COVER, WED, hist('ts', gender='m', look_asked=True))
    h0 = pg.evaluate("document.getElementById('start-workout').getBoundingClientRect().height")
    tab(pg, 'settings'); pg.click('#text-seg [data-v="large"]'); seg_ok = tall(pg, '#text-seg button'); tab(pg, 'home')
    h1 = pg.evaluate("document.getElementById('start-workout').getBoundingClientRect().height")
    check(h1 > h0 * 1.08 and seg_ok, f'X4 Large text really is larger ({h0:.0f} → {h1:.0f} px)')
    pg.evaluate("window.__liftlog.openQuickLog()"); pg.wait_for_timeout(350)
    d = pg.evaluate("(() => { const r = document.getElementById('ql-drawer').getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; })()")
    check(d[0] >= 0 and d[1] <= d[2] + 1, f'X5 Large text: Quick log drawer still fits the screen ({d})')
    ctx.close()
    # SW
    ctx, pg, ca = open_page(b, COVER, WED, H)
    swv = pg.evaluate("fetch('sw.js').then(r => r.text()).then(t => (t.match(/VERSION = '([^']+)'/) || [])[1])")
    check(swv == 'liftlog-v' + EXP, f'S1 service worker cache is liftlog-v{EXP}')
    check('interactive-widget=resizes-content' in pg.get_attribute('meta[name=viewport]', 'content'), 'S2 viewport asks Android to resize for the keyboard')
    ctx.close()
    b.close()
finish('e2e_v300')
