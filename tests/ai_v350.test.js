/* v3.5.0 FitSet AI: ID validation, red flags, daily limit, offline / not-configured fallback, any-language, data safety. */
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/core.js');
const A = require('../app/ai.js');

function mem() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), keys: () => [...m.keys()] }; }
const allowedPain = [...new Set(C.postureIds())];
const cat = () => A.buildCatalog(C.libraryList().map(e => Object.assign({ post: C.postureIds().includes(e.id) }, e)), C.PROGRAMS, C.MOBILITY_ROUTINES);

describe('ID validation', () => {
  test('validateIds keeps known ids, drops unknown and duplicates, caps', () => {
    const r = A.validateIds(['cat-cow', 'made-up', 'cat-cow', { id: 'childs-pose' }, 7, ''], allowedPain, 5);
    assert.deepEqual(r.kept, ['cat-cow', 'childs-pose']);
    assert.deepEqual(r.dropped, ['made-up']);
    assert.equal(A.validateIds(allowedPain, allowedPain, 3).kept.length, 3);
  });
  test('parsePain: only library moves, sane sets/reps, ≤6 moves, ≥2 needed', () => {
    const j = { title: 'X', why: 'y', moves: [{ id: 'nope', sets: 9 }, { id: 'cat-cow', sets: 9, reps: '999' }, { id: 'childs-pose', sets: 0, reps: '45 sec' }, { id: 'cat-cow' }] };
    const p = A.parsePain(JSON.stringify(j), allowedPain);
    assert.equal(p.ok, true);
    assert.deepEqual(p.moves.map(m => m.id), ['cat-cow', 'childs-pose']);
    assert.equal(p.moves[0].sets, 3); assert.equal(p.moves[0].reps, '20');
    assert.equal(p.moves[1].sets, 1); assert.equal(p.moves[1].reps, '45s');
    assert.deepEqual(p.dropped, ['nope']);
    assert.equal(A.parsePain('{"moves":[{"id":"cat-cow"},{"id":"bogus"}]}', allowedPain).ok, false);
    assert.equal(A.parsePain('not json at all', allowedPain).reason, 'bad-json');
    const many = { moves: allowedPain.slice(0, 10).map(id => ({ id })) };
    assert.equal(A.parsePain(JSON.stringify(many), allowedPain).moves.length, 6);
  });
  test('parsePain accepts fenced JSON and honours a model red flag with its own message', () => {
    assert.equal(A.parsePain('```json\n{"moves":[{"id":"cat-cow"},{"id":"childs-pose"}]}\n```', allowedPain).ok, true);
    const r = A.parsePain('{"redFlag":true,"reason":"weak arm","message":"कृपया डॉक्टर से मिलें।"}', allowedPain);
    assert.equal(r.reason, 'red-flag'); assert.equal(r.message, 'कृपया डॉक्टर से मिलें।');
  });
  test('parseSearch keeps only real exercise ids, program keys and routine ids', () => {
    const c = cat();
    const r = A.parseSearch(JSON.stringify({ exercises: ['bodyweight-squat', 'teleport-squat'], programs: ['bw3', 'secret'], routines: ['lower-back', 'x'], note: 'ok' }), c);
    assert.deepEqual([r.exercises, r.programs, r.routines], [['bodyweight-squat'], ['bw3'], ['lower-back']]);
    assert.deepEqual(r.dropped.sort(), ['secret', 'teleport-squat', 'x']);
    assert.equal(A.parseSearch('{"exercises":["nope"]}', c).ok, false);
  });
});

