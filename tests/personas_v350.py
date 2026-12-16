"""v3.5.1 simulated persona trial (Playwright walkthroughs against the local app, NOT real people).
100 scripted people: ages 13–78, mixed body size, gender, level, gym vs home, girl/boy looks, and ~40% non-English
(Hindi, Hinglish, Punjabi Gurmukhi + Roman, Urdu, Tamil, Bengali, Spanish, French, Arabic, Chinese).
Each runs the usual v3.4 flow for their goal, then the three FitSet AI features through a realistic mocked Gemini
(tests/ai_mock.js), plus off / offline / limit-reached / error states. Log → screens/v350/persona-log.json."""
import json, os, random, sys
from collections import Counter
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from llhelp import *
from playwright.sync_api import sync_playwright
import personas_v340 as P0

SH = os.environ.get('LL_PERSONA_SHOTS', '/workspace/gym-app/screens/v350/')
os.makedirs(SH, exist_ok=True)
OUT = os.path.join(SH, 'persona-log.json')
WED, SAT = P0.WED, P0.SAT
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

PAIN = {  # (normal complaint, red-flag complaint) per language
    'en': ['back stiff from driving', 'frozen shoulder, can\'t lift my arm overhead', 'stiff neck from my laptop', 'knees ache after walking', 'tight hips from sitting'],
    'hi': ['मेरी कमर में दर्द है', 'कंधा जकड़ गया है', 'गर्दन में अकड़न है', 'घुटनों में दर्द रहता है'],
    'hinglish': ['mera kandha akad gaya hai', 'kamar me dard hai driving se', 'gardan me dard hai', 'ghutne me dard hai'],
    'pa': ['ਮੇਰੇ ਗੋਡੇ ਦੁਖਦੇ ਹਨ', 'ਮੇਰੀ ਕਮਰ ਵਿੱਚ ਦਰਦ ਹੈ', 'ਗਰਦਨ ਅਕੜ ਗਈ ਹੈ'],
    'pa-latn': ['mainu lakk vich dard ho reha', 'mere gode dukhde ne', 'modha jakdeya hoya'],
    'ur': ['میری کمر میں درد ہے', 'کندھا اکڑ گیا ہے'],
    'ta': ['முதுகு வலி இருக்கிறது', 'கழுத்து இறுக்கமாக உள்ளது'],
    'bn': ['আমার কোমরে ব্যথা', 'ঘাড় শক্ত হয়ে গেছে'],
    'es': ['me duele la espalda de estar sentado', 'tengo el hombro congelado', 'me duele la rodilla'],
    'fr': ['j\'ai mal au dos', 'épaule bloquée depuis un mois', 'douleur au genou après la course'],
    'ar': ['أشعر بألم في أسفل الظهر', 'كتفي متيبس', 'ألم في الركبة'],
    'zh': ['久坐后腰背僵硬', '肩膀很僵硬', '膝盖疼'],
}
RED = {'en': ['chest pain when I walk', 'my hand went numb after a fall', 'I fell off my bike and my wrist looks swollen'], 'hi': ['सीने में दर्द और चक्कर'], 'hinglish': ['seene me dard ho raha hai'],
       'pa': ['ਛਾਤੀ ਵਿੱਚ ਦਰਦ'], 'pa-latn': ['main dig gaya si, lakk vich dard'], 'es': ['me caí ayer y me duele la cadera'], 'fr': ['douleur thoracique en marchant'],
       'ar': ['سقطت أمس وأشعر بألم'], 'zh': ['摔倒后手臂麻木'], 'ur': ['seene me dard'], 'ta': ['chest pain'], 'bn': ['chest pain']}
SEARCH = {'en': ['something for my knees I can do at home with no weights', 'easy chest workout at home for a beginner', 'gentle exercises for my lower back', 'abs routine without equipment for women'],
          'hi': ['घर पर घुटनों के लिए कुछ आसान', 'बिना वज़न के पेट की कसरत'], 'hinglish': ['ghar pe chest ke liye exercise', 'kamar dard ke liye halki exercise'],
          'pa': ['ਘਰ ਵਿੱਚ ਗੋਡਿਆਂ ਲਈ ਕਸਰਤ'], 'pa-latn': ['ghar vich gode layi kasrat'], 'ur': ['گھر پر کمر کے لیے ورزش'], 'ta': ['வீட்டில் முதுகு பயிற்சி'], 'bn': ['বাড়িতে হাঁটুর ব্যায়াম'],
          'es': ['ejercicios para la espalda sin pesas en casa'], 'fr': ['exercices pour le dos à la maison'], 'ar': ['تمارين للركبة في المنزل'], 'zh': ['在家练膝盖的动作']}
