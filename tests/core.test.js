const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/core.js');

const cases = [
  ['bench 185 for 8', { exercise: 'bench', weight: 185, reps: 8, sets: 1 }],
  ['squat 225 5 reps 3 sets', { exercise: 'squat', weight: 225, reps: 5, sets: 3 }],
  ['squat 225, 5 reps, 3 sets', { exercise: 'squat', weight: 225, reps: 5, sets: 3 }],
  ['Bench press 185 pounds 8 reps', { exercise: 'bench press', weight: 185, reps: 8, sets: 1, unit: 'lb' }],
  ['deadlift 315 x 5', { exercise: 'deadlift', weight: 315, reps: 5, sets: 1 }],
  ['deadlift 315x5x3', { exercise: 'deadlift', weight: 315, reps: 5, sets: 3 }],
  ['3 sets of 8 at 135 overhead press', { exercise: 'overhead press', weight: 135, reps: 8, sets: 3 }],
  ['incline dumbbell press 60 for 10 for 3 sets', { exercise: 'incline dumbbell press', weight: 60, reps: 10, sets: 3 }],
  ['bench one eighty five for eight', { exercise: 'bench', weight: 185, reps: 8, sets: 1 }],
  ['bench one hundred eighty five for eight', { exercise: 'bench', weight: 185, reps: 8, sets: 1 }],
  ['squat 100 kg 5 reps', { exercise: 'squat', weight: 100, reps: 5, sets: 1, unit: 'kg' }],
  ['row 62.5 kilos for 12', { exercise: 'row', weight: 62.5, reps: 12, sets: 1, unit: 'kg' }],
  ['185 for 8', { exercise: null, weight: 185, reps: 8, sets: 1 }],
  ['bench 185 8', { exercise: 'bench', weight: 185, reps: 8, sets: 1 }],
  ['bench 185 8 3', { exercise: 'bench', weight: 185, reps: 8, sets: 3 }],
  ['3x5 at 225 squat', { exercise: 'squat', weight: 225, reps: 5, sets: 3 }],
  ['leg press 400 for twelve reps', { exercise: 'leg press', weight: 400, reps: 12, sets: 1 }],
  ['pull ups 12 reps', { exercise: 'pull ups', weight: null, reps: 12, sets: 1 }],
  ['lat pulldown 140 for 10 three sets', { exercise: 'lat pulldown', weight: 140, reps: 10, sets: 3 }],
  ['curls 30 pounds 12 reps 2 sets', { exercise: 'curls', weight: 30, reps: 12, sets: 2 }],
];

for (const [input, exp] of cases) {
  test('parse: ' + input, () => {
    const r = C.parsePhrase(input);
    assert.ok(r, 'parsed');
    for (const k of Object.keys(exp)) assert.equal(r[k], exp[k], `${k} for "${input}" -> ${JSON.stringify(r)}`);
  });
}

test('parse: empty / junk', () => {
  assert.equal(C.parsePhrase(''), null);
  assert.equal(C.parsePhrase('   '), null);
});

test('fuzzy match avoids duplicates', () => {
  const names = ['Bench Press', 'Squat', 'Deadlift', 'Overhead Press', 'Romanian Deadlift', 'Dumbbell Curl'];
  assert.equal(C.findMatch('bench', names).name, 'Bench Press');
  assert.equal(C.findMatch('bench press', names).name, 'Bench Press');
  assert.equal(C.findMatch('Bench-press', names).name, 'Bench Press');
  assert.equal(C.findMatch('squats', names).name, 'Squat');
  assert.equal(C.findMatch('dead lift', names).name, 'Deadlift');
  assert.equal(C.findMatch('deadlfit', names).name, 'Deadlift');
  assert.equal(C.findMatch('OHP', names).name, 'Overhead Press');
  assert.equal(C.findMatch('RDL', names).name, 'Romanian Deadlift');
  assert.equal(C.findMatch('db curl', names).name, 'Dumbbell Curl');
  assert.equal(C.findMatch('leg press', names), null);
  assert.equal(C.findMatch('lat pulldown', names), null);
});

test('epley', () => {
  assert.equal(C.e1rm(100, 0), 0);
  assert.ok(Math.abs(C.e1rm(185, 8) - 234.333) < 0.01);
});

test('linreg', () => {
  const r = C.linreg([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }]);
  assert.ok(Math.abs(r.m - 2) < 1e-9 && Math.abs(r.b - 1) < 1e-9);
  assert.equal(C.linreg([{ x: 1, y: 1 }]), null);
});

test('weekly streak', () => {
  const now = new Date(2026, 10, 13, 12); // Fri Nov 13 2026
  const d = (m, day) => new Date(2026, m, day, 18);
  const dates = [d(10, 9), d(10, 11), d(10, 12), /* this week: 3 */ d(10, 2), d(10, 4), d(10, 6), /* last week 3 */ d(9, 27), /* 2 weeks ago only 1 */];
  assert.deepEqual(C.weeklyStreak(dates, 3, now), { streak: 2, thisWeek: 3, target: 3 });
  assert.deepEqual(C.weeklyStreak(dates.slice(1), 3, now), { streak: 1, thisWeek: 2, target: 3 }); // this week in progress still keeps last week's streak
  assert.deepEqual(C.weeklyStreak([], 3, now), { streak: 0, thisWeek: 0, target: 3 });
});

test('csv escaping', () => {
  assert.equal(C.toCSV([['a', 'b,c', 'say "hi"'], [1, null, 2]]), 'a,"b,c","say ""hi"""\n1,,2\n');
});

test('unit convert', () => {
  assert.equal(C.convert(100, 'kg', 'lb'), 220.5);
  assert.equal(C.convert(225, 'lb', 'kg'), 102);
  assert.equal(C.convert(50, 'lb', 'lb'), 50);
});

test('days between', () => {
  assert.equal(C.daysBetween(new Date(2026, 10, 11, 23), new Date(2026, 10, 13, 1)), 2);
});

test('default plan is 5 days', () => {
  assert.equal(C.defaultPlanDays(), 5);
  assert.deepEqual(C.validPlanDays(), [3, 4, 5, 6, 7]);
  assert.equal(C.normalizePlanDays(99), 5);
  assert.equal(C.normalizePlanDays('7'), 7);
});

test('5-day Monday is Chest + Biceps with 3 chest and 2 biceps', () => {
  const d = C.planForWeekday(1, 5);
  assert.equal(d.dayName, 'Monday');
  assert.equal(d.title, 'Chest + Biceps');
  assert.equal(d.rest, false);
  assert.equal(d.exercises.length, 5);
  const chest = d.exercises.filter(e => e.muscle === 'chest');
  const bis = d.exercises.filter(e => e.muscle === 'biceps');
  assert.equal(chest.length, 3);
  assert.equal(bis.length, 2);
  for (const e of d.exercises) {
    assert.ok(e.name);
    assert.ok(e.sets >= 1);
    assert.ok(e.reps);
    assert.ok(e.image0 && e.image1);
    assert.ok(e.image);
    assert.ok(e.cues.length >= 3);
    assert.ok(e.mistakes.length >= 1);
    assert.ok(e.muscles.length >= 1);
    assert.ok(Array.isArray(e.videos));
  }
  assert.equal(d.exercises[0].name, 'Barbell Bench Press');
  assert.equal(d.exercises[1].name, 'Incline Dumbbell Press');
  assert.equal(d.exercises[2].name, 'Dumbbell Fly');
  assert.equal(d.exercises[3].name, 'Barbell Curl');
  assert.equal(d.exercises[4].name, 'Hammer Curl');
});

