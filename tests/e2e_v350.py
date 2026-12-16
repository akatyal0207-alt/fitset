"""FitSet v3.5.2: FitSet AI (Tell me what hurts, Diet chart, Ask FitSet AI search) with a mocked Gemini layer.
Checks: default AI-on surfaces (diet bar, Ask row, pain box — no real Gemini calls), a forced AI-off 'coming soon'
fallback, ID validation in the UI, red flags (no request used), any-language replies + RTL, daily limit, offline
fallback, errors, data safety (liftlog.v1 untouched; only fitset.ai.v1 / fitset.diet.v1 are new), 48 px taps, no
sideways scroll at 360. Screenshots → screens/v350/. Serve app/ on :8931 first."""
import json, os
from datetime import datetime
from llhelp import *
from playwright.sync_api import sync_playwright

EXP = os.environ.get('LL_EXPECT', '3.5.2')
WED = utc_ms(datetime(2026, 11, 18, 18, 0))
SAT = utc_ms(datetime(2026, 11, 21, 18, 0))
SH = '/workspace/gym-app/screens/v350/'
os.makedirs(SH, exist_ok=True)
SMALL = (360, 780)
MOCK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ai_mock.js')).read()
FORCE_OFF = """
(function () {
  var cur = { appCheckSiteKey: '', enabled: false };
  Object.defineProperty(window, 'LIFTLOG_AI', {
    configurable: true, enumerable: true,
    get: function () { return cur; },
    set: function (v) { cur = Object.assign({}, v || {}, { appCheckSiteKey: '', enabled: false }); }
  });
})();
"""

def hist(name):
    path = f'/tmp/v350-{name}.json'
    make_history(path, end=datetime(2026, 11, 17), weeks=3, extra_settings=dict(gender='m', accent='gold', look_asked=True, install_dismissed=True))
    return path

def fits(pg): return pg.evaluate("document.scrollingElement.scrollWidth <= innerWidth + 1")
def tall(pg, sel, n=48):
    loc = pg.locator(sel)
    if not loc.count(): return False
    bb = loc.first.bounding_box(); return bool(bb) and bb['height'] >= n - 0.5
def hit48(pg, sel):
    """visual can be smaller; the tappable area (incl. ::after) must be ≥ 48 px"""
    return pg.evaluate("""s => { const b = document.querySelector(s); if (!b) return false; const r = b.getBoundingClientRect(), a = getComputedStyle(b, '::after');
      const ins = a.content !== 'none' ? -parseFloat(a.top || 0) : 0; return r.height + 2 * ins >= 47.5 && r.width + 2 * ins >= 47.5; }""", sel)
def data_core(pg):
    return pg.evaluate("(() => { const d = JSON.parse(localStorage.getItem('liftlog.v1')); return JSON.stringify({v: d.v, schema: d.schema, sets: d.sets, sessions: d.sessions, settings: d.settings, planCustom: d.planCustom}); })()")
def keys(pg): return pg.evaluate("Object.keys(localStorage).sort()")
def calls(pg): return pg.evaluate("(window.__aiCalls || []).length")
def shot(pg, n): hide_toast(pg); pg.wait_for_timeout(300); pg.screenshot(path=SH + n)
def pain_screen(pg):
    pg.evaluate("window.__liftlog.openMobility('pain')"); pg.wait_for_selector('#ai-pain'); pg.wait_for_timeout(200)
def ask_pain(pg, text):
    pg.fill('#aip-q', text); pg.click('#aip-go'); pg.wait_for_timeout(700)