describe('red flags (checked on the phone, any language)', () => {
  const yes = ['chest pain when I lift', 'my hand is numb', 'tingling down my leg', 'I fell yesterday', 'recent fall on stairs', 'car accident last week', 'I can’t breathe well', 'can\'t bear weight on my ankle', 'I think it is broken',
    'सीने में दर्द', 'हाथ सुन्न है', 'कल गिर गया था', 'seene me dard ho raha hai', 'haath sunn ho gaya', 'ਛਾਤੀ ਵਿੱਚ ਦਰਦ', 'ਮੈਂ ਡਿੱਗ ਗਿਆ', 'dolor en el pecho', 'me caí ayer', 'douleur thoracique', 'je suis tombé', 'ألم في الصدر', 'سقطت أمس', '胸口痛', '我摔倒了'];
  const no = ['frozen shoulder', 'frozen shoulder, can\'t lift my arm overhead', 'can’t move my neck much', 'back stiff from driving', 'tight hamstrings', 'stiff neck from my desk', 'मेरी कमर में दर्द है', 'mera kandha akad gaya hai', 'ਮੇਰੇ ਗੋਡੇ ਦੁਖਦੇ ਹਨ', 'me duele la espalda', 'j’ai mal au dos', 'ألم في الكتف', '膝盖疼'];
  for (const t of yes) test('flags: ' + t, () => assert.ok(A.redFlag(t), t));
  for (const t of no) test('does not flag: ' + t, () => assert.equal(A.redFlag(t), null, t));
  test('red-flag message comes back in the user’s language', () => {
    assert.match(A.RED_MSG('x', 'hi'), /डॉक्टर/); assert.match(A.RED_MSG('x', 'pa'), /ਡਾਕਟਰ/); assert.match(A.RED_MSG('x', 'es'), /médica/);
    assert.match(A.RED_MSG('x', 'fr'), /médecin/); assert.match(A.RED_MSG('x', 'ar'), /الطبية/); assert.match(A.RED_MSG('x', 'zh'), /就医/);
    assert.match(A.RED_MSG('chest pain or pressure', 'en'), /chest pain/); assert.match(A.RED_MSG('x', 'hinglish'), /doctor/);
  });
});

describe('languages', () => {
  const cases = [['मेरी कमर में दर्द है', 'hi'], ['mera kandha akad gaya hai', 'hinglish'], ['ਮੇਰੇ ਗੋਡੇ ਦੁਖਦੇ ਹਨ', 'pa'], ['mainu lakk vich dard ho reha', 'pa-latn'],
    ['me duele la espalda', 'es'], ['j\'ai mal au dos', 'fr'], ['ألم في الكتف', 'ar'], ['膝盖疼', 'zh'], ['back stiff from driving', 'en'], ['میری کمر میں درد ہے', 'ur']];
  for (const [t, l] of cases) test(`detects ${l}: ${t}`, () => assert.equal(A.detectLang(t), l));
  test('RTL only for Arabic and Urdu', () => { assert.ok(A.isRtl('ar') && A.isRtl('ur') && !A.isRtl('hi')); });
  test('pain prompt asks for the reply in the user’s language and keeps ids unchanged', () => {
    const p = A.painPrompt('ਮੇਰੇ ਗੋਡੇ ਦੁਖਦੇ ਹਨ', allowedPain.map(id => ({ id, name: C.EXERCISES[id].name })));
    assert.match(p, /all text in Punjabi \(Gurmukhi\), ids unchanged/);
    assert.ok(p.length < 2000, 'pain prompt stays short: ' + p.length);
  });
  test('search prompt: any language, short (no gym lists unless asked)', () => {
    const c = cat();
    const home = A.searchPrompt('घर पर घुटनों के लिए कुछ आसान', c), gym = A.searchPrompt('cable rows at the gym for my back', c);
    assert.match(home, /any language/); assert.match(home, /in Hindi/);
    assert.ok(!/^machine: /m.test(home) && /^machine: /m.test(gym));
    assert.ok(home.length < 7000, 'search prompt length ' + home.length);
  });
  test('sentence detection: non-Latin scripts and multilingual phrasing go to AI; names stay normal', () => {
    for (const q of ['something for my knees I can do at home with no weights', 'घुटनों के लिए', '膝盖', 'ejercicios para la espalda sin pesas', 'mainu lakk layi kasrat', 'exercices pour le dos à la maison', 'ghar pe chest ke liye'])
      assert.ok(A.isSentenceQuery(q), q);
    for (const q of ['curl', 'frozen shoulder', 'barbell bench press', 'lat pulldown', 'glutes']) assert.equal(A.isSentenceQuery(q), false, q);
  });
  test('diet prompt: language + diet + allergies', () => {
    const p = A.dietPrompt(A.dietPrefs({ diet: 'eggetarian', cuisine: 'South Indian', allergies: 'peanuts', days: 7, lang: 'pa' }));
    assert.match(p, /7-day/); assert.match(p, /eggetarian/); assert.match(p, /Strictly avoid: peanuts/); assert.match(p, /Punjabi \(Gurmukhi\)/);
    assert.ok(p.length < 700);
  });
  test('local physio + diet notes exist for the main languages', () => {
    for (const l of ['hi', 'hinglish', 'pa', 'pa-latn', 'es', 'fr', 'ar', 'zh']) { assert.ok(A.physioFor(l)); assert.notEqual(A.dietNoteFor(l), A.DIET_NOTE); }
    assert.equal(A.physioFor('ta'), null); // model's own note is used, English fine print stays
  });
});

