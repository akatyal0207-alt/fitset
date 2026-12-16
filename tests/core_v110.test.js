// v1.1.0 pure-logic tests (FEATURE 1–8). Run: node --test tests/core_v110.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/core.js');

test('FEATURE 1: target nudge matches Ady’s example (205 × 6 → 205 × 7 or 210 × 6)', () => {
  const t = C.targetNudge({ weight: 205, reps: 6 }, '6-10', 'lb');
  assert.deepEqual(t.a, { weight: 205, reps: 7 }); assert.deepEqual(t.b, { weight: 210, reps: 6 });
  assert.equal(t.text, 'Target: 205 lb × 7 or 210 lb × 6');
});
test('FEATURE 1: at the top of the range → next weight for the bottom of the range, or one more rep', () => {
  const t = C.targetNudge({ weight: 145, reps: 10 }, '8-10', 'lb');
  assert.deepEqual(t.a, { weight: 150, reps: 8 }); assert.deepEqual(t.b, { weight: 145, reps: 11 }); assert.ok(t.atTop);
});
test('FEATURE 1: kg jump, no plan range, body weight and timed holds', () => {
  assert.deepEqual(C.targetNudge({ weight: 100, reps: 8 }, null, 'kg').b, { weight: 102.5, reps: 8 });
  const bw = C.targetNudge({ weight: 0, reps: 12 }, '8-15', 'lb'); assert.equal(bw.text, 'Target: 13 reps'); assert.equal(bw.b, null);
  assert.equal(C.targetNudge({ weight: 0, reps: 30 }, '30s', 'lb'), null);
  assert.equal(C.targetNudge(null, '8-10', 'lb'), null);
});
test('FEATURE 2: rest per exercise falls back to the default, then 90 s', () => {
  assert.equal(C.restFor({ rest: 150 }, { rest_secs: 90 }), 150);
  assert.equal(C.restFor({}, { rest_secs: 75 }), 75);
  assert.equal(C.restFor(null, {}), 90);
  assert.equal(C.restFor({ rest: 4 }, { rest_secs: 60 }), 60); // nonsense value ignored
});
test('FEATURE 3: Quick Log superset steps A1 → A2 → rest → A1', () => {
  assert.deepEqual(C.qlSupersetStep(2, 0), { nextPos: 1, rest: false, roundDone: false });
  assert.deepEqual(C.qlSupersetStep(2, 1), { nextPos: 0, rest: true, roundDone: true });
  assert.deepEqual(C.qlSupersetStep(3, 1), { nextPos: 2, rest: false, roundDone: false });
  assert.equal(C.qlSupersetStep(1, 0), null);
  assert.equal(C.ssTag('A', 1), 'A2');
});
test('FEATURE 4: Ady’s plate lists and bar weights', () => {
  assert.deepEqual(C.SPEC_PLATES.lb, [45, 25, 10, 5, 2.5]);
  assert.deepEqual(C.SPEC_PLATES.kg, [20, 15, 10, 5, 2.5, 1.25]);
  assert.deepEqual(C.platePlan(225, 'lb', 45, C.SPEC_PLATES.lb).perSide, [45, 45]);
  assert.deepEqual(C.platePlan(100, 'kg', 20, C.SPEC_PLATES.kg).perSide, [20, 20]);
  assert.deepEqual(C.platePlan(185, 'lb', 45, C.SPEC_PLATES.lb).perSide, [45, 25]);
  assert.deepEqual(C.platePlan(225, 'lb', 35, C.SPEC_PLATES.lb).perSide, [45, 45, 5]); // custom bar
  assert.deepEqual(C.platePlan(60, 'kg', 15, C.SPEC_PLATES.kg).perSide, [20, 2.5]);
  assert.deepEqual(C.platePlan(100, 'kg').perSide, [25, 15]); // old default (no list) unchanged
  assert.deepEqual(C.normPlates([2.5, 45, 'x', 99], 'lb'), [45, 2.5]);
  assert.deepEqual(C.normPlates([], 'kg'), C.SPEC_PLATES.kg);
  assert.equal(C.normBar('35', 'lb'), 35); assert.equal(C.normBar(-1, 'kg'), 20); assert.equal(C.normBar(undefined, 'lb'), 45);
});
test('FEATURE 4 (v2.1.0: one shared scaled scheme): warm-up queue = warmupRamp, rounded to loadable weights', () => {
  const q = C.warmupQueue(225, 'lb', 45, C.SPEC_PLATES.lb);
  assert.deepEqual(q.map(s => [s.weight, s.reps]), [[45, 10], [115, 8], [160, 4], [190, 2]]);
  assert.deepEqual(q, C.warmupRamp(225, 'lb', 45, C.SPEC_PLATES.lb));
  const k = C.warmupQueue(100, 'kg', 20, C.SPEC_PLATES.kg);
  assert.deepEqual(k.map(s => [s.weight, s.reps]), [[20, 10], [50, 8], [70, 4], [85, 2]]);
  const light = C.warmupQueue(65, 'lb', 45, C.SPEC_PLATES.lb); // never below the bar, never ≥ the work weight
  assert.ok(light.every(s => s.weight >= 45 && s.weight < 65), JSON.stringify(light));
  q.forEach(s => assert.equal(C.platePlan(s.weight, 'lb', 45, C.SPEC_PLATES.lb).exact, true));
});
test('FEATURE 5: routines are cleaned (sets 1–12, reps text, ids kept)', () => {
  const r = C.normRoutine({ id: 'r1', name: '  Push Day ', exercises: [{ id: 'barbell-bench-press', name: 'Bench', sets: 40, reps: '6-10' }, { id: '', name: 'x' }, { id: 'ohp', sets: 'a' }] });
  assert.equal(r.name, 'Push Day'); assert.equal(r.exercises.length, 2);
  assert.equal(r.exercises[0].sets, 12); assert.equal(r.exercises[1].sets, 3); assert.equal(r.exercises[1].reps, '8-12');
  assert.equal(C.normRoutine({ name: 'no id' }), null);
});
test('FEATURE 8: measurements, trends and check-ins', () => {
  assert.equal(C.normMeasurement({ date: '2026-11-16', waist: 'abc' }), null);
  const m = C.normMeasurement({ date: '2026-11-16', waist: 34.25, arms: 15, unit: 'in' });
  assert.deepEqual(m, { date: '2026-11-16', unit: 'in', waist: 34.3, arms: 15 });
  const list = [{ date: '2026-11-01', unit: 'in', waist: 35 }, { date: '2026-11-08', unit: 'cm', waist: 87.6 }, { date: '2026-11-15', unit: 'in', waist: 34 }];
  const t = C.measureTrend(list, 'waist', 'in');
  assert.equal(t.last, 34); assert.equal(t.firstDelta, -1); assert.equal(t.prevDelta, 34 - 34.5);
  assert.equal(C.measureTrend(list, 'chest', 'in'), null);
  assert.equal(C.convLen(10, 'in', 'cm'), 25.4);
  assert.deepEqual(C.normCheckins({ '2026-11-16': { protein: true, creatine: 'yes', water: true, junk: true }, bad: { protein: true }, '2026-11-15': {} }), { '2026-11-16': { protein: true, water: true } });
});
test('FEATURE 7: muscles worked + recap text', () => {
  const sets = [{ exercise_id: 'a', reps: 8 }, { exercise_id: 'a', reps: 8, kind: 'warmup' }, { exercise_id: 'b', reps: 8 }, { exercise_id: 'b', reps: 8 }];
  const m = C.musclesWorked(sets, id => (id === 'a' ? { group: 'chest', label: 'Chest' } : { group: 'triceps', label: 'Triceps' }));
  assert.deepEqual(m, [{ id: 'triceps', label: 'Triceps', sets: 2 }, { id: 'chest', label: 'Chest', sets: 1 }]);
  const txt = C.recapText({ title: 'Push Day', date: 'Mon, Nov 16', dur: '52m', work: 3, warm: 1, volTxt: '3,600 lb', muscles: m, prs: ['Bench 150 × 8'], exercises: [{ name: 'Bench', sets: '150×8, 150×8' }] });
  assert.match(txt, /Push Day · Mon, Nov 16/); assert.match(txt, /3 working sets \+ 1 warm-up/); assert.match(txt, /Triceps 2, Chest 1/); assert.match(txt, /New PR: Bench 150 × 8/);
});
test('backups: new data survives validate + merge, and v1.0.3 backups still load', () => {
  const base = { v: 1, schema: 5, exercises: [{ id: 'e1', name: 'Bench' }], sessions: [{ id: 's1', started_at: '2026-11-10T18:00:00.000Z', day: '2026-11-10' }], sets: [{ id: 'x1', session_id: 's1', exercise_id: 'e1', weight: 100, reps: 5, logged_at: '2026-11-10T18:05:00.000Z' }], settings: { unit: 'lb' } };
  const old = C.validateBackup(base); assert.ok(old.ok); assert.deepEqual(old.data.routines, []); assert.deepEqual(old.data.measurements, []); assert.deepEqual(old.data.checkins, {});
  const inc = C.validateBackup(Object.assign({}, base, { exercises: [{ id: 'e1', name: 'Bench', note: 'grip 2 fingers out', rest: 150 }],
    routines: [{ id: 'r1', name: 'Push', exercises: [{ id: 'e1', name: 'Bench', sets: 3, reps: '5' }] }, { bogus: 1 }],
    measurements: [{ date: '2026-11-10', waist: 34 }, { date: 'x' }], checkins: { '2026-11-10': { protein: true } } }));
  assert.equal(inc.data.routines.length, 1); assert.equal(inc.data.measurements.length, 1);
  const cur = JSON.parse(JSON.stringify(Object.assign({}, base, { routines: [], measurements: [{ date: '2026-11-11', unit: 'in', chest: 40 }], checkins: { '2026-11-10': { water: true } } })));
  const m = C.mergeData(cur, inc.data).data;
  assert.equal(m.routines.length, 1); assert.equal(m.measurements.length, 2);
  assert.deepEqual(m.checkins['2026-11-10'], { protein: true, water: true });
  assert.equal(m.exercises[0].note, 'grip 2 fingers out'); assert.equal(m.exercises[0].rest, 150);
  const again = C.mergeData(m, inc.data).data; assert.equal(again.routines.length, 1); assert.equal(again.measurements.length, 2); // idempotent
});
