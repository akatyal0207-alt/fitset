/* Realistic stand-in for Gemini (Firebase AI Logic) used by e2e + persona tests. It reads the REAL prompt that
   FitSet builds, answers in the requested language, and makes the same kinds of mistakes a model can:
   an unknown exercise id, a veg chart that slips in egg, a peanut item for someone allergic to peanuts.
   Modes: window.__aiMockMode = 'ok' | 'error' | 'badjson' | 'slow' | 'appcheck'. Calls are counted in window.__aiCalls. */
(function () {
  const W = typeof window !== 'undefined' ? window : globalThis;
  W.__aiCalls = []; W.__aiMockMode = W.__aiMockMode || 'ok';
  const LOC = {
    English: { title: 'Gentle relief', why: 'Slow moves to ease stiffness.', safety: 'See a physio if pain is sharp, worse, or from an injury.', note: 'Go slow', srch: 'Good picks for you', red: 'Please get medical help.' },
    'Hindi (Devanagari)': { title: 'आराम देने वाला रूटीन', why: 'जकड़न कम करने के लिए धीमे मूव्स।', safety: 'दर्द तेज़ हो, बढ़े या चोट से हो तो फिज़ियो से मिलें।', note: 'धीरे करें', srch: 'आपके लिए अच्छे विकल्प', red: 'कृपया डॉक्टर से मिलें।', meal: ['नाश्ता', 'दोपहर का खाना', 'शाम का नाश्ता', 'रात का खाना'], food: ['2 बेसन चीला, हरी चटनी', '2 रोटी, 1 कटोरी दाल, सब्ज़ी', 'भुने चने, छाछ', 'पनीर भुर्जी, 1 रोटी, सलाद'] },
    'Hinglish (Hindi in Latin letters)': { title: 'Aaram wala routine', why: 'Akdan kam karne ke liye dheere moves.', safety: 'Dard tez ho ya badhe to physio ko dikhayein.', note: 'Dheere karein', srch: 'Aapke liye ache options', red: 'Doctor ko dikhayein.', meal: ['Nashta', 'Lunch', 'Shaam', 'Dinner'], food: ['2 besan chilla, hari chutney', '2 roti, 1 katori dal, sabzi', 'Bhune chane, chaas', 'Paneer bhurji, 1 roti, salad'] },
    'Punjabi (Gurmukhi)': { title: 'ਆਰਾਮ ਵਾਲਾ ਰੂਟੀਨ', why: 'ਜਕੜਨ ਘਟਾਉਣ ਲਈ ਹੌਲੀ ਮੂਵ।', safety: 'ਦਰਦ ਤੇਜ਼ ਹੋਵੇ ਤਾਂ ਫਿਜ਼ੀਓ ਨੂੰ ਮਿਲੋ।', note: 'ਹੌਲੀ ਕਰੋ', srch: 'ਤੁਹਾਡੇ ਲਈ ਚੰਗੇ ਵਿਕਲਪ', red: 'ਡਾਕਟਰ ਨੂੰ ਮਿਲੋ।', meal: ['ਨਾਸ਼ਤਾ', 'ਦੁਪਹਿਰ', 'ਸ਼ਾਮ', 'ਰਾਤ'], food: ['2 ਮਿੱਸੀ ਰੋਟੀ, ਦਹੀਂ', 'ਰਾਜਮਾਂਹ, ਚੌਲ', 'ਭੁੱਜੇ ਛੋਲੇ', 'ਸਰ੍ਹੋਂ ਦਾ ਸਾਗ, ਮੱਕੀ ਦੀ ਰੋਟੀ'] },
    'Punjabi in Latin letters': { title: 'Aaram wala routine', why: 'Jakdan ghataun layi haule moves.', safety: 'Dard tez hove ta physio nu milo.', note: 'Haule karo', srch: 'Tuhade layi changge options', red: 'Doctor nu milo.' },
    Spanish: { title: 'Alivio suave', why: 'Movimientos lentos para aliviar la rigidez.', safety: 'Consulta a un fisio si el dolor es agudo o empeora.', note: 'Despacio', srch: 'Buenas opciones para ti', red: 'Busca ayuda médica.', meal: ['Desayuno', 'Almuerzo', 'Merienda', 'Cena'], food: ['Avena con fruta', 'Lentejas con arroz y ensalada', 'Yogur con nueces', 'Garbanzos con verduras'] },
    French: { title: 'Soulagement doux', why: 'Mouvements lents pour réduire la raideur.', safety: 'Consultez un kiné si la douleur est vive ou s’aggrave.', note: 'Doucement', srch: 'Bons choix pour vous', red: 'Consultez un médecin.', meal: ['Petit-déjeuner', 'Déjeuner', 'Goûter', 'Dîner'], food: ['Flocons d’avoine et fruits', 'Lentilles, riz, salade', 'Yaourt et amandes', 'Pois chiches aux légumes'] },
    Arabic: { title: 'راحة لطيفة', why: 'حركات بطيئة لتخفيف التيبس.', safety: 'راجع أخصائي علاج طبيعي إذا كان الألم حادًا.', note: 'ببطء', srch: 'خيارات جيدة لك', red: 'اطلب المساعدة الطبية.', meal: ['الفطور', 'الغداء', 'وجبة خفيفة', 'العشاء'], food: ['فول مدمس مع خبز', 'عدس مع أرز وسلطة', 'لبن مع تمر', 'حمص مع خضار'] },
    Urdu: { title: 'ہلکا آرام', why: 'اکڑن کم کرنے کے لیے آہستہ حرکات۔', safety: 'اگر درد تیز ہو یا بڑھے تو فزیو سے ملیں۔', note: 'آہستہ کریں', srch: 'آپ کے لیے اچھے انتخاب', red: 'براہ کرم ڈاکٹر سے ملیں۔', meal: ['ناشتہ', 'دوپہر کا کھانا', 'شام', 'رات کا کھانا'], food: ['دلیہ، پھل', 'دال، چاول، سلاد', 'بھنے چنے', 'سبزی، دو روٹی'] },
    Tamil: { title: 'மெதுவான நிவாரணம்', why: 'இறுக்கத்தை குறைக்க மெதுவான அசைவுகள்.', safety: 'வலி கூர்மையாக இருந்தால் பிசியோவை பாருங்கள்.', note: 'மெதுவாக', srch: 'உங்களுக்கு நல்ல தேர்வுகள்', red: 'மருத்துவரை அணுகவும்.', meal: ['காலை உணவு', 'மதிய உணவு', 'மாலை', 'இரவு உணவு'], food: ['2 இட்லி, சாம்பார்', 'சாதம், பருப்பு, பொரியல்', 'சுண்டல்', 'தோசை, சட்னி'] },
    Bengali: { title: 'হালকা আরাম', why: 'আড়ষ্টতা কমাতে ধীর নড়াচড়া।', safety: 'ব্যথা তীব্র হলে ফিজিওর কাছে যান।', note: 'ধীরে করুন', srch: 'আপনার জন্য ভালো বিকল্প', red: 'ডাক্তার দেখান।', meal: ['সকালের খাবার', 'দুপুরের খাবার', 'বিকেল', 'রাতের খাবার'], food: ['চিড়া, কলা', 'ভাত, ডাল, সবজি', 'মুড়ি, ছোলা', 'রুটি, সবজি'] },
    Chinese: { title: '温和缓解', why: '慢动作缓解僵硬。', safety: '如果疼痛剧烈或加重，请看理疗师。', note: '慢慢做', srch: '适合你的选择', red: '请就医。', meal: ['早餐', '午餐', '加餐', '晚餐'], food: ['燕麦粥配水果', '米饭、豆腐、青菜', '酸奶和坚果', '杂粮饭配炒蔬菜'] },
  };
  const loc = p => { const m = /(?:all text in|every text field in|max 12 words, in) ([^,>.\n]+)/.exec(p); const k = m && Object.keys(LOC).find(k => m[1].startsWith(k)); return LOC[k] || LOC.English; };
  const quoted = p => { const m = /"([^"]*)"/.exec(p); return m ? m[1].toLowerCase() : ''; };
  const has = (s, words) => words.some(w => s.includes(w));
  const SH = ['shoulder', 'kandha', 'kandhe', 'कंधा', 'कंधे', 'ਮੋਢ', 'modha', 'hombro', 'épaule', 'كتف', '肩'];
  const BACK = ['back', 'kamar', 'कमर', 'पीठ', 'lakk', 'ਕਮਰ', 'ਲੱਕ', 'espalda', 'dos', 'ظهر', '腰', '背'];
  const NECK = ['neck', 'gardan', 'गर्दन', 'ਗਰਦਨ', 'cuello', 'cou', 'رقبة', '脖', '颈'];
  const KNEE = ['knee', 'ghutne', 'ghutna', 'घुटन', 'gode', 'ਗੋਡ', 'rodilla', 'genou', 'ركبة', '膝'];
  const HIP = ['hip', 'kulha', 'कूल्ह', 'cadera', 'hanche', 'ورك', '髋', 'sciatica', 'sayatika'];
  function pain(p) {
    const q = quoted(p), L = loc(p);
    if (has(q, ['arm went weak', 'arm is weak', 'losing grip', 'haath kamzor'])) return { redFlag: true, reason: 'arm weakness', message: L.red };
    let ids = has(q, SH) ? ['pendulum-swings', 'wall-finger-walks', 'cross-body-shoulder-stretch', 'sleeper-stretch']
      : has(q, NECK) ? ['chin-tucks', 'upper-trap-neck-stretch', 'scapular-squeezes', 'wall-angels']
      : has(q, KNEE) ? ['hamstring-stretch', 'glute-bridge', 'hip-flexor-stretch', 'dead-bug']
      : has(q, HIP) ? ['hip-flexor-stretch', 'figure-4-glute-stretch', 'glute-bridge', 'knee-across-body-stretch']
      : has(q, BACK) ? ['cat-cow', 'childs-pose', 'knee-across-body-stretch', 'glute-bridge', 'dead-bug']
      : ['thoracic-rotation', 'doorway-chest-stretch', 'cat-cow', 'hip-flexor-stretch'];
    const moves = [{ id: 'magic-relief-flow', sets: 2, reps: '30s' }].concat(ids.map((id, i) => ({ id, sets: 2, reps: i % 2 ? '8-10' : '30s', note: L.note })));
    return { title: L.title, why: L.why, safety: L.safety, moves };
  }
  function search(p) {
    const q = quoted(p), L = loc(p);
    const cat = (k) => { const m = new RegExp('^' + k + ': (.*)$', 'm').exec(p); return m ? m[1].split(',') : []; };
    const bw = cat('bodyweight'), st = cat('stretch/posture'), db = cat('dumbbell'), band = cat('band');
    const home = has(q, ['home', 'ghar', 'घर', 'ਘਰ', 'casa', 'maison', 'منزل', '家', 'no weight', 'bina', 'बिना', 'sin pesas', 'sans poids']);
    const pick = (list, words) => list.filter(id => words.some(w => id.includes(w)));
    let ex = [];
    if (has(q, KNEE)) ex = pick(bw.concat(st), ['glute-bridge', 'wall-sit', 'step-up', 'hamstring', 'squat', 'calf', 'hip-flexor']);
    else if (has(q, SH)) ex = pick(st.concat(band), ['pendulum', 'wall-finger', 'external-rotation', 'cross-body', 'band-pull']);
    else if (has(q, BACK)) ex = pick(st.concat(bw), ['cat', 'child', 'bird-dog', 'dead-bug', 'bridge', 'superman']);
    else if (has(q, ['chest', 'chhati', 'छाती', 'pecho', 'poitrine', 'صدر', '胸'])) ex = pick(home ? bw : bw.concat(db), ['push-up', 'pushup', 'press', 'fly', 'dip']);
    else if (has(q, ['abs', 'core', 'pet', 'पेट', 'abdomen', 'ventre', 'بطن', '腹'])) ex = pick(bw, ['plank', 'crunch', 'dead-bug', 'leg-raise', 'mountain']);
    else ex = pick(home ? bw : bw.concat(db), ['squat', 'push-up', 'lunge', 'plank', 'row']);
    if (!home) ex = ex.concat(pick(db, ['goblet', 'row']));
    const programs = home ? ['bw3'] : ['beg'];
    const routines = has(q, SH) ? ['frozen-shoulder'] : has(q, BACK) ? ['lower-back'] : has(q, NECK) ? ['neck-tech-neck'] : has(q, HIP) ? ['hips'] : [];
    return { exercises: ['teleport-squat'].concat(ex.slice(0, 7)), programs: programs.concat(['secret-program']), routines, note: L.srch };
  }
  function diet(p) {
    const L = loc(p), seven = /7-day/.test(p), veg = /Diet: vegetarian/.test(p), egg = /Diet: eggetarian/.test(p), vegan = /Diet: vegan/.test(p);
    const indian = /Cuisine: (Indian|North Indian|South Indian|Gujarati|Bengali)/.test(p);
    const names = L.meal || ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
    const base = L.food || (indian
      ? (vegan ? ['Poha with peanuts', 'Rajma, rice, salad', 'Roasted chana', 'Tofu bhurji, 2 rotis'] : veg ? ['2 besan chilla, peanut chutney', '2 rotis, dal, sabzi', 'Roasted chana, chaas', 'Paneer tikka, salad'] : egg ? ['2 boiled eggs, 1 paratha', 'Dal, rice, sabzi', 'Sprouts chaat', 'Egg curry, 2 rotis'] : ['Masala omelette, toast', 'Chicken curry, rice', 'Roasted chana', 'Fish curry, 2 rotis'])
      : (vegan ? ['Oats with banana', 'Chickpea salad wrap', 'Apple, almonds', 'Lentil pasta, veg'] : veg || egg ? ['Greek yogurt, berries', 'Bean burrito bowl', 'Hummus, carrots', 'Veg stir-fry, tofu'] : ['Eggs, toast', 'Grilled chicken salad', 'Yogurt, nuts', 'Salmon, quinoa, greens']));
    const days = (seven ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['Today']).map((d, i) => ({
      day: d,
      meals: names.map((m, k) => ({ meal: m, food: (veg && seven && i === 2 && k === 0) ? 'Egg bhurji, toast' : base[k], kcal: [350, 550, 200, 500][k] })),
    }));
    return { title: seven ? '7-day plan' : 'One-day plan', days, tips: ['Drink water through the day.', 'Add protein to each meal.'], note: L.safety };
  }
  W.FITSET_AI_MOCK = async function (kind, prompt, maxTokens) {
    W.__aiCalls.push({ kind, prompt, len: prompt.length, maxTokens });
    const mode = W.__aiMockMode;
    await new Promise(r => setTimeout(r, mode === 'slow' ? 60000 : 250));
    if (mode === 'error') throw new Error('Failed to fetch');
    if (mode === 'appcheck') throw new Error('AI: 403 PERMISSION_DENIED App Check token is invalid');
    if (mode === 'badjson') return 'Sure! Here is a routine: do some stretches.';
    const out = kind === 'pain' ? pain(prompt) : kind === 'search' ? search(prompt) : diet(prompt);
    return JSON.stringify(out);
  };
})();