def lib_search(pg, q):
    pg.evaluate("window.__liftlog.goTab ? 0 : 0"); pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(250)
    pg.fill('#lib-search', q); pg.wait_for_timeout(250)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # 1) Default AI-on (site key present): surfaces visible, no Gemini call in this block
    ctx, pg, ca = open_page(b, SMALL, WED, hist('on-ui'))
    check(pg.evaluate('window.__liftlog.version') == EXP, 'on-ui: app ' + EXP)
    check(pg.evaluate('window.FitSetAI.configured()'), 'on-ui: AI is configured (App Check site key present)')
    check(pg.locator('#diet-open').is_visible() and tall(pg, '#diet-open'), 'on-ui: Home diet bar under the tiles, ≥48 px')
    bars = pg.evaluate("['#start-paths', '#diet-launch'].map(s => document.querySelector(s).getBoundingClientRect().top)")
    check(bars[1] > bars[0], 'on-ui: diet bar sits below the four tiles')
    check(pg.locator('#start-paths .start-path').count() == 4 and pg.locator('#quick-anyway').is_visible(), 'on-ui: four tiles + Quick log unchanged')
    check(pg.locator('#home-search').is_visible() and hit48(pg, '#home-search'), 'on-ui: Home search icon visible, ≥48 px tap area')
    check(fits(pg), 'on-ui: Home no sideways scroll')
    check('Coming soon' not in pg.inner_text('body'), 'on-ui: no Coming soon on Home')
    shot(pg, '00-off-home-360.png')  # filename kept so earlier shots are overwritten with the on-state Home
    pg.click('#home-search'); pg.wait_for_timeout(500)
    check(pg.evaluate("document.activeElement && document.activeElement.id") == 'lib-search', 'on-ui: search icon opens and focuses the library search')
    pg.fill('#lib-search', 'something for my knees I can do at home'); pg.wait_for_timeout(250)
    check(pg.locator('#lib-ai-go').is_visible() and tall(pg, '#lib-ai-go'), 'on-ui: Ask FitSet AI row on a sentence query, ≥48 px')
    pg.fill('#lib-search', 'frozen shoulder'); pg.wait_for_timeout(250)
    check('Pendulum' in pg.inner_text('#lib-list'), 'on-ui: normal search still finds frozen-shoulder moves')
    check(pg.locator('#lib-ai').inner_html().strip() == '', 'on-ui: short name query = normal search only (no Ask row)')
    pain_screen(pg)
    t0 = pg.inner_text('#ai-pain')
    check('Coming soon' not in t0 and pg.locator('#aip-go').count() == 1 and tall(pg, '#aip-q') and tall(pg, '#aip-go'), f'on-ui: pain card has Ask box, no Coming soon ({t0!r})')
    check(pg.locator('#mob-body .mob-tile').count() == 7, 'on-ui: all 7 routines still listed')
    has_sr = pg.evaluate("!!(window.SpeechRecognition || window.webkitSpeechRecognition)")
    if has_sr:
        check(pg.locator('#aip-mic').is_visible() and hit48(pg, '#aip-mic'), 'on-ui: pain mic shown when this browser supports SpeechRecognition')
    else:
        check(pg.locator('#aip-mic').count() == 1 and not pg.locator('#aip-mic').is_visible(), 'on-ui: pain mic hidden when SpeechRecognition is missing')
    shot(pg, '01-off-pain-360.png')
    check(not ca, f'on-ui: no console errors ({ca[:3]})')
    ctx.close()

    # 1b) Forced AI-off fallback (no site key): Coming soon, nothing broken
    ctx, pg, ca = open_page(b, SMALL, WED, hist('off'), scripts=(FORCE_OFF,))
    check(pg.evaluate('!window.FitSetAI.configured()'), 'off: AI is not configured without an App Check site key')
    check(pg.locator('#diet-launch').inner_html().strip() == '', 'off: Home diet bar hidden')
    check(pg.locator('#start-paths .start-path').count() == 4 and pg.locator('#quick-anyway').is_visible(), 'off: four tiles + Quick log unchanged')
    pg.click('#home-search'); pg.wait_for_timeout(500)
    pg.fill('#lib-search', 'something for my knees I can do at home'); pg.wait_for_timeout(250)
    check(pg.locator('#lib-ai').inner_html().strip() == '', 'off: no Ask FitSet AI row')
    pain_screen(pg)
    t0 = pg.inner_text('#ai-pain')
    check('Coming soon' in t0 and pg.locator('#aip-go').count() == 0, f'off: pain card says coming soon, no dead button ({t0!r})')
    check(pg.locator('#mob-body .mob-tile').count() == 7, 'off: all 7 routines still listed')
    check(not ca, f'off: no console errors ({ca[:3]})')
    ctx.close()

    # 2) AI on (mocked Gemini): pain → routine, unknown id dropped, start routine
    ctx, pg, ca = open_page(b, SMALL, SAT, hist('on'), scripts=(MOCK,))
    before = data_core(pg)
    check(pg.evaluate('window.FitSetAI.configured()'), 'on: AI configured (mock)')
    pain_screen(pg)
    check(tall(pg, '#aip-go') and tall(pg, '#aip-q'), 'pain: Ask button and box ≥48 px')
    check('AI' in pg.inner_text('#ai-pain .ai-badge') and 'Gemini' in pg.inner_text('#ai-pain .ai-fine'), 'pain: AI badge + fine print')
    ask_pain(pg, 'frozen shoulder, stiff for weeks')
    ids = pg.locator('#aip-out [data-mob-ex]').evaluate_all("els => els.map(e => e.dataset.mobEx)")
    check(len(ids) >= 3 and 'magic-relief-flow' not in ids and 'pendulum-swings' in ids, f'pain: routine shows only library ids, unknown dropped ({ids})')
    check('physio' in pg.inner_text('#aip-out').lower(), 'pain: physio note shown')
    check(pg.locator('#aip-start').is_visible() and tall(pg, '#aip-start'), 'pain: Start routine ≥48 px')
    check(fits(pg), 'pain: no sideways scroll')
    shot(pg, '02-pain-routine-360.png')
    n0 = calls(pg); q0 = pg.evaluate("window.FitSetAI.quotaLeft()")
    ask_pain(pg, 'chest pain and my left arm feels numb')
    check(pg.locator('#aip-out .ai-red').is_visible() and pg.locator('#aip-start').count() == 0, 'red flag: medical-help message, no routine')
    check(calls(pg) == n0 and pg.evaluate("window.FitSetAI.quotaLeft()") == q0, 'red flag: nothing sent, no request used')
    shot(pg, '03-pain-redflag-360.png')
    ask_pain(pg, 'सीने में दर्द और हाथ सुन्न')
    check('डॉक्टर' in pg.inner_text('#aip-out .ai-red'), 'red flag (Hindi): message in Hindi')
    ask_pain(pg, 'मेरी गर्दन में दर्द है, कंप्यूटर पर काम से')
    out = pg.inner_text('#aip-out')
    check('आराम' in out and 'फिज़ियो' in out and 'Chin Tuck' in out, f'Hindi: title + physio note in Hindi, library names as-is ({out[:120]!r})')
    shot(pg, '04-pain-hindi-360.png')
    ask_pain(pg, 'mera kandha bahut akad gaya hai')
    check('Aaram' in pg.inner_text('#aip-out') and 'physio' in pg.inner_text('#aip-out').lower(), 'Hinglish: reply in Hinglish')
    ask_pain(pg, 'ਮੇਰੇ ਗੋਡੇ ਦੁਖਦੇ ਹਨ')
    check('ਫਿਜ਼ੀਓ' in pg.inner_text('#aip-out'), 'Punjabi (Gurmukhi): physio note in Punjabi')
    ask_pain(pg, 'أشعر بألم في أسفل الظهر منذ أسبوع')
    out = pg.inner_text('#aip-out')
    check('راحة' in out and fits(pg), 'Arabic: reply in Arabic, no sideways scroll')
    check(pg.evaluate("getComputedStyle(document.querySelector('#aip-out .mob-lead')).direction") == 'rtl', 'Arabic: explanation renders right-to-left')
    shot(pg, '05-pain-arabic-rtl-360.png')
    ask_pain(pg, 'me duele la espalda de estar sentado')
    check('Alivio' in pg.inner_text('#aip-out'), 'Spanish: reply in Spanish')
    ask_pain(pg, '久坐后腰背僵硬')
    check('缓解' in pg.inner_text('#aip-out'), 'Chinese: reply in Chinese')
    ask_pain(pg, 'frozen shoulder')
    pg.click('#aip-start'); pg.wait_for_selector('#workout:not(.hidden)', timeout=5000); pg.wait_for_timeout(300)
    check(pg.evaluate("window.__liftlog.db.meta.workout.custom.mobility") == 'ai-pain', 'pain: Start routine opens it as a workout (no lifting block)')
    pg.evaluate("window.__liftlog.goHome()"); pg.wait_for_timeout(400)
    ctx.close()

    # 3) Diet chart: Home bar → form → chart → save (new key only) → Plan card
    ctx, pg, ca = open_page(b, SMALL, SAT, hist('diet'), scripts=(MOCK,))
    before = data_core(pg)
    check(pg.locator('#diet-open').is_visible() and tall(pg, '#diet-open'), 'diet: Home bar under the tiles, ≥48 px')
    bars = pg.evaluate("['#start-paths', '#diet-launch'].map(s => document.querySelector(s).getBoundingClientRect().top)")
    check(bars[1] > bars[0], 'diet: bar sits below the four tiles')
    check(fits(pg), 'diet: Home no sideways scroll')
    shot(pg, '06-diet-home-bar-360.png')
    pg.click('#diet-open'); pg.wait_for_selector('#diet-go')
    check(all(tall(pg, s) for s in ('[data-dseg="diet"] [data-v="veg"]', '#diet-cuisine', '#diet-allergy', '#diet-go', '#diet-lang')), 'diet: every control ≥48 px')
    check("We'll aim for about 2500 kcal" in pg.inner_text('#diet-kcal-hint'), 'diet: empty box shows weight-based maintain target (182 lb → 2500)')
    pg.click('[data-dseg="goal"] [data-v="lose"]'); pg.wait_for_timeout(200)
    check("We'll aim for about 2100 kcal" in pg.inner_text('#diet-kcal-hint'), 'diet: hint follows the Lose fat goal (2500 − 400)')
    pg.click('[data-dseg="goal"] [data-v="maintain"]'); pg.wait_for_timeout(200)
    has_sr = pg.evaluate("!!(window.SpeechRecognition || window.webkitSpeechRecognition)")
    if has_sr:
        check(pg.locator('#diet-mic').is_visible() and hit48(pg, '#diet-mic'), 'diet: allergy mic shown when this browser supports SpeechRecognition')
    else:
        check(pg.locator('#diet-mic').count() == 1 and not pg.locator('#diet-mic').is_visible(), 'diet: allergy mic hidden when SpeechRecognition is missing')
    pg.click('[data-dseg="diet"] [data-v="veg"]'); pg.select_option('#diet-cuisine', 'Indian'); pg.fill('#diet-allergy', 'peanuts')
    pg.click('[data-dseg="days"] [data-v="7"]'); pg.select_option('#diet-lang', 'en')
    shot(pg, '07-diet-form-360.png')
    pg.click('#diet-go'); pg.wait_for_selector('#diet-chart', timeout=5000)
    txt = pg.inner_text('#diet-chart')
    check(pg.locator('.diet-day').count() == 7, 'diet: 7-day chart')
    prompts = pg.evaluate("((window.__aiCalls || []).map(c => c.prompt || '')).join(' | ')")
    check('2500' in prompts and '10%' in prompts, 'diet: empty Calories box sent 2500 kcal with a ±10% window in the prompt')
    check('About 1600 kcal — adjust portions to reach your 2500 kcal target' in txt and '≈ 1600 kcal' in txt, 'diet: off-target day keeps 1600 kcal and shows an adjust-portions note')
    check('peanut' not in txt.lower().replace('without peanuts', '') and 'egg bhurji' not in txt.lower(), 'diet: allergy + veg slips are flagged, not shown')
    check('General guidance' in txt, 'diet: general-guidance disclaimer')
    check(fits(pg), 'diet: chart no sideways scroll')
    shot(pg, '08-diet-chart-360.png')
    pg.click('#diet-save'); pg.wait_for_timeout(300)
    k = keys(pg)
    check('fitset.diet.v1' in k and 'fitset.ai.v1' in k, f'diet: saved under fitset.diet.v1 (+ counter fitset.ai.v1) ({k})')
    check(data_core(pg) == before, 'data: liftlog.v1 workouts, settings, plan unchanged')
    pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(300)
    check(pg.locator('#diet-plan-card .diet-entry').is_visible(), 'diet: saved chart shows in Plan under the week')
    pos = pg.evaluate("['#week-plan', '#diet-plan-card', '#mob-entry'].map(s => document.querySelector(s).getBoundingClientRect().top)")
    check(pos[0] < pos[1] < pos[2], 'diet: Plan card between the week and Mobility')
    pg.locator('#diet-plan-card').scroll_into_view_if_needed(); shot(pg, '09-diet-plan-card-360.png')
    # Hindi chart + RTL Urdu/Arabic chart
    pg.click('#diet-plan-card .diet-entry'); pg.wait_for_selector('#diet-go')
    pg.click('[data-dseg="days"] [data-v="1"]'); pg.click('[data-dseg="diet"] [data-v="eggetarian"]'); pg.select_option('#diet-lang', 'hi'); pg.fill('#diet-allergy', '')
    pg.click('#diet-go'); pg.wait_for_selector('#diet-chart', timeout=5000)
    check('नाश्ता' in pg.inner_text('#diet-chart') and 'सामान्य' in pg.inner_text('#diet-chart'), 'diet (Hindi): chart and disclaimer in Hindi')
    shot(pg, '10-diet-hindi-360.png')
    pg.select_option('#diet-lang', 'ar'); pg.click('[data-dseg="diet"] [data-v="non-veg"]'); pg.select_option('#diet-cuisine', 'Middle Eastern')
    pg.click('#diet-go'); pg.wait_for_selector('#diet-chart', timeout=5000)
    check(pg.get_attribute('#diet-chart', 'dir') == 'rtl' and fits(pg), 'diet (Arabic): RTL chart, no sideways scroll')
    shot(pg, '11-diet-arabic-rtl-360.png')
    check(not ca, f'diet: no console errors ({ca[:3]})')
    ctx.close()

    # 4) Smart search: sentence → Ask FitSet AI row; validated ids; any language; normal results unchanged
    ctx, pg, ca = open_page(b, SMALL, SAT, hist('srch'), scripts=(MOCK,))
    pg.click('#home-search'); pg.wait_for_timeout(500)
    pg.fill('#lib-search', 'something for my knees I can do at home with no weights'); pg.wait_for_timeout(300)
    check(pg.locator('#lib-ai-go').is_visible() and tall(pg, '#lib-ai-go'), 'search: Ask FitSet AI row on a sentence query, ≥48 px')
    normal = pg.locator('#lib-list .lib-item').count()
    shot(pg, '12-search-ask-row-360.png')
    pg.click('#lib-ai-go'); pg.wait_for_selector('#lib-ai .ai-search', timeout=5000)
    ids = pg.locator('#lib-ai [data-lib]').evaluate_all("els => els.map(e => e.dataset.lib)")
    progs = pg.locator('#lib-ai [data-prog]').evaluate_all("els => els.map(e => e.dataset.prog)")
    check(ids and 'teleport-squat' not in ids and 'secret-program' not in progs and 'bw3' in progs, f'search: only real ids/programs ({ids[:3]}, {progs})')
    check(pg.locator('#lib-list .lib-item').count() == normal, 'search: normal results unchanged below')
    check(fits(pg), 'search: no sideways scroll')
    shot(pg, '13-search-ai-results-360.png')
    pg.locator('#lib-ai [data-prog]').first.click(); pg.wait_for_timeout(400)
    check(pg.locator('#sheet:not(.hidden)').count() == 1, 'search: program chip opens the program')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.fill('#lib-search', 'घर पर घुटनों के लिए कुछ आसान'); pg.wait_for_timeout(300)
    check(pg.locator('#lib-ai-go').is_visible(), 'search (Hindi): Ask row shows for a Hindi query')
    pg.click('#lib-ai-go'); pg.wait_for_selector('#lib-ai .ai-search', timeout=5000)
    check('विकल्प' in pg.inner_text('#lib-ai') and pg.locator('#lib-ai [data-lib]').count() > 0, 'search (Hindi): mapped to library exercises, note in Hindi')
    shot(pg, '14-search-hindi-360.png')
    pg.fill('#lib-search', 'tamarind shoulder press 3x'); pg.wait_for_timeout(250)
    pg.fill('#lib-search', 'curl'); pg.wait_for_timeout(250)
    check(pg.locator('#lib-ai').inner_html().strip() == '' and pg.locator('#lib-list .lib-item').count() > 0, 'search: short name query = normal search only')
    pg.fill('#lib-search', 'ألم في الكتف تمارين خفيفة'); pg.wait_for_timeout(250)
    check(fits(pg) and pg.evaluate("getComputedStyle(document.querySelector('#lib-search')).unicodeBidi") == 'plaintext', 'search (Arabic): RTL input, no sideways scroll')
    check(not ca, f'search: no console errors ({ca[:3]})')
    ctx.close()

    # 5) Limits, offline, errors
    ctx, pg, ca = open_page(b, SMALL, SAT, hist('lim'), scripts=(MOCK,))
    pg.evaluate("localStorage.setItem('fitset.ai.v1', JSON.stringify({v:1, day: window.FitSetAI.dayKey(), n: 10}))")
    pain_screen(pg); n0 = calls(pg)
    ask_pain(pg, 'stiff lower back')
    check('today' in pg.inner_text('#aip-out').lower() and calls(pg) == n0, 'limit: friendly message, nothing sent')
    check(pg.locator('#aip-out [data-mob-open]').count() == 1, 'limit: offers the ready-made routine instead')
    shot(pg, '15-limit-reached-360.png')
    pg.evaluate("localStorage.removeItem('fitset.ai.v1')")
    ctx.set_offline(True); pg.wait_for_timeout(200)
    ask_pain(pg, 'stiff neck from my desk')
    check('offline' in pg.inner_text('#aip-out').lower() and calls(pg) == n0, 'offline: message, nothing sent')
    shot(pg, '16-offline-360.png')
    pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(250)
    pg.fill('#lib-search', 'frozen shoulder'); pg.wait_for_timeout(250)
    check(pg.locator('#lib-list .lib-item').count() > 0, 'offline: normal search still works')
    pg.fill('#lib-search', 'something gentle for my shoulder at home'); pg.wait_for_timeout(250)
    n_norm = pg.locator('#lib-list .lib-item').count()
    pg.click('#lib-ai-go'); pg.wait_for_timeout(500)
    check('offline' in pg.inner_text('#lib-ai').lower() and pg.locator('#lib-list .lib-item').count() == n_norm, 'offline: Ask row explains, normal results unchanged')
    ctx.set_offline(False)
    pg.evaluate("window.__aiMockMode = 'error'"); pain_screen(pg); ask_pain(pg, 'stiff hips')
    check('try again' in pg.inner_text('#aip-out').lower(), 'error: friendly retry message')
    pg.evaluate("window.__aiMockMode = 'appcheck'"); ask_pain(pg, 'tight hamstrings')
    check('set up' in pg.inner_text('#aip-out').lower(), 'App Check refusal: "isn’t fully set up" message')
    pg.evaluate("window.__aiMockMode = 'badjson'"); ask_pain(pg, 'sore upper back')
    check('couldn’t build a safe routine' in pg.inner_text('#aip-out'), 'bad JSON: no routine, polite message')
    errs_ok = [e for e in ca if 'FitSet AI unavailable' not in e and 'ERR_FAILED' not in e and 'ERR_INTERNET_DISCONNECTED' not in e]  # offline picture loads are expected
    check(not errs_ok, f'limits/errors: no console errors ({errs_ok[:3]})')
    ctx.close()

    # Header with the new search icon: no sideways scroll at 360 / 384 / 412 in Standard and Large text
    for W in (360, 384, 412):
        for large in (False, True):
            ctx, pg, ca = open_page(b, (W, 780), WED, hist('hdr'))
            if large:
                pg.click('.tabs [data-tab="settings"]'); pg.wait_for_timeout(260); pg.click('#text-seg [data-v="large"]'); pg.wait_for_timeout(150); pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(260)
            r = pg.evaluate("[innerWidth, document.scrollingElement.scrollWidth, document.getElementById('theme-btn').getBoundingClientRect().right]")
            check(r[1] <= r[0] and r[2] <= r[0] + 0.5, f'header {W} {"large" if large else "standard"}: search icon fits, no sideways scroll ({r})')
            check(hit48(pg, '#home-search'), f'header {W} {"large" if large else "standard"}: search icon tap area ≥48px')
            if W == 360 and large: shot(pg, '18-header-large-text-360.png')
            ctx.close()

    FAKE_SR = """
window.__fakeSpeech = '';
class FakeSR { constructor(){ this.onresult=null; this.onend=null; this.onerror=null; this.lang=''; this.interimResults=false; this.continuous=false; this.maxAlternatives=1; }
  start(){ const self=this; setTimeout(()=>{ const t=window.__fakeSpeech; const ev={results:[[{transcript:t}]]}; ev.results[0].isFinal=true; self.onresult&&self.onresult(ev); setTimeout(()=>self.onend&&self.onend(),20); },40); }
  stop(){ setTimeout(()=>this.onend&&this.onend(),10); } abort(){} }
window.webkitSpeechRecognition = FakeSR; window.SpeechRecognition = FakeSR;
"""
    SPEAK_OK = """
window.__spoken = [];
const voices = [{ lang: 'en-US', name: 'English' }, { lang: 'hi-IN', name: 'Hindi' }];
window.speechSynthesis = {
  speaking: false, pending: false,
  getVoices(){ return voices; },
  speak(u){ this.speaking = true; window.__spoken.push({ text: u.text, lang: u.lang }); setTimeout(()=>{ this.speaking = false; u.onend && u.onend(); }, 40); },
  cancel(){ this.speaking = false; },
  addEventListener(){}, removeEventListener(){}
};
window.SpeechSynthesisUtterance = function (t) { this.text = t; this.lang = ''; this.voice = null; this.onend = null; this.onerror = null; };
"""

    NO_SR = "delete window.SpeechRecognition; delete window.webkitSpeechRecognition; window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;"
    ctx, pg, ca = open_page(b, SMALL, WED, hist('nosr'), scripts=(MOCK, NO_SR))
    pain_screen(pg)
    check(pg.locator('#aip-mic').count() == 1 and not pg.locator('#aip-mic').is_visible(), 'voice: pain mic hidden when SpeechRecognition is removed')
    pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(250)
    check(pg.locator('#lib-mic').count() == 1 and not pg.locator('#lib-mic').is_visible(), 'voice: search mic hidden when SpeechRecognition is removed')
    pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(250)
    pg.click('#diet-open'); pg.wait_for_selector('#diet-go')
    check(pg.locator('#diet-mic').count() == 1 and not pg.locator('#diet-mic').is_visible(), 'voice: diet mic hidden when SpeechRecognition is removed')
    ctx.close()

    def hook_speak(page):
        page.evaluate("""() => {
          window.__spoken = window.__spoken || [];
          const voices = [{ lang: 'en-US', name: 'English' }, { lang: 'hi-IN', name: 'Hindi' }];
          const synth = window.speechSynthesis || {};
          try { synth.getVoices = () => voices; } catch (e) {}
          try {
            synth.speak = function (u) {
              this.speaking = true;
              window.__spoken.push({ text: u && u.text, lang: u && u.lang });
              setTimeout(() => { this.speaking = false; u && u.onend && u.onend(); }, 30);
            };
            synth.cancel = function () { this.speaking = false; };
          } catch (e) {}
          if (!window.speechSynthesis) window.speechSynthesis = synth;
        }""")

    # v3.5.2: mic fills the box and never auto-submits; Listen reads the result
    ctx, pg, ca = open_page(b, SMALL, WED, hist('voice'), scripts=(MOCK, FAKE_SR, SPEAK_OK))
    hook_speak(pg)
    pain_screen(pg)
    check(pg.locator('#aip-mic').is_visible() and hit48(pg, '#aip-mic'), 'voice: pain mic visible and ≥48 px when SpeechRecognition exists')
    n0 = calls(pg)
    pg.evaluate("window.__fakeSpeech = 'frozen shoulder'")
    pg.click('#aip-mic')
    pg.wait_for_function("document.getElementById('aip-q') && /frozen/i.test(document.getElementById('aip-q').value)", timeout=4000)
    check('frozen shoulder' in pg.input_value('#aip-q').lower(), 'voice: pain box is filled with what was said')
    check(calls(pg) == n0 and pg.locator('#aip-out .ai-result').count() == 0, 'voice: pain does not auto-submit Ask')
    shot(pg, '19-pain-mic-filled-360.png')
    pg.click('#aip-go'); pg.wait_for_selector('#aip-out .ai-result, #aip-listen', timeout=5000); pg.wait_for_timeout(200)
    check(pg.locator('#aip-listen').is_visible() and hit48(pg, '#aip-listen'), 'listen: pain result shows Listen, ≥48 px')
    hook_speak(pg)
    pg.click('#aip-listen'); pg.wait_for_function("window.__spoken && window.__spoken.length > 0", timeout=4000)
    spoken = pg.evaluate("window.__spoken.map(s => s.text).join(' ')")
    check(len(spoken) > 20, f'listen: pain routine was read aloud ({spoken[:80]!r})')
    pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(300)
    check(pg.locator('#lib-mic').is_visible() and hit48(pg, '#lib-mic'), 'voice: search mic visible and ≥48 px')
    pg.evaluate("window.__fakeSpeech = 'something for my knees I can do at home'")
    pg.click('#lib-mic')
    pg.wait_for_function("document.getElementById('lib-search') && /knees/i.test(document.getElementById('lib-search').value)", timeout=4000)
    check('knees' in pg.input_value('#lib-search').lower(), 'voice: search box is filled with what was said')
    check(pg.locator('#lib-ai-go').is_visible(), 'voice: filled sentence still shows Ask FitSet AI (not auto-asked)')
    check(pg.locator('#lib-ai .ai-search').count() == 0, 'voice: search does not auto-submit Ask')
    shot(pg, '20-search-mic-filled-360.png')
    pg.click('.tabs [data-tab="home"]'); pg.wait_for_timeout(300)
    pg.click('#diet-open'); pg.wait_for_selector('#diet-go')
    check(pg.locator('#diet-mic').is_visible() and hit48(pg, '#diet-mic'), 'voice: diet allergy mic visible and ≥48 px')
    pg.evaluate("window.__fakeSpeech = 'peanuts'")
    pg.click('#diet-mic')
    pg.wait_for_function("document.getElementById('diet-allergy') && /peanut/i.test(document.getElementById('diet-allergy').value)", timeout=4000)
    check('peanut' in pg.input_value('#diet-allergy').lower(), 'voice: diet allergy box is filled')
    check(pg.locator('#diet-chart').count() == 0, 'voice: diet does not auto-submit Make my chart')
    shot(pg, '21-diet-mic-filled-360.png')
    pg.click('[data-dseg="diet"] [data-v="veg"]'); pg.select_option('#diet-cuisine', 'Indian'); pg.click('[data-dseg="days"] [data-v="1"]')
    pg.click('#diet-go'); pg.wait_for_selector('#diet-chart', timeout=5000); pg.wait_for_timeout(200)
    check(pg.locator('#diet-listen').is_visible() and hit48(pg, '#diet-listen'), 'listen: diet chart shows Listen, ≥48 px')
    hook_speak(pg)
    pg.evaluate("window.__spoken = []")
    pg.click('#diet-listen'); pg.wait_for_function("window.__spoken && window.__spoken.length > 0", timeout=4000)
    dspoken = pg.evaluate("window.__spoken.map(s => s.text).join(' ')")
    check('Breakfast' in dspoken or 'kcal' in dspoken.lower() or 'calories' in dspoken.lower(), f'listen: diet chart was read aloud ({dspoken[:80]!r})')
    shot(pg, '22-diet-listen-360.png')
    check(not ca, f'voice/listen: no console errors ({ca[:3]})')
    ctx.close()
    b.close()

print(f'\nPASS {len(ok)}  FAIL {len(errs)}')
if errs:
    print('FAILED: ' + '; '.join(errs)); raise SystemExit(1)
