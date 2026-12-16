// v3.3.2: Mobility & Recovery routines (additive, no storage change) + library search by problem still works
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/plan.js');

test('seven mobility routines, 4–6 moves each, all from the Posture & Stretch group', () => {
  const rs = C.MOBILITY_ROUTINES;
  assert.equal(rs.length, 7);
  const post = new Set(C.postureIds());
  const ids = new Set();
  for (const r of rs) {
    assert.ok(r.id && r.name && r.blurb && r.mins >= 4 && r.mins <= 8);
    assert.ok(r.moves.length >= 4 && r.moves.length <= 6, r.id + ' move count');
    for (const m of r.moves) {
      assert.ok(post.has(m.id), m.id + ' is in the group');
      assert.ok(C.EXERCISES[m.id], m.id + ' exists');
      assert.ok(+m.sets >= 1 && m.reps, m.id + ' has sets x reps');
      ids.add(m.id);
    }
  }
  assert.ok(ids.size >= 12, 'routines share the group but cover a decent spread');
  assert.ok(rs.some(r => r.id === 'frozen-shoulder' && r.moves.some(m => m.id === 'pendulum-swings')));
});

test('search by problem (frozen shoulder, tech neck) still works without the old chips', () => {
  const fs = C.searchLibrary('frozen shoulder').map(e => e.id);
  assert.ok(fs.includes('pendulum-swings') && fs.includes('sleeper-stretch') && fs.length >= 6);
  const tn = C.searchLibrary('tech neck').map(e => e.id);
  assert.ok(tn.includes('chin-tucks') || tn.includes('upper-trap-neck-stretch'));
});
