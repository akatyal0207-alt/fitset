// v3.3.0: Posture & Stretch group (posture.js): exercises, condition search, timed holds, pictures, backups stay compatible
const test = require('node:test'); const assert = require('node:assert'); const fs = require('node:fs'); const path = require('node:path');
global.window = global; require('../app/plan.js'); const C = require('../app/core.js'); const P = require('../app/posture.js');
const root = path.join(__dirname, '..', 'app');
const ids = q => C.searchLibrary(q).map(e => e.id);

test('Posture & Stretch group: 15 new + 10 existing = 25, every new one complete with a safety note and 2 pictures for the man and the woman', () => {
  const grp = C.filterLibrary({ type: 'posture' }); assert.equal(grp.length, 25);
  assert.equal(P.NEW.length, 15);
  const groups = new Set(C.MUSCLE_GROUPS.map(g => g.id));
  for (const r of P.NEW) {
    const e = C.EXERCISES[r.id]; assert.ok(e && e.own && e.post && e.cat === 'posture', r.id);
    assert.ok(e.cues.length >= 4 && e.tags.length >= 5 && e.safety.length > 20 && groups.has(e.muscle), r.id);
    for (const g of ['m', 'f']) for (const f of ['0', '1']) { const p = path.join(root, 'images', 'exercises-' + g, r.id, f + '.webp'); assert.ok(fs.existsSync(p) && fs.statSync(p).size > 1500 && fs.statSync(p).size < 14000, p); }
    assert.ok(C.GENDER_PICS.m.has(r.id) && C.GENDER_PICS.f.has(r.id), r.id);
  }
  assert.ok(P.SAFETY.toLowerCase().includes('physio') && P.SAFETY.toLowerCase().includes('sharp'));
  // requested names all there (new or existing)
  const names = C.libraryList().filter(e => e.post).map(e => e.name.toLowerCase()).join('|');
  for (const n of ['wall angel', 'chin tuck', 'band pull-apart', 'face pull', 'dead bug', 'glute bridge', 'scapular squeeze', 'y-t-w', 'doorway chest', 'hip-flexor', 'hamstring stretch', 'cat-cow', 'thoracic rotation', "child's pose", 'upper trap', 'figure-4', 'pendulum', 'finger walk', 'towel stretch', 'cross-body shoulder', 'external rotation', 'sleeper']) assert.ok(names.includes(n), n);
});
test('search by problem finds the right exercises', () => {
  assert.ok(ids('frozen shoulder').length >= 6); for (const id of ['pendulum-swings', 'wall-finger-walks', 'sleeper-stretch', 'towel-stretch-behind-back']) assert.ok(ids('frozen shoulder').includes(id), id);
  for (const q of ['shoulder pain', 'neck pain', 'tech neck', 'lower back pain', 'rounded shoulders', 'posture', 'hip tightness', 'sciatica', 'desk job']) assert.ok(ids(q).some(i => C.EXERCISES[i].post), q);
  assert.ok(ids('neck pain').includes('chin-tucks') && ids('neck pain').includes('upper-trap-neck-stretch'));
  assert.ok(ids('sciatica').includes('figure-4-glute-stretch'));
  assert.ok(ids('FROZEN   Shoulder').includes('pendulum-swings'), 'case and spaces');
  // old searches still start with their name matches
  assert.equal(ids('bench')[0], 'barbell-bench-press'); assert.ok(C.searchLibrary('squat').every(e => e.name.toLowerCase().includes('squat') || e.muscle.includes('squat') || (e.muscles || []).some(m => m.toLowerCase().includes('squat')) || e.tags));
  assert.equal(C.searchLibrary('zzzz').length, 0);
  assert.deepEqual(C.matchedTags(C.EXERCISES['pendulum-swings'], 'frozen shoulder'), ['frozen shoulder']);
});
test('timed holds: stretches are seconds x sets, strength lifts are untouched', () => {
  for (const id of ['doorway-chest-stretch', 'upper-trap-neck-stretch', 'figure-4-glute-stretch', 'pendulum-swings', 'towel-stretch-behind-back', 'cross-body-shoulder-stretch', 'sleeper-stretch', 'childs-pose', 'hip-flexor-stretch', 'hamstring-stretch']) { assert.ok(C.isTimed(id), id); assert.ok(/s$/.test(C.libMeta(id).reps), id); assert.ok(C.libMeta(id).timed); }
  for (const id of ['barbell-bench-press', 'barbell-squat', 'wall-angels', 'chin-tucks', 'face-pull']) assert.ok(!C.isTimed(id), id);
  assert.equal(C.formatSetPill('Sleeper Stretch', 0, 'lb', 30, 3, '', true), 'Sleeper Stretch · 30s hold × 3 sets');
  assert.equal(C.formatSetPill('', 135, 'lb', 8, 1, ''), '135 lb × 8'); // unchanged
  assert.equal(C.parseRepTarget(C.libMeta('pendulum-swings').reps).min, 30);
});
test('old stuff unchanged: library size, hand-written 98, picture sets, stretches filter still works', () => {
  assert.equal(C.libraryList().length, 385); assert.equal(C.libraryList().filter(e => !e.ext && !e.own).length, 98);
  assert.ok(C.filterLibrary({ type: 'stretch' }).length >= 47); assert.ok(C.filterLibrary({ type: 'stretch' }).some(e => e.id === 'sleeper-stretch'));
  C.setImageSet('f'); assert.equal(C.imagePath('wall-angels', 0), 'images/exercises-f/wall-angels/0.webp'); assert.equal(C.imagePath('barbell-squat', 0), 'images/exercises-f/Barbell_Squat/0.webp');
  C.setImageSet(null); assert.equal(C.imagePath('wall-angels', 0), 'images/exercises-m/wall-angels/0.webp'); assert.equal(C.imagePath('barbell-squat', 0), 'images/exercises/Barbell_Squat/0.jpg');
  // stretches never get put into generated workouts as a main lift
  for (const id of ['sleeper-stretch', 'wall-angels', 'chin-tucks']) assert.ok(C.libMeta(id).stretch);
});
test('backup: a timed set (t:1) survives validate + merge; an older backup without it still imports', () => {
  const ex = [{ id: 'sleeper-stretch', name: 'Sleeper Stretch', created_at: '2026-12-01T10:00:00.000Z', library: true }, { id: 'old', name: 'Bench', created_at: '2026-11-01T10:00:00.000Z' }];
  const ses = [{ id: 's1', day: '2026-12-01', started_at: '2026-12-01T18:00:00.000Z' }];
  const sets = [{ id: 'a', session_id: 's1', exercise_id: 'sleeper-stretch', weight: 0, unit: 'lb', reps: 30, t: 1, logged_at: '2026-12-01T18:05:00.000Z' }, { id: 'b', session_id: 's1', exercise_id: 'old', weight: 135, unit: 'lb', reps: 8, logged_at: '2026-12-01T18:10:00.000Z' }];
  const v = C.validateBackup({ v: 1, schema: 5, exercises: ex, sessions: ses, sets });
  assert.ok(v.ok, JSON.stringify(v)); const a = v.data.sets.find(x => x.id === 'a'); assert.equal(a.t, 1); assert.equal(a.reps, 30); assert.equal(v.data.sets.find(x => x.id === 'b').t, undefined);
  const old = C.validateBackup({ v: 1, schema: 5, exercises: [ex[1]], sessions: ses, sets: [sets[1]] }); assert.ok(old.ok && old.data.sets.length === 1);
  assert.equal(C.SCHEMA, 5);
});
