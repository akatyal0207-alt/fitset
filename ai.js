/* FitSet v3.5.0 — optional Gemini features through Firebase AI Logic (firebase/ai, Gemini Developer API backend).
   No custom server. Loaded lazily from gstatic only when someone taps an AI button.
   Everything here degrades to "not available" when offline, when AI isn't configured, when the daily
   per-device limit is used up, or on any error. Normal FitSet features never depend on this file.
   Storage: only two NEW localStorage keys — 'fitset.ai.v1' (daily request counter) and 'fitset.diet.v1'
   (a saved diet chart). Never touches liftlog.v1, IndexedDB, or the backup format. */
(function (g) {
  'use strict';

  const QUOTA_KEY = 'fitset.ai.v1';
  const DIET_KEY = 'fitset.diet.v1';
  const DEFAULTS = { sdk: '13.4.0', model: 'gemini-3.5-flash-lite', dailyLimit: 10, appCheckProvider: 'recaptcha-enterprise', appCheckSiteKey: '', appCheckDebug: false, limitedUseTokens: false, enabled: true, timeoutMs: 25000 };
  const MAX_TOKENS = { pain: 400, search: 300, diet1: 900, diet7: 2400 };

  function cfg() { return Object.assign({}, DEFAULTS, (g && g.LIFTLOG_AI) || {}); }
  const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

  // ---------------- daily per-device limit ----------------
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function store(s) { if (s) return s; try { return g.localStorage; } catch (e) { return null; } }
  function readQuota(s, now) {
    const st = store(s), today = dayKey(now);
    let q = null; try { q = JSON.parse(st && st.getItem(QUOTA_KEY) || 'null'); } catch (e) { q = null; }
    if (!q || q.day !== today || !(q.n >= 0)) q = { day: today, n: 0 };
    return q;
  }
  function quotaLeft(s, now, limit) {
    const lim = limit || cfg().dailyLimit;
    return Math.max(0, lim - readQuota(s, now).n);
  }
  function useQuota(s, now, limit) {
    const lim = limit || cfg().dailyLimit, q = readQuota(s, now);
    if (q.n >= lim) return false;
    q.n += 1;
    try { store(s).setItem(QUOTA_KEY, JSON.stringify({ v: 1, day: q.day, n: q.n })); } catch (e) { /* private mode: still allow */ }
    return true;
  }
  const LIMIT_MSG = n => `You’ve used today’s ${n} FitSet AI requests on this phone. They reset tomorrow. Everything else in FitSet still works, including normal search and the ready-made routines.`;

  // ---------------- language: detect from the user's own text (any language works; these get local safety text) ----------------
  const LANGS = {
    en: 'English', hi: 'Hindi (Devanagari)', hinglish: 'Hinglish (Hindi in Latin letters)', pa: 'Punjabi (Gurmukhi)', 'pa-latn': 'Punjabi in Latin letters',
    es: 'Spanish', fr: 'French', ar: 'Arabic', zh: 'Chinese', ur: 'Urdu', bn: 'Bengali', ta: 'Tamil', te: 'Telugu', gu: 'Gujarati', mr: 'Marathi', ru: 'Russian', ja: 'Japanese', ko: 'Korean',
  };
  const RTL = new Set(['ar', 'ur']);
  function detectLang(text) {
    const s = String(text || '');
    if (/[\u0A00-\u0A7F]/.test(s)) return 'pa';
    if (/[\u0900-\u097F]/.test(s)) return /[ळ]|आहे|माझ/.test(s) ? 'mr' : 'hi';
    if (/[\u0980-\u09FF]/.test(s)) return 'bn';
    if (/[\u0A80-\u0AFF]/.test(s)) return 'gu';
    if (/[\u0B80-\u0BFF]/.test(s)) return 'ta';
    if (/[\u0C00-\u0C7F]/.test(s)) return 'te';
    if (/[\u0600-\u06FF]/.test(s)) return /[ٹڈڑںےۓہھ]/.test(s) ? 'ur' : 'ar';
    if (/[\u3040-\u30FF]/.test(s)) return 'ja';
    if (/[\uAC00-\uD7AF]/.test(s)) return 'ko';
    if (/[\u4E00-\u9FFF]/.test(s)) return 'zh';
    if (/[\u0400-\u04FF]/.test(s)) return 'ru';
    const l = s.toLowerCase();
    if (/\b(mainu|menu|mere nu|vich|ho reha|ho rahi|dukhda|peed|layi|karan|gode|lakk|modha|modhe|jakdeya|jakdya|hoya|dukhde|dukhdi|dukhda|pith|kasrat karni)\b/.test(l)) return 'pa-latn';
    if (/\b(mera|meri|mere|mujhe|mujhko|dard|hai|nahi|nahin|kamar|ghutne|ghutna|kandha|gardan|se|ke liye|ho raha|ho rahi|bahut|thoda|akad|jakdan)\b/.test(l) && /\b(dard|hai|mera|meri|mujhe|kamar|ghutne|kandha|gardan|akad|ke liye|ho raha|ho rahi)\b/.test(l)) return 'hinglish';
    if (/[ñ¿¡]|\b(dolor|espalda|rodilla|hombro|cuello|me duele|tengo|para|sin pesas|en casa|ejercicio|rodillas)\b/.test(l)) return 'es';
    if (/[çœ]|\b(douleur|dos|genou|genoux|épaule|cou|j'ai|mal au|mal à|pour|sans poids|à la maison|exercice)\b|[àâéèêëîïôûù]/.test(l)) return 'fr';
    // Latin text with no English words: let the model answer in the user's own language.
    if (!/\b(i|i'm|im|my|me|the|a|an|and|or|to|of|in|on|at|for|with|from|after|when|is|it|can|cant|can't|pain|hurts?|ache|aches|aching|sore|stiff|tight|back|neck|knees?|shoulders?|hips?|legs?|arms?|wrists?|ankles?|exercises?|workouts?|routine|stretch|home|gym|weights?|easy|gentle|beginner|something|abs|chest|core)\b/.test(l.replace(/[’]/g, "'"))) return 'auto';
    return 'en';
  }
  const langName = code => LANGS[code] || 'the same language as the user’s text';
  const isRtl = code => RTL.has(code);
  const T_RED = {
    en: l => `Because you mentioned ${l}, please get medical help instead of exercising — call your local emergency number if it’s sudden or severe, or see a doctor or physio soon. FitSet won’t suggest a routine for this.`,
    hi: () => 'आपने जो लक्षण बताए हैं, उनके लिए कृपया व्यायाम न करें और डॉक्टर से मिलें। अगर यह अचानक या बहुत तेज़ है, तो तुरंत अपने स्थानीय इमरजेंसी नंबर पर कॉल करें। FitSet इसके लिए कोई रूटीन नहीं देगा।',
    hinglish: () => 'Aapne jo bataya hai uske liye exercise mat kijiye, doctor ya physio ko dikhaiye. Agar yeh achanak ya bahut tez hai, to turant emergency number par call kijiye. FitSet iske liye routine nahi dega.',
    pa: () => 'ਤੁਸੀਂ ਜੋ ਦੱਸਿਆ ਹੈ ਉਸ ਲਈ ਕਸਰਤ ਨਾ ਕਰੋ, ਡਾਕਟਰ ਜਾਂ ਫਿਜ਼ੀਓ ਨੂੰ ਦਿਖਾਓ। ਜੇ ਇਹ ਅਚਾਨਕ ਜਾਂ ਬਹੁਤ ਤੇਜ਼ ਹੈ, ਤਾਂ ਤੁਰੰਤ ਐਮਰਜੈਂਸੀ ਨੰਬਰ ’ਤੇ ਕਾਲ ਕਰੋ। FitSet ਇਸ ਲਈ ਰੂਟੀਨ ਨਹੀਂ ਦੇਵੇਗਾ।',
    'pa-latn': () => 'Tusi jo dasseya hai us layi kasrat na karo, doctor ja physio nu dikhao. Je eh achanak ja bahut tez hai, ta turant emergency number te call karo. FitSet is layi routine nahi devega.',
    es: () => 'Por lo que describes, no hagas ejercicio y busca ayuda médica. Si es repentino o muy fuerte, llama al número de emergencias. FitSet no sugerirá una rutina para esto.',
    fr: () => 'D’après ce que vous décrivez, ne faites pas d’exercice et consultez un médecin. Si c’est soudain ou très fort, appelez le numéro d’urgence. FitSet ne proposera pas de routine pour cela.',
    ar: () => 'بناءً على ما ذكرته، لا تمارس الرياضة واطلب المساعدة الطبية. إذا كان الأمر مفاجئًا أو شديدًا، اتصل برقم الطوارئ فورًا. لن يقترح FitSet تمارين لهذه الحالة.',
    zh: () => '根据你描述的情况，请不要锻炼，尽快就医。如果症状突然或很严重，请立即拨打急救电话。FitSet 不会为此推荐训练。',
  };
  const T_PHYSIO = {
    en: 'General guidance, not a diagnosis. Move gently and stop if it hurts. See a physio or doctor if the pain is sharp, getting worse, or came from an injury.',
    hi: 'यह सामान्य सलाह है, निदान नहीं। धीरे-धीरे करें और दर्द हो तो रुकें। अगर दर्द तेज़ है, बढ़ रहा है, या चोट से हुआ है, तो फिज़ियो या डॉक्टर से मिलें।',
    hinglish: 'Yeh general guidance hai, diagnosis nahi. Aaram se karein aur dard ho to ruk jaayein. Agar dard tez hai, badh raha hai, ya chot se hua hai, to physio ya doctor ko dikhayein.',
    pa: 'ਇਹ ਆਮ ਸਲਾਹ ਹੈ, ਨਿਦਾਨ ਨਹੀਂ। ਹੌਲੀ-ਹੌਲੀ ਕਰੋ ਅਤੇ ਦਰਦ ਹੋਵੇ ਤਾਂ ਰੁਕੋ। ਜੇ ਦਰਦ ਤੇਜ਼ ਹੈ, ਵੱਧ ਰਿਹਾ ਹੈ, ਜਾਂ ਸੱਟ ਤੋਂ ਹੈ, ਤਾਂ ਫਿਜ਼ੀਓ ਜਾਂ ਡਾਕਟਰ ਨੂੰ ਮਿਲੋ।',
    'pa-latn': 'Eh aam salah hai, diagnosis nahi. Haule-haule karo te dard hove ta ruko. Je dard tez hai, vadh reha hai, ja satt ton hai, ta physio ja doctor nu milo.',
    es: 'Orientación general, no un diagnóstico. Muévete con suavidad y para si duele. Consulta a un fisioterapeuta o médico si el dolor es agudo, empeora o viene de una lesión.',
    fr: 'Conseils généraux, pas un diagnostic. Bougez doucement et arrêtez si ça fait mal. Consultez un kiné ou un médecin si la douleur est vive, s’aggrave ou vient d’une blessure.',
    ar: 'هذه إرشادات عامة وليست تشخيصًا. تحرك بلطف وتوقف إذا شعرت بألم. راجع أخصائي علاج طبيعي أو طبيبًا إذا كان الألم حادًا أو يزداد سوءًا أو ناتجًا عن إصابة.',
    zh: '这只是一般建议，不是诊断。动作要轻柔，疼就停下。如果疼痛剧烈、越来越重或由受伤引起，请看理疗师或医生。',
  };
  const T_DIET = {
    en: 'General guidance only, not medical or dietitian advice. Check labels for allergens, and talk to a doctor or dietitian if you have a health condition, are pregnant, or take medication.',
    hi: 'यह केवल सामान्य जानकारी है, डॉक्टर या डाइटीशियन की सलाह नहीं। एलर्जी के लिए लेबल देखें, और अगर कोई बीमारी है, गर्भवती हैं या दवा लेते हैं तो डॉक्टर से बात करें।',
    hinglish: 'Yeh sirf general guidance hai, doctor ya dietitian ki salah nahi. Allergy ke liye label check karein, aur koi bimari, pregnancy ya dawai ho to doctor se baat karein.',
    pa: 'ਇਹ ਸਿਰਫ਼ ਆਮ ਜਾਣਕਾਰੀ ਹੈ, ਡਾਕਟਰ ਜਾਂ ਡਾਇਟੀਸ਼ੀਅਨ ਦੀ ਸਲਾਹ ਨਹੀਂ। ਐਲਰਜੀ ਲਈ ਲੇਬਲ ਵੇਖੋ, ਅਤੇ ਬਿਮਾਰੀ, ਗਰਭ ਜਾਂ ਦਵਾਈ ਹੋਵੇ ਤਾਂ ਡਾਕਟਰ ਨਾਲ ਗੱਲ ਕਰੋ।',
    'pa-latn': 'Eh sirf aam jaankari hai, doctor ja dietitian di salah nahi. Allergy layi label vekho, te bimari, pregnancy ja dawai hove ta doctor naal gall karo.',
    es: 'Solo orientación general, no consejo médico ni de nutricionista. Revisa las etiquetas por alérgenos y consulta a un médico si tienes una condición de salud, estás embarazada o tomas medicación.',
    fr: 'Conseils généraux uniquement, pas un avis médical ou diététique. Vérifiez les allergènes sur les étiquettes et parlez à un médecin si vous avez un problème de santé, êtes enceinte ou prenez un traitement.',
    ar: 'إرشادات عامة فقط وليست نصيحة طبية أو غذائية. تحقق من مسببات الحساسية على الملصقات، واستشر طبيبًا إذا كانت لديك حالة صحية أو كنتِ حاملًا أو تتناول أدوية.',
    zh: '仅供一般参考，不是医疗或营养师建议。请查看标签中的过敏原；如有疾病、怀孕或正在服药，请咨询医生。',
  };
  const redMsgFor = (code, label) => (T_RED[code] || T_RED.en)(label);
  const physioFor = code => T_PHYSIO[code] || null;
  const dietNoteFor = code => T_DIET[code] || T_DIET.en;

  // ---------------- safety: red flags (checked on the phone, before anything is sent) ----------------
  const RED_FLAGS = [
    [/chest (pain|tight|pressure)|pain in (my )?chest|heart attack/i, 'chest pain or pressure'],
    [/numb|tingl|pins and needles|can'?t feel/i, 'numbness or tingling'],
    [/\b(recent(ly)? )?(fell|fall|fallen|falling)\b|\btripped\b|\baccident\b|\bcrash/i, 'a fall or accident'],
    [/short(ness)? of breath|breathless|can'?t breathe|trouble breathing/i, 'trouble breathing'],
    [/faint|passed out|blacked out|dizz/i, 'fainting or dizziness'],
    [/slurred|face droop|drooping face|sudden weakness|weak(ness)? (in|down) (my )?(arm|leg|side)/i, 'sudden weakness or slurred speech'],
    [/bladder|bowel|wet myself|incontinen/i, 'bladder or bowel changes'],
    [/fever|night sweats|unexplained weight loss/i, 'fever or unexplained weight loss'],
    [/broken|fracture|dislocat|deform|heard a pop|bone sticking/i, 'a possible fracture or dislocation'],
    [/can'?t (move (my )?(legs?|body)|walk|stand|bear weight)|unable to (walk|stand|bear weight)/i, 'not being able to walk or bear weight'],
    [/hit (my )?head|head injury|concussion/i, 'a head injury'],
    [/(severe|unbearable|worst|excruciating) pain|pain (is )?(unbearable|severe|excruciating)/i, 'severe pain'],
  ];
  // Other languages (substring match; no \b for non-Latin scripts)
  const RED_FLAGS_I18N = [
    [/सीने में दर्द|छाती में दर्द|सीने में जकड़|सुन्न|झुनझुनी|गिर गया|गिर गई|गिर गए|गिरने से|दुर्घटना|एक्सीडेंट|सांस (लेने में|नहीं|फूल)|साँस|बेहोश|चक्कर|बुखार|हड्डी टूट|फ्रैक्चर|पेशाब|लकवा/, 'hi'],
    [/\b(seene|sine|chhati|chati|chest) (me|mein|main) dard|\bsunn\b|jhunjhuni|\bgir (gaya|gayi|gaye|gya|gyi)\b|girne se|accident|saans (nahi|phool|lene)|behosh|chakkar|bukhar|haddi (toot|tut)/i, 'hinglish'],
    [/ਛਾਤੀ (ਵਿੱਚ|ਚ) ਦਰਦ|ਸੁੰਨ|ਡਿੱਗ|ਹਾਦਸ|ਸਾਹ (ਨਹੀਂ|ਚੜ੍ਹ|ਲੈਣ)|ਬੇਹੋਸ਼|ਚੱਕਰ|ਬੁਖ਼ਾਰ|ਬੁਖਾਰ|ਹੱਡੀ ਟੁੱਟ/, 'pa'],
    [/chhati (vich|ch) dard|\bdigg?(eya|ya|i) (gaya|gayi|si)?|\bdig gaya\b|haads(a|e)|saah (nahi|chad)|haddi tutt/i, 'pa-latn'],
    [/dolor (en el|de|del) pecho|entumec|hormigueo|me ca[ií]|ca[ií]da|accidente|falta de aire|no puedo respirar|desmay|mareo|fiebre|fractura|hueso roto/i, 'es'],
    [/douleur (à la |dans la )?poitrine|douleur thoracique|engourdi|fourmill|je suis tomb|chute|accident|essouffl|du mal à respirer|évanoui|vertige|fièvre|fracture/i, 'fr'],
    [/ألم في الصدر|ألم الصدر|خدر|تنميل|سقطت|وقعت|سقوط|حادث|ضيق في التنفس|صعوبة في التنفس|إغماء|دوخة|حمى|كسر/, 'ar'],
    [/胸痛|胸口痛|胸口疼|麻木|刺痛|摔倒|跌倒|摔了|事故|车祸|呼吸困难|喘不过气|晕倒|头晕|发烧|骨折/, 'zh'],
  ];
  function redFlag(text) {
    const t = String(text || '').replace(/[’‘`]/g, "'");
    for (const [re, label] of RED_FLAGS) if (re.test(t)) return label;
    for (const [re] of RED_FLAGS_I18N) if (re.test(t)) return 'a warning sign';
    return null;
  }
  const RED_MSG = (label, code) => redMsgFor(code || 'en', label);
  const PHYSIO_NOTE = 'General guidance, not a diagnosis. Move gently and stop if it hurts. See a physio or doctor if the pain is sharp, getting worse, or came from an injury.';
  const DIET_NOTE = 'General guidance only, not medical or dietitian advice. Check labels for allergens, and talk to a doctor or dietitian if you have a health condition, are pregnant, or take medication.';

  // ---------------- parsing + validation (never trust the model) ----------------
  function parseJSON(text) {
    if (text && typeof text === 'object') return text;
    let s = String(text || '').trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(s); } catch (e) { /* try the first {...} block */ }
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { return null; } }
    return null;
  }
  function toSet(allowed) { return allowed instanceof Set ? allowed : new Set(Array.isArray(allowed) ? allowed : Object.keys(allowed || {})); }
  /** Keep only IDs FitSet knows; drop unknown ones and duplicates. Returns { kept, dropped }. */
  function validateIds(ids, allowed, max) {
    const ok = toSet(allowed), seen = new Set(), kept = [], dropped = [];
    for (const raw of Array.isArray(ids) ? ids : []) {
      const id = typeof raw === 'string' ? raw.trim() : raw && typeof raw.id === 'string' ? raw.id.trim() : '';
      if (!id) continue;
      if (!ok.has(id)) { dropped.push(id); continue; }
      if (seen.has(id)) continue;
      seen.add(id); kept.push(id);
      if (max && kept.length >= max) break;
    }
    return { kept, dropped };
  }
  function cleanReps(r) {
    const s = clip(r, 12).toLowerCase();
    const m = /^(\d{1,3})(?:\s*-\s*(\d{1,3}))?\s*(s|sec|secs|seconds)?$/.exec(s);
    if (!m) return '30s';
    if (m[3]) return Math.min(90, Math.max(10, +m[1])) + 's';
    const a = Math.min(20, Math.max(3, +m[1])), b = m[2] ? Math.min(25, Math.max(a, +m[2])) : 0;
    return b && b !== a ? a + '-' + b : String(a);
  }
  /** Pain routine from the model → only known move IDs, sane sets/reps, at most 6 moves. */
  function parsePain(text, allowed) {
    const j = parseJSON(text);
    if (!j || typeof j !== 'object') return { ok: false, reason: 'bad-json' };
    if (j.redFlag === true || j.red_flag === true) return { ok: false, reason: 'red-flag', label: clip(j.reason || j.note || 'a warning sign', 80) || 'a warning sign', message: clip(j.message, 300) };
    const items = Array.isArray(j.moves) ? j.moves : [];
    const ok = toSet(allowed), seen = new Set(), moves = [], dropped = [];
    for (const m of items) {
      const id = m && typeof m.id === 'string' ? m.id.trim() : typeof m === 'string' ? m.trim() : '';
      if (!id) continue;
      if (!ok.has(id)) { dropped.push(id); continue; }
      if (seen.has(id)) continue;
      seen.add(id);
      const ns = parseInt(m.sets, 10);
      moves.push({ id, sets: Math.min(3, Math.max(1, isNaN(ns) ? 2 : ns)), reps: cleanReps(m.reps), note: clip(m.note, 70) });
      if (moves.length >= 6) break;
    }
    if (moves.length < 2) return { ok: false, reason: 'too-few', dropped };
    return { ok: true, title: clip(j.title, 48) || 'Your routine', why: clip(j.why, 180), safety: clip(j.safety, 260), moves, dropped };
  }
  /** Natural-language search → known exercise IDs, program keys, mobility routine IDs. */
  function parseSearch(text, cat) {
    const j = parseJSON(text);
    if (!j || typeof j !== 'object') return { ok: false, reason: 'bad-json' };
    const ex = validateIds(j.exercises, cat.exercises, 8), pr = validateIds(j.programs, cat.programs, 2), rt = validateIds(j.routines, cat.routines, 2);
    const dropped = ex.dropped.concat(pr.dropped, rt.dropped);
    if (!ex.kept.length && !pr.kept.length && !rt.kept.length) return { ok: false, reason: 'no-match', dropped };
    return { ok: true, exercises: ex.kept, programs: pr.kept, routines: rt.kept, note: clip(j.note, 140), dropped };
  }

  // ---------------- diet ----------------
  const MEAT = /\b(chicken|mutton|lamb|beef|pork|bacon|ham|fish|prawn|shrimp|tuna|salmon|turkey|meat|keema|crab|lobster|sardine|mackerel|anchov|gelatin|machli|machhi|gosht|murgh|pollo|carne|pescado|cerdo|jam[oó]n|at[uú]n|camar[oó]n|poulet|viande|poisson|porc|b[oœ]euf|jambon|thon|crevette)\w*|चिकन|मटन|मछली|मांस|गोश्त|कीमा|ਚਿਕਨ|ਮੱਛੀ|ਮੀਟ|ਮਾਸ|دجاج|لحم|سمك|روبيان|鸡肉|猪肉|牛肉|羊肉|鱼|虾/i;
  const EGG = /\beggs?\b|omelet|omelette|\begg bhurji|\banda\b|\bande\b|\bhuevos?\b|tortilla de patata|\b[oœ]ufs?\b|\boeufs?\b|mayonnaise|\bmayo\b|अंडा|अंडे|अण्डा|ऑमलेट|ਅੰਡਾ|ਅੰਡੇ|ਆਂਡਾ|بيض|鸡蛋|蛋/i;
  const DIETS = ['veg', 'eggetarian', 'non-veg', 'vegan'];
  const DAIRY = /\b(milk|paneer|curd|yogurt|yoghurt|dahi|cheese|ghee|butter|cream|whey|lassi|raita|kheer|leche|queso|yogur|lait|fromage|yaourt|beurre|doodh)\b|दूध|पनीर|दही|घी|ਦੁੱਧ|ਪਨੀਰ|ਦਹੀਂ|ਘਿਓ|حليب|جبن|زبادي|牛奶|奶酪|酸奶/i;
  // v3.5.2: when the Calories box is empty, pick a sensible daily target (never writes user data).
  // Body weight → ~30 kcal/kg, then -400 to lose or +300 to gain/muscle, clamped 1400–3500.
  // Sex/age are accepted if the app has them, but the estimate stays this simple rule.
  // No stored weight → 2000 / 1600 / 2400 (maintain / lose / gain).
  const KG_PER_LB = 0.45359237;
  const KCAL_MIN = 1400, KCAL_MAX = 3500;
  const KCAL_DEFAULTS = { maintain: 2000, lose: 1600, gain: 2400, muscle: 2400 };
  const KCAL_ADJ = { maintain: 0, lose: -400, gain: 300, muscle: 300 };
  function bodyKg(body) {
    if (!body) return 0;
    if (+body.kg > 0) return +body.kg;
    const w = +body.weight;
    if (!(w > 0)) return 0;
    const u = String(body.unit || 'kg').toLowerCase();
    return (u === 'lb' || u === 'lbs') ? w * KG_PER_LB : w;
  }
  function dietCalorieTarget(prefs, body) {
    const typed = Math.round(+((prefs && prefs.kcal))) || 0;
    if (typed >= 1000 && typed <= 4500) return typed;
    const goal = (prefs && ['lose', 'maintain', 'gain', 'muscle'].includes(prefs.goal)) ? prefs.goal : 'maintain';
    const kg = bodyKg(body);
    let n = (kg >= 30 && kg <= 250) ? (30 * kg + (KCAL_ADJ[goal] || 0)) : (KCAL_DEFAULTS[goal] || 2000);
    n = Math.round(n / 50) * 50;
    return Math.max(KCAL_MIN, Math.min(KCAL_MAX, n));
  }
  function dietPrefs(p) {
    p = p || {};
    const diet = DIETS.includes(p.diet) ? p.diet : 'veg';
    const kcal = Math.round(+p.kcal) || 0;
    return {
      goal: ['lose', 'maintain', 'gain', 'muscle'].includes(p.goal) ? p.goal : 'maintain',
      diet, cuisine: clip(p.cuisine, 30) || 'Indian',
      kcal: kcal >= 1000 && kcal <= 4500 ? kcal : 0,
      allergies: clip(p.allergies, 80),
      days: +p.days === 7 ? 7 : 1,
      lang: LANGS[p.lang] ? p.lang : 'en',
    };
  }
  function allergyWords(a) { return String(a || '').toLowerCase().split(/[,;/]|\band\b/).map(s => s.trim()).filter(s => s.length >= 3 && !/^(none|no|nil|n\/a)$/.test(s)).slice(0, 8); }
  /** Does a food line break the user's diet or allergy list? Returns a short reason or null. */
  function dietViolation(food, prefs) {
    const f = String(food || '');
    if ((prefs.diet === 'veg' || prefs.diet === 'eggetarian' || prefs.diet === 'vegan') && MEAT.test(f)) return 'meat or fish';
    if ((prefs.diet === 'veg' || prefs.diet === 'vegan') && EGG.test(f)) return 'egg';
    if (prefs.diet === 'vegan' && DAIRY.test(f)) return 'dairy';
    for (const w of allergyWords(prefs.allergies)) { const stem = w.replace(/(es|s)$/, ''); if (stem.length >= 3 && f.toLowerCase().includes(stem)) return w; }
    return null;
  }
  function parseDiet(text, prefsIn) {
    const prefs = dietPrefs(prefsIn), j = parseJSON(text);
    if (!j || !Array.isArray(j.days)) return { ok: false, reason: 'bad-json' };
    let removed = 0;
    const days = j.days.slice(0, prefs.days).map((d, i) => {
      const meals = (Array.isArray(d && d.meals) ? d.meals : []).slice(0, 5).map(m => {
        const food = clip(m && (m.food || m.items), 160), bad = dietViolation(food, prefs);
        if (bad) removed++;
        const k = Math.round(+(m && m.kcal)) || 0;
        return { meal: clip(m && (m.meal || m.name), 24) || 'Meal', food: bad ? `Swap this for something without ${bad}` : food, kcal: k > 0 && k < 2500 ? k : 0, flagged: !!bad };
      }).filter(m => m.food);
      const total = meals.reduce((a, m) => a + m.kcal, 0);
      const day = { day: clip(d && d.day, 14) || (prefs.days === 7 ? 'Day ' + (i + 1) : 'Today'), meals, kcal: total };
      // v3.5.2: if a day's total is off the target by more than 15%, add a note. Do not change the numbers.
      const target = prefs.kcal;
      if (target && total > 0 && Math.abs(total - target) / target > 0.15) {
        day.kcalNote = 'About ' + total + ' kcal — adjust portions to reach your ' + target + ' kcal target';
      }
      return day;
    }).filter(d => d.meals.length);
    if (!days.length) return { ok: false, reason: 'empty' };
    const tips = (Array.isArray(j.tips) ? j.tips : []).slice(0, 3).map(t => clip(t, 120)).filter(Boolean);
    return { ok: true, chart: { title: clip(j.title, 50) || (prefs.days === 7 ? '7-day meal chart' : 'One-day meal chart'), days, tips, removed, lang: prefs.lang, note: clip(j.note, 300) }, prefs };
  }
  function saveDiet(rec, s) {
    const st = store(s); if (!st || !rec || !rec.chart) return false;
    try { st.setItem(DIET_KEY, JSON.stringify({ v: 1, saved_at: new Date().toISOString(), prefs: dietPrefs(rec.prefs), chart: rec.chart })); return true; } catch (e) { return false; }
  }
  function loadDiet(s) {
    const st = store(s); if (!st) return null;
    try { const r = JSON.parse(st.getItem(DIET_KEY) || 'null'); return r && r.v === 1 && r.chart && Array.isArray(r.chart.days) ? r : null; } catch (e) { return null; }
  }
  function clearDiet(s) { const st = store(s); try { st && st.removeItem(DIET_KEY); } catch (e) { /* ignore */ } }

  // ---------------- prompts (short, JSON only) ----------------
  function painPrompt(text, moves, lang) {
    const L = langName(lang || detectLang(text));
    return 'You are a careful physio assistant in a fitness app. The user may write in any language. Build ONE gentle 4-6 move routine (about 5 minutes) for: "' + clip(text, 160) + '".\n' +
      'Use ONLY ids from this list (id:name):\n' + moves.map(m => m.id + ':' + m.name).join('\n') + '\n' +
      'If it suggests chest pain, numbness, a fall or injury, severe pain, or anything needing a doctor, return {"redFlag":true,"reason":"<short English>","message":"<tell them to get medical help, in ' + L + '>"} only.\n' +
      'Otherwise JSON only, all text in ' + L + ', ids unchanged: {"title":"<max 5 words>","why":"<1 short sentence>","safety":"<1 sentence: see a physio if pain is sharp, worse, or from an injury>","moves":[{"id":"<id>","sets":2,"reps":"30s or 8-10","note":"<max 8 words>"}]}';
  }
  // Machine/cable lists are only sent when the query sounds like a gym, to keep prompts short.
  const GYM_Q = /gym|machine|cable|pulley|lat pull|leg press|smith|ez|जिम|मशीन|ਜਿਮ|gimnasio|máquina|polea|salle|machine|نادي|جيم|健身房|器械/i;
  function searchPrompt(q, cat) {
    return 'Map this fitness app search (any language; understand it, then match) to items in the catalog: "' + clip(q, 140) + '".\n' +
      'Pick up to 8 exercise ids, up to 2 program keys, up to 2 routine ids. Use ONLY ids listed. Respect "no weights"/"at home" (bodyweight or band), injuries, and the body part.\n' +
      'EXERCISES by equipment:\n' + cat.exerciseLines + (GYM_Q.test(q) && cat.gymLines ? '\n' + cat.gymLines : '') + '\nPROGRAMS (key:name):\n' + cat.programLines + '\nROUTINES (id:name):\n' + cat.routineLines + '\n' +
      'Return JSON only, ids unchanged: {"exercises":[],"programs":[],"routines":[],"note":"<max 12 words, in ' + langName(detectLang(q)) + '>"}';
  }
  function dietPrompt(p) {
    const d = { veg: 'vegetarian (no meat, fish or egg)', eggetarian: 'eggetarian (vegetarian plus eggs, no meat or fish)', 'non-veg': 'non-vegetarian', vegan: 'vegan (no animal products)' }[p.diet];
    const goal = { lose: 'lose fat', maintain: 'maintain weight', gain: 'gain weight', muscle: 'build muscle' }[p.goal];
    const kcal = Math.round(+p.kcal) || 0;
    const lo = kcal ? Math.round(kcal * 0.9) : 0, hi = kcal ? Math.round(kcal * 1.1) : 0;
    return 'Make a simple ' + (p.days === 7 ? '7-day' : 'one-day') + ' meal chart. Goal: ' + goal + '. Diet: ' + d + '. Cuisine: ' + p.cuisine + '.' +
      (kcal ? ' Each day must total ' + kcal + ' kcal, within about 10% (' + lo + '–' + hi + '). Do not return a day whose meals add up outside that range.' : '') +
      (p.allergies ? ' Strictly avoid: ' + p.allergies + '.' : '') +
      ' 4 meals a day, everyday home foods, short portions (e.g. "2 rotis, 1 bowl dal"). Rough kcal per meal, and a day total. Write every text field in ' + langName(p.lang) + '.\n' +
      'Return JSON only: {"title":"<max 6 words>","days":[{"day":"' + (p.days === 7 ? 'Mon' : 'Today') + '","meals":[{"meal":"Breakfast","food":"...","kcal":350}]}],"tips":["<max 2 short tips>"],"note":"<1 sentence: general guidance, not medical advice>"}';
  }
  /** Compact catalog for search: ids grouped by equipment (names are readable from the ids). */
  function buildCatalog(lib, programs, routines) {
    const by = {};
    (lib || []).forEach(e => { const k = e.post ? 'stretch/posture' : (e.equipment || 'other'); (by[k] = by[k] || []).push(e.id); });
    const GYM = ['machine', 'cable', 'ez-bar', 'other'];
    return {
      exercises: new Set((lib || []).map(e => e.id)),
      programs: new Set((programs || []).map(p => p.key)),
      routines: new Set((routines || []).map(r => r.id)),
      exerciseLines: Object.keys(by).filter(k => !GYM.includes(k)).map(k => k + ': ' + by[k].join(',')).join('\n'),
      gymLines: Object.keys(by).filter(k => GYM.includes(k)).map(k => k + ': ' + by[k].join(',')).join('\n'),
      programLines: (programs || []).map(p => p.key + ':' + p.name).join('\n'),
      routineLines: (routines || []).map(r => r.id + ':' + r.name).join('\n'),
    };
  }
  /** Does the library query read like a sentence (worth asking AI), not a name? */
  function isSentenceQuery(q) {
    const s = String(q || '').trim().toLowerCase();
    if (/[^\u0000-\u024F\u2000-\u206F]/.test(s) && s.replace(/\s+/g, '').length >= 2) return true; // non-Latin script: normal search can't read it
    if (s.length < 12) return false;
    const w = s.split(/\s+/).filter(Boolean);
    if (w.length >= 5) return true;
    return w.length >= 3 && /\b(for|with|without|no|my|i|me|can|something|help|at home|hurts?|sore|stiff|easy|gentle|beginner|safe|mera|meri|mere|mujhe|liye|ke|ghar|bina|dard|mainu|layi|vich|para|sin|con|mi|mis|en casa|dolor|pour|sans|mon|ma|mes|maison|douleur|mal|j'ai|duele)\b/.test(s);
  }

  // ---------------- availability + network ----------------
  function firebaseCfg() { return g && g.LIFTLOG_FIREBASE; }
  function configured() {
    const c = cfg(), f = firebaseCfg();
    if (g && typeof g.FITSET_AI_MOCK === 'function') return true; // tests
    if (!c.enabled || !f || !f.apiKey || !f.projectId || !f.appId || /PASTE/.test(f.apiKey)) return false;
    // Since Nov 2, 2026 Firebase enforces App Check for AI Logic, so without a site key (or a debug token on localhost) every call would be refused.
    return !!(c.appCheckSiteKey || (c.appCheckDebug && isLocal()));
  }
  function isLocal() { try { return /^(localhost|127\.0\.0\.1)$/.test(g.location.hostname); } catch (e) { return false; } }
  function online() { try { return g.navigator ? g.navigator.onLine !== false : true; } catch (e) { return true; } }
  /** Why AI can't run right now, in plain words, or null when it can. Checked before using a request. */
  function status() {
    if (!online()) return { code: 'offline', msg: 'You’re offline. FitSet AI needs a connection. Everything else still works, including normal search and the ready-made routines.' };
    if (!configured()) return { code: 'off', msg: 'FitSet AI isn’t switched on yet. The ready-made routines and normal search work as usual.' };
    const lim = cfg().dailyLimit;
    if (quotaLeft(null, null, lim) <= 0) return { code: 'limit', msg: LIMIT_MSG(lim) };
    return null;
  }

  let modelP = {};
  async function getModel(maxTokens) {
    const key = String(maxTokens);
    if (modelP[key]) return modelP[key];
    const c = cfg(), base = 'https://www.gstatic.com/firebasejs/' + c.sdk + '/';
    modelP[key] = (async () => {
      const appM = await import(base + 'firebase-app.js');
      const name = 'fitset-ai';
      const app = (appM.getApps().find(a => a.name === name)) || appM.initializeApp(firebaseCfg(), name);
      if (!getModel.appCheck) {
        const ac = await import(base + 'firebase-app-check.js');
        if (c.appCheckDebug && isLocal()) g.self.FIREBASE_APPCHECK_DEBUG_TOKEN = c.appCheckDebug === true ? true : String(c.appCheckDebug);
        const key0 = c.appCheckSiteKey || 'debug-only';
        const provider = c.appCheckProvider === 'recaptcha-v3' ? new ac.ReCaptchaV3Provider(key0) : new ac.ReCaptchaEnterpriseProvider(key0);
        getModel.appCheck = ac.initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
      }
      const ai = await import(base + 'firebase-ai.js');
      const inst = ai.getAI(app, { backend: new ai.GoogleAIBackend(), useLimitedUseAppCheckTokens: !!c.limitedUseTokens });
      return ai.getGenerativeModel(inst, { model: c.model, generationConfig: { maxOutputTokens: maxTokens, temperature: 0.4, responseMimeType: 'application/json' } });
    })().catch(err => { modelP[key] = null; throw err; });
    return modelP[key];
  }
  function friendlyError(err) {
    const m = String(err && (err.code || err.message) || err || '');
    if (/app-?check|403|PERMISSION|forbidden/i.test(m)) return 'FitSet AI isn’t fully set up yet (security check). The ready-made routines and normal search still work.';
    if (/429|quota|RESOURCE_EXHAUSTED|rate/i.test(m)) return 'FitSet AI is busy right now. Please try again in a little while.';
    if (/timeout/i.test(m)) return 'FitSet AI took too long to answer. Please try again.';
    if (/fetch|network|Failed to load|import/i.test(m)) return 'Couldn’t reach FitSet AI. Check your connection and try again.';
    return 'FitSet AI couldn’t answer this time. Please try again, or use the ready-made options.';
  }
  /** One request: checks status, uses one of today's requests, returns { ok, text } or { ok:false, code, msg }. */
  async function ask(kind, prompt, maxTokens) {
    const st = status(); if (st) return Object.assign({ ok: false }, st);
    const c = cfg();
    if (!useQuota(null, null, c.dailyLimit)) return { ok: false, code: 'limit', msg: LIMIT_MSG(c.dailyLimit) };
    try {
      let text;
      const work = (async () => {
        if (typeof g.FITSET_AI_MOCK === 'function') return await g.FITSET_AI_MOCK(kind, prompt, maxTokens);
        const model = await getModel(maxTokens);
        const res = await model.generateContent(prompt);
        return res.response.text();
      })();
      text = await Promise.race([work, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), c.timeoutMs))]);
      return { ok: true, text, left: quotaLeft(null, null, c.dailyLimit) };
    } catch (err) {
      try { console.warn('FitSet AI unavailable:', err && err.message ? err.message : err); } catch (e) { /* ignore */ }
      return { ok: false, code: 'error', msg: friendlyError(err) };
    }
  }

  const API = {
    QUOTA_KEY, DIET_KEY, MAX_TOKENS, PHYSIO_NOTE, DIET_NOTE, RED_MSG, LIMIT_MSG, cfg, dayKey,
    readQuota, quotaLeft, useQuota, redFlag, parseJSON, validateIds, cleanReps, parsePain, parseSearch,
    dietPrefs, dietCalorieTarget, dietViolation, parseDiet, saveDiet, loadDiet, clearDiet, painPrompt, searchPrompt, dietPrompt,
    buildCatalog, isSentenceQuery, configured, online, status, ask, friendlyError,
    LANGS, detectLang, langName, isRtl, redMsgFor, physioFor, dietNoteFor,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (g) g.FitSetAI = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
