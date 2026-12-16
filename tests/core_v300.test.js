// v3.0.0: weekly muscle volume, main muscle = 1 per set, helpers = ½, split out so the Muscles tab can draw both
const test = require('node:test'); const assert = require('node:assert');
global.window = global; require('../app/plan.js'); const C = require('../app/core.js');
const row = (rows, id) => rows.find(r => r.id === id);
test('main 1 + helper ½, with the split reported', () => {
  const v = C.weeklyMuscleVolume([{ muscles: ['chest', 'shoulders', 'triceps'], muscle: 'chest', count: 6 }]);
  assert.deepStrictEqual([row(v, 'chest').sets, row(v, 'chest').primary, row(v, 'chest').helper], [6, 6, 0]);
  assert.deepStrictEqual([row(v, 'shoulders').sets, row(v, 'shoulders').primary, row(v, 'shoulders').helper], [3, 0, 6]);
  assert.strictEqual(row(v, 'triceps').sets, 3);
});
test('a set counts once per muscle group (no 1.5 for two muscles of the same group)', () => {
  const groups = C.MUSCLE_GROUPS ? C.MUSCLE_GROUPS.map(g => g.id) : [];
  const v = C.weeklyMuscleVolume([{ muscles: ['lats', 'middle back', 'biceps'], muscle: 'lats', count: 4 }]);
  const back = row(v, 'back'); assert.ok(back); assert.strictEqual(back.sets, 4); assert.strictEqual(back.primary, 4); assert.strictEqual(back.helper, 0);
  assert.strictEqual(row(v, 'biceps').sets, 2);
  for (const r of v) assert.strictEqual(r.sets, Math.round((r.primary + r.helper * 0.5) * 10) / 10);
  assert.ok(groups.length === 0 || groups.length === v.length);
});
test('gender never enters the maths', () => {
  const a = JSON.stringify(C.smartProgression({ last: [{ weight: 145, reps: 10 }], target: '8-10', unit: 'lb' }));
  for (const g of ['m', 'f', 'x', null]) { C.setImageSet(g); assert.strictEqual(JSON.stringify(C.smartProgression({ last: [{ weight: 145, reps: 10 }], target: '8-10', unit: 'lb' })), a); }
  C.setImageSet(null);
});