describe('diet chart', () => {
  const chart = (meals, days = 1) => JSON.stringify({ title: 'T', days: Array.from({ length: days }, (_, i) => ({ day: 'D' + i, meals })) });
  test('veg/egg/vegan rules in several languages; allergies', () => {
    const v = A.dietPrefs({ diet: 'veg' }), e = A.dietPrefs({ diet: 'eggetarian' }), vg = A.dietPrefs({ diet: 'vegan' }), al = A.dietPrefs({ diet: 'non-veg', allergies: 'peanuts, shellfish' });
    for (const f of ['Chicken curry', 'Fish fry', 'मछली करी', 'ਚਿਕਨ', 'pollo asado', 'poulet rôti', 'دجاج مشوي', '红烧牛肉', 'machli curry']) assert.ok(A.dietViolation(f, v), f);
    for (const f of ['Egg bhurji', '2 boiled eggs', 'अंडा करी', 'huevos revueltos', 'omelette', 'بيض مسلوق', '鸡蛋饼', 'anda paratha']) { assert.ok(A.dietViolation(f, v), f); assert.equal(A.dietViolation(f, e), null, f); }
    for (const f of ['Paneer tikka', 'Greek yogurt', 'दूध', 'queso']) assert.ok(A.dietViolation(f, vg), f);
    assert.equal(A.dietViolation('Dal, rice, sabzi', v), null);
    assert.ok(A.dietViolation('Peanut chutney', al)); assert.equal(A.dietViolation('Coconut chutney', al), null);
  });
  test('parseDiet: flags slips, caps days/meals, sums kcal, keeps language', () => {
    const d = A.parseDiet(chart([{ meal: 'Breakfast', food: 'Egg bhurji', kcal: 300 }, { meal: 'Lunch', food: 'Dal rice', kcal: 500 }, { meal: 'x', food: 'y', kcal: 99999 }], 9), { diet: 'veg', days: 7, lang: 'hi' });
    assert.equal(d.ok, true); assert.equal(d.chart.days.length, 7); assert.equal(d.chart.removed, 7);
    assert.equal(d.chart.days[0].meals[0].flagged, true); assert.equal(d.chart.days[0].kcal, 800); assert.equal(d.chart.lang, 'hi');
    assert.equal(A.parseDiet('nope', {}).ok, false);
    assert.equal(A.parseDiet(chart([], 1), {}).ok, false);
  });
  test('save/load only under fitset.diet.v1; never liftlog.v1', () => {
    const s = mem(); s.setItem('liftlog.v1', '{"v":1,"schema":5}');
    const d = A.parseDiet(chart([{ meal: 'B', food: 'Poha', kcal: 300 }]), { diet: 'veg' });
    assert.ok(A.saveDiet(d, s));
    assert.deepEqual(s.keys().sort(), ['fitset.diet.v1', 'liftlog.v1']);
    assert.equal(s.getItem('liftlog.v1'), '{"v":1,"schema":5}');
    assert.equal(A.loadDiet(s).chart.days[0].meals[0].food, 'Poha');
    A.clearDiet(s); assert.equal(A.loadDiet(s), null); assert.equal(s.getItem('liftlog.v1'), '{"v":1,"schema":5}');
    s.setItem('fitset.diet.v1', 'garbage'); assert.equal(A.loadDiet(s), null);
  });
});

