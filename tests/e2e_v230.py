"""Lift Log v2.3.0 end-to-end tests: "Your look" (gender → default colour theme + who demonstrates the exercises).
Galaxy Z Fold7 cover 412 px, unfolded 884 px, desktop 1280 px. Screenshots → screenshots/v230/. Serve app/ on :8931."""
import json, os
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright
HIST = '/tmp/v230-history.json'; HDB = make_history(HIST, end=datetime(2026, 11, 17), weeks=2)
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = SHOTS + 'v230/'; os.makedirs(SH, exist_ok=True)
EXP = os.environ.get('LL_EXPECT', '2.3.0')
DESK = (1280, 900)
ACC = lambda pg: pg.evaluate("document.documentElement.dataset.accent || 'classic'")
def tab(pg, t): pg.click(f'.tabs [data-tab="{t}"]'); pg.wait_for_timeout(250)
def tall(pg, sel, n=48):
    bbs = [pg.locator(sel).nth(i).bounding_box() for i in range(pg.locator(sel).count())]
    return bool(bbs) and all(bb and bb['height'] >= n - 0.5 for bb in bbs)
def no_overflow(pg): return pg.evaluate('document.scrollingElement.scrollWidth <= innerWidth + 1')
def shot(pg, name, sel=None):
    hide_toast(pg)
    if sel: pg.locator(sel).first.scroll_into_view_if_needed(); pg.wait_for_timeout(150)
    else: pg.evaluate('scrollTo(0,0)'); pg.wait_for_timeout(100)
    pg.screenshot(path=SH + name)
def to_last_step(pg):
    pg.wait_for_selector('#onboard:not(.hidden)')
    pg.click('#onboard [data-goal="muscle"]'); pg.click('#ob-next'); pg.click('#onboard [data-days="5"]'); pg.click('#ob-next')
    pg.click('#onboard [data-level="intermediate"]'); pg.click('#ob-next'); pg.click('#onboard [data-unit="lb"]')
