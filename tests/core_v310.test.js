// v3.1.0: technique guide dictionary + movement categories for the library filter
const test = require('node:test'); const assert = require('node:assert');
global.window = global; require('../app/plan.js'); const C = require('../app/core.js'); const G = require('../app/guides.js');
test('at least 80 full guides, every one keyed to a real library exercise and complete', () => {
  const ids = G.ids(); assert.ok(ids.length >= 80, ids.length);
  for (const id of ids) {
    assert.ok(C.EXERCISES[id], 'unknown id ' + id);
    const g = G.find(id); assert.ok(g.full && g.s.length > 30, id);
    assert.ok(g.st.length >= 4, id + ' steps'); assert.ok(g.m.length >= 2 && g.m.length <= 3, id + ' mistakes'); assert.ok(g.sf.length >= 1, id + ' safety');
  }
});
test('every main lift in the built-in library has a full guide (warm-up stretches excepted)', () => {
  const missing = Object.values(C.EXERCISES).filter(e => !e.ext && C.movementOf(e.id) !== 'stretch' && !G.find(e.id)).map(e => e.id);
  assert.deepStrictEqual(missing.filter(id => id !== 'easy-cardio'), []);
});
test('name + alias matching for custom / imported names', () => {
  assert.strictEqual(G.idFor(null, 'RDL'), 'romanian-deadlift');
  assert.strictEqual(G.idFor(null, 'Bench Press'), 'barbell-bench-press');
  assert.strictEqual(G.idFor(null, 'OHP'), 'overhead-press');
  assert.strictEqual(G.idFor(null, "Farmer's carry"), 'farmers-walk');
  assert.strictEqual(G.idFor(null, 'Pull ups'), 'pull-up');
  assert.strictEqual(G.idFor(null, 'Zercher whatever'), null);
});
test('generic fallback is safe and specific to the equipment / movement it knows', () => {
  const g = G.generic({ equipment: 'barbell', pattern: 'hinge' });
  assert.strictEqual(g.full, false); assert.match(g.s, /collars/); assert.ok(g.st.some(s => /hips back/.test(s)));
  assert.ok(g.sf.some(s => /spine neutral/.test(s))); assert.ok(g.m.length === 3);
  const u = G.generic({}); assert.ok(u.s && u.st.length >= 4 && u.sf.length >= 2);
});
test('movement category for every exercise; filterLibrary combines it with the other filters', () => {
  for (const e of Object.values(C.EXERCISES)) assert.ok(C.MOVE_LABEL[C.movementOf(e.id)], e.id);
  assert.strictEqual(C.movementOf('barbell-bench-press'), 'push'); assert.strictEqual(C.movementOf('romanian-deadlift'), 'hinge');
  assert.strictEqual(C.movementOf('lateral-raise'), 'raise'); assert.strictEqual(C.movementOf('barbell-curl'), 'arms');
  const list = C.filterLibrary({ muscle: 'chest', equipment: 'dumbbell', move: 'push' });
  assert.ok(list.length > 2 && list.every(e => e.muscle === 'chest' && e.equipment === 'dumbbell' && C.movementOf(e.id) === 'push'));
  assert.strictEqual(C.filterLibrary({}).length, C.libraryList().length);
});