describe('daily limit (per device, own key)', () => {
  test('10 a day, then blocked; resets the next day; stored only in fitset.ai.v1', () => {
    const s = mem(), d1 = new Date(2026, 11, 6, 9), d2 = new Date(2026, 11, 7, 9);
    for (let i = 0; i < 10; i++) assert.equal(A.useQuota(s, d1, 10), true);
    assert.equal(A.useQuota(s, d1, 10), false); assert.equal(A.quotaLeft(s, d1, 10), 0);
    assert.equal(A.quotaLeft(s, d2, 10), 10); assert.equal(A.useQuota(s, d2, 10), true);
    assert.deepEqual(s.keys(), ['fitset.ai.v1']);
    assert.match(A.LIMIT_MSG(10), /today’s 10/);
  });
  test('corrupt counter is treated as a fresh day', () => { const s = mem(); s.setItem('fitset.ai.v1', '{bad'); assert.equal(A.quotaLeft(s, new Date(), 10), 10); });
});

describe('graceful fallback', () => {
  beforeEach(() => { delete globalThis.FITSET_AI_MOCK; globalThis.LIFTLOG_FIREBASE = { apiKey: 'AIzaX', projectId: 'p', appId: '1:2:web:3', authDomain: 'p.firebaseapp.com' }; globalThis.LIFTLOG_AI = { appCheckSiteKey: '' }; });
  test('not configured without an App Check site key (Firebase enforces App Check for AI Logic)', () => {
    assert.equal(A.configured(), false);
    globalThis.LIFTLOG_AI = { appCheckSiteKey: '6Lxxxx' }; assert.equal(A.configured(), true);
    globalThis.LIFTLOG_AI = { appCheckSiteKey: '6Lxxxx', enabled: false }; assert.equal(A.configured(), false);
    globalThis.LIFTLOG_FIREBASE = { apiKey: 'PASTE_HERE', projectId: 'p', appId: 'a' }; globalThis.LIFTLOG_AI = { appCheckSiteKey: '6L' }; assert.equal(A.configured(), false);
  });
  test('ask() returns a polite "off" message and sends nothing when not configured', async () => {
    const r = await A.ask('pain', 'x', 100);
    assert.equal(r.ok, false); assert.equal(r.code, 'off'); assert.match(r.msg, /isn’t switched on yet/);
  });
  test('friendly errors for App Check, quota, timeout, network', () => {
    assert.match(A.friendlyError(new Error('403 App Check')), /set up/);
    assert.match(A.friendlyError(new Error('429 RESOURCE_EXHAUSTED')), /busy/);
    assert.match(A.friendlyError(new Error('timeout')), /too long/);
    assert.match(A.friendlyError(new Error('Failed to fetch')), /connection/);
  });
  test('model + output caps are small and the default model is a current Flash-Lite', () => {
    assert.equal(A.cfg().model, 'gemini-3.5-flash-lite'); assert.equal(A.cfg().dailyLimit, 10);
    assert.ok(A.MAX_TOKENS.pain <= 400 && A.MAX_TOKENS.search <= 300 && A.MAX_TOKENS.diet7 <= 2400);
  });
});

test('v3.5.0 persona fix: romanized Punjabi + unknown Latin languages fall back to "same language"', () => {
  assert.strictEqual(A.detectLang('modha jakdeya hoya'), 'pa-latn');
  assert.strictEqual(A.detectLang('Rückenschmerzen beim Sitzen'), 'auto');
  assert.strictEqual(A.detectLang('stiff neck from my laptop'), 'en');
  assert.match(A.painPrompt('dor nas costas', [{id:'cat-cow',name:'Cat-cow'}]), /same language as the user/);
  assert.ok(A.redMsgFor('auto', 'chest pain').length > 20);
  assert.strictEqual(A.isRtl('auto'), false);
});


