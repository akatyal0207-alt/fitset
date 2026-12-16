// v2.1.0 pure-logic tests: weight-scaled warm-up ramps + Smart Swap. Run: node --test tests/core_v210.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/core.js');
const fmt = r => r.map(s => `${s.weight}x${s.reps}`).join(' ');

test('warm-ups: heavy barbell lift (3× the bar or more) gets bar×10, 50%×8, 70%×4, 85%×2', () => {
  assert.equal(fmt(C.warmupRamp(135, 'lb')), '45x10 70x8 95x4 115x2');
  assert.equal(fmt(C.warmupRamp(60, 'kg')), '20x10 30x8 42.5x4 50x2');
  const r = C.warmupRamp(315, 'lb'); assert.equal(r[0].label, 'Bar'); assert.equal(r.length, 4);
  assert.ok(r.every(s => s.weight < 315), 'every ramp set is lighter than the work set');
});
test('warm-ups: medium lift gets a shorter low-rep ramp (no bar set)', () => {
  assert.equal(fmt(C.warmupRamp(100, 'lb')), '50x8 75x3');
  assert.equal(fmt(C.warmupRamp(40, "kg")), "20x8 30x3");
});
test('warm-ups: light lift gets just the bar; work weight next to the bar gets none', () => {
  assert.equal(fmt(C.warmupRamp(65, 'lb')), '45x8');
  assert.deepEqual(C.warmupRamp(50, 'lb'), []);
  assert.deepEqual(C.warmupRamp(45, 'lb'), []);
  assert.deepEqual(C.warmupRamp(22.5, 'kg'), []);
  assert.deepEqual(C.warmupRamp(0, 'lb'), []);
});
test('warm-ups: reps fall as weight rises (low-rep ramp to avoid fatigue) and weights are loadable', () => {
  for (const w of [95, 135, 185, 225, 275, 405]) {
    const r = C.warmupRamp(w, 'lb');
    for (let i = 1; i < r.length; i++) { assert.ok(r[i].weight > r[i - 1].weight); assert.ok(r[i].reps <= r[i - 1].reps); }
    assert.ok(r.every(s => s.weight % 5 === 0), `${w}: ${fmt(r)}`);
  }
});
test('smart swap: same primary muscle and movement first (bench → presses, not flies or push-ups)', () => {
  const s = C.smartSwaps('barbell-bench-press', 5);
  assert.ok(s.length >= 3); assert.equal(s[0].why, 'best');
  assert.ok(s.every(a => a.id !== 'barbell-bench-press'));
  assert.ok(s.slice(0, 3).every(a => C.patternOf(a.id) === 'h-push'), s.map(a => a.id).join());
});
test('smart swap: squat → squat patterns, pulldown → vertical pulls', () => {
  assert.ok(C.smartSwaps('barbell-squat', 3).every(a => C.patternOf(a.id) === 'squat'));
  const lp = C.smartSwaps('lat-pulldown', 3);
  assert.ok(lp.every(a => C.patternOf(a.id) === 'v-pull'), lp.map(a => a.id).join());
});
test('smart swap: movement patterns and labels exist; unknown id is safe', () => {
  assert.equal(C.patternOf('barbell-bench-press'), 'h-push');
  assert.equal(C.patternOf('barbell-squat'), 'squat');
  assert.ok(C.PATTERN_LABEL['h-push']);
  assert.deepEqual(C.smartSwaps('no-such-exercise'), []);
});
