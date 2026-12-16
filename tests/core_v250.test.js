// v2.5.0: every Progression Coach suggestion carries a short plain-English "why" (lb and kg)
const test = require('node:test'); const assert = require('node:assert');
global.window = global; require('../app/plan.js'); const C = require('../app/core.js');
const S = (weight, reps, x) => Object.assign({ weight, reps }, x || {});
test('why: all target reps → increase by the step (lb / kg)', () => {
  assert.match(C.smartProgression({ last: [S(145, 10), S(145, 10)], target: '8-10', unit: 'lb' }).why, /Completed all 10 target reps.*increase by 5 lb/);
  assert.match(C.smartProgression({ last: [S(60, 10), S(60, 10)], target: '8-10', unit: 'kg' }).why, /increase by 2\.5 kg/);
});
test('why: reps, hard set, careful, long gap, lighter, repeat', () => {
  assert.match(C.smartProgression({ last: [S(145, 10), S(145, 9)], target: '8-10', unit: 'lb' }).why, /add reps up to 10/);
  assert.match(C.smartProgression({ last: [S(60, 10), S(60, 10, { rpe: 10 })], target: '8-10', unit: 'kg' }).why, /very hard \(RPE 10\)/);
  assert.match(C.smartProgression({ last: [S(60, 10), S(60, 10)], target: '8-10', unit: 'kg', style: 'conservative' }).why, /Careful mode/);
  assert.match(C.smartProgression({ last: [S(60, 10)], target: '8-10', unit: 'kg', daysSince: 21 }).why, /21 days/);
  assert.match(C.smartProgression({ last: [S(100, 6), S(100, 5)], prev: [S(100, 7), S(100, 6)], target: '8-12', unit: 'lb' }).why, /two workouts in a row/);
  assert.match(C.smartProgression({ last: [S(100, 6), S(100, 5)], target: '8-12', unit: 'lb' }).why, /short of 8 reps/);
  assert.match(C.smartProgression({ last: [S(0, 15), S(0, 16)], target: '8-15', unit: 'lb' }).why, /add a rep/);
});