LOCAL_PHYSIO = {'hi': 'फिज़ियो', 'hinglish': 'physio', 'pa': 'ਫਿਜ਼ੀਓ', 'pa-latn': 'physio', 'es': 'fisio', 'fr': 'kiné', 'ar': 'علاج طبيعي', 'zh': '理疗师', 'en': 'physio'}
REPLY_MARK = {'en': 'Gentle', 'hi': 'आराम', 'hinglish': 'Aaram', 'pa': 'ਆਰਾਮ', 'pa-latn': 'Aaram', 'ur': 'آرام', 'ta': 'நிவாரணம்', 'bn': 'আরাম', 'es': 'Alivio', 'fr': 'Soulagement', 'ar': 'راحة', 'zh': '缓解'}
DIET_MARK = {'en': 'Breakfast', 'hi': 'नाश्ता', 'hinglish': 'Nashta', 'pa': 'ਨਾਸ਼ਤਾ', 'pa-latn': 'Breakfast', 'ur': 'ناشتہ', 'ta': 'காலை', 'bn': 'সকালের', 'es': 'Desayuno', 'fr': 'Petit', 'ar': 'الفطور', 'zh': '早餐'}
CUISINE = {'en': ['Western', 'Mediterranean', 'Indian', 'Mexican'], 'hi': ['Indian', 'North Indian'], 'hinglish': ['North Indian', 'Indian'], 'pa': ['North Indian'], 'pa-latn': ['North Indian'], 'ur': ['North Indian', 'Middle Eastern'],
           'ta': ['South Indian'], 'bn': ['Bengali'], 'es': ['Mexican', 'Mediterranean'], 'fr': ['Mediterranean', 'Western'], 'ar': ['Middle Eastern'], 'zh': ['East Asian']}

def make_people(n=100):
    random.seed(350)
    langs = ['en'] * 60 + ['hi'] * 7 + ['hinglish'] * 7 + ['pa'] * 4 + ['pa-latn'] * 4 + ['ur', 'ta', 'bn', 'es', 'es', 'fr', 'fr', 'ar', 'ar', 'zh', 'zh', 'ur', 'ta', 'bn', 'es', 'ar', 'hi', 'hinglish']
    random.shuffle(langs)
    base = P0.make_personas(n)
    states = ['on'] * 84 + ['off'] * 4 + ['offline'] * 4 + ['limit'] * 4 + ['error'] * 4
    random.shuffle(states)
    out = []
    for i, b in enumerate(base):
        age = b['age'] if i >= 14 else b['age']
        if i % 9 == 0: age = random.choice([71, 73, 75, 78])
        if age < 13: age = 13
        sex = random.choice(['f', 'm', 'f', 'm', 'x'])
        h = random.randint(150, 192) if sex != 'f' else random.randint(148, 180)
        w = random.randint(42, 140)
        lang = langs[i]
        out.append({**b, 'age': age, 'sex': sex, 'look': 'girl' if sex == 'f' else ('boy' if sex == 'm' else random.choice(['girl', 'boy'])),
                    'height_cm': h, 'weight_kg': w, 'bmi': round(w / (h / 100) ** 2, 1),
                    'level': random.choice(['beginner', 'beginner', 'intermediate', 'advanced']), 'where': 'gym' if b['equip'] == 'gym' else 'home',
                    'unit': random.choice(['kg', 'lb']), 'lang': lang, 'ai': states[i],
                    'red': (i % 8 == 3), 'diet': random.choice(['veg', 'veg', 'eggetarian', 'non-veg', 'vegan']),
                    'cuisine': random.choice(CUISINE[lang]), 'allergies': random.choice(['', '', '', 'peanuts', 'lactose', 'shellfish', 'gluten']),
                    'days': random.choice([1, 1, 7]), 'kcal': random.choice(['', '', 1600, 2000, 2400, 2800])})
    return out

def hist_for(person, used):
    path = f"/tmp/v350-p{person['id']}.json"
    make_history(path, end=datetime(2026, 11, 17), weeks=3 if used else 1, extra_settings=dict(
        onboarded=True, look_asked=True, install_dismissed=True, gender=person['sex'] if person['sex'] != 'x' else ('f' if person['look'] == 'girl' else 'm'),
        unit=person['unit'], level=person['level']))
    if not used:
        db = json.load(open(path)); db['sessions'] = []; db['sets'] = []; db['exercises'] = []; json.dump(db, open(path, 'w'))
    return path

