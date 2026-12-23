/* Pure logic shared by the app and the unit tests (no DOM). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plan.js'));
  else root.Core = factory(root.Plan);
})(typeof self !== 'undefined' ? self : this, function (Plan) {
  'use strict';
  Plan = Plan || {};

  // ---------- fuzzy exercise matching ----------
  const ALIASES = {
    db: 'dumbbell', dbs: 'dumbbell', dumbell: 'dumbbell', dumbbells: 'dumbbell',
    bb: 'barbell', ohp: 'overhead press', rdl: 'romanian deadlift', rdls: 'romanian deadlift',
    dl: 'deadlift', deads: 'deadlift', squats: 'squat', lunges: 'lunge', curls: 'curl',
    rows: 'row', pullups: 'pull up', pullup: 'pull up', chinups: 'chin up', chinup: 'chin up',
    dips: 'dip', presses: 'press', raises: 'raise', extensions: 'extension', flys: 'fly', flies: 'fly',
    pushdowns: 'pushdown', lats: 'lat', tri: 'tricep', tris: 'tricep', triceps: 'tricep', biceps: 'bicep', bi: 'bicep',
  };
  const STOP = new Set(['the', 'a', 'an', 'of', 'on', 'with', 'machine']);

  function normName(s) {
    return String(s || '').toLowerCase()
      .replace(/[-_/]/g, ' ').replace(/[^a-z0-9 ]/g, '')
      .split(/\s+/).filter(Boolean)
      .map(w => ALIASES[w] || w).join(' ').trim();
  }
  function tokens(s) { return normName(s).split(' ').filter(w => w && !STOP.has(w)); }

  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    // optimal string alignment distance (Levenshtein + adjacent transpositions)
    let pp = null, prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
      }
      pp = prev; prev = cur;
    }
    return prev[n];
  }

  // 0..1 similarity between a typed/spoken name and an existing exercise name
  function similarity(a, b) {
    const na = normName(a), nb = normName(b);
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    const ta = tokens(a), tb = tokens(b);
    const sa = ta.join(''), sb = tb.join('');
    if (sa && sa === sb) return 0.98; // "bench-press" vs "bench press"
    // every token of the shorter is a prefix of / equal to a token in the longer -> "bench" ~ "bench press"
    const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
    const covered = short.filter(t => long.some(l => l === t || (t.length >= 3 && l.startsWith(t)) || (l.length >= 3 && t.startsWith(l)) || (t.length >= 5 && lev(t, l) <= 1)));
    let tokScore = 0;
    if (short.length && covered.length === short.length) tokScore = 0.75 + 0.2 * (short.length / long.length);
    else if (covered.length) tokScore = 0.5 * covered.length / long.length;
    const d = lev(sa, sb);
    const levScore = 1 - d / Math.max(sa.length, sb.length);
    return Math.max(tokScore, levScore);
  }

  // best existing match, or null if nothing is close enough
  function findMatch(name, names, threshold = 0.78) {
    let best = null, bestScore = 0;
    for (const n of names) {
      const s = similarity(name, n);
      if (s > bestScore) { best = n; bestScore = s; }
    }
    return bestScore >= threshold ? { name: best, score: bestScore } : null;
  }

  // ---------- voice parser ----------
  const NUM_WORDS = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
    eighty: 80, ninety: 90,
  };

  function wordsToDigits(text) {
    // handles "eight", "twenty five", "one hundred eighty five", "a hundred", "two twenty five" stays as is (rare)
    const words = text.split(/\s+/);
    const out = [];
    let acc = null;
    const flush = () => { if (acc !== null) { out.push(String(acc)); acc = null; } };
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (w in NUM_WORDS) {
        const v = NUM_WORDS[w];
        if (acc === null) acc = v;
        else if (acc >= 1 && acc <= 9 && v >= 10) acc = acc * 100 + v; // "one eighty" -> 180, "two twenty" -> 220
        else if (acc % 100 >= 20 && acc % 10 === 0 && v < 10) acc += v; // twenty five
        else if (acc >= 100 && acc % 100 === 0 && v < 100) acc += v; // hundred eighty
        else { flush(); acc = v; }
      } else if ((w === 'hundred') && (acc !== null || words[i - 1] === 'a')) {
        if (acc === null) { out.pop(); acc = 100; } else acc *= 100;
      } else { flush(); out.push(w); }
    }
    flush();
    return out.join(' ');
  }

  const UNIT_RE = '(lbs?|pounds?|kgs?|kilos?|kilograms?)';
  const N = '(\\d+(?:\\.\\d+)?)';
  const B = '(?<![a-z])'; // word start

  /**
   * Parse a spoken/typed phrase into { exercise, weight, reps, sets, unit }.
   * Missing parts are null (sets defaults to 1). Returns null if nothing usable.
   */
  function parsePhrase(input) {
    if (!input) return null;
    let t = ' ' + String(input).toLowerCase()
      .replace(/(\d),(\d{3})/g, '$1$2')       // 1,000 -> 1000
      .replace(/[,;:!?]/g, ' ')
      .replace(/(\d)\s*[x×*]\s*(?=\d)/g, '$1 x ') // 185x8 -> 185 x 8
      .replace(/(\d)(lbs?|kgs?|reps?|sets?)\b/g, '$1 $2')
      .replace(/\s+/g, ' ') + ' ';
    t = ' ' + wordsToDigits(t.trim()) + ' ';
    let weight = null, reps = null, sets = null, unit = null, kind = null;
    // UPGRADE 3/4 (v0.4.0): spoken set type — "bench 135 for 10 warm up", "curl 30 for 12 to failure"
    t = t.replace(/\s(?:as\s+a\s+)?(?:warm\s*-?\s*ups?|warming\s+up)(?:\s+sets?)?(?=\s)/g, () => { kind = 'warmup'; return ' '; });
    t = t.replace(/\s(?:to\s+|till\s+|until\s+)?(?:failure|failed)(?=\s)/g, () => { kind = kind || 'failure'; return ' '; });
    const take = (re, fn) => { t = t.replace(re, (...m) => { fn(m); return ' '; }); };
    const num = s => parseFloat(s);

    take(new RegExp(N + '\\s*' + UNIT_RE + '(?=\\s)', 'g'), m => { if (weight === null) { weight = num(m[1]); unit = /^k/.test(m[2]) ? 'kg' : 'lb'; } });
    take(new RegExp(N + '\\s*sets?\\s*(?:of|by|x|times)\\s*' + N + '(?:\\s*reps?)?', 'g'), m => { sets = num(m[1]); reps = num(m[2]); });
    take(new RegExp(N + '\\s*(?:reps?|repetitions?|times)(?=\\s)', 'g'), m => { if (reps === null) reps = num(m[1]); });
    take(new RegExp(N + '\\s*sets?(?=\\s)', 'g'), m => { if (sets === null) sets = num(m[1]); });
    take(new RegExp(B + '(?:for|four)\\s*' + N + '\\s*sets?', 'g'), m => { if (sets === null) sets = num(m[1]); });
    // "185 for 8" / "185 x 8" / "185 x 8 x 3" / "185 for 8 for 3"
    take(new RegExp(N + '\\s*(?:for|x|by)\\s*' + N + '(?:\\s*(?:for|x|by)\\s*' + N + ')?', 'g'), m => {
      const a = num(m[1]), b = num(m[2]), c = m[3] != null ? num(m[3]) : null;
      if (weight === null && c !== null) { weight = a; reps = reps ?? b; sets = sets ?? c; }
      else if (weight === null && /\d/.test(t.replace(m[0], ''))) { sets = sets ?? a; reps = reps ?? b; } // "3x5 at 225"
      else if (weight === null) { weight = a; reps = reps ?? b; }
      else { sets = sets ?? a; reps = reps ?? b; }
    });
    take(new RegExp(B + '(?:at|@|with)\\s*' + N, 'g'), m => { if (weight === null) weight = num(m[1]); });
    // leftover bare numbers in order: weight, reps, sets
    const rest = [];
    take(new RegExp('(?<=\\s)' + N + '(?=\\s)', 'g'), m => rest.push(num(m[1])));
    for (const v of rest) {
      if (weight === null && (reps !== null || rest.length > 1 || v > 30)) weight = v;
      else if (reps === null) reps = v;
      else if (sets === null) sets = v;
      else if (weight === null) weight = v;
    }
    if (weight === null && reps === null && rest.length === 0) { /* maybe just a name */ }

    const FILLER = /\b(i|did|do|just|got|and|then|for|four|at|of|with|x|by|reps?|sets?|times|lbs?|pounds?|kgs?|kilos?|kilograms?|log|logged|please|um|uh|okay|ok|on|the)\b/g;
    let exercise = t.replace(/[^a-z\s]/g, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim() || null;

    if (exercise === null && weight === null && reps === null) return null;
    if (sets !== null) sets = Math.max(1, Math.min(20, Math.round(sets)));
    if (reps !== null) reps = Math.round(reps);
    return { exercise, weight, reps, sets: sets || 1, unit, kind };
  }

  // ---------- UPGRADE 3 (v0.4.0): voice set → confirmation pill ----------
  /**
   * Parse a spoken phrase and fuzzy-match the exercise against known names (your exercises first, then the library).
   * Returns null if nothing usable, else parsePhrase() fields plus { match, matchFrom, score }.
   */
  function parseVoiceSet(text, nameLists, threshold = 0.72) {
    const p = parsePhrase(text);
    if (!p) return null;
    let match = null, matchFrom = null, score = 0;
    if (p.exercise) {
      const lists = Array.isArray(nameLists && nameLists[0]) ? nameLists : [nameLists || []];
      for (let i = 0; i < lists.length && !match; i++) {
        const m = findMatch(p.exercise, lists[i] || [], threshold);
        if (m) { match = m.name; matchFrom = i; score = m.score; }
      }
    }
    return Object.assign(p, { match, matchFrom, score });
  }
  const fmtW = n => String(Math.round(+n * 100) / 100);
  /** "Bench Press · 185 lb × 8" (+ " × 3 sets", " · Warm-up" / " · Failure"); weight 0/null → "bodyweight". */
  function formatSetPill(name, weight, unit, reps, sets, kind, timed) {
    if (timed) return (name ? name + ' · ' : '') + reps + 's hold' + (sets > 1 ? ' × ' + sets + ' sets' : ''); // v3.3.0: Posture & Stretch holds
    const wt = weight ? fmtW(weight) + ' ' + (unit || 'lb') : 'bodyweight';
    const k = normKind(kind);
    return (name ? name + ' · ' : '') + wt + ' × ' + reps + (sets > 1 ? ' × ' + sets + ' sets' : '') + (k === 'warmup' ? ' · Warm-up' : k === 'failure' ? ' · Failure' : '');
  }

  // ---------- UPGRADE 4 (v0.4.0): set types ----------
  // Stored on a set as `kind`: 'warmup' (W) or 'failure' (F). No field = a normal working set (old data stays valid).
  function normKind(k) {
    const v = String(k || '').toLowerCase().replace(/[^a-z]/g, '');
    if (v === 'w' || v === 'warmup' || v === 'warm') return 'warmup';
    if (v === 'f' || v === 'failure' || v === 'fail') return 'failure';
    if (v === 'd' || v === 'drop' || v === 'dropset') return 'drop'; // v2.0.0: drop set (a working set)
    return null;
  }
  const kindLetter = k => ({ warmup: 'W', failure: 'F', drop: 'D' }[normKind(k)] || '');
  const kindName = k => ({ warmup: 'warmup', failure: 'failure', drop: 'drop' }[normKind(k)] || 'normal');
  const isWorkingSet = s => !!s && normKind(s.kind) !== 'warmup'; // failure sets ARE working sets
  const workingSets = list => (list || []).filter(isWorkingSet);
  /** best Epley 1RM over working sets only (warm-ups never count). wfn maps a set to its weight in the display unit. */
  function bestE1rm(sets, wfn = s => +s.weight) {
    let best = 0;
    for (const s of workingSets(sets)) best = Math.max(best, e1rm(wfn(s), +s.reps));
    return best;
  }
  /** working sets per exercise since a date (weekly muscle volume input); warm-ups excluded. */
  function workingSetCounts(sets, since) {
    const t0 = since ? new Date(since).getTime() : -Infinity, out = {};
    for (const s of workingSets(sets)) { if (new Date(s.logged_at).getTime() < t0) continue; out[s.exercise_id] = (out[s.exercise_id] || 0) + 1; }
    return out;
  }
  function volumeOf(sets, wfn = s => +s.weight) { return workingSets(sets).reduce((a, s) => a + wfn(s) * (+s.reps || 0), 0); }

  // ---------- UPGRADE 1 (v0.4.0): storage safety + backup reminder ----------
  function isQuotaError(e) {
    return !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
  }
  /** localStorage.setItem that never throws: { ok } or { ok:false, quota, error }. */
  function safeWrite(storage, key, value) {
    try {
      if (!storage) throw Object.assign(new Error('storage unavailable'), { name: 'SecurityError' });
      storage.setItem(key, value);
      return { ok: true };
    } catch (error) { return { ok: false, quota: isQuotaError(error), error }; }
  }
  const BACKUP_EVERY_WORKOUTS = 20, BACKUP_EVERY_DAYS = 30, BACKUP_SNOOZE_DAYS = 3;
  const BACKUP_REMIND = { workout: { workouts: 1, days: 0 }, week: { workouts: 10, days: 7 }, month: { workouts: BACKUP_EVERY_WORKOUTS, days: BACKUP_EVERY_DAYS } };
  const normBackupRemind = v => (v === 'workout' || v === 'week' || v === 'month' ? v : 'week');
  /**
   * Is a backup reminder due? Every 20 workouts, or 30 days (with at least one new workout), since the last export.
   * Never-exported users count from `since` (first run of v0.4) and from workout 0. "Remind me later" sets snoozeUntil.
   */
  function backupStatus(o, now = Date.now()) {
    o = o || {};
    const workouts = +o.workouts || 0;
    const sinceWorkouts = Math.max(0, workouts - (o.lastExportAt ? (+o.workoutsAtExport || 0) : 0));
    const base = o.lastExportAt || o.since;
    const days = base ? Math.floor((now - new Date(base).getTime()) / 86400000) : 0;
    const snoozed = !!o.snoozeUntil && new Date(o.snoozeUntil).getTime() > now;
    let reason = null;
    // v2.2.0: o.remind = 'workout' (after every workout) | 'week' (7 days or 10 workouts) | 'month' / missing (30 days or 20 workouts)
    const R = BACKUP_REMIND[o.remind] || BACKUP_REMIND.month;
    if (workouts > 0 && sinceWorkouts >= R.workouts) reason = 'workouts';
    else if (workouts > 0 && sinceWorkouts >= 1 && days >= R.days) reason = 'days';
    return { due: !!reason && !snoozed, reason, sinceWorkouts, days, snoozed };
  }
  const snoozeUntil = (now = Date.now()) => new Date(now + BACKUP_SNOOZE_DAYS * 86400000).toISOString();

  // ---------- UPGRADE 2 (v0.4.0): timestamp timers (no drift when the phone throttles or locks) ----------
  const restRemaining = (endMs, nowMs = Date.now()) => Math.max(0, Math.ceil((endMs - nowMs) / 1000));
  const elapsedMs = (startIso, nowMs = Date.now()) => Math.max(0, nowMs - new Date(startIso).getTime());

  // ---------- UPGRADE 4 (v0.4.0): plate calculator summary ----------
  /** platesFor() plus a "closest you can load" weight when it can't be made exactly. */
  function platePlan(weight, unit, bar, plates) {
    const r = Plan.platesFor ? Plan.platesFor(weight, unit, bar, plates) : { sides: [], leftover: 0, bar: unit === 'kg' ? 20 : 45 };
    const closest = r.error ? r.bar : Math.round((+weight - 2 * (r.leftover || 0)) * 100) / 100;
    const perSide = [];
    for (const p of r.sides) for (let i = 0; i < p.count; i++) perSide.push(p.weight);
    return Object.assign({}, r, { exact: !r.error && !r.leftover, closest, perSide, perSideTotal: perSide.reduce((a, b) => a + b, 0) });
  }

  // =====================================================================================
  // v1.0.0 pure logic. Section markers match app.js: PILLAR 1 … PILLAR 6.
  // =====================================================================================

  // ---------- PILLAR 1: supersets / circuits ----------
  const SS_LETTERS = 'ABCDEFGH';
  const ssKey = k => (k == null || k === '' || k === false) ? null : String(k).toLowerCase();
  /**
   * keys: superset key per exercise (or null), in workout order. A group is a run of 2+ CONSECUTIVE equal keys
   * (2 = superset, 3+ = circuit). Returns one entry per exercise: null or { group, letter, type, members, pos, size, last }.
   */
  function supersetGroups(keys) {
    const k = (keys || []).map(ssKey), out = k.map(() => null);
    let g = 0;
    for (let i = 0; i < k.length;) {
      let j = i;
      if (k[i]) while (j + 1 < k.length && k[j + 1] === k[i]) j++;
      if (k[i] && j > i) {
        const members = []; for (let m = i; m <= j; m++) members.push(m);
        members.forEach((m, pos) => { out[m] = { group: g, letter: SS_LETTERS[g % SS_LETTERS.length], type: members.length > 2 ? 'circuit' : 'superset', members, pos, size: members.length, last: pos === members.length - 1 }; });
        g++;
      }
      i = j + 1;
    }
    return out;
  }
  /** Link / unlink exercise i with exercise i+1. Returns new keys ('a','b',… per chain of 2+, null for singles). */
  function toggleLink(keys, i) {
    const k = (keys || []).map(ssKey), n = k.length;
    const link = []; for (let b = 0; b < n - 1; b++) link[b] = !!k[b] && k[b] === k[b + 1];
    if (i >= 0 && i < n - 1) link[i] = !link[i];
    const out = new Array(n).fill(null); let g = 0;
    for (let a = 0; a < n;) {
      let z = a; while (z < n - 1 && link[z]) z++;
      if (z > a) { const key = 'abcdefgh'[g % 8]; for (let m = a; m <= z; m++) out[m] = key; g++; }
      a = z + 1;
    }
    return out;
  }
  /**
   * After logging a set in a superset/circuit: who's next, and do we rest?
   * members: [{ done, target }] in group order (done = working sets logged today, AFTER this set); justPos = who just lifted.
   * Rest only when the round is complete (everyone has caught up); then go back to the first member with sets left.
   */
  function supersetNext(members, justPos) {
    const n = members[justPos].done;
    const tgt = p => (members[p].target == null ? Infinity : +members[p].target);
    const open = p => members[p].done < n && members[p].done < tgt(p);
    for (let p = justPos + 1; p < members.length; p++) if (open(p)) return { nextPos: p, rest: false };
    for (let p = 0; p < justPos; p++) if (open(p)) return { nextPos: p, rest: false };
    for (let p = 0; p < members.length; p++) if (members[p].done < tgt(p)) return { nextPos: p, rest: true, roundDone: true };
    return { nextPos: null, rest: true, groupDone: true };
  }

  // ---------- PILLAR 3: analytics ----------
  const DEFAULT_REP_RANGE = '8-12';
  /** smallest load jump for a barbell: 2 × the smallest plate (2 × 2.5 lb = 5 lb, 2 × 1.25 kg = 2.5 kg) */
  const smallestJump = unit => (unit === 'kg' ? 2.5 : 5);
  const r2 = n => Math.round(n * 100) / 100;
  /**
   * Progressive overload nudge: if EVERY working set last session reached the top of the target rep range,
   * suggest (heaviest weight + smallest jump) × bottom of the range, or the same weight × (reps + 1).
   * lastSets: [{weight, reps}] (working sets, display unit). target: '8-10' / 10 / null (→ default 8-12).
   */
  function progressNudge(lastSets, target, unit) {
    const ws = (lastSets || []).filter(x => x && +x.reps > 0);
    if (!ws.length) return null;
    const P = Plan.parseRepTarget ? Plan.parseRepTarget : () => ({});
    let t = P(target == null || target === '' ? DEFAULT_REP_RANGE : target);
    if (t.timed || t.hold) return null;
    if (t.max == null) t = P(DEFAULT_REP_RANGE);
    if (!ws.every(x => +x.reps >= t.max)) return null;
    unit = unit === 'kg' ? 'kg' : 'lb';
    const top = Math.max(...ws.map(x => +x.weight || 0));
    const minReps = Math.min(...ws.map(x => +x.reps));
    const more = minReps + 1;
    if (!(top > 0)) return { ready: true, weight: 0, reps: more, altWeight: 0, altReps: more, step: 0, text: `Ready to progress: Try ${more} reps (or add weight)` };
    const ps = progressStep(Object.assign({ unit }, arguments[3] || {}));
    const explicit = arguments[3] && (arguments[3].level != null || arguments[3].equipment || arguments[3].sessions != null || arguments[3].liftId);
    const step = explicit ? ps.step : smallestJump(unit), up = r2(top + step);
    const lower = t.min != null && t.min < t.max ? t.min : Math.max(1, t.max - 2);
    const tag = explicit && ps.label ? `. ${ps.label}` : '';
    return { ready: true, weight: up, reps: lower, altWeight: top, altReps: more, step, unit, label: explicit ? ps.label : '',
      text: `Ready to progress: Try ${fmtW(up)} ${unit} × ${lower} or ${fmtW(top)} ${unit} × ${more}${tag}` };
  }
  /** effort: RPE 6–10 (half steps allowed) or RIR 0–4. Returns a clean number or null. */
  function normRpe(v) { const n = parseFloat(v); if (!(n >= 6 && n <= 10)) return null; return Math.round(n * 2) / 2; }
  function normRir(v) { const n = parseFloat(v); if (!(n >= 0 && n <= 4)) return null; return Math.round(n); }
  const normEffortMode = m => (m === 'rpe' || m === 'rir' ? m : 'off');
  /**
   * Per-session points for the Lift Chart: Max Weight, e1RM (Epley, working sets only) and Session Volume.
   * wfn maps a set to its weight in the display unit. Warm-ups never count.
   */
  function liftSeries(sets, sessions, wfn = s => +s.weight) {
    const sesById = new Map((sessions || []).map(x => [x.id, x])), by = new Map();
    for (const s of workingSets(sets)) {
      const k = s.session_id, sess = sesById.get(k);
      if (!by.has(k)) by.set(k, { t: new Date(sess ? sess.started_at : s.logged_at).getTime(), sid: k, e1rm: 0, top: 0, vol: 0, sets: [] });
      const p = by.get(k), wt = wfn(s);
      p.e1rm = Math.max(p.e1rm, e1rm(wt, +s.reps)); p.top = Math.max(p.top, wt); p.vol += wt * (+s.reps || 0); p.sets.push(s);
    }
    const arr = [...by.values()].sort((a, b) => a.t - b.t);
    for (const key of ['e1rm', 'top', 'vol']) {
      let mx = -1;
      for (const p of arr) { p['pr_' + key] = p[key] > mx && mx >= 0; if (p[key] > mx) mx = p[key]; }
      if (arr[0]) arr[0]['pr_' + key] = arr.length === 1;
    }
    return arr;
  }
  /** CSV rows (header first). New columns are appended at the END so old spreadsheets keep working. */
  // v3.6.0 item 6: utc_offset (e.g. -08:00) + logged_at (ISO 8601 with that offset) appended; date/time stay as they were
  const CSV_HEADER = ['date', 'time', 'exercise', 'weight', 'unit', 'reps', 'est_1rm', 'session_date', 'set_type', 'rpe', 'rir', 'duration_unit', 'hold_seconds', 'utc_offset', 'logged_at']; // v3.7.1: hold columns before utc_offset/logged_at so the v3.6.0 layout (… utc_offset, logged_at last) is kept
  const isoOffset = min => (min < 0 ? '-' : '+') + p2(Math.floor(Math.abs(min) / 60)) + ':' + p2(Math.abs(min) % 60);
  function csvRows(d) {
    const ex = new Map((d.exercises || []).map(e => [e.id, e])), ses = new Map((d.sessions || []).map(x => [x.id, x]));
    const rows = [CSV_HEADER.slice()];
    for (const s of [...(d.sets || [])].sort((a, b) => a.logged_at.localeCompare(b.logged_at))) {
      const dt = new Date(s.logged_at), sess = ses.get(s.session_id);
      const lp = localParts(dt); // v1.0.2: never via ISO/UTC; device zone or the user's chosen zone
      const off = isoOffset(zoneOffset(dt)), sec = p2(new Date(dt).getSeconds());
      const isHold = !!(s.t === 1 || s.duration_unit === 'seconds');
      rows.push([lp.date, lp.time, (ex.get(s.exercise_id) || {}).name || '', s.weight, s.unit || 'lb', s.reps,
        isHold ? 0 : Math.round(e1rm(+s.weight, +s.reps) * 10) / 10, sess ? (sess.day || dayKey(sess.started_at)) : '', kindName(s.kind),
        normRpe(s.rpe) == null ? '' : normRpe(s.rpe), normRir(s.rir) == null ? '' : normRir(s.rir),
        isHold ? 'seconds' : '', isHold ? (+s.reps || 0) : '', off, `${lp.date}T${lp.time}:${sec}${off}`]);
    }
    return rows;
  }

  // ---------- PILLAR 4: body heatmap shading ----------
  const HEAT_STEPS = [{ min: 0, label: '0' }, { min: 0.5, label: '1–3' }, { min: 4, label: '4–7' }, { min: 8, label: '8–11' }, { min: 12, label: '12+' }];
  /** weekly working sets → shade level 0 (none) … 4 (deep) */
  function heatLevel(sets) { const n = +sets || 0; let lv = 0; HEAT_STEPS.forEach((h, i) => { if (n >= h.min && (i > 0 || n === 0)) lv = i; }); return n > 0 ? Math.max(1, lv) : 0; }

  // ---------- PILLAR 5: launch shortcuts ----------
  /** manifest shortcuts open ./?action=start|plan|backup (hash #start/#plan/#backup also works) */
  function parseLaunch(search, hash) {
    const ok = ['start', 'plan', 'backup'];
    const m = /[?&]action=([a-z]+)/i.exec(search || '');
    if (m && ok.includes(m[1].toLowerCase())) return m[1].toLowerCase();
    const h = String(hash || '').replace(/^#/, '').toLowerCase();
    return ok.includes(h) ? h : null;
  }

  // ---------- PILLAR 1: Repeat This Workout ----------
  /** sets of one past session → exercises in order with target sets (working sets) and the exact sets as prefill */
  function repeatPlan(sets) {
    const order = [], by = {};
    for (const s of [...(sets || [])].sort((a, b) => a.logged_at.localeCompare(b.logged_at))) {
      if (!by[s.exercise_id]) { by[s.exercise_id] = { id: s.exercise_id, work: [] }; order.push(by[s.exercise_id]); }
      if (isWorkingSet(s)) by[s.exercise_id].work.push(s);
    }
    return order.filter(g => g.work.length).map(g => {
      const reps = g.work.map(s => +s.reps), lo = Math.min(...reps), hi = Math.max(...reps);
      return { id: g.id, sets: g.work.length, reps: lo === hi ? String(lo) : lo + '-' + hi,
        prefill: g.work.map(s => ({ w: +s.weight, unit: s.unit || 'lb', r: +s.reps, kind: normKind(s.kind) || '' })) };
    });
  }

  // ---------- PILLAR 6: storage, import validation, merge ----------
  const SCHEMA = 5;
  /** Which stored copy wins at startup? ls = raw localStorage string (mirror / v0.x data), idb = { rev, json } from IndexedDB. */
  function pickStored(lsRaw, idb) {
    let ls = null; try { ls = lsRaw ? JSON.parse(lsRaw) : null; } catch (e) { ls = null; }
    if (ls && ls.v !== 1) ls = null;
    const hasIdb = !!(idb && typeof idb.json === 'string' && idb.json.length);
    if (!hasIdb) return ls ? { use: 'ls', migrate: true, reason: 'first-run' } : { use: 'none' };
    if (!ls) return { use: 'idb', reason: lsRaw ? 'ls-unreadable' : 'ls-empty' };
    const lr = ls.meta && ls.meta.rev, ir = +idb.rev || 0;
    if (lr == null) return lsRaw === idb.json ? { use: 'idb' } : { use: 'ls', snapshotIdb: true, reason: 'written-by-older-version' };
    if (+lr > ir) return { use: 'ls', reason: 'ls-newer' };
    if (+lr < ir) return { use: 'idb', reason: 'ls-stale' };
    return lsRaw === idb.json ? { use: 'idb' } : { use: 'ls', reason: 'ls-edited' };
  }
  /** small fast string hash (FNV-1a) to tell whether a snapshot would be identical to the last one */
  function hashStr(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
  const MAX_SNAPSHOTS = 3;
  /** rolling snapshots: newest first, keep max; returns { keep, drop } */
  function rollSnapshots(list, max = MAX_SNAPSHOTS) {
    const sorted = [...(list || [])].sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return { keep: sorted.slice(0, max), drop: sorted.slice(max) };
  }
  /** take the once-a-day snapshot? (no snapshot yet today, there is data, and it changed since the newest one) */
  function needsDailySnapshot(list, now, hash, hasData) {
    if (!hasData) return false;
    const newest = rollSnapshots(list, 1).keep[0];
    if (!newest) return true;
    if (newest.hash && newest.hash === hash) return false;
    return dayKey(newest.at) !== dayKey(now);
  }
  const isStr = x => typeof x === 'string' && x.length > 0;
  const okDate = x => isStr(x) && !isNaN(Date.parse(x));
  /**
   * Validate an imported backup. Never throws. Returns { ok:false, error } or
   * { ok:true, data (cleaned), counts:{workouts, sets, exercises}, skipped, range:{from,to}, warnings }.
   */
  function validateBackup(raw, opts) {
    const bad = msg => ({ ok: false, error: msg });
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return bad('That file isn’t a FitSet backup.');
    if (raw.v !== 1 || !Array.isArray(raw.sets)) return bad('That file isn’t a FitSet backup (no sets list).');
    const warnings = [];
    if (+raw.schema > SCHEMA) warnings.push('It was made by a newer version of FitSet. Unknown fields are kept.');
    const seen = new Set(), uniq = arr => arr.filter(x => { if (seen.has(x.id)) return false; seen.add(x.id); return true; });
    const exercises = uniq((Array.isArray(raw.exercises) ? raw.exercises : []).filter(e => e && isStr(e.id) && isStr(e.name)));
    seen.clear();
    const sessions = uniq((Array.isArray(raw.sessions) ? raw.sessions : []).filter(x => x && isStr(x.id) && okDate(x.started_at)));
    seen.clear();
    const exIds = new Set(exercises.map(e => e.id)), sesIds = new Set(sessions.map(x => x.id));
    let skipped = 0; const sets = [];
    for (const x of raw.sets) {
      const good = x && isStr(x.id) && !seen.has(x.id) && isStr(x.exercise_id) && exIds.has(x.exercise_id) && isStr(x.session_id) && sesIds.has(x.session_id)
        && okDate(x.logged_at) && Number.isFinite(+x.weight) && +x.weight >= 0 && Number.isFinite(+x.reps) && +x.reps > 0;
      if (good) { seen.add(x.id); sets.push(Object.assign({}, x, { weight: +x.weight, reps: Math.round(+x.reps) })); } else skipped++;
    }
    const data = Object.assign({}, raw, { exercises, sessions, sets,
      bodyweight: Array.isArray(raw.bodyweight) ? raw.bodyweight.filter(b => b && isStr(b.date) && +b.weight > 0) : [],
      planCustom: raw.planCustom && typeof raw.planCustom === 'object' && !Array.isArray(raw.planCustom) ? raw.planCustom : {},
      settings: raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings) ? raw.settings : {},
      // v1.1.0: optional routines, body measurements and daily check-ins (older backups simply don't have them)
      routines: (Array.isArray(raw.routines) ? raw.routines : []).map(normRoutine).filter(Boolean),
      measurements: (Array.isArray(raw.measurements) ? raw.measurements : []).map(normMeasurement).filter(Boolean),
      checkins: normCheckins(raw.checkins),
      meta: raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta) ? raw.meta : {} });
    delete data.snapshots; // v1.0.2: snapshots never live inside the data (a backup can't grow recursively)
    const times = sets.map(x => x.logged_at).sort();
    let snapshots = [], badSnaps = 0;
    if (!opts || !opts.inner) {
      const r = cleanBackupSnapshots(raw.snapshots); snapshots = r.list; badSnaps = r.skipped;
      if (badSnaps) warnings.push(`${badSnaps} damaged snapshot${badSnaps === 1 ? '' : 's'} will be skipped`);
    }
    return { ok: true, data, snapshots, counts: { workouts: new Set(sets.map(x => x.session_id)).size, sets: sets.length, exercises: exercises.length },
      skipped, range: times.length ? { from: times[0], to: times[times.length - 1] } : null, warnings };
  }
  /**
   * Merge an imported (validated) backup into the current data. Dedupes by id; an exercise with the same name maps onto
   * yours; a workout on the same day joins that day's session (the app keeps one session per day). Your settings win.
   */
  function mergeData(cur, inc) {
    const out = JSON.parse(JSON.stringify(cur));
    out.exercises = out.exercises || []; out.sessions = out.sessions || []; out.sets = out.sets || []; out.bodyweight = out.bodyweight || []; out.planCustom = out.planCustom || {};
    const exIds = new Set(out.exercises.map(e => e.id)), exByName = new Map(out.exercises.map(e => [normName(e.name), e.id]));
    const exMap = {}; let addEx = 0;
    for (const e of inc.exercises || []) {
      if (exIds.has(e.id)) { exMap[e.id] = e.id; continue; }
      const same = exByName.get(normName(e.name));
      if (same) { exMap[e.id] = same; continue; }
      out.exercises.push(Object.assign({}, e)); exIds.add(e.id); exByName.set(normName(e.name), e.id); exMap[e.id] = e.id; addEx++;
    }
    const sesIds = new Set(out.sessions.map(x => x.id)), sesByDay = new Map(out.sessions.map(x => [x.day || dayKey(x.started_at), x.id]));
    const sesMap = {}; let addSes = 0;
    for (const x of inc.sessions || []) {
      if (sesIds.has(x.id)) { sesMap[x.id] = x.id; continue; }
      const k = x.day || dayKey(x.started_at), same = sesByDay.get(k);
      const sameObj = same ? out.sessions.find(s => s.id === same) : null;
      const distinctCompleted = !!(sameObj && x.ended_at && sameObj.ended_at && (x.started_at !== sameObj.started_at || (x.title && sameObj.title && x.title !== sameObj.title)));
      if (same && !distinctCompleted) { sesMap[x.id] = same; continue; }
      out.sessions.push(Object.assign({}, x, { day: k })); sesIds.add(x.id); if (!sesByDay.has(k)) sesByDay.set(k, x.id); sesMap[x.id] = x.id; addSes++;
    }
    const setIds = new Set(out.sets.map(x => x.id)); let addSets = 0, dup = 0;
    for (const x of inc.sets || []) {
      if (setIds.has(x.id)) { dup++; continue; }
      out.sets.push(Object.assign({}, x, { exercise_id: exMap[x.exercise_id] || x.exercise_id, session_id: sesMap[x.session_id] || x.session_id }));
      setIds.add(x.id); addSets++;
    }
    const bwDays = new Set(out.bodyweight.map(b => b.date));
    for (const b of inc.bodyweight || []) if (!bwDays.has(b.date)) { out.bodyweight.push(Object.assign({}, b)); bwDays.add(b.date); }
    for (const k of Object.keys(inc.planCustom || {})) if (!out.planCustom[k]) out.planCustom[k] = JSON.parse(JSON.stringify(inc.planCustom[k]));
    out.settings = Object.assign({}, inc.settings || {}, out.settings || {}); // v1.0.1: your settings win; missing ones come from the backup
    // v1.1.0: routines by id (and same name), measurements by date, check-ins by day (a tick on either side stays ticked),
    // an exercise's note / remembered rest fills in only where yours has none
    out.routines = (out.routines || []).slice(); const rIds = new Set(out.routines.map(r => r.id)), rNames = new Set(out.routines.map(r => normName(r.name)));
    for (const r of inc.routines || []) if (!rIds.has(r.id) && !rNames.has(normName(r.name))) { out.routines.push(JSON.parse(JSON.stringify(r))); rIds.add(r.id); }
    out.measurements = (out.measurements || []).slice(); const mDays = new Set(out.measurements.map(m => m.date));
    for (const m of inc.measurements || []) if (!mDays.has(m.date)) { out.measurements.push(Object.assign({}, m)); mDays.add(m.date); }
    out.checkins = Object.assign({}, out.checkins || {});
    for (const day of Object.keys(inc.checkins || {})) out.checkins[day] = Object.assign({}, inc.checkins[day], out.checkins[day] || {});
    for (const e of inc.exercises || []) { const mine = out.exercises.find(x => x.id === (exMap[e.id] || e.id)); if (!mine || mine === e) continue; if (e.note && !mine.note) mine.note = e.note; if (e.rest && !mine.rest) mine.rest = e.rest; if (e.rep_range && !mine.rep_range) mine.rep_range = e.rep_range; if (e.muscle && !mine.muscle) mine.muscle = e.muscle; if (e.equipment && !mine.equipment) mine.equipment = e.equipment; }
    // v2.2.0: a training block in the backup is used only if this phone has none; finished blocks are combined by id
    if (!out.block && inc.block && normBlock(inc.block)) out.block = JSON.parse(JSON.stringify(inc.block));
    if (Array.isArray(inc.blocks_done) && inc.blocks_done.length) { const have = new Set((out.blocks_done || []).map(x => x.id)); out.blocks_done = (out.blocks_done || []).concat(inc.blocks_done.filter(x => x && !have.has(x.id))); }
    // v2.0.0: favourite exercises from both sides
    const fv = [...new Set([].concat(Array.isArray(out.settings.favs) ? out.settings.favs : [], inc.settings && Array.isArray(inc.settings.favs) ? inc.settings.favs : []))].filter(x => typeof x === 'string');
    if (fv.length) out.settings.favs = fv;
    return { data: out, added: { sets: addSets, sessions: addSes, exercises: addEx }, duplicates: dup };
  }

  // ---------- v1.0.2: snapshots travel inside the full backup ----------
  /** backup file form of stored snapshot records: { id, at, reason, workouts, sets, data } with no nested snapshots */
  function snapshotsForBackup(records) {
    const out = [];
    for (const r of rollSnapshots((records || []).filter(x => x && x.json), MAX_SNAPSHOTS).keep) {
      let data; try { data = JSON.parse(r.json); } catch (e) { continue; }
      if (!data || typeof data !== 'object') continue;
      delete data.snapshots;
      out.push({ id: r.id, at: r.at, reason: r.reason || 'Snapshot', workouts: r.workouts || 0, sets: r.sets || 0, data });
    }
    return out;
  }
  /** validate snapshots from a backup file into store records ({ id, at, reason, bytes, hash, json, workouts, sets }), newest 3, de-duplicated */
  function cleanBackupSnapshots(list) {
    if (!Array.isArray(list)) return { list: [], skipped: 0 };
    const recs = []; let skipped = 0;
    for (const x of list) {
      const id = x && typeof x.id === 'string' && /^[\w.-]{1,64}$/.test(x.id) ? x.id : null;
      const v = id && okDate(x.at) && x.data && typeof x.data === 'object' && !Array.isArray(x.data) ? validateBackup(x.data, { inner: true }) : null;
      if (!v || !v.ok) { skipped++; continue; }
      const json = JSON.stringify(v.data); // validateBackup already removed any nested snapshots
      recs.push({ id, at: new Date(x.at).toISOString(), reason: (typeof x.reason === 'string' && x.reason.trim() ? x.reason.trim() : 'From backup').slice(0, 80),
        bytes: json.length, hash: hashStr(json), json, workouts: v.counts.workouts, sets: v.counts.sets });
    }
    return { list: mergeSnapshots([], recs), skipped };
  }
  /** union of two snapshot lists: same id or same content (hash) counts once (newest kept), then the newest 3 */
  function mergeSnapshots(cur, inc, max = MAX_SNAPSHOTS) {
    const sorted = rollSnapshots([...(cur || []), ...(inc || [])], 1e9).keep, ids = new Set(), hashes = new Set(), out = [];
    for (const r of sorted) {
      if (!r || !r.id || ids.has(r.id) || (r.hash && hashes.has(r.hash))) continue;
      ids.add(r.id); if (r.hash) hashes.add(r.hash); out.push(r);
    }
    return out.slice(0, max);
  }
  // ---------- v1.0.2: clock zone ----------
  // Default '' = the device's own zone (plain Date getters / toLocale* with no timeZone option). A zone is only used when
  // the user picks one in Settings, because phones and browsers can carry different time-zone rules (BC 2026).
  let CLOCK_ZONE = '';
  function zoneOk(z) { if (!z) return true; try { new Intl.DateTimeFormat('en-US', { timeZone: z }).format(0); return true; } catch (e) { return false; } }
  function setClockZone(z) { CLOCK_ZONE = typeof z === 'string' && z && zoneOk(z) ? z : ''; return CLOCK_ZONE; }
  const clockZone = () => CLOCK_ZONE;
  const p2 = n => String(n).padStart(2, '0');
  /** { date:'YYYY-MM-DD', time:'HH:MM', h, mi } of a timestamp, in the device zone (or the chosen one) */
  function localParts(d, zone = CLOCK_ZONE) {
    d = new Date(d);
    if (!zone) return { date: dayKey(d), time: p2(d.getHours()) + ':' + p2(d.getMinutes()), h: d.getHours(), mi: d.getMinutes() };
    const o = {}; for (const x of new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d)) o[x.type] = x.value;
    const h = +o.hour % 24;
    return { date: `${o.year}-${o.month}-${o.day}`, time: p2(h) + ':' + o.minute, h, mi: +o.minute };
  }
  /** UTC offset in minutes east of UTC (e.g. -480 for UTC-8) for a zone ('' = device) at a moment */
  function zoneOffset(d, zone = CLOCK_ZONE) {
    d = new Date(d);
    if (!zone) return -d.getTimezoneOffset();
    const p = localParts(d, zone), [y, m, dd] = p.date.split('-').map(Number);
    return Math.round((Date.UTC(y, m - 1, dd, p.h, p.mi) - Math.floor(d.getTime() / 60000) * 60000) / 60000);
  }
  const fmtOffset = min => 'UTC' + (min <= 0 ? '−' : '+') + Math.floor(Math.abs(min) / 60) + (Math.abs(min) % 60 ? ':' + p2(Math.abs(min) % 60) : '');
  /** zones whose rules changed in late 2026 (tzdata 2026b+): devices with older data show these an hour earlier in winter */
  const CHANGED_2026 = ['America/Vancouver', 'Canada/Pacific', 'America/Edmonton', 'Canada/Mountain', 'America/Winnipeg', 'Canada/Central', 'America/Rainy_River', 'America/Inuvik'];
  function clockCheck(now, deviceZone) {
    const n = new Date(now), y = n.getFullYear() + 1, jan = zoneOffset(new Date(y, 0, 15, 12), ''), jul = zoneOffset(new Date(y, 6, 15, 12), '');
    return { zone: deviceZone || '', offset: zoneOffset(n, ''), noDst: jan === jul, changed2026: CHANGED_2026.includes(deviceZone || '') };
  }

  // ---------- v1.0.1 polish ----------
  /** FIX 15: one rule everywhere: "sets" = working sets (normal + failure); warm-ups are shown separately */
  function setCounts(list) { const all = (list || []).length, work = workingSets(list || []).length; return { all, work, warm: all - work }; }
  function setsLabel(list) {
    const c = setCounts(list);
    return `${c.work} set${c.work === 1 ? '' : 's'}` + (c.warm ? ` + ${c.warm} warm-up${c.warm === 1 ? '' : 's'}` : '');
  }
  /** FIX 5: a workout counts in History once it is finished (ended_at) or its day is over; it needs a working set */
  function isCompletedSession(sess, sets, todayKey) {
    if (!sess || !workingSets(sets || []).length) return false;
    if (sess.ended_at) return true;
    return (sess.day || dayKey(sess.started_at)) < todayKey;
  }
  /** FIX 16: lossless unit round trips. memo = the value before the last conversion ({ v, u }).
      Converting back to memo.u restores the exact original instead of re-rounding (135 lb → 61 kg → 135 lb). */
  function convertKeep(value, from, to, memo) {
    value = +value || 0;
    if (from === to) return { value, memo: memo || null };
    if (memo && memo.u === to && convert(memo.v, memo.u, from) === value) return { value: memo.v, memo: null };
    return { value: convert(value, from, to), memo: { v: value, u: from } };
  }
  /** FIX 3: Quick Log search = your exercises + the full built-in library (substring words, then fuzzy) */
  // v1.0.3: everyday gym names for library exercises (search only; names and data are unchanged)
  const EX_ALIASES = {
    'cable-crossover': ['cable fly', 'cable flye', 'cable chest fly', 'crossover'], 'overhead-press': ['military press', 'barbell shoulder press', 'overhead press', 'ohp'],
    'lying-leg-curl': ['hamstring curl', 'leg curl', 'ham curl'], 'lateral-raise': ['side raise', 'side lateral raise', 'lat raise'],
    'rear-delt-raise': ['rear delt fly', 'reverse fly', 'rear fly'], 'barbell-curl': ['bicep curl', 'biceps curl', 'ez curl', 'ez bar curl'],
    'romanian-deadlift': ['rdl', 'stiff leg deadlift'], 'barbell-squat': ['back squat'], 'tricep-dip': ['dips', 'dip'], 'pull-up': ['pullup', 'pull ups'],
    'rope-pushdown': ['tricep pushdown', 'triceps pushdown', 'cable pushdown'], 'farmers-walk': ['farmers carry', 'farmer carry'], 'barbell-bench-press': ['flat bench', 'bench press'],
    'seated-cable-row': ['cable row'], 'one-arm-dumbbell-row': ['dumbbell row', 'db row'], 'dumbbell-lunge': ['lunges', 'lunge'], 'skullcrusher': ['lying triceps extension'],
  };
  const DB_BB = q => String(q || '').replace(/\bdb\b/gi, 'dumbbell').replace(/\bbb\b/gi, 'barbell');
  function searchExercises(q, mine, lib, maxLib = 6) {
    const nq0 = normName(q); if (!nq0) return { mine: [], lib: [] };
    const aliasScore = (e, raw) => Math.max(0, ...(EX_ALIASES[e.id] || []).map(a => { const na = normName(a), nr = normName(raw); return na === nr ? 1 : na.indexOf(nr) === 0 && nr.length >= 3 ? 0.9 : 0; }));
    const libAll = lib || [];
    q = /\b(db|bb)\b/i.test(q) ? DB_BB(q) : q;
    const nq = normName(q);
    const words = nq.split(' ');
    const hit = name => { const n = ' ' + normName(name) + ' '; return words.every(w => n.indexOf(' ' + w) >= 0); };
    const score = name => { const sim = similarity(q, name); return hit(name) ? Math.max(0.8, sim) + (normName(name).indexOf(nq) === 0 ? 0.1 : 0) : sim; };
    const mineOut = (mine || []).map(e => ({ e, s: score(e.name) })).filter(x => x.s >= 0.55).sort((a, b) => b.s - a.s).slice(0, 4);
    const haveId = new Set((mine || []).map(e => e.id)), haveName = new Set((mine || []).map(e => normName(e.name)));
    const libOut = libAll.filter(e => !haveId.has(e.id) && !haveName.has(normName(e.name)))
      .map(e => ({ e, s: Math.max(score(e.name), aliasScore(e, nq0), [e.muscle].concat(e.muscles || []).some(m => m && normName(m).indexOf(nq) === 0) ? 0.62 : 0) })).filter(x => x.s >= 0.6)
      .sort((a, b) => (b.s - (b.e.ext ? 0.12 : 0)) - (a.s - (a.e.ext ? 0.12 : 0)) || a.e.name.localeCompare(b.e.name)).slice(0, maxLib); // v2.2.0: well-known lifts before the big library
    return { mine: mineOut, lib: libOut };
  }
  /** FIX 6: exercises done for the very first time in this session → their best working set is the baseline record */
  function baselineSets(sessSets, allSets) {
    const by = {};
    for (const s of workingSets(sessSets || [])) (by[s.exercise_id] = by[s.exercise_id] || []).push(s);
    const out = [];
    for (const id of Object.keys(by)) {
      const list = by[id], sid = list[0].session_id;
      const first = list.reduce((a, b) => (a.logged_at < b.logged_at ? a : b)).logged_at;
      if (workingSets(allSets || []).some(s => s.exercise_id === id && s.session_id !== sid && s.logged_at < first)) continue;
      const v = s => e1rm(convert(+s.weight, s.unit || 'lb', 'lb'), +s.reps);
      out.push(list.reduce((a, b) => (v(b) > v(a) ? b : a)));
    }
    return out;
  }
  /** FIX 1 (polish): navigator.storage.persisted() with a timeout, never hangs: 'protected' | 'standard' | 'na' | 'unknown' */
  function persistedState(storage, ms) {
    if (!storage || typeof storage.persisted !== 'function') return Promise.resolve('na');
    let p; try { p = Promise.resolve(storage.persisted()); } catch (e) { return Promise.resolve('unknown'); }
    return Promise.race([p.then(v => (v ? 'protected' : 'standard'), () => 'unknown'), new Promise(r => setTimeout(() => r('unknown'), ms || 1500))]);
  }

  // ---------- training math ----------
  const e1rm = (w, r) => (r > 0 ? w * (1 + r / 30) : 0); // Epley; 1 rep -> w*1.033 (kept for consistency)

  function linreg(points) { // [{x,y}] -> {m,b} or null
    const n = points.length;
    if (n < 2) return null;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const p of points) { sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y; }
    const den = n * sxx - sx * sx;
    if (den === 0) return null;
    const m = (n * sxy - sx * sy) / den;
    return { m, b: (sy - m * sx) / n };
  }

  // ---------- dates / streak ----------
  function dayKey(d) {
    d = new Date(d);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function weekStart(d) { // Monday 00:00 local
    d = new Date(d); d.setHours(0, 0, 0, 0);
    const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow); return d;
  }
  /** v3.7.1: ONE weekly workout count for Home and Progress. Counts valid FINISHED workouts (sessions the caller
      already filtered with isCompletedSession) whose LOCAL day falls in the week that contains now.
      weekStartDay: 0 = Sunday to 6 = Saturday (default 1 = Monday). Local timezone throughout. */
  function getWorkoutsThisWeek(sessions, weekStartDay, now = new Date()) {
    const sd = Number.isInteger(weekStartDay) && weekStartDay >= 0 && weekStartDay <= 6 ? weekStartDay : 1;
    const start = new Date(now); start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() - sd + 7) % 7));
    const end = new Date(start); end.setDate(start.getDate() + 7);
    const a = dayKey(start), b = dayKey(end), seen = new Set();
    for (const s of sessions || []) {
      if (!s) continue;
      const k = s.day || (s.started_at ? dayKey(new Date(s.started_at)) : null);
      if (!k || k < a || k >= b) continue;
      seen.add(s.id != null ? s.id : s);
    }
    return seen.size;
  }
  function daysBetween(a, b) { // calendar days from a to b
    const A = new Date(a); A.setHours(0, 0, 0, 0);
    const B = new Date(b); B.setHours(0, 0, 0, 0);
    return Math.round((B - A) / 86400000);
  }

  /** sessionDates: array of dates (one per session). Returns {streak, thisWeek, target} */
  function weeklyStreak(sessionDates, target, now = new Date()) {
    const counts = new Map();
    for (const d of sessionDates) {
      const k = weekStart(d).getTime();
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const cur = weekStart(now);
    const thisWeek = counts.get(cur.getTime()) || 0;
    let streak = thisWeek >= target ? 1 : 0;
    const w = new Date(cur);
    for (;;) {
      w.setDate(w.getDate() - 7);
      if ((counts.get(w.getTime()) || 0) >= target) streak++; else break;
    }
    return { streak, thisWeek, target };
  }

  // ---------- CSV ----------
  function csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(rows) { return rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n'; }

  // ---------- units ----------
  const KG_PER_LB = 0.45359237;
  function convert(w, from, to) {
    if (from === to || w == null) return w;
    const v = from === 'kg' ? w / KG_PER_LB : w * KG_PER_LB;
    return Math.round(v * 2) / 2; // nearest 0.5
  }

  // =====================================================================================
  // v1.1.0 pure logic (FEATURE 1 … FEATURE 8 in app.js)
  // =====================================================================================
  /** FEATURE 4: the plates Ady's spec lists (a 35 lb / 25 kg plate can be switched on in the sheet) */
  const SPEC_PLATES = { lb: [45, 25, 10, 5, 2.5], kg: [20, 15, 10, 5, 2.5, 1.25] };
  const ALL_PLATES = { lb: [45, 35, 25, 10, 5, 2.5], kg: [25, 20, 15, 10, 5, 2.5, 1.25] };
  const BAR_CHOICES = { lb: [45, 35, 25, 15], kg: [20, 15, 10, 7] };
  function normPlates(list, unit) {
    const all = ALL_PLATES[unit === 'kg' ? 'kg' : 'lb'];
    const out = Array.isArray(list) ? all.filter(p => list.map(Number).includes(p)) : [];
    return out.length ? out : SPEC_PLATES[unit === 'kg' ? 'kg' : 'lb'].slice();
  }
  function normBar(v, unit) { const n = +v; return n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : (unit === 'kg' ? 20 : 45); }
  /** smallest load step you can add with these plates (2 × the smallest plate) */
  const loadStep = (plates, unit) => 2 * Math.min(...(plates && plates.length ? plates : SPEC_PLATES[unit === 'kg' ? 'kg' : 'lb']));
  /**
   * FEATURE 4: 1-tap warm-up: 50% × 10, 70% × 6, 85% × 3 of the work weight, rounded to loadable weights
   * (never below the bar, never at/above the work weight). Returns [{ weight, reps, pct, label }].
   */
  // v2.1.0: ONE warm-up scheme everywhere. The Plates / Warm-up sheet and "+ Warm-up sets" both use warmupRamp
  // (scaled by load); warmupQueue stays as the old name so existing callers and saved queues keep working.
  function warmupQueue(work, unit, bar, plates) { return warmupRamp(work, unit, bar, plates); }
  /**
   * v2.1.0: "+ Warm-up sets" ramp that scales with the load. Low reps as it gets heavier, so the warm-up primes
   * without tiring you. work/bar in the display unit. Tiers (work ÷ bar):
   *   ≤ bar + one step → none (your first set is the warm-up) · < 2× → bar × 8 · < 3× → 50% × 8, 75% × 3
   *   ≥ 3× (135 lb / 60 kg and up) → bar × 10, 50% × 8, 70% × 4, 85% × 2
   * Every weight is loadable with your plates, ≥ the bar, below the work weight, and no weight repeats.
   */
  function warmupRamp(work, unit, bar, plates) {
    unit = unit === 'kg' ? 'kg' : 'lb'; work = +work || 0;
    const b = bar == null ? (unit === 'kg' ? 20 : 45) : +bar, step = loadStep(plates, unit);
    if (!(work > 0) || work <= b + step + 1e-9) return [];
    const ratio = b > 0 ? work / b : 99;
    const plan = ratio >= 3 ? [['bar', 10], [0.5, 8], [0.7, 4], [0.85, 2]] : ratio >= 2 ? [[0.5, 8], [0.75, 3]] : [['bar', 8]];
    const rnd = x => Math.max(b, Math.round((x - b) / step) * step + b);
    const out = [];
    for (const [p, reps] of plan) {
      const wt = Math.round((p === 'bar' ? b : rnd(work * p)) * 100) / 100;
      if (wt > work - step + 1e-9) continue; // too close to the work weight to be a warm-up
      if (out.some(x => x.weight === wt)) continue;
      const pct = Math.round(wt / work * 100);
      out.push({ weight: wt, reps, pct, label: p === 'bar' ? 'Bar' : Math.round(p * 100) + '%' }); // label = the ramp step (50%), pct = actual share after rounding
    }
    return out;
  }
  /**
   * FEATURE 1: "Target" nudge from your last performance: one more rep at the same weight, or the next weight at the
   * same reps (top of the rep range reached → next weight for the bottom of the range, or one more rep).
   * last: { weight, reps } (display unit). target: rep range like '8-12' (null → 8-12). Returns { a:{weight,reps}, b, text }.
   */
  function targetNudge(last, target, unit, step) {
    if (!last || !(+last.reps > 0)) return null;
    unit = unit === 'kg' ? 'kg' : 'lb';
    const P = Plan.parseRepTarget ? Plan.parseRepTarget : () => ({});
    let t = P(target == null || target === '' ? DEFAULT_REP_RANGE : target);
    if (t.timed || t.hold) return null;
    if (t.max == null) t = P(DEFAULT_REP_RANGE);
    const ps = progressStep(Object.assign({ unit }, arguments[4] || {}));
    const explicit = arguments[4] && (arguments[4].level != null || arguments[4].equipment || arguments[4].sessions != null || arguments[4].liftId);
    const wt = +last.weight || 0, r = +last.reps, jump = explicit ? ps.step : (step || smallestJump(unit)), up = r2(wt + jump);
    const lower = t.min != null && t.min < t.max ? t.min : Math.max(1, t.max - 2);
    if (!(wt > 0)) return { a: { weight: 0, reps: r + 1 }, b: null, text: `Target: ${r + 1} reps` };
    const atTop = r >= t.max;
    const a = atTop ? { weight: up, reps: lower } : { weight: wt, reps: r + 1 };
    const b = atTop ? { weight: wt, reps: r + 1 } : { weight: up, reps: r };
    return { a, b, atTop, text: `Target: ${fmtW(a.weight)} ${unit} × ${a.reps} or ${fmtW(b.weight)} ${unit} × ${b.reps}` };
  }
  /** FEATURE 2: rest length for an exercise: its own remembered rest, else the global default (90 s) */
  function restFor(ex, settings) { const own = ex && +ex.rest; if (own >= 15 && own <= 900) return Math.round(own); const g = settings && +settings.rest_secs; return g >= 5 ? g : 90; }
  /** FEATURE 3: Quick Log superset after logging member `pos` (round-robin; rest only after the last member) */
  function qlSupersetStep(size, pos) { if (!(size >= 2) || pos < 0 || pos >= size) return null; const last = pos === size - 1; return { nextPos: last ? 0 : pos + 1, rest: last, roundDone: last }; }
  const ssTag = (letter, pos) => letter + (pos + 1);
  /** FEATURE 5: a routine as stored ({ id, name, exercises: [{ id, name, sets, reps, superset? }] }); null if unusable */
  function normRoutine(x) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id || typeof x.name !== 'string') return null;
    const exercises = (Array.isArray(x.exercises) ? x.exercises : []).filter(e => e && typeof e.id === 'string' && e.id).map(e => {
      const o = { id: e.id, name: String(e.name || ''), sets: Math.max(1, Math.min(12, Math.round(+e.sets) || 3)), reps: String(e.reps == null || e.reps === '' ? '8-12' : e.reps).slice(0, 12) };
      if (e.superset) o.superset = String(e.superset).toLowerCase().slice(0, 2);
      // v2.0.0 (optional): target weight (+ its unit), rest seconds and a note per routine exercise
      if (+e.tw > 0 && +e.tw < 2000) { o.tw = Math.round(+e.tw * 100) / 100; o.tu = e.tu === 'kg' ? 'kg' : 'lb'; }
      if (+e.rest >= 15 && +e.rest <= 900) o.rest = Math.round(+e.rest);
      if (typeof e.note === 'string' && e.note.trim()) o.note = e.note.trim().slice(0, 300);
      return o;
    });
    return Object.assign({}, x, { name: x.name.trim().slice(0, 40) || 'Routine', exercises });
  }
  /** FEATURE 8: body measurements + daily check-ins */
  const MEAS_KEYS = ['waist', 'chest', 'arms', 'thighs'];
  const CHECK_KEYS = ['protein', 'creatine', 'water'];
  function normMeasurement(m) {
    if (!m || typeof m !== 'object' || typeof m.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(m.date)) return null;
    const o = { date: m.date, unit: m.unit === 'cm' ? 'cm' : 'in' }; let any = false;
    for (const k of MEAS_KEYS) { const v = +m[k]; if (v > 0 && v < 400) { o[k] = Math.round(v * 10) / 10; any = true; } }
    return any ? o : null;
  }
  function normCheckins(c) {
    const out = {}; if (!c || typeof c !== 'object' || Array.isArray(c)) return out;
    for (const day of Object.keys(c)) { if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !c[day] || typeof c[day] !== 'object') continue; const o = {}; for (const k of CHECK_KEYS) if (c[day][k] === true) o[k] = true; if (Object.keys(o).length) out[day] = o; }
    return out;
  }
  const IN_PER_CM = 1 / 2.54;
  const convLen = (v, from, to) => (from === to || v == null ? v : Math.round((from === 'cm' ? v * IN_PER_CM : v * 2.54) * 10) / 10);
  /** trend of one measurement: newest value, change since the previous and the first entry (in `unit`) */
  function measureTrend(list, key, unit) {
    const pts = (list || []).filter(m => m && m[key] > 0).sort((a, b) => a.date.localeCompare(b.date)).map(m => ({ date: m.date, v: convLen(m[key], m.unit || 'in', unit) }));
    if (!pts.length) return null;
    const last = pts[pts.length - 1], prev = pts.length > 1 ? pts[pts.length - 2] : null;
    return { last: last.v, date: last.date, prevDelta: prev ? r2(last.v - prev.v) : null, firstDelta: pts.length > 1 ? r2(last.v - pts[0].v) : null, points: pts };
  }
  /** FEATURE 7: working sets per muscle group for a session ([{ id, label, sets }], most first) */
  function musclesWorked(sets, exInfo) {
    const by = {};
    for (const s of workingSets(sets)) { const info = exInfo(s.exercise_id) || {}; const g = info.group || 'other'; by[g] = by[g] || { id: g, label: info.label || 'Other', sets: 0 }; by[g].sets++; }
    return Object.values(by).sort((a, b) => b.sets - a.sets || a.label.localeCompare(b.label));
  }
  /** FEATURE 7: plain-text recap for Copy / Share */
  function recapText(d) {
    const L = [`💪 ${d.title} · ${d.date}`, `⏱ ${d.dur} · ${d.work} working set${d.work === 1 ? '' : 's'}${d.warm ? ` + ${d.warm} warm-up${d.warm === 1 ? '' : 's'}` : ''} · ${d.volTxt} lifted`];
    if (d.muscles && d.muscles.length) L.push('🎯 ' + d.muscles.map(m => `${m.label} ${m.sets}`).join(', '));
    if (d.prs && d.prs.length) L.push(`🏆 New PR${d.prs.length > 1 ? 's' : ''}: ` + d.prs.join(', '));
    if (d.exercises && d.exercises.length) { L.push(''); d.exercises.forEach(e => L.push(`• ${e.name}: ${e.sets}`)); }
    L.push('', 'Logged with FitSet');
    return L.join('\n');
  }

  // =====================================================================================
  // v2.0.0: smart progression, progress dashboard maths, PR board, "last similar workout". All local maths.
  // =====================================================================================
  /** v2.0.0: weekly workout goal, a whole number 1–7 (default 3). Saved values are kept; junk becomes 3. */
  const normWeeklyTarget = v => { const n = Math.round(+v); return Number.isFinite(n) && n >= 1 && n <= 7 ? n : (Number.isFinite(n) && n > 7 ? 7 : 3); };
  const PROG_STYLES = ['off', 'conservative', 'normal', 'aggressive'];
  const normProgStyle = s => (PROG_STYLES.includes(s) ? s : 'normal');
  const normRepRange = v => { const s = String(v == null ? '' : v).trim(); const m = s.match(/^(\d{1,2})\s*[-–]\s*(\d{1,2})$/); if (m && +m[1] >= 1 && +m[2] >= +m[1] && +m[2] <= 50) return `${+m[1]}-${+m[2]}`; const n = s.match(/^(\d{1,2})$/); return n && +n[1] >= 1 && +n[1] <= 50 ? String(+n[1]) : null; };
  /**
   * Smart, optional progression for the next workout from the last one (working sets, display unit).
   * o = { last: [{weight, reps, rpe?, rir?}], prev: [...] (the workout before, optional), target: '8-12', unit,
   *       style: 'conservative' | 'normal' | 'aggressive' | 'off', daysSince, step, name }
   * → { kind: 'weight' | 'reps' | 'repeat' | 'lighter', weight, reps, text } or null. Never more than 2 small jumps.
   */
  function smartProgression(o) {
    o = o || {};
    const style = normProgStyle(o.style); if (style === 'off') return null;
    const ws = (o.last || []).filter(x => x && +x.reps > 0); if (!ws.length) return null;
    const P = Plan.parseRepTarget ? Plan.parseRepTarget : () => ({});
    let t = P(o.target == null || o.target === '' ? DEFAULT_REP_RANGE : o.target);
    if (t.timed || t.hold) return null;
    if (t.max == null) t = P(DEFAULT_REP_RANGE);
    const unit = o.unit === 'kg' ? 'kg' : 'lb';
    const ps = progressStep(o);
    // a lone custom step (tests / older callers) still wins; otherwise use the level-aware increment
    const customStep = +o.step > 0 && o.level == null && o.equipment == null && o.liftId == null && o.sessions == null && o.tops == null;
    const step = customStep ? +o.step : ps.step;
    const min = t.min != null && t.min <= t.max ? t.min : t.max, max = t.max;
    const top = Math.max(...ws.map(x => +x.weight || 0)), atTop = ws.filter(x => (+x.weight || 0) === top), reps = atTop.map(x => +x.reps);
    const lowR = Math.min(...reps), n = atTop.length, bw = !(top > 0);
    const W = x => `${fmtW(x)} ${unit}`, range = min === max ? `${max}` : `${min}–${max}`;
    const did = `Last workout you did ${n === 1 ? '1 set' : `${n} sets`} at ${bw ? 'body weight' : W(top)} for ${reps.join(', ')} reps`;
    const lastS = ws[ws.length - 1], rpe = lastS.rpe != null ? +lastS.rpe : null, rir = lastS.rir != null ? +lastS.rir : null;
    const hard = (rpe != null && rpe >= 9.5) || rir === 0, easy = (rpe != null && rpe <= 8) || (rir != null && rir >= 2);
    const effTxt = rpe != null ? `RPE ${rpe}` : rir != null ? `${rir} reps in reserve` : '';
    if (o.daysSince != null && o.daysSince >= 14) return { kind: 'repeat', weight: top, reps: min, why: `${o.daysSince} days since last time, so repeat ${bw ? 'it' : W(top)} before adding weight`, text: `It’s been ${o.daysSince} days since you last did this. Repeat ${bw ? 'it' : W(top)} for ${range} reps before adding weight.` };
    const allTop = reps.every(r => r >= max), allMin = reps.every(r => r >= min);
    if (allTop) {
      if (bw) return { kind: 'reps', weight: 0, reps: lowR + 1, why: `Beat ${max} reps on every set last time, so add a rep`, text: `${did}. You beat ${max} on every set, so try ${lowR + 1} reps (or add weight).` };
      if (hard && style !== 'aggressive') return { kind: 'repeat', weight: top, reps: max, why: `Last set felt very hard (${effTxt}), so keep ${W(top)} until it feels easier`, text: `${did}, but the last set felt very hard (${effTxt}). Stay at ${W(top)} until it feels easier.` };
      if (style === 'conservative') {
        const pw = (o.prev || []).filter(x => x && +x.reps > 0), pTop = pw.length ? Math.max(...pw.map(x => +x.weight || 0)) : -1;
        const twice = pTop === top && pw.filter(x => (+x.weight || 0) === top).every(x => +x.reps >= max);
        if (!twice) return { kind: 'repeat', weight: top, reps: max, why: `Careful mode: hit ${max} reps at ${W(top)} twice in a row before adding weight`, text: `${did}. Conservative plan: hit ${max} reps at ${W(top)} once more, then add weight.` };
      }
      const jumps = style === 'aggressive' && (easy || lowR >= max + 2) ? 2 : 1, next = r2(top + step * jumps);
      const tag = ps.label ? ` ${ps.label}` : '';
      return { kind: 'weight', weight: next, reps: min, why: `Completed all ${max} target reps on every set last session, so increase by ${W(r2(next - top))}.${tag}`, text: `${did}. You could try ${W(next)} next time${jumps > 1 ? ' (it looked easy)' : ''}.${tag}`, label: ps.label, step };
    }
    if (allMin) {
      if (style === 'aggressive' && easy && !bw && lowR >= max - 1) { const next = r2(top + step), tag = ps.label ? ` ${ps.label}` : ''; return { kind: 'weight', weight: next, reps: min, why: `Reps to spare last time (${effTxt}), so increase by ${W(r2(next - top))}.${tag}`, text: `${did} with reps to spare (${effTxt}). You could try ${W(next)}.${tag}`, label: ps.label, step }; }
      return { kind: 'reps', weight: top, reps: max, why: `Every set reached ${min}+ reps, so stay at ${bw ? 'body weight' : W(top)} and add reps up to ${max}`, text: `${did}. Stay at ${bw ? 'body weight' : W(top)} and push toward ${max} reps on every set.` };
    }
    const pw = (o.prev || []).filter(x => x && +x.reps > 0);
    const prevLow = pw.length && Math.max(...pw.map(x => +x.weight || 0)) >= top && pw.filter(x => +x.reps < min).length * 2 >= pw.length;
    if (!bw && prevLow && style !== 'aggressive') {
      const lighter = Math.max(0, r2(Math.floor((top * 0.9) / step) * step));
      if (lighter > 0 && lighter < top) return { kind: 'lighter', weight: lighter, reps: min, why: `Under ${min} reps two workouts in a row, so drop about 10% and build back up`, text: `Two workouts in a row under ${min} reps at ${W(top)}. If you like, drop to ${W(lighter)} and build back up to ${range} reps.` };
    }
    return { kind: 'repeat', weight: top, reps: min, why: `Some sets fell short of ${min} reps, so match ${bw ? 'body weight' : W(top)} first`, text: `${did}. Stay at ${bw ? 'body weight' : W(top)} and aim for at least ${min} reps on every set.` };
  }
  /** start time (ms) of a progress range: '7d' | '30d' | '90d' | '6m' | '1y' | 'all' (→ 0) */
  const RANGES = { '7d': 7, '30d': 30, '90d': 90, '6m': 182, '1y': 365, all: 0 };
  function rangeStart(key, now) { const d = RANGES[key]; if (!d) return 0; const t = new Date(now); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - d + 1); return t.getTime(); }
  /** totals over completed sessions in [from, to): workouts, working sets, reps, volume (display unit via wfn), minutes */
  function periodStats(sessions, sets, from, to, wfn = s => +s.weight) {
    const ids = new Set(), byS = new Map();
    for (const s of sessions || []) { const t = new Date(s.started_at).getTime(); if (t >= from && t < to) { ids.add(s.id); byS.set(s.id, s); } }
    let work = 0, reps = 0, vol = 0, mins = 0; const has = new Set();
    for (const s of workingSets(sets)) { if (!ids.has(s.session_id)) continue; work++; reps += +s.reps || 0; vol += wfn(s) * (+s.reps || 0); has.add(s.session_id); }
    for (const id of has) { const s = byS.get(id); if (s.ended_at) { const m = (new Date(s.ended_at) - new Date(s.started_at)) / 60000; if (m > 0 && m < 300) mins += m; } }
    return { workouts: has.size, sets: work, reps, volume: Math.round(vol), minutes: Math.round(mins) };
  }
  /** workouts per Monday-week for the last `weeks` weeks (oldest first): [{ start: Date, key, count }] */
  function weeklyCounts(dates, weeks, now) {
    const w0 = weekStart(now), out = [];
    for (let i = weeks - 1; i >= 0; i--) { const s = new Date(w0); s.setDate(w0.getDate() - 7 * i); out.push({ start: s, key: dayKey(s), count: 0 }); }
    const days = new Set((dates || []).map(d => dayKey(new Date(d))));
    for (const k of days) { const ws = dayKey(weekStart(new Date(k + 'T12:00:00'))); const b = out.find(x => x.key === ws); if (b) b.count++; }
    return out;
  }
  /** working-set volume per Monday-week (oldest first) */
  function weeklyVolume(sets, sessions, weeks, now, wfn = s => +s.weight) {
    const w0 = weekStart(now), out = [], byId = new Map((sessions || []).map(s => [s.id, s]));
    for (let i = weeks - 1; i >= 0; i--) { const s = new Date(w0); s.setDate(w0.getDate() - 7 * i); out.push({ start: s, key: dayKey(s), volume: 0, sets: 0 }); }
    for (const s of workingSets(sets)) {
      const ss = byId.get(s.session_id), t = new Date(ss ? ss.started_at : s.logged_at), k = dayKey(weekStart(t)), b = out.find(x => x.key === k);
      if (b) { b.volume += wfn(s) * (+s.reps || 0); b.sets++; }
    }
    out.forEach(b => { b.volume = Math.round(b.volume); });
    return out;
  }
  /**
   * PR events in time order. The first workout of each exercise is the baseline (no PRs). Types:
   * 'e1rm' (estimated 1RM), 'weight' (heaviest), 'volume' (session volume), 'reps' (most reps at a weight you have done before).
   * Returns [{ exercise_id, session_id, set_id, t, type, value, weight, reps, prev }].
   */
  function prEvents(sets, sessions, wfn = s => +s.weight) {
    const byId = new Map((sessions || []).map(s => [s.id, s])), out = [], byEx = new Map();
    for (const s of workingSets(sets)) { if (!(+s.reps > 0)) continue; if (!byEx.has(s.exercise_id)) byEx.set(s.exercise_id, []); byEx.get(s.exercise_id).push(s); }
    for (const [ex, list] of byEx) {
      const bySess = new Map();
      for (const s of list) { if (!bySess.has(s.session_id)) bySess.set(s.session_id, []); bySess.get(s.session_id).push(s); }
      const order = [...bySess.keys()].sort((a, b) => tOf(a) - tOf(b));
      function tOf(id) { const ss = byId.get(id); return new Date(ss ? ss.started_at : bySess.get(id)[0].logged_at).getTime(); }
      let bestE = 0, bestW = 0, bestV = 0; const repsAt = new Map();
      order.forEach((sid, i) => {
        const ss = bySess.get(sid), t = tOf(sid);
        let eTop = null, wTop = null, vol = 0; const rp = [];
        for (const s of ss) {
          const wt = wfn(s), r = +s.reps, e = e1rm(wt, r); vol += wt * r;
          if (!eTop || e > eTop.e) eTop = { s, e, wt, r };
          if (!wTop || wt > wTop.wt || (wt === wTop.wt && r > wTop.r)) wTop = { s, wt, r };
          const k = String(r2(wt)), was = repsAt.get(k);
          if (i > 0 && was != null && r > was && !rp.some(x => x.k === k)) rp.push({ k, s, wt, r, prev: was });
        }
        if (i > 0) {
          if (eTop.e > bestE + 1e-9) out.push({ exercise_id: ex, session_id: sid, set_id: eTop.s.id, t, type: 'e1rm', value: r2(eTop.e), weight: eTop.wt, reps: eTop.r, prev: r2(bestE) });
          if (wTop.wt > bestW + 1e-9 && wTop.wt > 0) out.push({ exercise_id: ex, session_id: sid, set_id: wTop.s.id, t, type: 'weight', value: wTop.wt, weight: wTop.wt, reps: wTop.r, prev: bestW });
          if (vol > bestV + 1e-9 && vol > 0) out.push({ exercise_id: ex, session_id: sid, set_id: null, t, type: 'volume', value: Math.round(vol), prev: Math.round(bestV) });
          for (const x of rp) out.push({ exercise_id: ex, session_id: sid, set_id: x.s.id, t, type: 'reps', value: x.r, weight: x.wt, reps: x.r, prev: x.prev });
        }
        bestE = Math.max(bestE, eTop.e); bestW = Math.max(bestW, wTop.wt); bestV = Math.max(bestV, vol);
        for (const s of ss) { const k = String(r2(wfn(s))); repsAt.set(k, Math.max(repsAt.get(k) || 0, +s.reps)); }
      });
    }
    return out.sort((a, b) => a.t - b.t);
  }
  /** all-time records for one exercise's sets: heaviest set, best e1RM, most reps in a set, best session volume */
  function liftRecords(sets, sessions, wfn = s => +s.weight) {
    const ws = workingSets(sets).filter(s => +s.reps > 0); if (!ws.length) return null;
    const byId = new Map((sessions || []).map(s => [s.id, s])), when = s => { const ss = byId.get(s.session_id); return ss ? ss.started_at : s.logged_at; };
    let hw = null, he = null, hr = null; const vol = new Map();
    for (const s of ws) {
      const wt = wfn(s), r = +s.reps, e = e1rm(wt, r);
      if (!hw || wt > hw.weight || (wt === hw.weight && r > hw.reps)) hw = { weight: wt, reps: r, at: when(s) };
      if (!he || e > he.value) he = { value: r2(e), weight: wt, reps: r, at: when(s) };
      if (!hr || r > hr.reps || (r === hr.reps && wt > hr.weight)) hr = { reps: r, weight: wt, at: when(s) };
      vol.set(s.session_id, (vol.get(s.session_id) || 0) + wt * r);
    }
    let hv = null; for (const [sid, v] of vol) if (!hv || v > hv.value) hv = { value: Math.round(v), at: byId.get(sid) ? byId.get(sid).started_at : null };
    return { heaviest: hw, e1rm: he, mostReps: hr, volume: hv, sessions: vol.size };
  }
  /** the most recent earlier session that shares at least half of this session's exercises (for "vs last time") */
  function similarSession(sessionId, sessions, sets) {
    const exOf = new Map();
    for (const s of workingSets(sets)) { if (!exOf.has(s.session_id)) exOf.set(s.session_id, new Set()); exOf.get(s.session_id).add(s.exercise_id); }
    const cur = exOf.get(sessionId), me = (sessions || []).find(s => s.id === sessionId); if (!cur || !me) return null;
    const t0 = new Date(me.started_at).getTime();
    const earlier = (sessions || []).filter(s => s.id !== sessionId && exOf.has(s.id) && new Date(s.started_at).getTime() < t0).sort((a, b) => new Date(b.started_at) - new Date(a.started_at));
    for (const s of earlier) { const o = exOf.get(s.id); let both = 0; for (const x of cur) if (o.has(x)) both++; if (both / Math.max(cur.size, o.size) >= 0.5) return s; }
    return null;
  }
  /** change of a lift's best e1RM: latest session vs the last session on or before `since` (or the first one after it) */
  function trendSince(points, since) {
    const pts = (points || []).filter(p => p && p.e1rm > 0); if (pts.length < 2) return null;
    const last = pts[pts.length - 1]; let base = null;
    for (const p of pts) { if (p.t <= since) base = p; }
    if (!base) base = pts[0];
    if (base === last) return null;
    return { from: r2(base.e1rm), to: r2(last.e1rm), delta: r2(last.e1rm - base.e1rm), pct: base.e1rm ? Math.round((last.e1rm - base.e1rm) / base.e1rm * 1000) / 10 : 0 };
  }
  /** plain-English body-weight trend from [{date, weight}] (display unit): { last, delta (vs ~30 days ago), perWeek } */
  function bodyTrend(list, now) {
    const pts = (list || []).filter(x => x && +x.weight > 0 && x.date).slice().sort((a, b) => a.date.localeCompare(b.date)); if (!pts.length) return null;
    const last = pts[pts.length - 1], cut = new Date(now); cut.setDate(cut.getDate() - 30); const ck = dayKey(cut);
    let base = null; for (const p of pts) if (p.date <= ck) base = p;
    if (!base && pts.length > 1) base = pts[0];
    if (!base || base === last) return { last: +last.weight, date: last.date, delta: null, perWeek: null, n: pts.length };
    const days = Math.max(1, daysBetween(new Date(base.date + 'T12:00:00'), new Date(last.date + 'T12:00:00')));
    const d = r2(+last.weight - +base.weight);
    return { last: +last.weight, date: last.date, delta: d, since: base.date, perWeek: r2(d / days * 7), n: pts.length };
  }


  // ===================== v2.2.0 =====================
  /** Automatic local backups: keep the newest MAX_SNAPSHOTS plus the newest snapshot of each of the last SNAP_DAYS days. */
  const SNAP_DAYS = 14;
  function retainSnapshots(list, now = new Date(), days = SNAP_DAYS) {
    const sorted = rollSnapshots(list, 1e9).keep, keep = new Set(sorted.slice(0, MAX_SNAPSHOTS).map(x => x.id)), seenDay = new Set();
    const cutoff = now.getTime() - days * 86400000;
    for (const r of sorted) {
      const t = new Date(r.at).getTime(); if (!(t >= cutoff)) continue;
      const k = dayKey(new Date(r.at)); if (seenDay.has(k)) continue;
      seenDay.add(k); keep.add(r.id);
    }
    return { keep: sorted.filter(r => keep.has(r.id)), drop: sorted.filter(r => !keep.has(r.id)) };
  }
  /** "last backed up" health for the status card: tone ok (≤7 days) / warn / none */
  function backupHealth(lastExportAt, now = Date.now()) {
    if (!lastExportAt) return { tone: 'none', days: null };
    const days = Math.floor((now - new Date(lastExportAt).getTime()) / 86400000);
    return { tone: days <= 7 ? 'ok' : 'warn', days };
  }
  // ---------- v2.2.0 FEATURE 2: import a Strong or Hevy CSV export (merge only: never overwrites, skips what you already have) ----------
  /** CSV parser (quotes, "" escapes, CRLF, BOM). The delimiter is detected from the header line: , ; or tab. Never throws. */
  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const first = text.split(/\r?\n/, 1)[0] || '';
    const cnt = ch => { let n = 0, q = false; for (const c of first) { if (c === '"') q = !q; else if (!q && c === ch) n++; } return n; };
    const delim = [',', ';', '\t'].map(d => [d, cnt(d)]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], f = '', q = false;
    const endRow = () => { row.push(f); f = ''; if (row.length > 1 || row[0].trim() !== '') rows.push(row); row = []; };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
      if (c === '"') q = true;
      else if (c === delim) { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; endRow(); }
      else f += c;
    }
    if (f !== '' || row.length) endRow();
    return { delim, rows };
  }
  const impNum = s => { s = String(s == null ? '' : s).trim(); if (!s) return NaN; if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.'); return Number(s); };
  const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  /** wall-clock time in the user's clock zone ('' = device) → epoch ms */
  function wallToMs(y, mo, d, h, mi, s) {
    const t0 = Date.UTC(y, mo, d, h || 0, mi || 0, s || 0);
    let t = t0 - zoneOffset(new Date(t0)) * 60000; t = t0 - zoneOffset(new Date(t)) * 60000; return t;
  }
  /** Strong "2021-07-24 10:37:18", Hevy "15 Jul 2026, 09:52", "Jul 15, 2026 9:52 PM", ISO with a zone → epoch ms (NaN if unknown) */
  function parseWhen(s) {
    s = String(s || '').trim(); if (!s) return NaN; let m;
    if (/\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) return Date.parse(s);
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s))) return wallToMs(+m[1], +m[2] - 1, +m[3], m[4] == null ? 12 : +m[4], +m[5] || 0, +m[6] || 0);
    const ap = (h, x) => (x ? (/p/i.test(x) ? (h % 12) + 12 : h % 12) : h);
    if ((m = /^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(s)) && MONTHS[m[2].toLowerCase()] != null) return wallToMs(+m[3], MONTHS[m[2].toLowerCase()], +m[1], ap(+m[4], m[7]), +m[5], +m[6] || 0);
    if ((m = /^([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i.exec(s)) && MONTHS[m[1].toLowerCase()] != null) return wallToMs(+m[3], MONTHS[m[1].toLowerCase()], +m[2], ap(+m[4], m[7]), +m[5], +m[6] || 0);
    return NaN;
  }
  /** Strong duration "1h 9m" / "38m" / "45s" / plain seconds → seconds */
  function parseDur(s) {
    s = String(s || '').trim(); if (!s) return 0; if (/^\d+(\.\d+)?$/.test(s)) return +s;
    const g = re => { const m = re.exec(s); return m ? +m[1] : 0; };
    return g(/(\d+)\s*h/i) * 3600 + g(/(\d+)\s*m(?!s)/i) * 60 + g(/(\d+)\s*s/i);
  }
  function hash36(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }
  const IMPORT_FORMATS = { strong: 'Strong', hevy: 'Hevy', liftlog: 'FitSet CSV' };
  function detectCsvFormat(header) {
    const h = (header || []).map(x => String(x).trim().toLowerCase());
    if (h.includes('exercise_title') && h.includes('start_time')) return 'hevy';
    if (h.includes('exercise name') && h.includes('set order')) return 'strong';
    if (h.includes('exercise') && h.includes('unit') && h.includes('reps') && h.includes('date')) return 'liftlog';
    return null;
  }
  /**
   * Read a Strong / Hevy (or FitSet) CSV into workouts. Never throws.
   * → { ok:false, error } | { ok:true, format, unit:'kg'|'lb'|null (null = the file doesn't say), workouts:[{ key, title, start, end, sets:[{ src, kind, w, u, r, rpe }] }],
   *     names:[{ src, sets }], skipped:{ rest, timed, bad }, range:{ from, to } }
   */
  function parseWorkoutCSV(text, opts) {
    const o = opts || {};
    const { rows } = parseCSV(text);
    if (!rows.length) return { ok: false, error: 'That file is empty.' };
    const head = rows[0].map(x => String(x).trim().toLowerCase()), fmt = detectCsvFormat(head);
    if (!fmt) return { ok: false, error: 'That CSV isn’t a Strong or Hevy export. In Strong: Settings → Export data. In Hevy: Settings → Export & import data → Export workouts.' };
    const col = name => head.indexOf(name), get = (r, name) => { const i = col(name); return i < 0 ? '' : String(r[i] == null ? '' : r[i]).trim(); };
    const unit = fmt === 'hevy' ? (col('weight_kg') >= 0 ? 'kg' : col('weight_lbs') >= 0 ? 'lb' : null) : null;
    const byKey = new Map(), skipped = { rest: 0, timed: 0, bad: 0 }, names = new Map();
    for (const r of rows.slice(1)) {
      let start, end = NaN, title, src, kind = null, w, u, reps, rpe, timed, isHold = false;
      if (fmt === 'strong') {
        const so = get(r, 'set order');
        if (/rest/i.test(so)) { skipped.rest++; continue; }
        start = parseWhen(get(r, 'date')); title = get(r, 'workout name'); src = get(r, 'exercise name');
        const dur = parseDur(get(r, 'duration')); if (dur && Number.isFinite(start)) end = start + dur * 1000;
        kind = /^w/i.test(so) ? 'warmup' : /^d/i.test(so) ? 'drop' : /^f/i.test(so) ? 'failure' : null;
        w = impNum(get(r, 'weight')); reps = impNum(get(r, 'reps')); rpe = impNum(get(r, 'rpe'));
        const wu = get(r, 'weight unit').toLowerCase(); u = /kg/.test(wu) ? 'kg' : /lb/.test(wu) ? 'lb' : (o.unit === 'kg' ? 'kg' : 'lb');
        timed = impNum(get(r, 'seconds')) > 0 || impNum(get(r, 'distance')) > 0;
      } else if (fmt === 'hevy') {
        start = parseWhen(get(r, 'start_time')); end = parseWhen(get(r, 'end_time')); title = get(r, 'title'); src = get(r, 'exercise_title');
        const st = get(r, 'set_type').toLowerCase();
        kind = /warm/.test(st) ? 'warmup' : /drop/.test(st) ? 'drop' : /fail/.test(st) ? 'failure' : null;
        w = impNum(unit === 'kg' ? get(r, 'weight_kg') : get(r, 'weight_lbs')); u = unit || 'lb'; reps = impNum(get(r, 'reps')); rpe = impNum(get(r, 'rpe'));
        timed = impNum(get(r, 'duration_seconds')) > 0 || impNum(get(r, 'distance_km')) > 0 || impNum(get(r, 'distance_miles')) > 0;
      } else {
        const d = get(r, 'session_date') || get(r, 'date'), la = get(r, 'logged_at'), laMs = la ? parseWhen(la) : NaN;
        start = Number.isFinite(laMs) && (!get(r, 'session_date') || get(r, 'session_date') === get(r, 'date')) ? laMs : parseWhen(d + ' ' + (get(r, 'time') || '12:00')); title = 'Workout'; src = get(r, 'exercise');
        kind = normKind(get(r, 'set_type')); w = impNum(get(r, 'weight')); u = /kg/i.test(get(r, 'unit')) ? 'kg' : 'lb'; reps = impNum(get(r, 'reps')); rpe = impNum(get(r, 'rpe'));
        const durUnit = get(r, 'duration_unit').toLowerCase(), holdSec = impNum(get(r, 'hold_seconds'));
        isHold = durUnit === 'seconds' || holdSec > 0;
        if (isHold && holdSec > 0) reps = holdSec;
        timed = isHold;
      }
      if (!src || !Number.isFinite(start)) { skipped.bad++; continue; }
      if (!(reps > 0)) { if (timed) skipped.timed++; else skipped.bad++; continue; }
      if (!Number.isFinite(w)) w = 0; // bodyweight sets have no weight
      if (w < 0) { skipped.bad++; continue; }
      const key = fmt === 'liftlog' ? dayKey(start) : start + '|' + title;
      if (!byKey.has(key)) byKey.set(key, { key, title: title || 'Workout', start, end: Number.isFinite(end) && end > start ? end : null, sets: [] });
      const wk = byKey.get(key);
      if (fmt === 'liftlog' && start < wk.start) wk.start = start;
      const setRow = { src, kind, w: Math.round(w * 100) / 100, u, r: Math.round(reps), rpe: Number.isFinite(rpe) && rpe > 0 ? normRpe(rpe) : null };
      if (isHold) { setRow.t = 1; setRow.duration_unit = 'seconds'; }
      wk.sets.push(setRow);
      names.set(src, (names.get(src) || 0) + 1);
    }
    const workouts = [...byKey.values()].sort((a, b) => a.start - b.start);
    if (!workouts.length) return { ok: false, error: 'No weight × reps sets found in that file.' };
    return { ok: true, format: fmt, unit, workouts, names: [...names].map(([src, sets]) => ({ src, sets })).sort((a, b) => b.sets - a.sets || a.src.localeCompare(b.src)),
      skipped, range: { from: workouts[0].start, to: workouts[workouts.length - 1].start } };
  }
  // Strong / Hevy names → library ids. Keys are normalised with normName, so "Bench Press (Barbell)" and "bench press barbell" both hit.
  const IMPORT_ALIASES_RAW = {
    'barbell-bench-press': ['Bench Press (Barbell)', 'Bench Press', 'Flat Bench Press'], 'incline-barbell-bench': ['Incline Bench Press (Barbell)'], 'decline-bench-press': ['Decline Bench Press (Barbell)'],
    'dumbbell-bench-press': ['Bench Press (Dumbbell)'], 'incline-dumbbell-press': ['Incline Bench Press (Dumbbell)', 'Incline Dumbbell Press'], 'dumbbell-fly': ['Chest Fly (Dumbbell)', 'Fly (Dumbbell)', 'Dumbbell Fly'],
    'cable-crossover': ['Cable Crossover', 'Chest Fly (Cable)', 'Cable Fly Crossovers', 'Cable Fly'], 'machine-chest-press': ['Chest Press (Machine)'], 'pec-deck': ['Butterfly (Pec Deck)', 'Chest Fly (Machine)', 'Pec Deck (Machine)', 'Butterfly'],
    'barbell-squat': ['Squat (Barbell)', 'Back Squat (Barbell)', 'Full Squat'], 'front-squat': ['Front Squat (Barbell)', 'Front Squat'], 'hack-squat': ['Hack Squat', 'Hack Squat (Machine)'], 'smith-machine-squat': ['Squat (Smith Machine)'],
    'goblet-squat': ['Goblet Squat (Kettlebell)', 'Goblet Squat (Dumbbell)', 'Goblet Squat'], 'barbell-deadlift': ['Deadlift (Barbell)', 'Deadlift'], 'romanian-deadlift': ['Romanian Deadlift (Barbell)', 'Stiff Leg Deadlift (Barbell)'],
    'stiff-leg-dumbbell-deadlift': ['Romanian Deadlift (Dumbbell)', 'Stiff Leg Deadlift (Dumbbell)'], 'sumo-deadlift': ['Sumo Deadlift (Barbell)'],
    'overhead-press': ['Overhead Press (Barbell)', 'Shoulder Press (Barbell)', 'Strict Military Press (Barbell)', 'Standing Military Press (Barbell)'], 'dumbbell-shoulder-press': ['Shoulder Press (Dumbbell)', 'Overhead Press (Dumbbell)', 'Seated Overhead Press (Dumbbell)', 'Seated Shoulder Press (Dumbbell)'],
    'machine-shoulder-press': ['Shoulder Press (Machine)', 'Seated Shoulder Press (Machine)', 'Shoulder Press (Plate Loaded)'], 'arnold-press': ['Arnold Press (Dumbbell)'],
    'lateral-raise': ['Lateral Raise (Dumbbell)'], 'cable-lateral-raise': ['Lateral Raise (Cable)', 'Single Arm Lateral Raise (Cable)'], 'rear-delt-raise': ['Reverse Fly (Dumbbell)', 'Rear Delt Reverse Fly (Dumbbell)', 'Rear Delt Raise (Dumbbell)'], 'face-pull': ['Face Pull (Cable)', 'Face Pull'],
    'barbell-row': ['Bent Over Row (Barbell)', 'Barbell Row', 'Pendlay Row (Barbell)'], 'one-arm-dumbbell-row': ['Bent Over One Arm Row (Dumbbell)', 'Dumbbell Row', 'Single Arm Row (Dumbbell)'], 'two-dumbbell-row': ['Bent Over Row (Dumbbell)'],
    'seated-cable-row': ['Seated Row (Cable)', 'Seated Cable Row - V Grip (Cable)', 'Seated Cable Row - Bar Grip', 'Seated Wide-Grip Row (Cable)'], 'lat-pulldown': ['Lat Pulldown (Cable)', 'Lat Pulldown (Machine)', 'Lat Pulldown - Close Grip (Cable)'],
    't-bar-row': ['T Bar Row', 'T-Bar Row (Machine)'], 'machine-row': ['Iso-Lateral Row (Machine)', 'Seated Row (Machine)'], 'inverted-row': ['Inverted Row', 'Inverted Row (Bodyweight)'], 'straight-arm-pulldown': ['Straight Arm Pulldown (Cable)', 'Straight Arm Lat Pulldown (Cable)'],
    'pull-up': ['Pull Up', 'Pull Up (Bodyweight)', 'Pull Up (Weighted)', 'Wide Pull Up'], 'chin-up': ['Chin Up', 'Chin Up (Bodyweight)', 'Chin Up (Weighted)'],
    'barbell-curl': ['Bicep Curl (Barbell)', 'Biceps Curl (Barbell)', 'Curl (Barbell)'], 'dumbbell-curl': ['Bicep Curl (Dumbbell)', 'Biceps Curl (Dumbbell)', 'Curl (Dumbbell)'], 'hammer-curl': ['Hammer Curl (Dumbbell)'],
    'ez-bar-curl': ['Bicep Curl (EZ Bar)', 'EZ Bar Biceps Curl', 'Curl (EZ Bar)'], 'preacher-curl': ['Preacher Curl (Barbell)', 'Preacher Curl (EZ Bar)'], 'concentration-curl': ['Concentration Curl (Dumbbell)', 'Concentration Curl'],
    'incline-dumbbell-curl': ['Incline Curl (Dumbbell)', 'Incline Bicep Curl (Dumbbell)'], 'cable-rope-hammer-curl': ['Hammer Curl (Cable)', 'Rope Cable Curl', 'Hammer Curl (Band)'],
    'rope-pushdown': ['Triceps Pushdown (Cable - Straight Bar)', 'Triceps Pushdown (Cable)', 'Triceps Rope Pushdown', 'Triceps Pushdown', 'Tricep Pushdown (Cable)'], 'skullcrusher': ['Skullcrusher (Barbell)', 'Skullcrusher (EZ Bar)', 'Skullcrusher (Dumbbell)', 'Lying Triceps Extension (Barbell)'],
    'overhead-rope-extension': ['Triceps Extension (Cable)', 'Overhead Triceps Extension (Cable)'], 'overhead-dumbbell-extension': ['Triceps Extension (Dumbbell)', 'Overhead Triceps Extension (Dumbbell)'], 'machine-tricep-extension': ['Triceps Extension (Machine)'],
    'tricep-dip': ['Triceps Dip', 'Triceps Dip (Bodyweight)', 'Triceps Dip (Assisted)', 'Bench Dip'], 'chest-dip': ['Chest Dip', 'Chest Dip (Weighted)', 'Dip'], 'tricep-kickback': ['Triceps Kickback (Dumbbell)'], 'close-grip-bench': ['Close Grip Bench Press (Barbell)', 'Bench Press - Close Grip (Barbell)'],
    'leg-press': ['Leg Press', 'Leg Press (Machine)', 'Leg Press Horizontal (Machine)'], 'leg-extension': ['Leg Extension (Machine)'], 'lying-leg-curl': ['Lying Leg Curl (Machine)', 'Leg Curl (Machine)'], 'seated-leg-curl': ['Seated Leg Curl (Machine)'],
    'standing-calf-raise': ['Standing Calf Raise (Machine)', 'Calf Raise (Standing)', 'Standing Calf Raise (Smith Machine)', 'Standing Calf Raise', 'Calf Press on Leg Press'], 'seated-calf-raise': ['Seated Calf Raise (Machine)', 'Seated Calf Raise (Plate Loaded)'],
    'hip-thrust': ['Hip Thrust (Barbell)'], 'barbell-glute-bridge': ['Glute Bridge (Barbell)'], 'hip-abduction': ['Hip Abductor (Machine)'], 'hip-adduction': ['Hip Adductor (Machine)'], 'bulgarian-split-squat': ['Bulgarian Split Squat (Dumbbell)', 'Bulgarian Split Squat'],
    'dumbbell-lunge': ['Lunge (Dumbbell)', 'Lunge'], 'walking-lunge': ['Walking Lunge', 'Walking Lunge (Dumbbell)'], 'dumbbell-step-up': ['Step Up (Dumbbell)', 'Step Up'], 'kettlebell-swing': ['Kettlebell Swing', 'Swing (Kettlebell)'],
    'barbell-shrug': ['Shrug (Barbell)'], 'dumbbell-shrug': ['Shrug (Dumbbell)'], 'plank': ['Plank'], 'crunch': ['Crunch', 'Crunch (Bodyweight)'], 'cable-crunch': ['Cable Crunch', 'Crunch (Cable)'], 'hanging-leg-raise': ['Hanging Leg Raise', 'Hanging Knee Raise'],
    'russian-twist': ['Russian Twist', 'Russian Twist (Bodyweight)'], 'ab-wheel': ['Ab Wheel', 'Ab Wheel Rollout'], 'side-plank': ['Side Plank'], 'lying-leg-raise': ['Lying Leg Raise', 'Leg Raise'], 'back-extension': ['Back Extension (Hyperextension)', 'Back Extension', 'Hyperextension'],
    'push-up': ['Push Up', 'Push Up (Bodyweight)'], 'farmers-walk': ['Farmers Walk', "Farmer's Walk (Dumbbell)"], 'wrist-curl': ['Wrist Curl (Barbell)'], 'reverse-wrist-curl': ['Reverse Wrist Curl (Barbell)'], 'band-pull-apart': ['Band Pullaparts', 'Band Pull Apart'],
  };
  const IMPORT_ALIASES = {}; for (const id of Object.keys(IMPORT_ALIASES_RAW)) for (const n of IMPORT_ALIASES_RAW[id]) IMPORT_ALIASES[normName(n)] = id;
  const EQUIP_WORDS = { barbell: 'barbell', dumbbell: 'dumbbell', cable: 'cable', machine: 'machine', kettlebell: 'kettlebell', 'smith machine': 'smith machine', band: 'band', 'ez bar': 'ez bar', 'plate loaded': 'machine', 'trap bar': 'trap bar', assisted: 'assisted', weighted: 'weighted', bodyweight: '' };
  /** "Bench Press (Barbell)" → { name:'Barbell Bench Press', base:'Bench Press', equip:'barbell' } */
  function cleanImportName(src) {
    const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(String(src || '').trim());
    if (!m) return { name: String(src || '').trim(), base: String(src || '').trim(), equip: '' };
    const e = m[2].toLowerCase().split(/\s*-\s*/)[0].trim(), eq = EQUIP_WORDS[e];
    if (eq == null) return { name: m[1] + ' ' + m[2], base: m[1], equip: '' };
    return { name: (eq ? eq.replace(/\b\w/g, c => c.toUpperCase()) + ' ' : '') + m[1], base: m[1], equip: eq };
  }
  /** best target for an imported name → { kind:'mine'|'lib'|'new', id, name, score } (score 0..1; 'new' adds it as your own exercise) */
  function matchImportName(src, mine, lib) {
    mine = mine || []; lib = lib || (Plan.libraryList ? Plan.libraryList() : []);
    const c = cleanImportName(src), ns = normName(src), nc = normName(c.name);
    const libById = new Map(lib.map(e => [e.id, e]));
    const asMine = (libE, score) => { const m = mine.find(x => x.id === libE.id) || mine.find(x => normName(x.name) === normName(libE.name)); return m ? { kind: 'mine', id: m.id, name: m.name, score } : { kind: 'lib', id: libE.id, name: libE.name, score }; };
    const mExact = mine.find(x => { const n = normName(x.name); return n === ns || n === nc; });
    if (mExact) return { kind: 'mine', id: mExact.id, name: mExact.name, score: 1 };
    const al = IMPORT_ALIASES[ns] || IMPORT_ALIASES[nc];
    if (al && libById.has(al)) return asMine(libById.get(al), 1);
    const eqOk = e => !c.equip || ['assisted', 'weighted'].includes(c.equip) || (e.equipment || '').replace('-', ' ') === c.equip || normName(e.name).includes(c.equip) || (c.equip === 'smith machine' && /smith/.test(e.id));
    const lExact = lib.find(e => { const n = normName(e.name); return n === ns || n === nc; }) || lib.find(e => normName(e.name) === normName(c.base) && eqOk(e));
    if (lExact) return asMine(lExact, 1);
    for (const e of lib) for (const a of EX_ALIASES[e.id] || []) if (normName(a) === normName(c.base) && eqOk(e)) return asMine(e, 0.95);
    let best = null;
    for (const e of lib) { if (!eqOk(e)) continue; const s = Math.max(similarity(c.name, e.name), similarity(src, e.name)); if (!best || s > best.s) best = { e, s }; }
    let bestMine = null; for (const x of mine) { const s = Math.max(similarity(c.name, x.name), similarity(src, x.name)); if (!bestMine || s > bestMine.s) bestMine = { x, s }; }
    if (bestMine && bestMine.s >= 0.93 && (!best || bestMine.s >= best.s)) return { kind: 'mine', id: bestMine.x.id, name: bestMine.x.name, score: bestMine.s };
    if (best && best.s >= 0.9) return asMine(best.e, best.s);
    return { kind: 'new', id: 'new', name: String(src).trim(), score: 0 };
  }
  /** other likely targets for the preview's picker (your exercises first) */
  function importCandidates(src, mine, lib, n) {
    const c = cleanImportName(src), r = searchExercises(c.name, mine || [], lib || (Plan.libraryList ? Plan.libraryList() : []), n || 6), r2 = searchExercises(c.base, mine || [], lib || (Plan.libraryList ? Plan.libraryList() : []), n || 6);
    const out = [], seen = new Set();
    for (const x of [...r.mine, ...r2.mine]) if (!seen.has(x.e.id)) { seen.add(x.e.id); out.push({ kind: 'mine', id: x.e.id, name: x.e.name }); }
    for (const x of [...r.lib, ...r2.lib].sort((a, b) => b.s - a.s)) if (!seen.has(x.e.id)) { seen.add(x.e.id); out.push({ kind: 'lib', id: x.e.id, name: x.e.name }); }
    return out.slice(0, n || 6);
  }
  const toKg = (w, u) => (u === 'kg' ? +w : +w * 0.45359237);
  /**
   * Turn parsed workouts into FitSet data for C.mergeData. map = { [srcName]: id | 'new' } (missing → matchImportName).
   * Sets you already have (same day, exercise, weight and reps — or the same import id) are skipped, so importing twice is safe.
   * → { data:{ v:1, exercises, sessions, sets }, counts:{ workouts, sets, newExercises }, duplicates, mapped:{ src: id } }
   */
  function buildCsvImport(parsed, cur, opts) {
    const o = opts || {}, lib = o.lib || (Plan.libraryList ? Plan.libraryList() : []), mine = (cur && cur.exercises) || [], fmt = parsed.format;
    const libById = new Map(lib.map(e => [e.id, e])), nowIso = new Date(o.now || Date.now()).toISOString();
    const exercises = [], exOut = new Map(), mapped = {};
    const target = src => {
      if (mapped[src]) return mapped[src];
      let t = o.map && o.map[src]; let m;
      if (!t) { m = matchImportName(src, mine, lib); t = m.kind === 'new' ? 'new' : m.id; }
      let id;
      if (t === 'new') {
        const same = mine.find(x => normName(x.name) === normName(src));
        id = same ? same.id : 'imp-ex-' + hash36(normName(src));
        if (!same && !exOut.has(id)) { const e = { id, name: String(src).trim(), created_at: nowIso, source: fmt }; exOut.set(id, e); exercises.push(e); }
      } else if (mine.some(x => x.id === t)) id = t;
      else if (libById.has(t)) {
        const l = libById.get(t), same = mine.find(x => normName(x.name) === normName(l.name));
        id = same ? same.id : t;
        if (!same && !exOut.has(id)) { const e = { id, name: l.name, created_at: nowIso }; exOut.set(id, e); exercises.push(e); }
      } else id = t;
      return (mapped[src] = id);
    };
    const have = new Map(), haveIds = new Set(((cur && cur.sets) || []).map(s => s.id));
    const sk = (day, ex, w, u, r) => day + '|' + ex + '|' + Math.round(toKg(w, u) * 10) + '|' + Math.round(r);
    for (const s of (cur && cur.sets) || []) { const k = sk(dayKey(s.logged_at), s.exercise_id, s.weight, s.unit || 'lb', s.reps); have.set(k, (have.get(k) || 0) + 1); }
    const sessions = [], sets = []; let dup = 0;
    for (const w of parsed.workouts) {
      const sid = 'imp-' + fmt + '-' + hash36(w.key), day = dayKey(w.start), n = w.sets.length;
      const span = w.end && w.end > w.start ? w.end - w.start : n * 120000;
      let added = 0;
      w.sets.forEach((x, i) => {
        const ex = target(x.src), id = 'imp-' + fmt + '-' + hash36(w.key + '|' + i + '|' + x.src + '|' + x.w + '|' + x.r);
        const k = sk(day, ex, x.w, x.u, x.r);
        if (haveIds.has(id) || (have.get(k) || 0) > 0) { dup++; if (have.get(k) > 0) have.set(k, have.get(k) - 1); return; }
        const set = { id, session_id: sid, exercise_id: ex, weight: x.w, unit: x.u, reps: x.r, logged_at: new Date(w.start + Math.round(span * (i + 1) / (n + 1))).toISOString(), source: fmt };
        if (x.t === 1 || x.duration_unit === 'seconds') { set.t = 1; set.duration_unit = 'seconds'; }
        if (x.kind) set.kind = x.kind; if (x.rpe != null && x.kind !== 'warmup') set.rpe = x.rpe;
        sets.push(set); added++;
      });
      if (added) { const s = { id: sid, day, started_at: new Date(w.start).toISOString(), title: w.title, source: fmt }; if (w.end) s.ended_at = new Date(w.end).toISOString(); sessions.push(s); }
    }
    const used = new Set(sets.map(s => s.exercise_id));
    const exs = exercises.filter(e => used.has(e.id));
    return { data: { v: 1, exercises: exs, sessions, sets }, counts: { workouts: sessions.length, sets: sets.length, newExercises: exs.filter(e => !libById.has(e.id)).length }, duplicates: dup, mapped };
  }

  // ---------- v2.2.0 FEATURE 4: training blocks (periodization) — multi-week plans with progression + deload weeks ----------
  // Every prescription is a % of a 1-rep max (1RM) you enter or that FitSet estimates from your sets; Beginner Linear adds
  // weight each session you hit your reps instead. All local, all pure (the app stores db.block and reads these).
  const P = (pct, reps, amrap) => ({ pct, reps, amrap: !!amrap });
  const rep = (n, x) => Array.from({ length: n }, () => x);
  const BLOCK_TEMPLATES = {
    linear: { key: 'linear', name: 'Beginner Linear', short: 'Linear', level: 1, weeks: 7, deload: [7],
      blurb: 'Same lifts, 3 × 5, a little heavier every session you hit your reps. Miss twice in a row and it drops 10% to rebuild. Week 7 is an easy deload.',
      lifts: ['barbell-squat', 'barbell-bench-press', 'barbell-row', 'overhead-press', 'barbell-deadlift'] },
    w531: { key: 'w531', name: '5/3/1 (Wendler-style)', short: '5/3/1', level: 2, weeks: 8, deload: [4, 8], tm: 0.9,
      blurb: 'Two 4-week waves on a training max (90% of your 1RM): 5s, 3s, then 5/3/1 with an all-out last set (+), then a deload. The max goes up each wave.',
      lifts: ['barbell-squat', 'barbell-bench-press', 'barbell-deadlift', 'overhead-press'],
      week: w => [[P(.65, 5), P(.75, 5), P(.85, 5, 1)], [P(.70, 3), P(.80, 3), P(.90, 3, 1)], [P(.75, 5), P(.85, 3), P(.95, 1, 1)], [P(.40, 5), P(.50, 5), P(.60, 5)]][(w - 1) % 4] },
    hyper: { key: 'hyper', name: 'Hypertrophy Block', short: 'Hypertrophy', level: 2, weeks: 6, deload: [6],
      blurb: 'Five building weeks for size: more sets, moderate weights, closer to failure each week. Week 6 deloads before the next block.',
      lifts: ['barbell-squat', 'barbell-bench-press', 'barbell-row', 'romanian-deadlift', 'overhead-press'],
      week: w => [rep(3, P(.65, 12)), rep(4, P(.675, 10)), rep(4, P(.70, 10)), rep(4, P(.725, 8)), rep(5, P(.75, 8)), rep(2, P(.60, 10))][w - 1] },
    strength: { key: 'strength', name: 'Strength Peak', short: 'Strength', level: 3, weeks: 7, deload: [4],
      blurb: 'Heavy, low-rep waves for experienced lifters: 5s → 4s → 3s, a deload, then 3s → 2s → a heavy single to test a new max.',
      lifts: ['barbell-squat', 'barbell-bench-press', 'barbell-deadlift'],
      week: w => [rep(5, P(.75, 5)), rep(5, P(.80, 4)), rep(5, P(.85, 3)), rep(3, P(.65, 5)), rep(4, P(.875, 3)), rep(4, P(.90, 2)), [P(.80, 2), P(.90, 1), P(.95, 1, 1)]][w - 1] },
  };
  const LOWER_IDS = /squat|deadlift|leg-press|lunge|hip-thrust|good-morning|rack-pull/;
  const isLowerLift = id => LOWER_IDS.test(String(id || ''));
  const blkStep = u => (u === 'kg' ? 2.5 : 5);
  function roundLoad(w, u, mode) { const s = blkStep(u), x = (+w || 0) / s; return Math.max(0, (mode === 'down' ? Math.floor(x + 1e-9) : Math.round(x)) * s); }
  /** best estimated 1RM of an exercise from sets [{ weight, unit, reps, kind, logged_at }] in unit u (working sets of 1-12 reps) */
  function liftE1rm(sets, u, sinceMs) {
    let best = 0, from = null;
    for (const s of sets || []) {
      if (normKind(s.kind) === 'warmup' || !(+s.reps >= 1 && +s.reps <= 12) || !(+s.weight > 0)) continue;
      if (sinceMs && Date.parse(s.logged_at) < sinceMs) continue;
      const wt = convert(+s.weight, s.unit || 'lb', u), e = e1rm(wt, +s.reps);
      if (e > best) { best = e; from = { w: wt, r: +s.reps, at: s.logged_at }; }
    }
    return { orm: Math.round(best * 10) / 10, from };
  }
  function normBlock(b) {
    if (!b || typeof b !== 'object' || !BLOCK_TEMPLATES[b.tpl] || !/^\d{4}-\d{2}-\d{2}$/.test(b.start || '')) return null;
    const lifts = (Array.isArray(b.lifts) ? b.lifts : []).filter(l => l && typeof l.id === 'string' && +l.orm > 0).map(l => Object.assign({ id: l.id, name: typeof l.name === 'string' ? l.name : '', orm: +l.orm, u: l.u === 'kg' ? 'kg' : 'lb' }, +l.start > 0 ? { start: +l.start } : {}));
    if (!lifts.length) return null;
    return Object.assign({}, b, { lifts, shift: Math.round(+b.shift || 0), id: typeof b.id === 'string' ? b.id : 'blk-' + b.start });
  }
  /** where the block is on a date → { week, weeks, deload, done, before, tpl, nextDeload } (week clamps to 1..weeks) */
  function blockWeek(b, today) {
    const t = BLOCK_TEMPLATES[b.tpl], [y, m, d] = b.start.split('-').map(Number);
    const days = daysBetween(new Date(y, m - 1, d, 12), today);
    const raw = Math.floor(days / 7) + 1 + (b.shift || 0);
    const week = Math.max(1, Math.min(t.weeks, raw));
    return { week, weeks: t.weeks, deload: t.deload.includes(week), done: raw > t.weeks, before: days < 0, tpl: t, nextDeload: t.deload.find(x => x >= week) || null };
  }
  /**
   * The sets for one block lift on a date → { sets:[{ w, r, amrap, pct }], label, note, deload } or null.
   * hist (Beginner Linear only): that lift's earlier sets [{ day, w (block unit), r, kind }] so the weight climbs per session.
   */
  function blockPrescription(b, liftId, today, hist) {
    const lift = (b.lifts || []).find(l => l.id === liftId); if (!lift) return null;
    const bw = blockWeek(b, today), t = bw.tpl, u = lift.u, lower = isLowerLift(liftId);
    if (t.key === 'linear') {
      const inc = lower ? blkStep(u) * 2 : blkStep(u), nSets = /deadlift/.test(liftId) ? 1 : 3;
      let cur = roundLoad(lift.orm * 0.8 * 0.85, u, 'down'), fails = 0; // start ≈ a comfortable 5-rep weight (≈ 68% of 1RM)
      if (lift.start > 0) cur = lift.start;
      const todayK = dayKey(today), byDay = new Map();
      for (const s of hist || []) if (s.day >= b.start && s.day < todayK && normKind(s.kind) !== 'warmup') (byDay.get(s.day) || byDay.set(s.day, []).get(s.day)).push(s);
      for (const day of [...byDay.keys()].sort()) {
        const ss = byDay.get(day), hit = ss.filter(s => +s.w >= cur - 0.01 && +s.r >= 5).length >= nSets;
        if (hit) { cur += inc; fails = 0; } else if (++fails >= 2) { cur = roundLoad(cur * 0.9, u, 'down'); fails = 0; }
      }
      if (bw.deload) return { sets: rep(2, { w: roundLoad(cur * 0.8, u), r: 5, amrap: false, pct: null }), label: `Deload · 2 × 5 @ ${roundLoad(cur * 0.8, u)} ${u}`, note: 'Easy week: lighter and fewer sets. Recover, then start the next block.', deload: true, week: bw.week };
      return { sets: rep(nSets, { w: cur, r: 5, amrap: false, pct: null }), label: `${nSets} × 5 @ ${cur} ${u}`, note: fails ? 'Missed last time: same weight again.' : `Hit all ${nSets * 5} reps → +${inc} ${u} next session.`, deload: false, week: bw.week };
    }
    let base = lift.orm;
    if (t.key === 'w531') base = lift.orm * t.tm + Math.floor((bw.week - 1) / 4) * (lower ? blkStep(u) * 2 : blkStep(u));
    const sets = t.week(bw.week).map(x => ({ w: roundLoad(base * x.pct, u), r: x.reps, amrap: x.amrap, pct: Math.round(x.pct * 1000) / 10 }));
    const pcts = [...new Set(sets.map(s => s.pct))], reps = sets.map(s => s.r + (s.amrap ? '+' : ''));
    const label = bw.deload ? `Deload · ${pcts.join('/')}%` : pcts.length === 1 ? `${sets.length} × ${sets[0].r}${sets[0].amrap ? '+' : ''} @ ${pcts[0]}%` : `${pcts.join('/')}% · ${reps.join('/')}`;
    const note = bw.deload ? 'Deload week: light on purpose. Leave the gym fresh.' : sets.some(s => s.amrap) ? 'Last set (+): as many good reps as you can. Stop 1 rep before your form breaks.'
      : t.key === 'hyper' ? `Aim to finish each set with ${[3, 2, 2, 1, 1][bw.week - 1]} rep${[3, 2, 2, 1, 1][bw.week - 1] === 1 ? '' : 's'} left in the tank.` : 'Fast, clean reps. Rest 2–4 minutes between sets.';
    return { sets, label, note, deload: bw.deload, week: bw.week, tm: t.key === 'w531' ? roundLoad(base, u) : null };
  }
  /** a finished block → suggested 1RMs for the next one: the best estimate since the block started, never lower than before for 5/3/1 */
  function nextBlockLifts(b, setsById) {
    return b.lifts.map(l => {
      const since = Date.parse(b.start + 'T00:00:00'), est = liftE1rm(setsById[l.id] || [], l.u, since).orm;
      const bump = b.tpl === 'w531' ? l.orm + (isLowerLift(l.id) ? 10 : 5) * (l.u === 'kg' ? 0.5 : 1) : l.orm;
      return Object.assign({}, l, { orm: roundLoad(Math.max(est || 0, bump), l.u) });
    });
  }

  // ---------- v2.2.0 FEATURE 6: starting-weight helper (first-ever sets) — a cautious ESTIMATE, never a rule ----------
  // Rough working-set loads (8 reps, ~3 left in the tank) as a share of body weight for someone who has never done the lift;
  // "a few months" ×1.5, "a year or more" ×2. Dumbbell numbers are per hand. Barbell lifts never go under the empty bar.
  const START_PAT = [
    ['legpress', /leg-press|hack-squat|smith.*squat|leg-press-calf/, { machine: 0.9 }],
    ['squat', /squat|lunge|split|step-up|pistol/, { barbell: 0.5, dumbbell: 0.12, kettlebell: 0.15, machine: 0.6, cable: 0.3 }],
    ['hinge', /deadlift|good-morning|hip-thrust|glute-bridge|rack-pull|pull-through|swing|clean|snatch/, { barbell: 0.6, dumbbell: 0.15, kettlebell: 0.2, machine: 0.5, cable: 0.3 }],
    ['vpress', /overhead|shoulder-press|military|arnold|push-press|jerk|bradford/, { barbell: 0.25, dumbbell: 0.08, kettlebell: 0.1, machine: 0.25, cable: 0.12 }],
    ['hpress', /bench|chest-press|floor-press|incline.*press|decline.*press|close-grip|jm-press/, { barbell: 0.4, dumbbell: 0.15, machine: 0.35, cable: 0.15 }],
    ['pull', /row|pulldown|pull-down|pullover|shrug/, { barbell: 0.35, dumbbell: 0.15, kettlebell: 0.15, machine: 0.35, cable: 0.35 }],
    ['curl', /curl/, { barbell: 0.15, 'ez-bar': 0.15, dumbbell: 0.06, cable: 0.12, machine: 0.12 }],
    ['ext', /extension|pushdown|kickback|skull|tate|triceps|tricep/, { barbell: 0.12, 'ez-bar': 0.12, dumbbell: 0.05, cable: 0.15, machine: 0.15 }],
    ['raise', /raise|fly|flye|crossover|pec-deck|face-pull|rear-delt/, { dumbbell: 0.04, cable: 0.06, machine: 0.15, barbell: 0.1 }],
    ['calf', /calf/, { machine: 0.6, barbell: 0.5, dumbbell: 0.15 }],
  ];
  const START_EXP = { new: 1, some: 1.5, year: 2 };
  /** → { w, r, orm, unit, perHand, bodyweight:true|false, pattern, note } or null. o: { id, bw, u, exp: 'new'|'some'|'year', bar } */
  function startingWeight(o) {
    const e = (Plan.EXERCISES || {})[o.id] || o.ex; if (!e) return null;
    const u = o.u === 'kg' ? 'kg' : 'lb', bw = +o.bw > 0 ? +o.bw : (u === 'kg' ? 70 : 155), m = START_EXP[o.exp] || 1;
    const eq = e.equipment || 'other', key = String(e.id || '') + ' ' + String(e.name || '').toLowerCase().replace(/\s+/g, '-');
    if (eq === 'bodyweight' || eq === 'band') return { w: 0, r: 8, orm: 0, unit: u, perHand: false, bodyweight: true, pattern: 'body', note: 'Body-weight move: start with reps only. Make it easier (knees, incline, band) or harder (slower, pause) to land at 8–12 good reps.' };
    const hit = START_PAT.find(([, re]) => re.test(key));
    let ratio = hit ? hit[2][eq] : null;
    if (ratio == null) ratio = eq === 'dumbbell' ? 0.06 : eq === 'barbell' || eq === 'ez-bar' ? 0.25 : eq === 'kettlebell' ? 0.12 : 0.2;
    let w = roundLoad(bw * ratio * m, u, 'down');
    const bar = eq === 'barbell' ? (+o.bar > 0 ? +o.bar : (u === 'kg' ? 20 : 45)) : 0;
    if (bar && w < bar) w = bar;
    if (eq === 'dumbbell' || eq === 'kettlebell') w = Math.max(u === 'kg' ? 2 : 5, Math.round(w / (u === 'kg' ? 2 : 5)) * (u === 'kg' ? 2 : 5));
    if (!w) w = blkStep(u);
    return { w, r: 8, orm: roundLoad(e1rm(w, 8), u), unit: u, perHand: (eq === 'dumbbell' || eq === 'kettlebell') && !/goblet|swing|thruster|front-squat/.test(key), bodyweight: false, pattern: hit ? hit[0] : 'other',
      note: `An estimate from your body weight${m > 1 ? ' and experience' : ''}. Do one set of 8. 4+ reps left in the tank → go up; couldn’t finish 8 with good form → go down.` };
  }

  // ---------------- v2.2.0 F8: tiny QR code maker (byte mode, error level M, versions 1–6, up to 106 bytes) ----------------
  // Used to open FitSet on another phone (the app's own web address). Pure code, no library, no network.
  const QR_M = { 1: [16, 10, 1], 2: [28, 16, 1], 3: [44, 26, 1], 4: [64, 18, 2], 5: [86, 24, 2], 6: [108, 16, 4] }; // data bytes, EC bytes per block, blocks
  const QR_ALIGN = { 2: 18, 3: 22, 4: 26, 5: 30, 6: 34 };
  function qrGf() {
    const exp = new Array(512), log = new Array(256); let x = 1;
    for (let i = 0; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
    for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
    return { exp, log, mul: (a, b) => (a && b ? exp[log[a] + log[b]] : 0) };
  }
  function qrEc(data, n) {
    const G = qrGf(); let gen = [1];
    for (let i = 0; i < n; i++) { const g = new Array(gen.length + 1).fill(0); gen.forEach((c, j) => { g[j] ^= c; g[j + 1] ^= G.mul(c, G.exp[i]); }); gen = g; }
    const res = new Array(n).fill(0);
    for (const d of data) { const f = d ^ res[0]; res.shift(); res.push(0); if (f) for (let j = 0; j < n; j++) res[j] ^= G.mul(gen[j + 1], f); }
    return res;
  }
  function qrMatrix(text) {
    const bytes = []; for (const ch of unescape(encodeURIComponent(String(text)))) bytes.push(ch.charCodeAt(0));
    let ver = 0; for (let v = 1; v <= 6; v++) if (bytes.length + 2 <= QR_M[v][0]) { ver = v; break; } // 4-bit mode + 8-bit length + data
    if (!ver) return null;
    const [dataN, ecN, blocks] = QR_M[ver], size = 17 + 4 * ver;
    // bit stream
    const bits = []; const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >> i) & 1); };
    put(4, 4); put(bytes.length, 8); bytes.forEach(b => put(b, 8));
    for (let i = 0; i < 4 && bits.length < dataN * 8; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let k = 0; data.length < dataN; k++) data.push(k % 2 ? 0x11 : 0xec);
    const per = dataN / blocks, dBlocks = [], eBlocks = [];
    for (let b = 0; b < blocks; b++) { const d = data.slice(b * per, (b + 1) * per); dBlocks.push(d); eBlocks.push(qrEc(d, ecN)); }
    const final = [];
    for (let i = 0; i < per; i++) dBlocks.forEach(d => final.push(d[i]));
    for (let i = 0; i < ecN; i++) eBlocks.forEach(e => final.push(e[i]));
    // function patterns
    const M = Array.from({ length: size }, () => new Array(size).fill(null)), F = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (r, c, v) => { if (r >= 0 && c >= 0 && r < size && c < size) { M[r][c] = !!v; F[r][c] = true; } };
    const finder = (r0, c0) => { for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) { const on = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)); set(r0 + r, c0 + c, on); } };
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
    for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    if (QR_ALIGN[ver]) { const a = QR_ALIGN[ver]; for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(a + r, a + c, Math.max(Math.abs(r), Math.abs(c)) !== 1); }
    set(size - 8, 8, true); // dark module
    for (let i = 0; i < 9; i++) { if (!F[8][i]) { F[8][i] = true; M[8][i] = false; } if (!F[i][8]) { F[i][8] = true; M[i][8] = false; } }
    for (let i = 0; i < 8; i++) { F[8][size - 1 - i] = true; M[8][size - 1 - i] = false; F[size - 1 - i][8] = true; if (M[size - 1 - i][8] === null) M[size - 1 - i][8] = false; }
    // data placement (zig-zag)
    const dbits = []; final.forEach(b => { for (let i = 7; i >= 0; i--) dbits.push((b >> i) & 1); });
    let k = 0, up = true;
    for (let c = size - 1; c > 0; c -= 2) {
      if (c === 6) c = 5;
      for (let n = 0; n < size; n++) { const r = up ? size - 1 - n : n;
        for (const cc of [c, c - 1]) if (!F[r][cc]) { M[r][cc] = k < dbits.length ? !!dbits[k] : false; k++; } }
      up = !up;
    }
    const MASKS = [(r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];
    const format = mask => { const d = (0 << 3) | mask; let v = d << 10; for (let i = 14; i >= 10; i--) if (v & (1 << i)) v ^= 0x537 << (i - 10); return ((d << 10) | v) ^ 0x5412; }; // level M = 00
    const build = mask => {
      const X = M.map((row, r) => row.map((v, c) => (F[r][c] ? v : v !== MASKS[mask](r, c))));
      const f = format(mask), bit = i => ((f >> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) X[i][8] = bit(i);
      X[7][8] = bit(6); X[8][8] = bit(7); X[8][7] = bit(8);
      for (let i = 9; i < 15; i++) X[8][14 - i] = bit(i);
      for (let i = 0; i < 8; i++) X[8][size - 1 - i] = bit(i);
      for (let i = 8; i < 15; i++) X[size - 15 + i][8] = bit(i);
      X[size - 8][8] = true;
      return X;
    };
    const penalty = X => { let p = 0;
      for (let pass = 0; pass < 2; pass++) for (let a = 0; a < size; a++) { let run = 1; for (let b = 1; b < size; b++) { const v = pass ? X[b][a] : X[a][b], u = pass ? X[b - 1][a] : X[a][b - 1]; if (v === u) { run++; if (b === size - 1 && run >= 5) p += run - 2; } else { if (run >= 5) p += run - 2; run = 1; } } }
      for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++) { const v = X[r][c]; if (v === X[r + 1][c] && v === X[r][c + 1] && v === X[r + 1][c + 1]) p += 3; }
      const pat = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], tap = pat.slice().reverse();
      for (let a = 0; a < size; a++) for (let b = 0; b <= size - 11; b++) for (const pt of [pat, tap]) { let h = true, v = true; for (let i = 0; i < 11; i++) { if (+X[a][b + i] !== pt[i]) h = false; if (+X[b + i][a] !== pt[i]) v = false; } if (h) p += 40; if (v) p += 40; }
      let dark = 0; X.forEach(row => row.forEach(v => { if (v) dark++; })); p += Math.floor(Math.abs(dark * 100 / (size * size) - 50) / 5) * 10;
      return p; };
    let best = null, bestP = Infinity, bestMask = 0;
    for (let m = 0; m < 8; m++) { const X = build(m), p = penalty(X); if (p < bestP) { bestP = p; best = X; bestMask = m; } }
    return { size, version: ver, mask: bestMask, modules: best };
  }

  // v3.4.2: level-aware, loadable increment used by smartProgression / overloadSuggestion / nudges.
  // Default (no level, or intermediate) matches the old smallestJump so existing tips stay the same.
  const normLevel = s => { s = String(s || '').toLowerCase(); return s === 'beginner' || s === 'advanced' ? s : 'intermediate'; };
  function stepIsSteady(tops) {
    if (!Array.isArray(tops) || tops.length < 3) return false;
    const recent = tops.slice(-4).map(Number);
    let up = 0;
    for (let i = 1; i < recent.length; i++) { if (recent[i] + 1e-9 < recent[i - 1]) return false; if (recent[i] > recent[i - 1] + 1e-9) up++; }
    return up >= 1;
  }
  /**
   * One loadable jump for the next session after hitting target reps.
   * o = { unit, level, equipment, liftId, sessions, tops, quantum, lower }
   * → { step, label, level, unit, quantum, few }
   */
  function progressStep(o) {
    o = o || {};
    const unit = o.unit === 'kg' ? 'kg' : 'lb';
    const level = normLevel(o.level);
    const eq = String(o.equipment || o.equip || '').toLowerCase();
    const liftId = String(o.liftId || o.id || '');
    const lower = o.lower === true || isLowerLift(liftId);
    const db = eq === 'dumbbell' || eq === 'kettlebell';
    const known = o.sessions != null || (Array.isArray(o.tops) && o.tops.length > 0);
    const sessions = Math.max(0, +o.sessions || (Array.isArray(o.tops) ? o.tops.length : 0));
    const few = known && sessions > 0 && sessions < 3;
    const quantum = +o.quantum > 0 ? +o.quantum : (db ? (unit === 'kg' ? 1 : 2.5) : smallestJump(unit));
    let n = 1;
    if (db) n = (level === 'beginner' || few) ? 1 : 2;
    else if (level === 'advanced' && !few) n = lower ? 4 : 2;
    else n = 1;
    const step = r2(Math.max(quantum, quantum * n));
    const via = (few && level !== 'beginner') ? 'history' : 'level';
    const amt = `+${fmtW(step)} ${unit}`;
    const label = via === 'history' ? `Early sessions, small step: ${amt}` : `${level === 'beginner' ? 'Beginner' : level === 'advanced' ? 'Advanced' : 'Intermediate'} step: ${amt}`;
    return { step, label, level, unit, quantum, few };
  }
  function overloadSuggestion(lastSets, target, unit, opts) {
    const base = Plan.overloadSuggestion(lastSets, target, unit);
    if (!base || base.kind !== 'weight') return base;
    const ps = progressStep(Object.assign({ unit }, opts || {}));
    const lastW = +lastSets[lastSets.length - 1].weight || 0;
    const next = r2(lastW + ps.step);
    let message = String(base.message || '').replace(String(base.weight), String(next));
    if (ps.label && message.indexOf(ps.label) < 0) message = message.replace(/\.\s*$/, '') + '. ' + ps.label + '.';
    return Object.assign({}, base, { weight: next, step: ps.step, label: ps.label, message });
  }

  return Object.assign({ qrMatrix, startingWeight, START_EXP, BLOCK_TEMPLATES, isLowerLift, roundLoad, liftE1rm, normBlock, blockWeek, blockPrescription, nextBlockLifts, parseCSV, parseWhen, parseDur, detectCsvFormat, parseWorkoutCSV, cleanImportName, matchImportName, importCandidates, buildCsvImport, IMPORT_FORMATS, IMPORT_ALIASES, SNAP_DAYS, retainSnapshots, backupHealth, BACKUP_REMIND, normBackupRemind, warmupRamp, normWeeklyTarget,
    // v2.0.0
    PROG_STYLES, normProgStyle, normRepRange, smartProgression, RANGES, rangeStart, periodStats, weeklyCounts, weeklyVolume, prEvents, liftRecords, similarSession, trendSince, bodyTrend,
    // v1.1.0
    SPEC_PLATES, ALL_PLATES, BAR_CHOICES, normPlates, normBar, loadStep, warmupQueue, targetNudge, restFor, qlSupersetStep, ssTag, normRoutine,
    MEAS_KEYS, CHECK_KEYS, normMeasurement, normCheckins, convLen, measureTrend, musclesWorked, recapText,
    normName, similarity, findMatch, parsePhrase, wordsToDigits, e1rm, linreg,
    dayKey, weekStart, getWorkoutsThisWeek, daysBetween, weeklyStreak, toCSV, convert,
    // v0.4.0
    parseVoiceSet, formatSetPill, normKind, kindLetter, kindName, isWorkingSet, workingSets, bestE1rm, workingSetCounts, volumeOf,
    isQuotaError, safeWrite, backupStatus, snoozeUntil, BACKUP_EVERY_WORKOUTS, BACKUP_EVERY_DAYS, BACKUP_SNOOZE_DAYS,
    restRemaining, elapsedMs, platePlan,
    // v1.0.0
    supersetGroups, toggleLink, supersetNext, progressNudge, smallestJump, DEFAULT_REP_RANGE, normRpe, normRir, normEffortMode,
    liftSeries, CSV_HEADER, csvRows, HEAT_STEPS, heatLevel, parseLaunch, repeatPlan,
    SCHEMA, pickStored, hashStr, MAX_SNAPSHOTS, rollSnapshots, needsDailySnapshot, validateBackup, mergeData,
    // v1.0.1
    EX_ALIASES,
    setCounts, setsLabel, isCompletedSession, convertKeep, searchExercises, baselineSets, persistedState,
    // v1.0.2
    snapshotsForBackup, cleanBackupSnapshots, mergeSnapshots, setClockZone, clockZone, zoneOk, localParts, zoneOffset, fmtOffset, clockCheck, CHANGED_2026,
  }, Plan, { overloadSuggestion, progressStep, normLevel });
});