test('5-day Sat and Sun are rest; midweek days have 5 exercises', () => {
  assert.equal(C.planForWeekday(6, 5).rest, true);
  assert.equal(C.planForWeekday(0, 5).rest, true);
  for (const dow of [2, 3, 4, 5]) {
    const d = C.planForWeekday(dow, 5);
    assert.equal(d.rest, false);
    assert.equal(d.exercises.length, 5);
  }
});

test('7-day covers Saturday full body and Sunday recovery', () => {
  const sat = C.planForWeekday(6, 7);
  const sun = C.planForWeekday(0, 7);
  assert.equal(sat.rest, false);
  assert.equal(sat.title, 'Full Body');
  assert.equal(sat.exercises.length, 5);
  assert.equal(sun.rest, false);
  assert.equal(sun.title, 'Active Recovery');
  assert.equal(sun.exercises.length, 5);
  assert.equal(C.planForWeekday(1, 7).title, 'Chest + Biceps');
});

test('3/4/6-day work vs rest mapping', () => {
  // 3-day: Mon/Wed/Fri work
  for (const [dow, rest] of [[1, false], [2, true], [3, false], [4, true], [5, false], [6, true], [0, true]]) {
    const d = C.planForWeekday(dow, 3);
    assert.equal(d.rest, rest, '3-day dow ' + dow);
    if (!rest) assert.equal(d.exercises.length, 5);
  }
  // 4-day: Mon Tue Thu Fri work, Wed Sat Sun rest
  for (const [dow, rest] of [[1, false], [2, false], [3, true], [4, false], [5, false], [6, true], [0, true]]) {
    assert.equal(C.planForWeekday(dow, 4).rest, rest, '4-day dow ' + dow);
  }
  // 6-day: only Sunday rest
  for (const dow of [1, 2, 3, 4, 5, 6]) assert.equal(C.planForWeekday(dow, 6).rest, false);
  assert.equal(C.planForWeekday(0, 6).rest, true);
});

test('plan override swaps an exercise', () => {
  const custom = { '5': { '1': C.rawSlotsFromDay(C.templateDay(5, 1)) } };
  const next = C.replaceExercise(custom['5']['1'], 2, 'cable-crossover');
  custom['5']['1'] = next;
  const d = C.planForWeekday(1, 5, custom);
  assert.equal(d.exercises[2].id, 'cable-crossover');
  assert.equal(d.exercises[2].name, 'Cable Crossover');
  assert.equal(d.exercises[2].sets, 3);
});

test('plate calculator', () => {
  const r = C.platesFor(225, 'lb');
  assert.equal(r.bar, 45);
  assert.deepEqual(r.sides, [{ weight: 45, count: 2 }]);
  assert.equal(r.leftover, 0);
  const k = C.platesFor(100, 'kg');
  assert.equal(k.bar, 20);
  assert.ok(k.sides[0].weight === 25 && k.sides[0].count === 1);
  assert.ok(C.platesFor(40, 'lb').error);
});

test('warm-up set calculator', () => {
  const w = C.warmupSets(185, 'lb');
  assert.equal(w[0].weight, 45);
  assert.ok(w.every(s => s.weight < 185 && s.reps >= 1));
  assert.ok(w.length >= 3);
});

test('overload suggestion when all sets hit the top of the range', () => {
  const hit = C.overloadSuggestion([{ weight: 185, reps: 10 }, { weight: 185, reps: 10 }, { weight: 185, reps: 10 }], '8-10', 'lb');
  assert.equal(hit.kind, 'weight');
  assert.equal(hit.weight, 190);
  const mid = C.overloadSuggestion([{ weight: 185, reps: 8 }, { weight: 185, reps: 8 }, { weight: 185, reps: 9 }], '8-10', 'lb');
  assert.equal(mid.kind, 'reps');
  assert.equal(C.overloadSuggestion([], '8-10', 'lb'), null);
});

test('every library exercise has form cues, mistakes, muscles, and images', () => {
  const all = C.libraryList().filter(e => !e.ext && !e.own); // v3.3.0: + Posture & Stretch (core_v330) · v2.2.0: the hand-written 98 (the free-exercise-db additions are checked in core_v220)
  assert.ok(all.length >= 40);
  for (const e of all) {
    assert.ok(e.cues && e.cues.length >= 3, e.id);
    assert.ok(e.mistakes && e.mistakes.length >= 1, e.id);
    assert.ok(e.muscles && e.muscles.length >= 1, e.id);
    assert.ok(e.image, e.id);
    assert.equal((e.videos || []).length >= 0, true);
  }
});

// ---- v0.3: large viewer images + time estimate ----
const fs = require('node:fs');
const path = require('node:path');
test('every library exercise has thumbnail AND large (~800px) viewer images on disk', () => {
  const root = path.join(__dirname, '..', 'app');
  for (const e of C.libraryList().filter(x => !x.ext && !x.own)) { // v3.3.0: Posture & Stretch has its own check (core_v330) · v2.2.0: additions have one 360 px size (core_v220)
    const h = C.hydrateItem({ id: e.id, sets: 3, reps: '8-10' });
    for (const f of [h.image0, h.image1, h.imageLg0, h.imageLg1]) assert.ok(fs.existsSync(path.join(root, f)), e.id + ' missing ' + f);
    assert.equal(C.imagePathLg(e.id, 0), h.imageLg0);
    assert.ok(h.imageLg0.startsWith('images/exercises-lg/'));
    // JPEG width from the SOF marker
    const buf = fs.readFileSync(path.join(root, h.imageLg0));
    let i = 2, width = 0;
    while (i < buf.length) { const m = buf[i + 1], len = buf.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) { width = buf.readUInt16BE(i + 7); break; } i += 2 + len; }
    assert.ok(width >= 700 && width <= 800, e.id + ' large width ' + width);
  }
});
test('estimated workout minutes', () => {
  const mon = C.planForWeekday(1, 5, {});
  const m = C.estimateMinutes(mon, 90);
  assert.ok(m >= 30 && m <= 60, 'monday ~' + m);
  assert.equal(m % 5, 0);
  assert.ok(C.estimateMinutes(mon, 60) < C.estimateMinutes(mon, 150));
  assert.equal(C.estimateMinutes(C.planForWeekday(0, 5, {}), 90), 0); // Sunday rest
});