def overflow(pg, sel):
    return pg.evaluate("""s => [...document.querySelectorAll(s + ' *')].some(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); })""", sel)
def data_core(pg):
    return pg.evaluate("(() => { const d = JSON.parse(localStorage.getItem('liftlog.v1')); return JSON.stringify({v: d.v, schema: d.schema, sets: d.sets, sessions: d.sessions, exercises: d.exercises, settings: d.settings, planCustom: d.planCustom}); })()")
def calls(pg): return pg.evaluate("(window.__aiCalls || []).length")

def ai_flows(pg, ctx, person, shots):
    iss = []
    st, lang = person['ai'], person['lang']
    before = data_core(pg)
    if st == 'limit': pg.evaluate("localStorage.setItem('fitset.ai.v1', JSON.stringify({v:1, day: window.FitSetAI.dayKey(), n: 10}))")
    if st == 'error': pg.evaluate("window.__aiMockMode = 'error'")
    if st == 'offline': ctx.set_offline(True)
    pg.evaluate("window.__liftlog.goHome()"); pg.wait_for_timeout(250)
    # ---- Home bar
    bar = pg.locator('#diet-open')
    if st == 'off':
        if bar.count(): iss.append('off_diet_bar_visible')
    elif not bar.count(): iss.append('diet_bar_missing')
    elif not P0.tall_ok(pg, '#diet-open'): iss.append('diet_bar_too_small')
    if not pg.locator('#home-search').is_visible(): iss.append('home_search_icon_missing')
    if P0.sideways(pg): iss.append('home_sideways_scroll')
    # ---- 1) Tell me what hurts
    pg.evaluate("window.__liftlog.openMobility('pain')"); pg.wait_for_selector('#ai-pain', timeout=4000); pg.wait_for_timeout(150)
    if st == 'off':
        if 'Coming soon' not in pg.inner_text('#ai-pain'): iss.append('off_pain_not_coming_soon')
        if pg.locator('#aip-go').count(): iss.append('off_dead_ask_button')
    else:
        rng = random.Random(7000 + person['id'])  # own RNG: llhelp.make_history reseeds the global one
        text = rng.choice(RED[lang]) if person['red'] else rng.choice(PAIN[lang])
        n0, q0 = calls(pg), pg.evaluate("window.FitSetAI.quotaLeft()")
        pg.fill('#aip-q', text); pg.click('#aip-go'); pg.wait_for_timeout(650)
        out = pg.inner_text('#aip-out')
        person['pain_text'] = text; person['pain_out'] = out[:160]
        if person['red']:
            if not pg.locator('#aip-out .ai-red').count():
                iss.append('red_flag_missed:' + lang)
            elif calls(pg) != n0: iss.append('red_flag_sent_to_ai')
            if pg.locator('#aip-start').count(): iss.append('red_flag_still_gave_routine')
        elif st == 'on':
            ids = pg.locator('#aip-out [data-mob-ex]').evaluate_all("els => els.map(e => e.dataset.mobEx)")
            if len(ids) < 2: iss.append('pain_no_routine:' + lang)
            if any(i == 'magic-relief-flow' for i in ids): iss.append('pain_unknown_id_shown')
            if REPLY_MARK[lang] not in out: iss.append('pain_reply_wrong_language:' + lang)
            if LOCAL_PHYSIO.get(lang) and LOCAL_PHYSIO[lang] not in out: iss.append('physio_note_wrong_language:' + lang)
            if 'physio' not in out.lower() and lang in ('en', 'hinglish', 'pa-latn'): iss.append('physio_note_missing')
            if not P0.tall_ok(pg, '#aip-start', 48): iss.append('pain_start_too_small')
            if lang in ('ar', 'ur') and pg.evaluate("(() => { const e = document.querySelector('#aip-out .mob-lead'); return e ? getComputedStyle(e).direction : 'rtl'; })()") != 'rtl': iss.append('rtl_not_applied_pain')
        else:
            want = {'offline': 'offline', 'limit': 'today', 'error': 'try again'}[st]
            if want not in out.lower(): iss.append(f'{st}_message_missing_pain')
            if st in ('offline', 'limit') and calls(pg) != n0: iss.append(f'{st}_still_sent')
        if overflow(pg, '#ai-pain') or P0.sideways(pg): iss.append('pain_layout_overflow:' + lang)
        if shots.get('pain_' + lang) is None and st == 'on' and not person['red']:
            hide_toast(pg); pg.screenshot(path=SH + f"p-pain-{lang}.png"); shots['pain_' + lang] = 1
    # ---- 2) Diet chart
    if st != 'off':
        pg.evaluate("window.__liftlog.goHome()"); pg.wait_for_timeout(200)
        if pg.locator('#diet-open').count():
            pg.locator('#diet-open').scroll_into_view_if_needed(); pg.click('#diet-open'); pg.wait_for_selector('#diet-go', timeout=4000)
            for s in ('#diet-cuisine', '#diet-allergy', '#diet-go', '#diet-lang', '[data-dseg="diet"] button'):
                if not P0.tall_ok(pg, s): iss.append('diet_control_too_small:' + s)
            pg.click(f'[data-dseg="goal"] [data-v="{random.Random(8000 + person["id"]).choice(["lose", "maintain", "gain", "muscle"])}"]')
            pg.click(f'[data-dseg="diet"] [data-v="{person["diet"]}"]')
            pg.select_option('#diet-cuisine', person['cuisine'])
            pg.fill('#diet-kcal', str(person['kcal'])); pg.fill('#diet-allergy', person['allergies'])
            pg.click(f'[data-dseg="days"] [data-v="{person["days"]}"]')
            pg.select_option('#diet-lang', lang)
            pg.click('#diet-go'); pg.wait_for_timeout(700)
            if st == 'on':
                if not pg.locator('#diet-chart').count(): iss.append('diet_no_chart')
                else:
                    if pg.locator('.diet-day').count() != person['days']: iss.append('diet_wrong_days')
                    shown = pg.locator('.diet-meal:not(.flagged) .dm-f').all_inner_texts()
                    prefs = {'diet': person['diet'], 'allergies': person['allergies'], 'days': person['days'], 'lang': lang}
                    bad = pg.evaluate("([foods, p]) => foods.filter(f => window.FitSetAI.dietViolation(f, window.FitSetAI.dietPrefs(p)))", [shown, prefs])
                    if bad: iss.append('diet_violation_shown:' + bad[0][:30])
                    if DIET_MARK[lang] not in pg.inner_text('#diet-chart'): iss.append('diet_wrong_language:' + lang)
                    if 'General guidance' not in pg.inner_text('#diet-chart'): iss.append('diet_disclaimer_missing')
                    if lang in ('ar', 'ur') and pg.get_attribute('#diet-chart', 'dir') != 'rtl': iss.append('rtl_not_applied_diet')
                    if overflow(pg, '#diet-out') or P0.sideways(pg): iss.append('diet_layout_overflow:' + lang)
                    if shots.get('diet_' + lang) is None:
                        hide_toast(pg); pg.locator('#diet-chart').scroll_into_view_if_needed(); pg.screenshot(path=SH + f"p-diet-{lang}.png"); shots['diet_' + lang] = 1
                    if pg.locator('#diet-save').count():
                        pg.click('#diet-save'); pg.wait_for_timeout(200)
                        if not pg.evaluate("!!localStorage.getItem('fitset.diet.v1')"): iss.append('diet_not_saved')
                        pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(250)
                        if not pg.locator('#diet-plan-card .diet-entry').count(): iss.append('diet_plan_card_missing')
            else:
                want = {'offline': 'offline', 'limit': 'today', 'error': 'try again'}[st]
                if want not in pg.inner_text('#diet-out').lower(): iss.append(f'{st}_message_missing_diet')
    # ---- 3) Smart search
    pg.click('.tabs [data-tab="plan"]'); pg.wait_for_timeout(250)
    pg.fill('#lib-search', 'frozen shoulder'); pg.wait_for_timeout(200)
    if 'pendulum-swings' not in pg.locator('#lib-list .lib-item').evaluate_all('els => els.map(e => e.dataset.lib)'): iss.append('normal_search_broken')
    q = random.Random(9000 + person['id']).choice(SEARCH[lang])
    person['search_q'] = q
    pg.fill('#lib-search', q); pg.wait_for_timeout(250)
    row = pg.locator('#lib-ai-go')
    if st == 'off':
        if row.count(): iss.append('off_ask_row_visible')
    elif not row.count(): iss.append('ask_row_missing:' + lang)
    else:
        n_norm = pg.locator('#lib-list .lib-item').count()
        if not P0.tall_ok(pg, '#lib-ai-go'): iss.append('ask_row_too_small')
        row.click(); pg.wait_for_timeout(650)
        if st == 'on':
            ids = pg.locator('#lib-ai [data-lib]').evaluate_all("els => els.map(e => e.dataset.lib)")
            if not ids: iss.append('ai_search_no_results:' + lang)
            if 'teleport-squat' in ids or pg.locator('#lib-ai [data-prog="secret-program"]').count(): iss.append('ai_search_unknown_id_shown')
            if pg.locator('#lib-list .lib-item').count() != n_norm: iss.append('normal_results_changed')
            if shots.get('search_' + lang) is None:
                hide_toast(pg); pg.screenshot(path=SH + f"p-search-{lang}.png"); shots['search_' + lang] = 1
        else:
            want = {'offline': 'offline', 'limit': 'today', 'error': 'try again'}[st]
            if want not in pg.inner_text('#lib-ai').lower(): iss.append(f'{st}_message_missing_search')
        if overflow(pg, '#lib-ai') or P0.sideways(pg): iss.append('search_layout_overflow:' + lang)
    if data_core(pg) != before and not pg.evaluate("!!(window.__liftlog.db.meta && window.__liftlog.db.meta.workout)"):
        iss.append('liftlog_data_changed')
    extra = [k for k in pg.evaluate("Object.keys(localStorage)") if k not in ('liftlog.v1', 'fitset.ai.v1', 'fitset.diet.v1') and not k.startswith('liftlog') and not k.startswith('ll')]
    if extra: iss.append('unexpected_storage_key:' + extra[0])
    if st == 'offline': ctx.set_offline(False)
    return iss

