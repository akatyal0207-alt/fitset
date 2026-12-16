// v2.0.0 pure-logic tests. Run: node --test tests/core_v200.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/core.js');
const S = (weight, reps, extra) => Object.assign({ weight, reps }, extra || {});

test('progression: Ady’s example: 3 × 10 at 60 kg in an 8-10 range → 62.5 kg, explained in plain English', () => {
  const p = C.smartProgression({ last: [S(60, 10), S(60, 10), S(60, 10)], target: '8-10', unit: 'kg', style: 'normal' });
  assert.equal(p.kind, 'weight'); assert.equal(p.weight, 62.5); assert.equal(p.reps, 8);
  assert.match(p.text, /3 sets at 60 kg for 10, 10, 10 reps/); assert.match(p.text, /62\.5 kg next time/);
});
test('progression: in the range but not at the top → same weight, aim for the top (no blind increase)', () => {
  const p = C.smartProgression({ last: [S(145, 10), S(145, 9), S(145, 8)], target: '8-10', unit: 'lb' });
  assert.equal(p.kind, 'reps'); assert.equal(p.weight, 145); assert.equal(p.reps, 10);
});
test('progression: below the range → stay; twice below → optional lighter weight (not in aggressive)', () => {
  const one = C.smartProgression({ last: [S(100, 6), S(100, 5)], target: '8-12', unit: 'lb' });
  assert.equal(one.kind, 'repeat'); assert.equal(one.weight, 100); assert.equal(one.reps, 8);
  const two = C.smartProgression({ last: [S(100, 6), S(100, 5)], prev: [S(100, 7), S(100, 6)], target: '8-12', unit: 'lb' });
  assert.equal(two.kind, 'lighter'); assert.equal(two.weight, 90); assert.match(two.text, /If you like/);
  assert.equal(C.smartProgression({ last: [S(100, 6), S(100, 5)], prev: [S(100, 7), S(100, 6)], target: '8-12', unit: 'lb', style: 'aggressive' }).kind, 'repeat');
});
test('progression: styles. Conservative needs the top twice; aggressive jumps 2 steps when it was easy', () => {
  const last = [S(60, 10), S(60, 10), S(60, 10)];
  assert.equal(C.smartProgression({ last, target: '8-10', unit: 'kg', style: 'conservative' }).kind, 'repeat');
  assert.equal(C.smartProgression({ last, prev: last, target: '8-10', unit: 'kg', style: 'conservative' }).weight, 62.5);
  const easy = [S(60, 10, { rpe: 7 }), S(60, 10, { rpe: 7.5 }), S(60, 10, { rpe: 8 })];
  assert.equal(C.smartProgression({ last: easy, target: '8-10', unit: 'kg', style: 'aggressive' }).weight, 65);
  assert.equal(C.smartProgression({ last, target: '8-10', unit: 'kg', style: 'off' }), null);
});
test('progression: RPE 10 / 0 RIR holds the weight; a long break repeats; body weight adds reps; timed holds skip', () => {
  assert.equal(C.smartProgression({ last: [S(60, 10), S(60, 10, { rpe: 10 })], target: '8-10', unit: 'kg' }).kind, 'repeat');
  assert.equal(C.smartProgression({ last: [S(60, 10), S(60, 10, { rir: 0 })], target: '8-10', unit: 'kg' }).kind, 'repeat');
  const gap = C.smartProgression({ last: [S(60, 10), S(60, 10)], target: '8-10', unit: 'kg', daysSince: 21 });
  assert.equal(gap.kind, 'repeat'); assert.match(gap.text, /21 days/);
  const bw = C.smartProgression({ last: [S(0, 15), S(0, 16)], target: '8-15', unit: 'lb' });
  assert.equal(bw.kind, 'reps'); assert.equal(bw.reps, 16);
  assert.equal(C.smartProgression({ last: [S(0, 30)], target: '30s', unit: 'lb' }), null);
  assert.equal(C.smartProgression({ last: [S(60, 10), S(60, 10)], target: '8-10', unit: 'kg', step: 5 }).weight, 65); // custom step (e.g. dumbbells)
});
test('rep range: only sane values are kept', () => {
  assert.equal(C.normRepRange('6 - 8'), '6-8'); assert.equal(C.normRepRange('12'), '12');
  assert.equal(C.normRepRange('10-6'), null); assert.equal(C.normRepRange('abc'), null); assert.equal(C.normRepRange('5-99'), null);
});
test('drop sets are a new set type that counts as a working set; old types unchanged', () => {
  assert.equal(C.normKind('drop'), 'drop'); assert.equal(C.normKind('D'), 'drop'); assert.equal(C.kindLetter('drop'), 'D');
  assert.ok(C.isWorkingSet({ kind: 'drop' })); assert.equal(C.normKind('warmup'), 'warmup'); assert.equal(C.normKind('x'), null);
  assert.equal(C.csvRows({ exercises: [{ id: 'e', name: 'Bench' }], sessions: [{ id: 's', started_at: '2026-11-02T18:00:00.000Z', day: '2026-11-02' }], sets: [{ id: 'a', exercise_id: 'e', session_id: 's', weight: 100, unit: 'lb', reps: 8, kind: 'drop', logged_at: '2026-11-02T18:05:00.000Z' }] })[1][8], 'drop');
});
// ---- progress maths ----
const SESS = [
  { id: 's1', started_at: '2026-10-05T18:00:00.000Z', ended_at: '2026-10-05T19:00:00.000Z' },
  { id: 's2', started_at: '2026-10-12T18:00:00.000Z', ended_at: '2026-10-12T18:45:00.000Z' },
  { id: 's3', started_at: '2026-11-09T18:00:00.000Z', ended_at: '2026-11-09T19:10:00.000Z' },
];
let n = 0; const set = (sid, ex, weight, reps, kind) => Object.assign({ id: 'x' + (++n), session_id: sid, exercise_id: ex, weight, reps, unit: 'lb', logged_at: SESS.find(s => s.id === sid).started_at }, kind ? { kind } : {});
const SETS = [
  set('s1', 'bench', 95, 10, 'warmup'), set('s1', 'bench', 135, 8), set('s1', 'bench', 135, 8), set('s1', 'row', 115, 10),
  set('s2', 'bench', 140, 8), set('s2', 'bench', 135, 10), set('s2', 'row', 115, 10),
  set('s3', 'bench', 140, 9), set('s3', 'bench', 140, 9), set('s3', 'bench', 140, 9), set('s3', 'curl', 30, 12),
];
test('periodStats: workouts, working sets, reps, volume and minutes in a range (warm-ups left out)', () => {
  const all = C.periodStats(SESS, SETS, 0, Infinity);
  assert.deepEqual(all, { workouts: 3, sets: 10, reps: 93, volume: 135 * 16 + 115 * 20 + 140 * 8 + 1350 + 140 * 27 + 360, minutes: 175 });
  const recent = C.periodStats(SESS, SETS, new Date('2026-11-01').getTime(), Infinity);
  assert.equal(recent.workouts, 1); assert.equal(recent.sets, 4);
  assert.equal(C.rangeStart('all', new Date()), 0);
  const r7 = C.rangeStart('7d', new Date(2026, 10, 18, 9)); assert.equal(new Date(r7).getDate(), 12);
});
test('weekly counts + weekly volume line up on Monday weeks', () => {
  const now = new Date(2026, 10, 12, 12); // Thu Nov 12
  const w = C.weeklyCounts(['2026-11-09T18:00:00', '2026-11-10T18:00:00', '2026-11-02T18:00:00'], 3, now);
  assert.deepEqual(w.map(x => x.count), [0, 1, 2]); assert.equal(w[2].key, '2026-11-09');
  const v = C.weeklyVolume(SETS, SESS, 6, now); assert.equal(v.length, 6); assert.equal(v[5].sets, 4); assert.equal(v[5].volume, 140 * 27 + 360);
});
test('PR events: first workout is the baseline; e1RM, heaviest, volume and rep PRs after that', () => {
  const ev = C.prEvents(SETS, SESS);
  assert.ok(!ev.some(e => e.session_id === 's1'), 'no PRs in the first workout');
  const s2 = ev.filter(e => e.session_id === 's2' && e.exercise_id === 'bench').map(e => e.type).sort();
  assert.deepEqual(s2, ['e1rm', 'reps', 'volume', 'weight']); // 140 × 8 beats 135 × 8; 135 × 10 beats 135 × 8; volume 1120 + 1350 = 2470 > 2160
});
test('PR events: volume PR and repeat rows do not create rep PRs on first-seen weights', () => {
  const ev = C.prEvents(SETS, SESS);
  assert.ok(ev.some(e => e.session_id === 's3' && e.type === 'volume'), 'more total at s3');
  assert.ok(ev.some(e => e.session_id === 's3' && e.type === 'reps' && e.weight === 140 && e.prev === 8), '140 × 9 beats 140 × 8');
  assert.ok(!ev.some(e => e.exercise_id === 'curl'), 'one curl workout = baseline only');
  assert.ok(!ev.some(e => e.exercise_id === 'row'), 'same row numbers = no PR');
});
test('liftRecords: heaviest, best e1RM, most reps and best session volume', () => {
  const r = C.liftRecords(SETS.filter(s => s.exercise_id === 'bench'), SESS);
  assert.deepEqual([r.heaviest.weight, r.heaviest.reps], [140, 9]); assert.equal(r.mostReps.reps, 10); assert.equal(r.volume.value, 140 * 27); assert.equal(r.sessions, 3);
  assert.equal(r.e1rm.value, Math.round(140 * (1 + 9 / 30) * 100) / 100);
  assert.equal(C.liftRecords([], SESS), null);
});
test('similarSession: last workout sharing at least half the exercises', () => {
  assert.equal(C.similarSession('s2', SESS, SETS).id, 's1');
  assert.equal(C.similarSession('s3', SESS, SETS).id, 's2'); // bench is 1 of 2 → 50 %
  assert.equal(C.similarSession('s1', SESS, SETS), null);
});
test('trendSince + bodyTrend', () => {
  const pts = [{ t: 1, e1rm: 100 }, { t: 5, e1rm: 104 }, { t: 9, e1rm: 110 }];
  assert.deepEqual(C.trendSince(pts, 6), { from: 104, to: 110, delta: 6, pct: 5.8 });
  assert.equal(C.trendSince([{ t: 1, e1rm: 100 }], 0), null);
  const b = C.bodyTrend([{ date: '2026-10-01', weight: 184 }, { date: '2026-10-15', weight: 183 }, { date: '2026-11-15', weight: 181 }], new Date(2026, 10, 18));
  assert.equal(b.last, 181); assert.equal(b.delta, -2); assert.equal(b.since, '2026-10-15');
  assert.equal(C.bodyTrend([{ date: '2026-11-15', weight: 181 }], new Date(2026, 10, 18)).delta, null);
});
// ---- library, alternatives, programs ----
test('library: 98 exercises, every one with a picture, level, type and rep range; forearms are their own group', () => {
  const lib = C.libraryList(); assert.equal(lib.filter(e => !e.ext && !e.own).length, 98); // v2.2.0: + free-exercise-db additions (core_v220)
  for (const e of lib) { const m = C.libMeta(e.id); assert.ok(e.image && m && m.level >= 1 && m.level <= 3 && /compound|isolation/.test(m.type) && m.reps, e.id); }
  assert.equal(C.muscleGroupOf('Forearms'), 'forearms'); assert.equal(C.muscleGroupOf('Biceps'), 'biceps');
  const v = C.weeklyMuscleVolume([{ muscles: ['Biceps', 'Forearms'], muscle: 'biceps', count: 4 }]);
  assert.equal(v.find(r => r.id === 'biceps').sets, 4); assert.equal(v.find(r => r.id === 'forearms').sets, 2);
});
test('library filters: equipment, type, level, favourites, search', () => {
  assert.ok(C.filterLibrary({ equipment: 'machine' }).every(e => e.equipment === 'machine'));
  assert.ok(C.filterLibrary({ type: 'isolation', muscle: 'chest' }).every(e => C.libMeta(e.id).type === 'isolation' && e.muscle === 'chest'));
  assert.ok(C.filterLibrary({ level: 1 }).every(e => C.libMeta(e.id).level === 1));
  assert.deepEqual(C.filterLibrary({ ids: ['hack-squat', 'pec-deck'] }).map(e => e.id).sort(), ['hack-squat', 'pec-deck']);
  assert.ok(C.filterLibrary({ q: 'smith' }).some(e => e.id === 'smith-machine-squat'));
  assert.ok(C.filterLibrary({ equipment: 'home' }).every(e => ['bodyweight', 'dumbbell', 'band', 'kettlebell', 'other'].includes(e.equipment)));
});
test('alternatives: leg press → squat patterns (incl. hack + smith), never itself; equipment limits respected', () => {
  const alt = C.alternativesFor('leg-press').map(e => e.id);
  assert.ok(!alt.includes('leg-press')); for (const id of ['goblet-squat', 'hack-squat', 'smith-machine-squat']) assert.ok(alt.includes(id), id);
  const db = C.alternativesFor('barbell-bench-press', 6, { equipment: ['dumbbell', 'bodyweight'] });
  assert.ok(db.length >= 3 && db.every(e => ['dumbbell', 'bodyweight'].includes(e.equipment)));
  assert.deepEqual(C.alternativesFor('nope'), []);
});
test('programs: 6 ready programs that only use library exercises', () => {
  assert.equal(C.PROGRAMS.length, 14); // v2.2.0: 6 → 14 programs (intentional)
  for (const p of C.PROGRAMS) { assert.equal(p.list.length, p.days); for (const d of p.list) for (const e of d.exercises) assert.ok(C.EXERCISES[e.id], p.key + ' ' + e.id); }
});
test('generator: days, time, equipment and focus are respected; bodyweight plans use no gym gear', () => {
  const g = C.generateProgram({ goal: 'muscle', level: 2, days: 4, minutes: 60, equipment: 'gym', focus: 'shoulders' });
  assert.equal(g.list.length, 4); assert.deepEqual(g.list.map(d => d.title), ['Upper A', 'Lower A', 'Upper B', 'Lower B']);
  for (const d of g.list) { assert.ok(d.exercises.length >= 4 && d.exercises.length <= 6, d.title); assert.equal(new Set(d.exercises.map(e => e.id)).size, d.exercises.length); }
  assert.ok(g.list[0].exercises.filter(e => C.EXERCISES[e.id].muscle === 'shoulders').length >= 2, 'focus adds shoulder work');
  const h = C.generateProgram({ goal: 'general', level: 1, days: 3, minutes: 45, equipment: 'bodyweight' });
  for (const d of h.list) for (const e of d.exercises) assert.ok(['bodyweight', 'band', 'other'].includes(C.EXERCISES[e.id].equipment), e.id);
  for (const d of h.list) for (const e of d.exercises) assert.equal(C.libMeta(e.id).level, 1);
  const s = C.generateProgram({ goal: 'strength', level: 3, days: 6, minutes: 75 });
  assert.equal(s.list.length, 6); assert.equal(s.list[0].exercises[0].reps, '4-6');
  assert.deepEqual(C.programWeekdays(4), [1, 2, 4, 5]);
});
test('routines keep the new optional fields (target weight, rest, note); junk is dropped', () => {
  const r = C.normRoutine({ id: 'r', name: 'Push', exercises: [{ id: 'barbell-bench-press', sets: 3, reps: '6-8', tw: 135, tu: 'lb', rest: 150, note: ' pause reps ' }, { id: 'x', tw: -4, rest: 2, note: 5 }] });
  assert.deepEqual(r.exercises[0], { id: 'barbell-bench-press', name: '', sets: 3, reps: '6-8', tw: 135, tu: 'lb', rest: 150, note: 'pause reps' });
  assert.ok(!('tw' in r.exercises[1]) && !('rest' in r.exercises[1]) && !('note' in r.exercises[1]));
});
test('merge keeps favourites from both sides and fills rep ranges', () => {
  const cur = { exercises: [{ id: 'e', name: 'Bench' }], sessions: [], sets: [], settings: { favs: ['a'] } };
  const inc = { exercises: [{ id: 'e', name: 'Bench', rep_range: '6-8' }], sessions: [], sets: [], settings: { favs: ['b', 'a'] } };
  const m = C.mergeData(cur, inc).data; assert.deepEqual(m.settings.favs.sort(), ['a', 'b']); assert.equal(m.exercises[0].rep_range, '6-8');
});

test('v2.0.0 weekly goal: 1–7, saved values kept, default 3', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(C.normWeeklyTarget), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(C.normWeeklyTarget(undefined), 3); assert.equal(C.normWeeklyTarget(null), 3); assert.equal(C.normWeeklyTarget('x'), 3); assert.equal(C.normWeeklyTarget(0), 3);
  assert.equal(C.normWeeklyTarget('5'), 5); assert.equal(C.normWeeklyTarget(12), 7);
});
test('v2.0.0 progression coach defaults to normal when never chosen', () => {
  assert.equal(C.normProgStyle(undefined), 'normal'); assert.equal(C.normProgStyle(''), 'normal'); assert.equal(C.normProgStyle('bogus'), 'normal');
  assert.equal(C.normProgStyle('off'), 'off'); assert.equal(C.normProgStyle('conservative'), 'conservative'); assert.equal(C.normProgStyle('aggressive'), 'aggressive');
});