// ================= v0.4.0 =================
// UPGRADE 3: voice parser + confirmation pill
test('voice: "bench press 185 for 8" fuzzy-matches the known exercise', () => {
  const r = C.parseVoiceSet('bench press 185 for 8', [['Squat', 'Deadlift'], ['Barbell Bench Press', 'Barbell Squat', 'Leg Press']]);
  assert.equal(r.match, 'Barbell Bench Press'); assert.equal(r.matchFrom, 1);
  assert.equal(r.weight, 185); assert.equal(r.reps, 8); assert.equal(r.sets, 1);
});
test('voice: your own exercise list wins over the library', () => {
  const r = C.parseVoiceSet('bench 185 for 8', [['Bench Press'], ['Barbell Bench Press']]);
  assert.equal(r.match, 'Bench Press'); assert.equal(r.matchFrom, 0);
});
test('voice: "80 kilos 10 reps" (no exercise) -> weight in kg + reps', () => {
  const r = C.parseVoiceSet('80 kilos 10 reps', [['Squat']]);
  assert.equal(r.exercise, null); assert.equal(r.match, null);
  assert.equal(r.weight, 80); assert.equal(r.unit, 'kg'); assert.equal(r.reps, 10);
});
test('voice: unknown exercise stays unmatched', () => {
  const r = C.parseVoiceSet('zercher carry 100 for 20', [['Bench Press', 'Squat']]);
  assert.equal(r.match, null); assert.equal(r.exercise, 'zercher carry');
});
test('voice: set type words', () => {
  assert.equal(C.parsePhrase('bench 135 for 10 warm up').kind, 'warmup');
  assert.equal(C.parsePhrase('warmup squat 95 for 8').kind, 'warmup');
  assert.equal(C.parsePhrase('curls 30 for 12 to failure').kind, 'failure');
  const p = C.parsePhrase('curls 30 for 12 to failure');
  assert.equal(p.exercise, 'curls'); assert.equal(p.weight, 30); assert.equal(p.reps, 12);
  assert.equal(C.parsePhrase('bench 185 for 8').kind, null);
});
test('voice: pill text', () => {
  assert.equal(C.formatSetPill('Bench Press', 185, 'lb', 8, 1), 'Bench Press · 185 lb × 8');
  assert.equal(C.formatSetPill('Squat', 102.5, 'kg', 5, 3), 'Squat · 102.5 kg × 5 × 3 sets');
  assert.equal(C.formatSetPill('Pull Up', 0, 'lb', 12, 1), 'Pull Up · bodyweight × 12');
  assert.equal(C.formatSetPill('Bench', 95, 'lb', 10, 1, 'warmup'), 'Bench · 95 lb × 10 · Warm-up');
  assert.equal(C.formatSetPill('', 185, 'lb', 8, 1), '185 lb × 8');
});

// UPGRADE 4: plate calculator
test('plates: 45 lb bar, per side, with remainder', () => {
  assert.deepEqual(C.platePlan(135, 'lb').perSide, [45]);
  assert.deepEqual(C.platePlan(185, 'lb').perSide, [45, 25]);
  assert.deepEqual(C.platePlan(315, 'lb').perSide, [45, 45, 45]);
  const odd = C.platePlan(227.5, 'lb');
  assert.equal(odd.exact, false); assert.equal(odd.leftover, 1.25); assert.equal(odd.closest, 225);
  assert.equal(C.platePlan(45, 'lb').perSide.length, 0); assert.equal(C.platePlan(45, 'lb').exact, true);
  assert.ok(C.platePlan(30, 'lb').error);
  assert.deepEqual(C.platePlan(120, 'lb').perSide, [35, 2.5]);
  assert.deepEqual(C.platePlan(160, 'lb').perSide, [45, 10, 2.5]);
});
test('plates: 20 kg bar, per side, with remainder', () => {
  assert.deepEqual(C.platePlan(100, 'kg').perSide, [25, 15]);
  assert.deepEqual(C.platePlan(62.5, 'kg').perSide, [20, 1.25]);
  const odd = C.platePlan(61, 'kg');
  assert.equal(odd.exact, false); assert.equal(odd.leftover, 0.5); assert.equal(odd.closest, 60);
  assert.equal(C.platePlan(20, 'kg').bar, 20);
});

// UPGRADE 4: set types
test('set types: normalise W / F, old sets are normal', () => {
  assert.equal(C.normKind('W'), 'warmup'); assert.equal(C.normKind('warm-up'), 'warmup'); assert.equal(C.normKind('warmup'), 'warmup');
  assert.equal(C.normKind('F'), 'failure'); assert.equal(C.normKind('failure'), 'failure');
  assert.equal(C.normKind(undefined), null); assert.equal(C.normKind('normal'), null); assert.equal(C.normKind('junk'), null);
  assert.equal(C.kindName(undefined), 'normal'); assert.equal(C.kindName('warmup'), 'warmup'); assert.equal(C.kindLetter('failure'), 'F');
});
const SETS = [
  { id: 'a', exercise_id: 'bench', weight: 135, reps: 10, kind: 'warmup', logged_at: '2026-11-09T18:00:00Z' },
  { id: 'b', exercise_id: 'bench', weight: 300, reps: 5, kind: 'warmup', logged_at: '2026-11-09T18:01:00Z' }, // silly heavy "warm-up" must not count
  { id: 'c', exercise_id: 'bench', weight: 185, reps: 8, logged_at: '2026-11-09T18:05:00Z' },
  { id: 'd', exercise_id: 'bench', weight: 185, reps: 6, kind: 'failure', logged_at: '2026-11-09T18:10:00Z' },
  { id: 'e', exercise_id: 'curl', weight: 30, reps: 12, logged_at: '2026-11-02T18:10:00Z' },
];
test('set types: warm-ups excluded from 1RM / PR, failure counts', () => {
  assert.ok(Math.abs(C.bestE1rm(SETS.filter(s => s.exercise_id === 'bench')) - C.e1rm(185, 8)) < 1e-9);
  assert.equal(C.bestE1rm([SETS[0], SETS[1]]), 0);
  assert.ok(Math.abs(C.bestE1rm([SETS[3]]) - C.e1rm(185, 6)) < 1e-9);
  assert.equal(C.isWorkingSet(SETS[3]), true); assert.equal(C.isWorkingSet(SETS[0]), false); assert.equal(C.isWorkingSet({ weight: 1, reps: 1 }), true);
});
test('set types: weekly working-set counts and volume skip warm-ups', () => {
  assert.deepEqual(C.workingSetCounts(SETS, new Date('2026-11-09T00:00:00Z')), { bench: 2 });
  assert.deepEqual(C.workingSetCounts(SETS), { bench: 2, curl: 1 });
  assert.equal(C.volumeOf(SETS.filter(s => s.exercise_id === 'bench')), 185 * 8 + 185 * 6);
  const rows = C.weeklyMuscleVolume([{ muscles: ['chest'], muscle: 'chest', count: C.workingSetCounts(SETS).bench }]);
  assert.equal(rows.find(r => r.id === 'chest').sets, 2);
});
test('CSV keeps the old columns and adds set_type', () => {
  const csv = C.toCSV([['date', 'time', 'exercise', 'weight', 'unit', 'reps', 'est_1rm', 'session_date', 'set_type'], ['2026-11-09', '18:00', 'Bench', 135, 'lb', 10, 180, '2026-11-09', C.kindName('warmup')]]);
  assert.ok(csv.startsWith('date,time,exercise,weight,unit,reps,est_1rm,session_date,set_type\n'));
  assert.ok(csv.trim().endsWith(',warmup'));
});

