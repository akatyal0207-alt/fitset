/* v3.4.2: level-aware weight increments. Default (no level) stays the old 2.5 kg / 5 lb step. */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/core.js');
const S = (w, r) => ({ weight: w, reps: r });

describe('progressStep by level, equipment, unit, history', () => {
  test('default / intermediate barbell matches the old smallest jump', () => {
    assert.equal(C.progressStep({ unit: 'kg' }).step, 2.5);
    assert.equal(C.progressStep({ unit: 'lb' }).step, 5);
    assert.equal(C.progressStep({ unit: 'kg', level: 'intermediate', equipment: 'barbell', liftId: 'barbell-bench-press', sessions: 8 }).step, 2.5);
    assert.equal(C.progressStep({ unit: 'lb', level: 'intermediate', equipment: 'barbell', liftId: 'barbell-squat', sessions: 8 }).step, 5);
    assert.match(C.progressStep({ unit: 'kg', level: 'intermediate' }).label, /Intermediate step: \+2\.5 kg/);
  });

  test('beginner takes a smaller jump where the increment is loadable', () => {
    const dbKg = C.progressStep({ unit: 'kg', level: 'beginner', equipment: 'dumbbell' });
    assert.equal(dbKg.step, 1);
    assert.equal(dbKg.label, 'Beginner step: +1 kg');
    const dbLb = C.progressStep({ unit: 'lb', level: 'beginner', equipment: 'dumbbell' });
    assert.equal(dbLb.step, 2.5);
    assert.equal(dbLb.label, 'Beginner step: +2.5 lb');
    // barbell: smallest plate jump is already 2.5 kg / 5 lb
    assert.equal(C.progressStep({ unit: 'kg', level: 'beginner', equipment: 'barbell', liftId: 'barbell-bench-press' }).step, 2.5);
    assert.equal(C.progressStep({ unit: 'lb', level: 'beginner', equipment: 'barbell', liftId: 'barbell-squat' }).step, 5);
  });

  test('advanced with history can take a larger jump; lower body bigger than upper', () => {
    const bench = C.progressStep({ unit: 'kg', level: 'advanced', equipment: 'barbell', liftId: 'barbell-bench-press', sessions: 8 });
    const squat = C.progressStep({ unit: 'kg', level: 'advanced', equipment: 'barbell', liftId: 'barbell-squat', sessions: 8 });
    assert.equal(bench.step, 5);
    assert.equal(bench.label, 'Advanced step: +5 kg');
    assert.equal(squat.step, 10);
    assert.equal(squat.label, 'Advanced step: +10 kg');
    assert.ok(squat.step > bench.step);
    assert.equal(C.progressStep({ unit: 'lb', level: 'advanced', equipment: 'barbell', liftId: 'barbell-bench-press', sessions: 8 }).step, 10);
    assert.equal(C.progressStep({ unit: 'lb', level: 'advanced', equipment: 'barbell', liftId: 'barbell-squat', sessions: 8 }).step, 20);
  });

  test('few sessions keep the small step even for advanced lifters', () => {
    const few = C.progressStep({ unit: 'kg', level: 'advanced', equipment: 'barbell', liftId: 'barbell-squat', sessions: 1 });
    assert.equal(few.step, 2.5);
    assert.match(few.label, /Early sessions, small step: \+2\.5 kg/);
    const dbFew = C.progressStep({ unit: 'kg', level: 'intermediate', equipment: 'dumbbell', sessions: 2 });
    assert.equal(dbFew.step, 1);
    assert.match(dbFew.label, /Early sessions, small step: \+1 kg/);
  });

  test('dumbbell intermediate with history uses a 2 kg / 5 lb step', () => {
    assert.equal(C.progressStep({ unit: 'kg', level: 'intermediate', equipment: 'dumbbell', sessions: 6 }).step, 2);
    assert.equal(C.progressStep({ unit: 'lb', level: 'intermediate', equipment: 'dumbbell', sessions: 6 }).step, 5);
    assert.equal(C.progressStep({ unit: 'kg', level: 'advanced', equipment: 'kettlebell', sessions: 6 }).step, 2);
  });

  test('example suggestions: bench 60 kg, dumbbell press 16 kg, squat 100 kg (hit target reps)', () => {
    const hit = (w, unit, extra) => C.smartProgression(Object.assign({ last: [S(w, 8), S(w, 8), S(w, 8)], target: '8', unit }, extra));
    const benchB = hit(60, 'kg', { level: 'beginner', equipment: 'barbell', liftId: 'barbell-bench-press', sessions: 8 });
    const benchI = hit(60, 'kg', { level: 'intermediate', equipment: 'barbell', liftId: 'barbell-bench-press', sessions: 8 });
    const benchA = hit(60, 'kg', { level: 'advanced', equipment: 'barbell', liftId: 'barbell-bench-press', sessions: 8 });
    assert.equal(benchB.weight, 62.5); assert.match(benchB.text, /Beginner step: \+2\.5 kg/);
    assert.equal(benchI.weight, 62.5); assert.match(benchI.text, /Intermediate step: \+2\.5 kg/);
    assert.equal(benchA.weight, 65); assert.match(benchA.text, /Advanced step: \+5 kg/);

    const dbB = hit(16, 'kg', { level: 'beginner', equipment: 'dumbbell', liftId: 'incline-dumbbell-press', sessions: 8 });
    const dbI = hit(16, 'kg', { level: 'intermediate', equipment: 'dumbbell', liftId: 'incline-dumbbell-press', sessions: 8 });
    const dbA = hit(16, 'kg', { level: 'advanced', equipment: 'dumbbell', liftId: 'incline-dumbbell-press', sessions: 8 });
    assert.equal(dbB.weight, 17); assert.match(dbB.why, /Beginner step: \+1 kg/);
    assert.equal(dbI.weight, 18); assert.match(dbI.why, /Intermediate step: \+2 kg/);
    assert.equal(dbA.weight, 18); assert.match(dbA.why, /Advanced step: \+2 kg/);

    const sqB = hit(100, 'kg', { level: 'beginner', equipment: 'barbell', liftId: 'barbell-squat', sessions: 8 });
    const sqI = hit(100, 'kg', { level: 'intermediate', equipment: 'barbell', liftId: 'barbell-squat', sessions: 8 });
    const sqA = hit(100, 'kg', { level: 'advanced', equipment: 'barbell', liftId: 'barbell-squat', sessions: 8 });
    assert.equal(sqB.weight, 102.5); assert.match(sqB.text, /Beginner step: \+2\.5 kg/);
    assert.equal(sqI.weight, 102.5); assert.match(sqI.text, /Intermediate step: \+2\.5 kg/);
    assert.equal(sqA.weight, 110); assert.match(sqA.text, /Advanced step: \+10 kg/);
  });
});

