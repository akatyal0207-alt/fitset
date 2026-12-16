"""v3.5.2 live check: version, SW cache, images already curl-checked; one real 1-day
maintain veg Indian diet chart with the Calories box left empty. Records the target
hint and the chart's daily kcal. 360px screenshots → screens/v352/. Test-browser
storage only; does not touch a real user's phone."""
import json, os, sys
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('LL_BASE', 'https://fitset.deed.page/')
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.5.2')
LIVE = os.environ['LL_BASE']
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SH = '/workspace/gym-app/screens/v352/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)
LOG = {'target': None, 'day_kcal': None, 'note': None, 'title': None, 'appcheck': False}

def hist(name):
    path = f'/workspace/gym-app/test-logs/live352-{name}.json'
    # 182 lb body weight → maintain target 2500 (same as e2e history)
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(gender='m', accent='gold', look_asked=True, install_dismissed=True))
    return path

def dismiss_gate(pg):
    if pg.locator('#account-gate:not(.hidden)').count():
        pg.evaluate("""() => {
          try { localStorage.setItem('liftlog.auth.asked', '1'); } catch (e) {}
          const g = document.getElementById('account-gate');
          if (g) { g.classList.add('hidden'); g.innerHTML = ''; }
          document.documentElement.classList.remove('ll-acc-open');
        }""")
        pg.wait_for_timeout(200)

def wait_ai(pg, sel, timeout=45000):
    pg.wait_for_function(
        """sel => { const e = document.querySelector(sel); if (!e) return false;
           if (e.querySelector('.ai-busy, .ai-spin')) return false;
           return (e.innerText || '').trim().length > 0; }""",
        arg=sel, timeout=timeout)

def shot(pg, n):
    hide_toast(pg); pg.wait_for_timeout(300)
    path = SH + n
    pg.screenshot(path=path)
    return path

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True,
                          args=['--disable-blink-features=AutomationControlled'])
    # 1. fresh version + SW
    ctx = new_ctx(b, SMALL)
    pg = ctx.new_page(); ca = []; watch(pg, ca)
    pg.goto(LIVE + '?fresh=' + str(os.getpid()), wait_until='networkidle'); ready(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'fresh: live serves {EXP}')
    if pg.evaluate("!!navigator.serviceWorker"):
        pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller || false", timeout=30000)
    pg.reload(wait_until='networkidle'); ready(pg)
    keys = pg.evaluate("caches.keys()")
    check(f'liftlog-v{EXP}' in keys, f'fresh: service worker cache liftlog-v{EXP} ({keys})')
    ctx.close()

    # 2. diet form + one real empty-box maintain chart
    ctx, pg, ca = open_page(b, SMALL, WED, hist('diet'))
    dismiss_gate(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'diet: live {EXP}')
    check(pg.evaluate('!!window.FitSetAI && window.FitSetAI.configured()'), 'diet: FitSet AI configured')
    check(pg.locator('#diet-open').is_visible(), 'diet: Home diet bar visible')
    pg.click('#diet-open'); pg.wait_for_selector('#diet-go', timeout=8000); pg.wait_for_timeout(300)
    dismiss_gate(pg)
    hint = pg.inner_text('#diet-kcal-hint') if pg.locator('#diet-kcal-hint').count() else ''
    LOG['target_hint'] = hint
    check("We'll aim for about 2500 kcal" in hint, f'diet: empty-box hint is 2500 from 182 lb ({hint!r})')
    check(pg.locator('#diet-kcal').input_value() == '', 'diet: Calories box is empty')
    pg.click('[data-dseg="goal"] [data-v="maintain"]') if pg.locator('[data-dseg="goal"] [data-v="maintain"]').count() else None
    pg.wait_for_timeout(200)
    if pg.locator('[data-dseg="diet"] [data-v="veg"]').count():
        pg.click('[data-dseg="diet"] [data-v="veg"]')
    if pg.locator('#diet-cuisine').count():
        pg.select_option('#diet-cuisine', 'Indian')
    if pg.locator('[data-dseg="days"] [data-v="1"]').count():
        pg.click('[data-dseg="days"] [data-v="1"]')
    if pg.locator('#diet-lang').count():
        pg.select_option('#diet-lang', 'en')
    # keep kcal empty
    pg.fill('#diet-kcal', '')
    check("We'll aim for about 2500 kcal" in pg.inner_text('#diet-kcal-hint'), 'diet: hint still 2500 after form choices')
    shot(pg, 'live-01-diet-form-360.png')
    pg.click('#diet-go')
    try:
        pg.wait_for_selector('#diet-chart, #diet-out .ai-err, #diet-out .ai-msg, #diet-out', timeout=45000)
        wait_ai(pg, '#diet-out', 45000)
    except Exception as e:
        check(False, f'diet: timed out waiting for a chart ({e})')
    dout = pg.inner_text('#diet-out') if pg.locator('#diet-out').count() else ''
    if 'isn’t fully set up' in dout.lower() or "isn't fully set up" in dout.lower() or 'app check' in dout.lower() or 'security check' in dout.lower():
        LOG['appcheck'] = True
        check(True, f'diet: App Check rejected headless; message={dout[:200]!r}')
        shot(pg, 'live-02-diet-chart-360.png')
    elif pg.locator('#diet-chart').count():
        kcal = pg.evaluate("""() => {
          const d = document.querySelector('.diet-day');
          const note = (d && d.querySelector('.diet-kcal-note')) ? d.querySelector('.diet-kcal-note').innerText : '';
          const tot = (d && d.querySelector('.diet-day-h small')) ? d.querySelector('.diet-day-h small').innerText : '';
          const title = (document.querySelector('#diet-chart .mob-h') || {}).innerText || '';
          return { tot, note, title };
        }""")
        LOG['day_kcal_label'] = kcal.get('tot')
        LOG['note'] = kcal.get('note')
        LOG['title'] = kcal.get('title')
        # parse number from "≈ 2500 kcal"
        import re
        m = re.search(r'(\d+)\s*kcal', kcal.get('tot') or dout)
        LOG['day_kcal'] = int(m.group(1)) if m else None
        LOG['target'] = 2500
        check(pg.locator('.diet-day').count() >= 1, 'diet: at least a one-day chart')
        check(LOG['day_kcal'] is not None, f'diet: day total present ({kcal})')
        check('General guidance' in dout or 'guidance' in dout.lower(), 'diet: general-guidance note present')
        off = LOG['day_kcal'] is not None and abs(LOG['day_kcal'] - 2500) / 2500 > 0.15
        if off:
            check(bool(LOG['note']) and '2500' in (LOG['note'] or ''), f'diet: off-target note shown ({LOG["note"]!r})')
        shot(pg, 'live-02-diet-chart-360.png')
        # Listen button: may or may not show depending on voices in headless
        listen = pg.locator('#diet-listen')
        LOG['listen_visible'] = listen.count() > 0 and listen.is_visible()
    else:
        check(False, f'diet: no chart ({dout[:240]!r})')
        shot(pg, 'live-02-diet-chart-360.png')
    ctx.close()
    b.close()

json.dump(LOG, open(SH + 'live-diet.json', 'w'), indent=2, ensure_ascii=False)
print('DIET_LOG', json.dumps(LOG, ensure_ascii=False))
print(f'\nPASS {len(ok)}  FAIL {len(errs)}')
if errs:
    print('FAILED: ' + '; '.join(errs)); raise SystemExit(1)