def thumbs(pg): return pg.evaluate("[...document.querySelectorAll('#view-home img')].map(i => i.getAttribute('src')).join(' ')")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for size, tag in ((COVER, 'cover'), (UNFOLD, 'unfolded'), (DESK, 'desktop')):
        # ===== setup choice (new user) =====
        ctx, pg, ca = open_page(b, size, WED)
        check(pg.evaluate('window.__liftlog.version') == EXP, f'{tag}: app {EXP}')
        to_last_step(pg)
        check(pg.locator('#onboard [data-gender]').count() == 3 and tall(pg, '#onboard [data-gender]'), f'{tag}: setup offers Female / Male / Prefer not to say, each ≥48 px')
        pg.click('#onboard [data-gender="f"]'); pg.wait_for_timeout(150)
        check(ACC(pg) == 'rose', f'{tag}: tapping Female previews Rose Violet live')
        pg.locator('#onboard [data-gender="f"]').scroll_into_view_if_needed()
        if tag != 'desktop': shot(pg, f'01-setup-choice-{tag}.png')
        check(no_overflow(pg), f'{tag}: setup step fits without sideways scroll')
        pg.click('#ob-next'); pg.wait_for_selector('#onboard', state='hidden'); pg.wait_for_timeout(300); hide_toast(pg)
        s = MEM(pg)['settings']
        check(s['gender'] == 'f' and s['accent'] == 'rose' and s['look_asked'] is True, f'{tag}: Female saved with the Rose Violet theme')
        check('exercises-f/' in thumbs(pg), f'{tag}: Home shows the woman pictures')
        check(pg.locator('#look-card:not(.hidden)').count() == 0, f'{tag}: no "pick your look" card after setup')
        if tag == 'cover': shot(pg, '02-home-rose-violet-cover.png')
        pg.reload(wait_until='networkidle'); ready(pg)
        check(ACC(pg) == 'rose' and MEM(pg)['settings']['gender'] == 'f', f'{tag}: look persists after reload')
        # female exercise picture (viewer)
        pg.evaluate("window.__liftlog.openViewer('barbell-squat')"); pg.wait_for_timeout(700)
        src = pg.get_attribute('#vw-f0', 'src') or ''
        check('exercises-f/Barbell_Squat/0.webp' in src and pg.evaluate("document.getElementById('vw-f0').naturalWidth") > 0, f'{tag}: viewer shows the woman squat picture')
        if tag != 'desktop': shot(pg, f'05-female-picture-{tag}.png')
        check(not ca, f'{tag}: no console errors (female setup): {ca[:3]}')
        ctx.close()
        # ===== old flow without picking: Prefer not to say = Classic =====
        ctx, pg, ca = open_page(b, size, WED, fresh_onboard=True)
        s = MEM(pg)['settings']
        check(s['gender'] == 'x' and (s['accent'] or 'classic') == 'classic' and ACC(pg) == 'classic', f'{tag}: skipping the choice keeps the Classic look (gender "x")')
        check('exercises-m/' not in thumbs(pg) and 'exercises-f/' not in thumbs(pg), f'{tag}: neutral uses the original pictures')
        ctx.close()
        # ===== existing user: one-time Home card =====
        ctx, pg, ca = open_page(b, size, WED, HIST)
        check(pg.locator('#look-card:not(.hidden)').count() == 1 and ACC(pg) == 'classic', f'{tag}: existing user keeps Classic and sees the one-time look card')
        check(tall(pg, '#look-card button'), f'{tag}: look-card buttons ≥48 px')
        pg.click('#look-card [data-look="m"]'); pg.wait_for_timeout(300)
        s = MEM(pg)['settings']
        check(s['gender'] == 'm' and s['accent'] == 'navy' and ACC(pg) == 'navy' and pg.locator('#look-card:not(.hidden)').count() == 0, f'{tag}: Male → Navy Gold, card gone')
        check('exercises-m/' in thumbs(pg), f'{tag}: Home shows the man pictures')
        if tag == 'cover': shot(pg, '03-home-navy-gold-cover.png')
        if tag == 'unfolded': shot(pg, '03-home-navy-gold-unfolded.png')
        pg.evaluate("window.__liftlog.openViewer('barbell-bench-press')"); pg.wait_for_timeout(700)
        check('exercises-m/Barbell_Bench_Press_-_Medium_Grip/0.webp' in (pg.get_attribute('#vw-f0', 'src') or ''), f'{tag}: viewer shows the man bench picture')
        if tag == 'cover': shot(pg, '06-male-picture-cover.png')
        pg.reload(wait_until='networkidle'); ready(pg); hide_all(pg)
        # ===== Settings: gender + theme picker =====
        tab(pg, 'settings')
        check(pg.locator('#accent-grid button').count() == 5 and tall(pg, '#accent-grid button') and tall(pg, '#gender-seg button'), f'{tag}: Settings has the 5-theme picker (≥48 px) and You: Female/Male/Not set')
        check(pg.locator('#gender-seg [data-v="m"].on').count() == 1 and pg.locator('#accent-grid [data-a="navy"].on').count() == 1, f'{tag}: Settings shows the current choices')
        for a in ('royal', 'orchid', 'rose', 'classic', 'navy'):
            pg.click(f'#accent-grid [data-a="{a}"]'); pg.wait_for_timeout(120)
            check(ACC(pg) == a and MEM(pg)['settings']['accent'] == a and MEM(pg)['settings']['gender'] == 'm', f'{tag}: theme {a} applies on its own (still male pictures)')
        if tag != 'desktop': shot(pg, f'07-settings-theme-picker-{tag}.png', '#accent-grid')
        check(no_overflow(pg), f'{tag}: Settings fits')
        # light mode + every theme on Home (screens for Ady)
        if tag == 'cover':
            for a, nm in (('royal', 'royal-blue'), ('orchid', 'orchid'), ('rose', 'rose-violet'), ('navy', 'navy-gold')):
                tab(pg, 'settings'); pg.click(f'#accent-grid [data-a="{a}"]'); tab(pg, 'home'); pg.wait_for_timeout(200)
                shot(pg, f'04-home-{nm}-dark-cover.png')
            tab(pg, 'settings'); pg.click('#theme-seg [data-v="light"]'); pg.wait_for_timeout(100)
            for a, nm in (('navy', 'navy-gold'), ('rose', 'rose-violet')):
                tab(pg, 'settings'); pg.click(f'#accent-grid [data-a="{a}"]'); tab(pg, 'home'); pg.wait_for_timeout(200)
                shot(pg, f'04-home-{nm}-light-cover.png')
            check(pg.evaluate("document.querySelector('meta[name=theme-color]').content") == '#faf6f8', f'{tag}: browser bar colour follows theme + light mode')
            tab(pg, 'settings'); pg.click('#theme-seg [data-v="dark"]'); pg.click('#accent-grid [data-a="navy"]')
        pg.click('#gender-seg [data-v="f"]'); pg.wait_for_timeout(150)
        check(MEM(pg)['settings']['accent'] == 'rose' and ACC(pg) == 'rose', f'{tag}: changing to Female in Settings switches to its default theme')
        pg.click('#gender-seg [data-v="x"]'); pg.wait_for_timeout(150)
        check(ACC(pg) == 'classic' and MEM(pg)['settings']['gender'] == 'x', f'{tag}: Not set → Classic')
        pg.click('#gender-seg [data-v="f"]'); pg.click('#accent-grid [data-a="orchid"]'); pg.wait_for_timeout(150)
        # ===== backup round-trip =====
        with pg.expect_download() as dl: pg.click('#bk-now')
        bk = json.loads(open(dl.value.path()).read())
        check(bk['settings'].get('gender') == 'f' and bk['settings'].get('accent') == 'orchid' and bk['schema'] == 5, f'{tag}: backup carries gender + theme (schema unchanged)')
        json.dump(bk, open('/tmp/v230-bk.json', 'w'))
        pg.set_input_files('#import-file', HIST); pg.wait_for_selector('#imp-replace'); pg.click('#imp-replace'); pg.wait_for_timeout(600)
        s = MEM(pg)['settings']
        check(len(MEM(pg)['sets']) == len(HDB['sets']) and s['gender'] is None and ACC(pg) == 'classic', f'{tag}: an old (v2.2) backup still imports; look back to Classic')
        pg.set_input_files('#import-file', '/tmp/v230-bk.json'); pg.wait_for_selector('#imp-replace'); pg.click('#imp-replace'); pg.wait_for_timeout(600)
        check(MEM(pg)['settings']['accent'] == 'orchid' and ACC(pg) == 'orchid' and MEM(pg)['settings']['gender'] == 'f', f'{tag}: a v2.3 backup restores gender + theme')
        check(not ca, f'{tag}: no console errors (settings/backup): {ca[:3]}')
        ctx.close()
        # ===== Not now + picture fallback =====
        ctx, pg, ca = open_page(b, size, WED, HIST)
        pg.click('#look-card [data-look="later"]'); pg.wait_for_timeout(200)
        check(MEM(pg)['settings']['look_asked'] is True and ACC(pg) == 'classic', f'{tag}: Not now keeps Classic')
        pg.reload(wait_until='networkidle'); ready(pg); hide_all(pg)
        check(pg.locator('#look-card:not(.hidden)').count() == 0, f'{tag}: the card never comes back after Not now')
        ctx.close()
        ctx, pg, ca = open_page(b, size, WED, HIST)
        pg.click('#look-card [data-look="f"]'); pg.wait_for_timeout(200)
        # a picture missing from the woman set (here: Barbell_Curl, not in the pilot) falls back to the original, big and small
        pg.evaluate("for (const [id, n] of [['vw-t', 'Barbell_Curl'], ['', 'Barbell_Curl']]) { const i = document.createElement('img'); if (id) i.id = id; i.className = 'gt'; i.src = 'images/exercises-f/' + n + '/0.jpg'; document.body.appendChild(i); }")
        pg.wait_for_timeout(1200)
        srcs = pg.evaluate("[...document.querySelectorAll('img.gt')].map(i => [i.getAttribute('src'), i.naturalWidth])")
        check(srcs[0][0] == 'images/exercises-lg/Barbell_Curl/0.jpg' and srcs[1][0] == 'images/exercises/Barbell_Curl/0.jpg' and all(w > 0 for _, w in srcs), f'{tag}: a missing woman picture falls back to the original ({srcs})')
        ctx.close()
    b.close()
finish('e2e_v230')