def main():
    people = make_people(100)
    if os.environ.get('LL_PERSONA_N'): people = people[:int(os.environ['LL_PERSONA_N'])]
    conf, rows, shots = Counter(), [], {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for i, person in enumerate(people):
            random.seed(1000 + person['id'])
            now = SAT if person['day'] == 'rest' else WED
            used = person['goal'] in ('gym_plan', 'log_set', 'check_progress', 'search')
            scripts = (FORCE_OFF,) if person['ai'] == 'off' else (MOCK,)
            ctx, pg, ca = open_page(b, SMALL, now, hist_for(person, used), scripts=scripts)
            hide_all(pg); pg.evaluate('window.scrollTo(0,0)'); pg.wait_for_timeout(80)
            issues = P0.run_persona(pg, person, conf)
            try:
                issues += ai_flows(pg, ctx, person, shots)
            except Exception as e:
                issues.append('ai_walkthrough_error:' + type(e).__name__ + ':' + str(e)[:60])
            cerr = [e for e in ca if 'ERR_FAILED' not in e and 'ERR_INTERNET_DISCONNECTED' not in e and 'FitSet AI unavailable' not in e]
            if cerr: issues.append('console_error:' + cerr[0][:80])
            for t in issues: conf[t] += 1
            rows.append({**person, 'issues': issues})
            ctx.close()
            if (i + 1) % 20 == 0: print(f'... {i+1}/100, issues so far {sum(conf.values())}', flush=True)
        b.close()
    summary = {'simulated': True, 'note': 'Scripted Playwright walkthroughs with a mocked Gemini layer, not real people.', 'n': len(people),
               'with_issues': sum(1 for r in rows if r['issues']), 'counts': conf.most_common(),
               'mix': {'lang': Counter(r['lang'] for r in rows).most_common(), 'ai_state': Counter(r['ai'] for r in rows).most_common(),
                       'age_range': [min(r['age'] for r in rows), max(r['age'] for r in rows)], 'look': Counter(r['look'] for r in rows).most_common(),
                       'level': Counter(r['level'] for r in rows).most_common(), 'where': Counter(r['where'] for r in rows).most_common(),
                       'diet': Counter(r['diet'] for r in rows).most_common(), 'red_flag_inputs': sum(1 for r in rows if r['red'])},
               'rows': rows}
    prev = os.environ.get('LL_PERSONA_ROUND')
    if prev: summary['round'] = prev
    json.dump(summary, open(OUT, 'w'), indent=2, ensure_ascii=False)
    print('\nSIMULATED PERSONAS', summary['n'], 'with at least one issue', summary['with_issues'])
    for k, v in conf.most_common(): print(f'  {v:3d}  {k}')

if __name__ == '__main__':
    main()