// UPGRADE 1: storage safety + backup reminder
test('quota errors are recognised', () => {
  assert.equal(C.isQuotaError({ name: 'QuotaExceededError' }), true);
  assert.equal(C.isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }), true);
  assert.equal(C.isQuotaError({ name: 'Error', code: 22 }), true);
  assert.equal(C.isQuotaError({ name: 'SecurityError', code: 18 }), false);
  assert.equal(C.isQuotaError(null), false);
});
test('safeWrite never throws: ok, quota, blocked', () => {
  const mem = {}; const okStore = { setItem: (k, v) => { mem[k] = v; } };
  assert.deepEqual(C.safeWrite(okStore, 'k', 'v'), { ok: true }); assert.equal(mem.k, 'v');
  const full = { setItem: () => { const e = new Error('full'); e.name = 'QuotaExceededError'; e.code = 22; throw e; } };
  const r = C.safeWrite(full, 'k', 'v'); assert.equal(r.ok, false); assert.equal(r.quota, true);
  const blocked = { setItem: () => { const e = new Error('no'); e.name = 'SecurityError'; throw e; } };
  const r2 = C.safeWrite(blocked, 'k', 'v'); assert.equal(r2.ok, false); assert.equal(r2.quota, false);
  const r3 = C.safeWrite(null, 'k', 'v'); assert.equal(r3.ok, false);
});
test('backup reminder: every 20 workouts or 30 days since last export, snooze', () => {
  const now = Date.parse('2026-11-13T12:00:00Z'), day = 86400000, iso = t => new Date(t).toISOString();
  assert.equal(C.backupStatus({ workouts: 0, since: iso(now - 90 * day) }, now).due, false); // nothing to back up
  assert.equal(C.backupStatus({ workouts: 19, since: iso(now - day) }, now).due, false);
  const a = C.backupStatus({ workouts: 20, since: iso(now - day) }, now); assert.equal(a.due, true); assert.equal(a.reason, 'workouts');
  assert.equal(C.backupStatus({ workouts: 39, lastExportAt: iso(now - day), workoutsAtExport: 20 }, now).due, false);
  assert.equal(C.backupStatus({ workouts: 40, lastExportAt: iso(now - day), workoutsAtExport: 20 }, now).due, true);
  const b = C.backupStatus({ workouts: 5, lastExportAt: iso(now - 30 * day), workoutsAtExport: 4 }, now); assert.equal(b.due, true); assert.equal(b.reason, 'days');
  assert.equal(C.backupStatus({ workouts: 5, lastExportAt: iso(now - 29 * day), workoutsAtExport: 4 }, now).due, false);
  assert.equal(C.backupStatus({ workouts: 5, lastExportAt: iso(now - 60 * day), workoutsAtExport: 5 }, now).due, false); // nothing new since export
  assert.equal(C.backupStatus({ workouts: 3, since: iso(now - 31 * day) }, now).due, true); // never exported, 30 days in
  const snz = C.backupStatus({ workouts: 25, since: iso(now - day), snoozeUntil: C.snoozeUntil(now) }, now); assert.equal(snz.due, false); assert.equal(snz.snoozed, true);
  assert.equal(C.backupStatus({ workouts: 25, since: iso(now - day), snoozeUntil: C.snoozeUntil(now - 4 * day) }, now).due, true); // snooze over
});

// UPGRADE 2: timestamp timers
test('rest remaining comes from the end timestamp (no drift)', () => {
  const end = 1_000_000 + 90_000;
  assert.equal(C.restRemaining(end, 1_000_000), 90);
  assert.equal(C.restRemaining(end, 1_000_000 + 60_000), 30);   // a 60 s throttled gap still lands on 0:30
  assert.equal(C.restRemaining(end, 1_000_000 + 89_001), 1);
  assert.equal(C.restRemaining(end, end), 0);
  assert.equal(C.restRemaining(end, end + 5000), 0);
  assert.equal(C.elapsedMs('2026-11-13T12:00:00Z', Date.parse('2026-11-13T12:42:05Z')), (42 * 60 + 5) * 1000);
});