describe('v3.5.2 diet calorie target', () => {
  test('defaults when no body weight: maintain 2000, lose 1600, gain/muscle 2400', () => {
    assert.equal(A.dietCalorieTarget({ goal: 'maintain' }, {}), 2000);
    assert.equal(A.dietCalorieTarget({ goal: 'lose' }, null), 1600);
    assert.equal(A.dietCalorieTarget({ goal: 'gain' }, {}), 2400);
    assert.equal(A.dietCalorieTarget({ goal: 'muscle' }, {}), 2400);
    assert.equal(A.dietCalorieTarget({}, {}), 2000);
  });
  test('uses ~30 kcal/kg, then -400 lose / +300 gain, rounded to 50', () => {
    assert.equal(A.dietCalorieTarget({ goal: 'maintain' }, { kg: 70 }), 2100);
    assert.equal(A.dietCalorieTarget({ goal: 'lose' }, { kg: 70 }), 1700);
    assert.equal(A.dietCalorieTarget({ goal: 'gain' }, { kg: 70 }), 2400);
    assert.equal(A.dietCalorieTarget({ goal: 'muscle' }, { kg: 70 }), 2400);
  });
  test('reads lb body weight and accepts unused sex/age without changing the simple rule', () => {
    assert.equal(A.dietCalorieTarget({ goal: 'maintain' }, { weight: 182, unit: 'lb' }), 2500);
    assert.equal(A.dietCalorieTarget({ goal: 'lose' }, { weight: 182, unit: 'lb', sex: 'm', age: 34 }), 2100);
    assert.equal(A.dietCalorieTarget({ goal: 'maintain' }, { kg: 70, sex: 'f', age: 28 }), 2100);
  });
  test('clamps computed targets to 1400–3500; a typed value wins and is not clamped to that range', () => {
    assert.equal(A.dietCalorieTarget({ goal: 'lose' }, { kg: 50 }), 1400);
    assert.equal(A.dietCalorieTarget({ goal: 'gain' }, { kg: 120 }), 3500);
    assert.equal(A.dietCalorieTarget({ goal: 'maintain', kcal: 1800 }, { kg: 70 }), 1800);
    assert.equal(A.dietCalorieTarget({ goal: 'maintain', kcal: 1200 }, {}), 1200);
    assert.equal(A.dietCalorieTarget({ goal: 'maintain', kcal: '' }, {}), 2000);
  });
  test('dietPrompt states the explicit target and a ±10% window', () => {
    const p = A.dietPrompt({ goal: 'maintain', diet: 'veg', cuisine: 'Indian', kcal: 2000, days: 1, lang: 'en' });
    assert.match(p, /2000 kcal/);
    assert.match(p, /10%/);
    assert.match(p, /1800/);
    assert.match(p, /2200/);
  });
  test('parseDiet notes a day off by more than 15% and does not change the numbers', () => {
    const meals = (ks) => ks.map((kcal, i) => ({ meal: 'M' + i, food: 'poha', kcal }));
    const low = A.parseDiet(JSON.stringify({ title: 't', days: [{ day: 'Today', meals: meals([300, 400, 200, 400]) }], tips: [], note: 'n' }), { goal: 'maintain', diet: 'veg', kcal: 2000, days: 1, lang: 'en' });
    assert.equal(low.ok, true);
    assert.equal(low.chart.days[0].kcal, 1300);
    assert.equal(low.chart.days[0].meals[0].kcal, 300);
    assert.equal(low.chart.days[0].kcalNote, 'About 1300 kcal — adjust portions to reach your 2000 kcal target');
    const edge = A.parseDiet(JSON.stringify({ title: 't', days: [{ day: 'Today', meals: meals([500, 500, 200, 500]) }], tips: [], note: 'n' }), { goal: 'maintain', diet: 'veg', kcal: 2000, days: 1, lang: 'en' });
    assert.equal(edge.chart.days[0].kcal, 1700);
    assert.equal(edge.chart.days[0].kcalNote, undefined); // exactly 15% is not "more than" 15%
    const on = A.parseDiet(JSON.stringify({ title: 't', days: [{ day: 'Today', meals: meals([500, 600, 300, 600]) }], tips: [], note: 'n' }), { goal: 'maintain', diet: 'veg', kcal: 2000, days: 1, lang: 'en' });
    assert.equal(on.chart.days[0].kcal, 2000);
    assert.equal(on.chart.days[0].kcalNote, undefined);
  });
});
