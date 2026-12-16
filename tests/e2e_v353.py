"""FitSet v3.5.3 (local only): Home Quick log mic on the right of the Home Quick log entry.
Checks: mic visible above the four tiles on the rest-day Home and present on the training-day Home; ≥48 px;
opens the Quick log drawer and starts the SAME voice logging as #mic-btn (FAKE_SR from e2e.py): listening state on
#mic-btn, then the same confirm pill; nothing is saved before Confirm; clicking the Quick log entry itself still
just opens Quick log; unsupported browser → mic shown disabled with the slash like #mic-btn; no sideways scroll at
360 px (standard + Large text); girl and boy looks; liftlog.v1 unchanged. 360px screenshots → screens/v353/."""
import json, os
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.5.3')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SAT = utc_ms(datetime(2026, 11, 21, 18, 0))
SH = '/workspace/gym-app/screens/v353/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)

# Same FakeSR as tests/e2e.py, plus a hold switch so the listening state can be screenshotted.
FAKE_SR = """
window.__fakeSpeech = '';
window.__fakeHold = false;
class FakeSR { constructor(){ this.onresult=null; this.onend=null; this.onerror=null; window.__srStarts = (window.__srStarts||0)+1; }
  start(){ const self=this; window.__srActive=(window.__srActive||0)+1; setTimeout(()=>{ if (window.__fakeHold) { window.__fakeFinish=()=>self._done(); return; } self._done(); },60); }
  _done(){ const t=window.__fakeSpeech; if (t) { const ev={results:[[{transcript:t}]]}; ev.results[0].isFinal=true; this.onresult&&this.onresult(ev); } setTimeout(()=>this.onend&&this.onend(),30); }
  stop(){ if (window.__fakeHold && window.__fakeFinish) { const f=window.__fakeFinish; window.__fakeFinish=null; f(); } } abort(){} }
window.webkitSpeechRecognition = FakeSR; window.SpeechRecognition = FakeSR;
"""
NO_SR = "delete window.SpeechRecognition; delete window.webkitSpeechRecognition;"

def hist(name, **st):
    path = f'/tmp/v353-{name}.json'
    extra = dict(gender='m', accent='gold', look_asked=True, install_dismissed=True)
    extra.update(st)
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=extra)
    return path
def fits(pg): return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1")
def tall(pg, sel, n=48):
    loc = pg.locator(sel)
    if not loc.count(): return False
    bb = loc.first.bounding_box(); return bool(bb) and bb['height'] >= n - 0.5 and bb['width'] >= n - 0.5
def shot(pg, n): hide_toast(pg); pg.wait_for_timeout(250); pg.screenshot(path=SH + n); return SH + n
def dismiss_gate(pg):
    if pg.locator('#account-gate:not(.hidden)').count():
        pg.evaluate("""() => { try { localStorage.setItem('liftlog.auth.asked', '1'); } catch (e) {}
          const g = document.getElementById('account-gate'); if (g) { g.classList.add('hidden'); g.innerHTML = ''; }
          document.documentElement.classList.remove('ll-acc-open'); }""")
        pg.wait_for_timeout(150)
def core(pg):
    return pg.evaluate("(() => { const d = JSON.parse(localStorage.getItem('liftlog.v1')); return JSON.stringify({v: d.v, schema: d.schema, sets: d.sets, sessions: d.sessions, exercises: d.exercises, settings: d.settings}); })()")