// ===================== v1.0.0 =====================
// PILLAR 1: supersets / circuits
test('v1 supersetGroups: consecutive equal keys form supersets (2) and circuits (3+)', () => {
  const g = C.supersetGroups(['a', 'a', null, 'b', 'b', 'b', 'c']);
  assert.equal(g[0].type, 'superset'); assert.equal(g[0].letter, 'A'); assert.equal(g[1].last, true);
  assert.equal(g[2], null);
  assert.equal(g[3].type, 'circuit'); assert.equal(g[3].size, 3); assert.equal(g[5].pos, 2);
  assert.equal(g[6], null); // a lone key is not a group
});
test('v1 toggleLink links / unlinks neighbours and re-letters chains', () => {
  let k = C.toggleLink([null, null, null, null], 0); assert.deepEqual(k, ['a', 'a', null, null]);
  k = C.toggleLink(k, 1); assert.deepEqual(k, ['a', 'a', 'a', null]);       // circuit
  k = C.toggleLink(k, 0); assert.deepEqual(k, [null, 'a', 'a', null]);      // unlink first
  assert.deepEqual(C.toggleLink(['a', 'a', 'b', 'b'], 1), ['a', 'a', 'a', 'a']);
});
test('v1 supersetNext: no rest mid-round, rest after the round, back to the first member', () => {
  // A1 just did set 1 -> go to A2, no rest
  assert.deepEqual(C.supersetNext([{ done: 1, target: 3 }, { done: 0, target: 3 }], 0), { nextPos: 1, rest: false });
  // A2 just did set 1 -> round done, rest, back to A1
  assert.deepEqual(C.supersetNext([{ done: 1, target: 3 }, { done: 1, target: 3 }], 1), { nextPos: 0, rest: true, roundDone: true });
  // circuit middle member
  assert.deepEqual(C.supersetNext([{ done: 2, target: 3 }, { done: 2, target: 3 }, { done: 1, target: 3 }], 1), { nextPos: 2, rest: false });
  // all targets reached
  assert.deepEqual(C.supersetNext([{ done: 3, target: 3 }, { done: 3, target: 3 }], 1), { nextPos: null, rest: true, groupDone: true });
  // uneven targets: A2 finished (2 sets) -> keep cycling A1 with rest
  assert.deepEqual(C.supersetNext([{ done: 2, target: 3 }, { done: 2, target: 2 }], 1), { nextPos: 0, rest: true, roundDone: true });
});
// PILLAR 3: nudge + e1RM + effort + CSV
test('v1 progressNudge only when every working set hit the top of the range', () => {
  const n = C.progressNudge([{ weight: 120, reps: 12 }, { weight: 120, reps: 12 }], null, 'lb');
  assert.equal(n.text, 'Ready to progress: Try 125 lb × 8 or 120 lb × 13');
  assert.equal(C.progressNudge([{ weight: 120, reps: 12 }, { weight: 120, reps: 11 }], null, 'lb'), null);
  assert.equal(C.progressNudge([{ weight: 60, reps: 10 }], '8-10', 'kg').text, 'Ready to progress: Try 62.5 kg × 8 or 60 kg × 11');
  assert.equal(C.progressNudge([], '8-10', 'lb'), null);
  assert.equal(C.progressNudge([{ weight: 0, reps: 12 }], null, 'lb').reps, 13); // bodyweight: add reps
});
test('v1 liftSeries: e1RM (Epley) from working sets only, top weight, session volume, PR flags', () => {
  const sessions = [{ id: 's1', started_at: '2026-11-01T10:00:00Z' }, { id: 's2', started_at: '2026-11-03T10:00:00Z' }];
  const sets = [
    { session_id: 's1', exercise_id: 'b', weight: 200, reps: 1, kind: 'warmup', logged_at: '2026-11-01T10:01:00Z' },
    { session_id: 's1', exercise_id: 'b', weight: 100, reps: 10, logged_at: '2026-11-01T10:02:00Z' },
    { session_id: 's2', exercise_id: 'b', weight: 110, reps: 8, logged_at: '2026-11-03T10:02:00Z' },
    { session_id: 's2', exercise_id: 'b', weight: 105, reps: 8, logged_at: '2026-11-03T10:04:00Z' },
  ];
  const s = C.liftSeries(sets, sessions);
  assert.equal(s.length, 2);
  assert.equal(Math.round(s[0].e1rm * 10) / 10, 133.3); assert.equal(s[0].top, 100); // warm-up 200 ignored
  assert.equal(Math.round(s[1].e1rm * 10) / 10, 139.3); assert.equal(s[1].vol, 110 * 8 + 105 * 8);
  assert.equal(s[1].pr_e1rm, true); assert.equal(s[1].pr_top, true);
});
test('v1 effort normalisers', () => {
  assert.equal(C.normRpe('8'), 8); assert.equal(C.normRpe(8.5), 8.5); assert.equal(C.normRpe(5), null); assert.equal(C.normRpe(11), null);
  assert.equal(C.normRir(0), 0); assert.equal(C.normRir('4'), 4); assert.equal(C.normRir(5), null);
  assert.equal(C.normEffortMode('rpe'), 'rpe'); assert.equal(C.normEffortMode('x'), 'off');
});
test('v1 csvRows: rpe / rir are trailing columns (old columns unchanged)', () => {
  const rows = C.csvRows({ exercises: [{ id: 'e', name: 'Bench' }], sessions: [{ id: 's', day: '2026-11-01', started_at: '2026-11-01T18:00:00Z' }],
    sets: [{ id: 'x', exercise_id: 'e', session_id: 's', weight: 100, unit: 'lb', reps: 5, rpe: 8, logged_at: '2026-11-01T18:05:00Z' },
           { id: 'y', exercise_id: 'e', session_id: 's', weight: 100, unit: 'lb', reps: 5, rir: 2, logged_at: '2026-11-01T18:07:00Z' }] });
  assert.deepEqual(rows[0].slice(0, 9), ['date', 'time', 'exercise', 'weight', 'unit', 'reps', 'est_1rm', 'session_date', 'set_type']);
  assert.deepEqual(rows[0].slice(9, 11), ['rpe', 'rir']); // v3.6.0: utc_offset + logged_at are appended after rir
  assert.deepEqual(rows[1].slice(9, 11), [8, '']); assert.deepEqual(rows[2].slice(9, 11), ['', 2]);
});
// PILLAR 4
test('v1 heatLevel buckets weekly sets', () => {
  assert.deepEqual([0, 1, 3, 4, 7, 8, 11, 12, 30].map(C.heatLevel), [0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(C.HEAT_STEPS.length, 5);
});
test('v1 exerciseDetail: primary / secondary muscles, equipment, 3 cues', () => {
  const d = C.exerciseDetail('romanian-deadlift');
  assert.ok(d.primary.includes('Hamstrings')); assert.ok(Array.isArray(d.secondary)); assert.ok(d.equipment); assert.equal(d.cues3.length, 3);
  assert.equal(C.exerciseDetail('nope'), null);
});
// PILLAR 5
test('v1 parseLaunch: ?action= and #hash shortcuts', () => {
  assert.equal(C.parseLaunch('?action=start', ''), 'start');
  assert.equal(C.parseLaunch('?x=1&action=Plan', ''), 'plan');
  assert.equal(C.parseLaunch('', '#backup'), 'backup');
  assert.equal(C.parseLaunch('?action=evil', '#nope'), null);
});
// PILLAR 1
test('v1 repeatPlan: exercises in order with working-set counts and exact prefill', () => {
  const p = C.repeatPlan([
    { exercise_id: 'b', weight: 95, reps: 10, kind: 'warmup', logged_at: '1' }, { exercise_id: 'b', weight: 135, reps: 8, logged_at: '2' },
    { exercise_id: 'r', weight: 50, reps: 12, logged_at: '3' }, { exercise_id: 'b', weight: 135, reps: 6, logged_at: '4' },
    { exercise_id: 'w', weight: 20, reps: 10, kind: 'warmup', logged_at: '5' }]);
  assert.deepEqual(p.map(x => [x.id, x.sets, x.reps]), [['b', 2, '6-8'], ['r', 1, '12']]); // warm-up-only exercise dropped
  assert.deepEqual(p[0].prefill.map(x => [x.w, x.r]), [[135, 8], [135, 6]]);
});
// PILLAR 6
test('v1 pickStored chooses the right copy (rev, older versions, first run)', () => {
  const ls = (o) => JSON.stringify(Object.assign({ v: 1, sets: [] }, o));
  assert.deepEqual(C.pickStored(ls({ meta: {} }), null), { use: 'ls', migrate: true, reason: 'first-run' });
  assert.deepEqual(C.pickStored(null, null), { use: 'none' });
  const same = ls({ meta: { rev: 3 } });
  assert.equal(C.pickStored(same, { rev: 3, json: same }).use, 'idb');
  assert.equal(C.pickStored(ls({ meta: { rev: 5 } }), { rev: 3, json: same }).use, 'ls');   // mirror newer (IDB write lost)
  assert.equal(C.pickStored(ls({ meta: { rev: 2 } }), { rev: 3, json: same }).use, 'idb');
  const old = C.pickStored(ls({ meta: {} }), { rev: 3, json: same });                        // older app wrote after an upgrade
  assert.equal(old.use, 'ls'); assert.equal(old.snapshotIdb, true);
  assert.equal(C.pickStored('{broken', { rev: 3, json: same }).use, 'idb');
});
test('v1 rolling snapshots + daily snapshot rule', () => {
  const list = [{ at: '2026-11-10T10:00:00Z' }, { at: '2026-11-12T10:00:00Z' }, { at: '2026-11-11T10:00:00Z' }, { at: '2026-11-09T10:00:00Z' }];
  const r = C.rollSnapshots(list); assert.equal(r.keep.length, 3); assert.equal(r.keep[0].at, '2026-11-12T10:00:00Z'); assert.equal(r.drop[0].at, '2026-11-09T10:00:00Z');
  const now = new Date('2026-11-13T20:00:00Z');
  assert.equal(C.needsDailySnapshot([], now, 'h', true), true);
  assert.equal(C.needsDailySnapshot([], now, 'h', false), false);
  assert.equal(C.needsDailySnapshot([{ at: '2026-11-12T10:00:00Z', hash: 'h' }], now, 'h', true), false); // unchanged data
  assert.equal(C.needsDailySnapshot([{ at: '2026-11-12T10:00:00Z', hash: 'g' }], now, 'h', true), true);
  assert.equal(C.hashStr('abc'), C.hashStr('abc')); assert.notEqual(C.hashStr('abc'), C.hashStr('abd'));
});
test('v1 validateBackup: rejects non-backups, skips damaged rows, counts', () => {
  assert.equal(C.validateBackup({ hello: 1 }).ok, false);
  assert.equal(C.validateBackup(null).ok, false);
  const v = C.validateBackup({ v: 1, exercises: [{ id: 'e', name: 'Bench' }], sessions: [{ id: 's', started_at: '2026-11-01T18:00:00Z' }],
    sets: [{ id: 'a', exercise_id: 'e', session_id: 's', weight: '100', reps: 5, logged_at: '2026-11-01T18:05:00Z' },
           { id: 'b', exercise_id: 'e', session_id: 's', weight: 'x', reps: -1, logged_at: '2026-11-01T18:06:00Z' },
           { id: 'a', exercise_id: 'e', session_id: 's', weight: 100, reps: 5, logged_at: '2026-11-01T18:05:00Z' }] });
  assert.equal(v.ok, true); assert.deepEqual(v.counts, { workouts: 1, sets: 1, exercises: 1 }); assert.equal(v.skipped, 2);
  assert.equal(v.data.sets[0].weight, 100);
});
test('v1 mergeData: dedupes by id, maps same-name exercises and same-day sessions, keeps your settings', () => {
  const cur = { exercises: [{ id: 'e1', name: 'Bench Press' }], sessions: [{ id: 's1', day: '2026-11-01', started_at: '2026-11-01T18:00:00Z' }],
    sets: [{ id: 'x1', exercise_id: 'e1', session_id: 's1' }], settings: { unit: 'kg' } };
  const inc = { exercises: [{ id: 'other', name: 'bench press' }, { id: 'e2', name: 'Squat' }],
    sessions: [{ id: 'z', day: '2026-11-01', started_at: '2026-11-01T19:00:00Z' }, { id: 's2', day: '2026-11-02', started_at: '2026-11-02T18:00:00Z' }],
    sets: [{ id: 'x1', exercise_id: 'e1', session_id: 's1' }, { id: 'n1', exercise_id: 'other', session_id: 'z' }, { id: 'n2', exercise_id: 'e2', session_id: 's2' }], settings: { unit: 'lb' } };
  const r = C.mergeData(cur, inc);
  assert.equal(r.duplicates, 1); assert.deepEqual(r.added, { sets: 2, sessions: 1, exercises: 1 });
  const n1 = r.data.sets.find(s => s.id === 'n1'); assert.equal(n1.exercise_id, 'e1'); assert.equal(n1.session_id, 's1');
  assert.equal(r.data.settings.unit, 'kg'); assert.equal(cur.sets.length, 1); // input untouched
});

// ===================== v1.0.1 =====================
test('v1.0.1 FIX 15: setCounts / setsLabel: sets = working sets, warm-ups separate', () => {
  const l = [{ kind: 'warmup' }, {}, { kind: 'failure' }, {}];
  assert.deepEqual(C.setCounts(l), { all: 4, work: 3, warm: 1 });
  assert.equal(C.setsLabel(l), '3 sets + 1 warm-up');
  assert.equal(C.setsLabel([{}]), '1 set');
  assert.equal(C.setsLabel([{ kind: 'warmup' }, { kind: 'warmup' }]), '0 sets + 2 warm-ups');
});
test('v1.0.1 FIX 5: isCompletedSession: finished or day over, and has a working set', () => {
  const ws = [{}], wu = [{ kind: 'warmup' }];
  assert.equal(C.isCompletedSession({ day: '2026-11-14' }, ws, '2026-11-14'), false);              // today, not finished
  assert.equal(C.isCompletedSession({ day: '2026-11-14', ended_at: 'x' }, ws, '2026-11-14'), true); // finished
  assert.equal(C.isCompletedSession({ day: '2026-11-13' }, ws, '2026-11-14'), true);               // yesterday: day is over
  assert.equal(C.isCompletedSession({ day: '2026-11-13', ended_at: 'x' }, wu, '2026-11-14'), false); // warm-ups only
  assert.equal(C.isCompletedSession({ started_at: '2026-11-10T18:00:00' }, ws, '2026-11-14'), true);
});
test('v1.0.1 FIX 16: convertKeep makes lb ↔ kg round trips lossless', () => {
  let r = C.convertKeep(135, 'lb', 'kg'); assert.equal(r.value, 61);
  r = C.convertKeep(r.value, 'kg', 'lb', r.memo); assert.equal(r.value, 135);
  let a = C.convertKeep(100, 'kg', 'lb'); assert.equal(a.value, 220.5); a = C.convertKeep(a.value, 'lb', 'kg', a.memo); assert.equal(a.value, 100);
  let b = C.convertKeep(135, 'lb', 'kg'); b = C.convertKeep(62.5, 'kg', 'lb', b.memo); assert.equal(b.value, 138); // edited in between → normal conversion
  for (const x of [45, 95, 135, 185, 225, 315, 405, 2.5, 12.5]) { const k = C.convertKeep(x, 'lb', 'kg'); assert.equal(C.convertKeep(k.value, 'kg', 'lb', k.memo).value, x); }
  for (const x of [20, 60, 61, 100, 142.5]) { const k = C.convertKeep(x, 'kg', 'lb'); assert.equal(C.convertKeep(k.value, 'lb', 'kg', k.memo).value, x); }
});
test('v1.0.1 FIX 3: searchExercises finds library exercises (not only logged ones)', () => {
  const r = C.searchExercises('bench', [], C.libraryList());
  assert.ok(r.lib.some(x => x.e.id === 'barbell-bench-press'), 'Barbell Bench Press from the library');
  const r2 = C.searchExercises('bench', [{ id: 'barbell-bench-press', name: 'Barbell Bench Press' }], C.libraryList());
  assert.equal(r2.mine[0].e.id, 'barbell-bench-press'); assert.ok(!r2.lib.some(x => x.e.id === 'barbell-bench-press'), 'no duplicate of yours');
  assert.ok(C.searchExercises('chest', [], C.libraryList()).lib.length >= 3, 'muscle search');
  assert.deepEqual(C.searchExercises('', [], C.libraryList()), { mine: [], lib: [] });
});
test('v1.0.1 FIX 6: baselineSets: first-ever exercise gets its best set as the baseline', () => {
  const all = [{ id: 'o', exercise_id: 'b', session_id: 'old', weight: 100, reps: 5, logged_at: '2026-11-01T10:00:00Z' }];
  const today = [{ id: 'w', exercise_id: 'r', session_id: 't', weight: 50, reps: 10, kind: 'warmup', logged_at: '2026-11-14T10:00:00Z' },
    { id: 'r1', exercise_id: 'r', session_id: 't', weight: 60, reps: 10, logged_at: '2026-11-14T10:01:00Z' },
    { id: 'r2', exercise_id: 'r', session_id: 't', weight: 70, reps: 8, logged_at: '2026-11-14T10:02:00Z' },
    { id: 'b1', exercise_id: 'b', session_id: 't', weight: 105, reps: 5, logged_at: '2026-11-14T10:03:00Z' }];
  const base = C.baselineSets(today, all.concat(today));
  assert.deepEqual(base.map(x => x.id), ['r2']); // new exercise r → best e1RM set; b had history → not a baseline
});
test('v1.0.1 POLISH 1: persistedState resolves even when the API is missing, throws or hangs', async () => {
  assert.equal(await C.persistedState(undefined), 'na');
  assert.equal(await C.persistedState({ persisted: async () => true }), 'protected');
  assert.equal(await C.persistedState({ persisted: async () => false }), 'standard');
  assert.equal(await C.persistedState({ persisted: () => { throw new Error('x'); } }), 'unknown');
  const t0 = Date.now(); assert.equal(await C.persistedState({ persisted: () => new Promise(() => {}) }, 120), 'unknown'); assert.ok(Date.now() - t0 < 1000);
});
test('v1.0.1 POLISH 3: backup round trip keeps history, custom exercises, body weight, plan and settings', () => {
  const data = { v: 1, schema: 5,
    exercises: [{ id: 'barbell-bench-press', name: 'Barbell Bench Press', library: true, created_at: '2026-11-01T10:00:00Z' }, { id: 'c1', name: 'My Landmine Press', created_at: '2026-11-02T10:00:00Z' }],
    sessions: [{ id: 's1', day: '2026-11-02', started_at: '2026-11-02T18:00:00Z', ended_at: '2026-11-02T19:00:00Z' }],
    sets: [{ id: 'x1', session_id: 's1', exercise_id: 'c1', weight: 60, unit: 'lb', reps: 10, logged_at: '2026-11-02T18:05:00Z', rpe: 8 },
           { id: 'x2', session_id: 's1', exercise_id: 'barbell-bench-press', weight: 135, unit: 'lb', reps: 8, kind: 'warmup', logged_at: '2026-11-02T18:10:00Z' }],
    bodyweight: [{ date: '2026-11-02', weight: 180.4, unit: 'lb' }],
    planCustom: { '5': { '1': { title: 'Push', exercises: [{ id: 'barbell-bench-press', sets: 4, reps: '6-8', superset: 'a' }, { id: 'c1', sets: 3, reps: '10' }] } } },
    settings: { unit: 'kg', plan_days: 5, plan_chosen: true, goal: 'strength', level: 'advanced', rest_secs: 150, theme: 'light', effort: 'rpe', lockscreen: true, weekly_target: 4 },
    meta: { rev: 9 } };
  const back = JSON.parse(JSON.stringify(data)); // what the backup file / snapshot contains
  const v = C.validateBackup(back);
  assert.equal(v.ok, true); assert.equal(v.skipped, 0);
  assert.deepEqual(v.data.exercises, data.exercises); assert.deepEqual(v.data.sessions, data.sessions); assert.deepEqual(v.data.sets, data.sets);
  assert.deepEqual(v.data.bodyweight, data.bodyweight); assert.deepEqual(v.data.planCustom, data.planCustom); assert.deepEqual(v.data.settings, data.settings);
  // Merge into a fresh phone: everything arrives; settings it doesn't have come from the backup
  const fresh = { exercises: [], sessions: [], sets: [], bodyweight: [], planCustom: {}, settings: { unit: 'lb' } };
  const m = C.mergeData(fresh, v.data).data;
  assert.equal(m.sets.length, 2); assert.equal(m.exercises.length, 2); assert.deepEqual(m.bodyweight, data.bodyweight); assert.deepEqual(m.planCustom, data.planCustom);
  assert.equal(m.settings.unit, 'lb'); assert.equal(m.settings.goal, 'strength'); // yours win, missing ones filled in
});

// ---------------- v1.0.2 ----------------
const T914 = Date.UTC(2026, 10, 14, 17, 14); // 9:14 AM PST (UTC-8) = 10:14 under BC's 2026 permanent UTC-7
const J914 = Date.UTC(2026, 6, 14, 16, 14);  // 9:14 AM PDT (UTC-7) in July
function withTZ(tz, fn) { const old = process.env.TZ; process.env.TZ = tz; try { return fn(); } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; } }
const oneSet = at => ({ exercises: [{ id: 'e', name: 'Bench' }], sessions: [{ id: 's', started_at: new Date(at).toISOString() }], sets: [{ id: 'x', session_id: 's', exercise_id: 'e', weight: 135, unit: 'lb', reps: 5, logged_at: new Date(at).toISOString() }] });

test('v1.0.2 CSV uses the device zone for each timestamp (Los Angeles / Etc/GMT+8 / Denver, Nov + Jul)', () => {
  C.setClockZone('');
  withTZ('America/Los_Angeles', () => { const r = C.csvRows(oneSet(T914))[1]; assert.equal(r[0], '2026-11-14'); assert.equal(r[1], '09:14'); assert.equal(C.csvRows(oneSet(J914))[1][1], '09:14'); });
  withTZ('Etc/GMT+8', () => assert.equal(C.csvRows(oneSet(T914))[1][1], '09:14'));
  withTZ('America/Denver', () => { assert.equal(C.csvRows(oneSet(T914))[1][1], '10:14'); assert.equal(C.csvRows(oneSet(J914))[1][1], '10:14'); });
  // the device path and the explicit-zone path agree for every zone (no fixed offsets anywhere)
  for (const z of ['America/Vancouver', 'America/Los_Angeles', 'America/Denver', 'Etc/GMT+8', 'Europe/Berlin'])
    for (const t of [T914, J914]) withTZ(z, () => assert.equal(C.localParts(t, '').time, C.localParts(t, z).time, z + ' ' + new Date(t).toISOString()));
});
test('v1.0.2 chosen time zone (Settings) changes display only; junk zones are ignored', () => {
  withTZ('America/Vancouver', () => {
    assert.equal(C.setClockZone('Etc/GMT+8'), 'Etc/GMT+8'); assert.equal(C.csvRows(oneSet(T914))[1][1], '09:14');
    C.setClockZone('America/Los_Angeles'); assert.equal(C.csvRows(oneSet(T914))[1][1], '09:14'); assert.equal(C.csvRows(oneSet(J914))[1][1], '09:14');
    assert.equal(C.zoneOffset(T914, 'America/Los_Angeles'), -480); assert.equal(C.zoneOffset(J914, 'America/Los_Angeles'), -420);
    assert.equal(C.setClockZone('Mars/Olympus'), ''); assert.equal(C.setClockZone(-7), '');
  });
  C.setClockZone('');
  assert.equal(C.fmtOffset(-480), 'UTC−8'); assert.equal(C.fmtOffset(330), 'UTC+5:30');
  assert.equal(C.localParts(Date.UTC(2026, 10, 15, 7, 30), 'Etc/GMT+8').date, '2026-11-14'); // date follows the zone too (23:30)
});
test('v1.0.2 clockCheck flags zones whose rules changed in 2026', () => {
  const c = withTZ('Etc/GMT+8', () => C.clockCheck(T914, 'America/Vancouver'));
  assert.equal(c.changed2026, true); assert.equal(c.offset, -480); assert.equal(c.noDst, true);
  assert.equal(withTZ('America/Los_Angeles', () => C.clockCheck(T914, 'America/Los_Angeles')).changed2026, false);
});

const snapData = n => ({ v: 1, schema: 5, exercises: [{ id: 'e', name: 'Bench' }], sessions: [{ id: 's' + n, started_at: '2026-11-0' + n + 'T17:00:00.000Z' }],
  sets: Array.from({ length: n }, (_, i) => ({ id: 'x' + n + i, session_id: 's' + n, exercise_id: 'e', weight: 100 + i, unit: 'lb', reps: 5, logged_at: '2026-11-0' + n + 'T17:0' + i + ':00.000Z' })), settings: {}, meta: {} });
const rec = (n, extra) => { const json = JSON.stringify(snapData(n)); return Object.assign({ id: 'snap-' + n, at: '2026-11-0' + n + 'T18:00:00.000Z', reason: 'Daily', bytes: json.length, hash: C.hashStr(json), json, workouts: 1, sets: n }, extra || {}); };

test('v1.0.2 snapshots round-trip through the full backup (export → validate → store records)', () => {
  const stored = [rec(1), rec(2), rec(3)];
  const file = Object.assign(snapData(4), { snapshots: C.snapshotsForBackup(stored) });
  const back = JSON.parse(JSON.stringify(file));
  assert.equal(back.snapshots.length, 3); assert.equal(back.snapshots[0].id, 'snap-3'); // newest first
  const v = C.validateBackup(back);
  assert.equal(v.ok, true); assert.equal(v.snapshots.length, 3); assert.equal('snapshots' in v.data, false);
  for (const r of v.snapshots) { const orig = stored.find(x => x.id === r.id); assert.deepEqual(JSON.parse(r.json).sets, JSON.parse(orig.json).sets); assert.equal(r.at, orig.at); assert.equal(r.sets, orig.sets); assert.equal(r.hash, C.hashStr(r.json)); }
  assert.deepEqual(C.snapshotsForBackup(v.snapshots).map(x => x.data.sets), C.snapshotsForBackup(stored).map(x => x.data.sets)); // stable second trip
});
test('v1.0.2 backups never nest snapshots (no recursive growth)', () => {
  const evil = Object.assign(snapData(1), { snapshots: [{ id: 'snap-a', at: '2026-11-01T18:00:00Z', data: Object.assign(snapData(2), { snapshots: [{ id: 'deep', at: '2026-11-02T18:00:00Z', data: snapData(3) }] }) }] });
  const v = C.validateBackup(evil);
  assert.equal(v.snapshots.length, 1); assert.equal(JSON.parse(v.snapshots[0].json).snapshots, undefined);
  const nested = JSON.stringify(Object.assign({}, v.data, { snapshots: C.snapshotsForBackup(v.snapshots) }));
  assert.equal((nested.match(/"snapshots"/g) || []).length, 1);
  const stored = [Object.assign(rec(1), { json: JSON.stringify(Object.assign(snapData(1), { snapshots: [{ id: 'z' }] })) })];
  assert.equal(C.snapshotsForBackup(stored)[0].data.snapshots, undefined);
});
test('v1.0.2 snapshot validation skips damaged entries; dedupe by id + content; newest 3', () => {
  const good = C.snapshotsForBackup([rec(1), rec(2), rec(3)]);
  const list = good.concat([{ id: 'bad id!', at: '2026-11-05T00:00:00Z', data: snapData(1) }, { id: 'nodate', at: 'soon', data: snapData(1) }, { id: 'nodata', at: '2026-11-05T00:00:00Z', data: { v: 2 } }, null, 'x',
    Object.assign({}, good[0]), Object.assign({}, good[1], { id: 'same-content', at: '2026-11-09T00:00:00Z' })]);
  const r = C.cleanBackupSnapshots(list);
  assert.equal(r.skipped, 5); assert.equal(r.list.length, 3);
  assert.deepEqual(r.list.map(x => x.id), ['same-content', 'snap-3', 'snap-1']); // same content as snap-2 → only the newer copy counts
  assert.deepEqual(C.cleanBackupSnapshots('nope'), { list: [], skipped: 0 });
  const v = C.validateBackup(Object.assign(snapData(1), { snapshots: [{ id: 'nodata', at: '2026-11-05T00:00:00Z', data: [] }] }));
  assert.equal(v.ok, true); assert.equal(v.snapshots.length, 0); assert.ok(v.warnings.some(w => /damaged snapshot/.test(w)));
});
test('v1.0.2 mergeSnapshots: union, de-dup, keep newest 3', () => {
  const phone = [rec(1), rec(4, { id: 'snap-4' })], backup = [rec(1), rec(2), rec(3)];
  assert.deepEqual(C.mergeSnapshots(phone, backup).map(x => x.id), ['snap-4', 'snap-3', 'snap-2']);
  assert.deepEqual(C.mergeSnapshots([rec(2)], [rec(2, { id: 'other' })]).map(x => x.id).length, 1);
  assert.deepEqual(C.mergeSnapshots([], []), []);
});

// ---------------- v1.0.3 ----------------
test('v1.0.3 library search knows everyday gym names (aliases) and db/bb', () => {
  const lib = Object.values(C.EXERCISES), top = q => (C.searchExercises(q, [], lib, 3).lib[0] || {}).e?.name;
  assert.equal(top('cable fly'), 'Cable Crossover'); assert.equal(top('military press'), 'Standing Overhead Press');
  assert.equal(top('hamstring curl'), 'Lying Leg Curl'); assert.equal(top('side raise'), 'Dumbbell Lateral Raise');
  assert.equal(top('rear delt fly'), 'Seated Rear-Delt Raise'); assert.equal(top('bicep curl'), 'Barbell Curl');
  assert.equal(top('db row'), 'One-Arm Dumbbell Row'); assert.equal(top('db shoulder press'), 'Dumbbell Shoulder Press');
  assert.equal(top('bench'), 'Barbell Bench Press'); assert.equal(top('hip thrust'), 'Barbell Hip Thrust');
  // v2.0.0 (intended change): Pec Deck is now in the library, so use a machine that still isn't
  assert.equal(top('pec deck'), 'Pec Deck (Machine Fly)');
  assert.equal(C.searchExercises('sled push', [], lib).lib.length, 0); // no false match: it stays a new custom exercise
  for (const id of Object.keys(C.EX_ALIASES)) assert.ok(C.EXERCISES[id], 'alias target exists: ' + id);
  // your own exercise with the alias name is not shadowed
  const mine = [{ id: 'm1', name: 'Cable Fly' }];
  assert.equal(C.searchExercises('cable fly', mine, lib).mine[0].e.id, 'm1');
});