describe('existing progression rules are unchanged', () => {
  test('no level passed: 3×10 at 60 kg in 8-10 still suggests 62.5 kg', () => {
    const p = C.smartProgression({ last: [S(60, 10), S(60, 10), S(60, 10)], target: '8-10', unit: 'kg', style: 'normal' });
    assert.equal(p.kind, 'weight'); assert.equal(p.weight, 62.5); assert.equal(p.reps, 8);
    assert.match(p.why, /increase by 2\.5 kg/);
  });
  test('custom step, 14-day rule, conservative, and off are untouched', () => {
    assert.equal(C.smartProgression({ last: [S(60, 10), S(60, 10)], target: '8-10', unit: 'kg', step: 5 }).weight, 65);
    const gap = C.smartProgression({ last: [S(60, 10), S(60, 10)], target: '8-10', unit: 'kg', daysSince: 21 });
    assert.equal(gap.kind, 'repeat');
    assert.match(gap.why, /21 days/);
    const last = [S(60, 10), S(60, 10)];
    assert.equal(C.smartProgression({ last, target: '8-10', unit: 'kg', style: 'conservative' }).kind, 'repeat');
    assert.equal(C.smartProgression({ last, target: '8-10', unit: 'kg', style: 'off' }), null);
  });
  test('overloadSuggestion default weight stays 190 lb; label is added', () => {
    const hit = C.overloadSuggestion([S(185, 10), S(185, 10), S(185, 10)], '8-10', 'lb');
    assert.equal(hit.kind, 'weight'); assert.equal(hit.weight, 190);
    assert.match(hit.message, /try 190 lb next/);
    const mid = C.overloadSuggestion([S(185, 8), S(185, 8), S(185, 9)], '8-10', 'lb');
    assert.equal(mid.kind, 'reps');
  });
  test('block prescription increment is unchanged (not routed through progressStep)', () => {
    assert.equal(C.roundLoad(61.3, 'kg'), 62.5);
    assert.equal(C.blkStep ? C.blkStep('kg') : 2.5, 2.5);
    const lower = C.isLowerLift('barbell-squat'), upper = C.isLowerLift('barbell-bench-press');
    assert.equal(lower, true); assert.equal(upper, false);
  });
});