def geom(pg):
    return pg.evaluate("""() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return {top: b.top, bottom: b.bottom, left: b.left, right: b.right, w: b.width, h: b.height}; };
      return { hero: r('#hero'), ql: r('#quick-anyway'), mic: r('#ql-home-mic'), tiles: r('#start-paths') }; }""")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # 1) Rest-day Home (Saturday): mic on the right of the Quick log entry, above the four tiles
    ctx, pg, ca = open_page(b, SMALL, SAT, hist('rest'), scripts=(FAKE_SR,))
    dismiss_gate(pg)
    before = core(pg)
    check(pg.evaluate('window.__liftlog.version') == EXP, f'rest: local app {EXP}')
    check(pg.locator('#hero.rest').count() == 1, 'rest: Saturday rest-day hero (Ease stiffness)')
    check(pg.locator('#ql-home-mic').is_visible(), 'rest: Home Quick log mic is visible')
    g = geom(pg)
    check(g['mic']['left'] >= g['ql']['right'] - 1, f'rest: mic sits on the right of the Quick log entry ({g})')
    check(abs(g['mic']['top'] - g['ql']['top']) < 3, 'rest: mic is on the same row as the Quick log entry')
    check(g['hero']['top'] < g['ql']['top'] < g['tiles']['top'] and g['mic']['bottom'] <= g['tiles']['top'] + 1, f'rest: order hero → Quick log + mic → four tiles ({g})')
    check(g['mic']['bottom'] <= 780, f'rest: mic is on the first 360×780 screen (bottom {g["mic"]["bottom"]:.0f})')
    check(tall(pg, '#ql-home-mic'), 'rest: Home mic tap target ≥48 px')
    check(pg.locator('#start-paths .start-path').count() == 4, 'rest: four tiles unchanged')
    check('Quick log any exercise' in pg.inner_text('#quick-anyway'), 'rest: Quick log entry text unchanged')
    check(fits(pg), 'rest: no sideways scroll at 360')
    shot(pg, '01-home-rest-mic-360.png')

    # tap the Home mic → Quick log opens and listening starts (same as #mic-btn)
    pg.evaluate("window.__fakeHold = true; window.__fakeSpeech = 'bench 135 for 8'")
    pg.click('#ql-home-mic')
    pg.wait_for_selector('#view-home.log-mode', timeout=5000)
    pg.wait_for_function("document.querySelector('#mic-btn') && document.querySelector('#mic-btn').classList.contains('live')", timeout=3000)
    check(pg.evaluate("window.__liftlog.nav.view") == 'log', 'rest: tapping the Home mic opens Quick log')
    check(pg.locator('#mic-btn.live').count() == 1 and pg.inner_text('#mic-hint').strip() == 'Listening…', 'rest: the same #mic-btn voice flow starts (listening state, “Listening…” hint)')
    check(pg.evaluate("window.__srStarts || 0") == 1, 'rest: one SpeechRecognition start (no double start)')
    shot(pg, '02-quick-log-listening-360.png')
    pg.evaluate("window.__fakeHold = false; window.__fakeFinish && window.__fakeFinish()")
    pg.wait_for_selector('#voice-card:not(.hidden)', timeout=5000)
    card = pg.locator('#voice-card').inner_text()
    check('Bench' in card and '135' in card and '8' in card, 'rest: same confirm pill with exercise / weight / reps: ' + card.replace('\n', ' | '))
    check(json.loads(core(pg))['sets'] == json.loads(before)['sets'], 'rest: nothing saved before Confirm')
    pg.click('#v-ok'); pg.wait_for_timeout(300)
    d = json.loads(core(pg)); b0 = json.loads(before)
    check(len(d['sets']) == len(b0['sets']) + 1 and any(s['weight'] == 135 and s['reps'] == 8 for s in d['sets']), 'rest: Confirm logs the spoken set')
    check(not ca, f'rest: no console errors ({ca[:3]})')
    ctx.close()

    # 2) Training-day Home (Wednesday): mic present beside the Quick log entry
    ctx, pg, ca = open_page(b, SMALL, WED, hist('train'), scripts=(FAKE_SR,))
    dismiss_gate(pg)
    check(pg.locator('#hero.rest').count() == 0, 'train: Wednesday is a training-day hero')
    check(pg.locator('#quick-anyway').is_visible() and pg.locator('#ql-home-mic').is_visible(), 'train: Quick log entry and its mic are visible')
    g = geom(pg)
    check(g['mic']['left'] >= g['ql']['right'] - 1 and abs(g['mic']['top'] - g['ql']['top']) < 3, 'train: mic is on the right of the Quick log entry')
    check(tall(pg, '#ql-home-mic'), 'train: Home mic ≥48 px')
    check(pg.locator('#start-paths .start-path').count() == 4, 'train: four tiles unchanged')
    check(fits(pg), 'train: no sideways scroll at 360')
    shot(pg, '03-home-train-mic-360.png')
    # the Quick log entry itself still just opens Quick log (no listening)
    pg.click('#quick-anyway'); pg.wait_for_selector('#view-home.log-mode', timeout=5000); pg.wait_for_timeout(300)
    check(pg.evaluate("window.__liftlog.nav.view") == 'log' and pg.locator('#mic-btn.live').count() == 0 and pg.evaluate("(window.__srStarts||0)") == 0, 'train: tapping the Quick log entry opens Quick log without starting voice')
    pg.evaluate("window.__liftlog.goHome()"); pg.wait_for_timeout(500)
    # in-sheet #mic-btn unchanged: still works
    pg.click('#quick-anyway'); pg.wait_for_selector('#view-home.log-mode', timeout=5000); pg.wait_for_timeout(300)
    pg.evaluate("window.__fakeSpeech = 'squat 185 for 5'")
    pg.locator('#mic-btn').dispatch_event('pointerdown'); pg.locator('#mic-btn').dispatch_event('pointerup')
    pg.wait_for_selector('#voice-card:not(.hidden)', timeout=5000)
    check('Squat' in pg.inner_text('#voice-card') and '185' in pg.inner_text('#voice-card'), 'train: in-sheet #mic-btn still works as before')
    check(not ca, f'train: no console errors ({ca[:3]})')
    ctx.close()

    # 3) Unsupported browser: Home mic shown disabled with the slash, like #mic-btn; tap opens Quick log + same hint
    ctx, pg, ca = open_page(b, SMALL, SAT, hist('nosr'), scripts=(NO_SR,))
    dismiss_gate(pg)
    check(pg.locator('#ql-home-mic').is_visible() and pg.locator('#ql-home-mic.disabled').count() == 1, 'unsupported: Home mic visible, disabled with slash')
    check(pg.evaluate("getComputedStyle(document.querySelector('#ql-home-mic'), '::before').content") not in ('none', ''), 'unsupported: slash drawn on the Home mic')
    shot(pg, '04-home-rest-mic-unsupported-360.png')
    pg.click('#ql-home-mic', force=True)  # aria-disabled, like #mic-btn; Playwright would refuse a normal click
    pg.wait_for_selector('#view-home.log-mode', timeout=5000); pg.wait_for_timeout(300)
    check(pg.evaluate("window.__liftlog.nav.view") == 'log', 'unsupported: tap still opens Quick log')
    check(pg.locator('#mic-btn.disabled').count() == 1 and "isn't supported" in pg.inner_text('#mic-hint'), f'unsupported: same hint as #mic-btn ({pg.inner_text("#mic-hint")!r})')
    check(not ca, f'unsupported: no console errors ({ca[:3]})')
    ctx.close()

    # 4) 360 px Large text, girl (rose) and boy (navy) looks
    for look, st in (('girl', dict(gender='f', accent='rose')), ('boy', dict(gender='m', accent='navy'))):
        for large in (False, True):
            ctx, pg, ca = open_page(b, SMALL, SAT, hist(f'{look}-{large}', **st), scripts=(FAKE_SR,))
            dismiss_gate(pg)
            if large:
                pg.evaluate("document.documentElement.dataset.text = 'large'"); pg.wait_for_timeout(200)
            tag = f'{look}{" large text" if large else ""}'
            check(pg.locator('#ql-home-mic').is_visible() and tall(pg, '#ql-home-mic'), f'{tag}: rest-day Home mic visible, ≥48 px')
            check(fits(pg), f'{tag}: no sideways scroll at 360')
            g = geom(pg)
            check(g['mic']['right'] <= 360 + 1, f'{tag}: mic inside the 360 px width (right {g["mic"]["right"]:.0f})')
            if large: shot(pg, f'05-home-rest-{look}-large-360.png')
            else: shot(pg, f'05-home-rest-{look}-360.png')
            check(not ca, f'{tag}: no console errors ({ca[:3]})')
            ctx.close()
    b.close()

print(f'\nPASS {len(ok)}  FAIL {len(errs)}')
if errs:
    print('FAILED: ' + '; '.join(errs)); raise SystemExit(1)
