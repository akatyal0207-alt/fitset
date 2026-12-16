// v2.3.0 pure-logic tests (gender picture sets). Run: node --test tests/core_v230.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const C = require('../app/core.js');
const APP = path.join(__dirname, '..', 'app');

test('Image sets: default and "x" use the original pictures', () => {
  C.setImageSet(null); assert.match(C.hydrateItem({ id: 'barbell-squat' }).image0, /^images\/exercises\/Barbell_Squat\/0\.jpg$/);
  C.setImageSet('x'); assert.match(C.hydrateItem({ id: 'barbell-squat' }).imageLg1, /^images\/exercises-lg\//);
});
test('Image sets: m/f use their own folder for both sizes; exercises without a picture fall back', () => {
  for (const g of ['m', 'f']) {
    C.setImageSet(g);
    const h = C.hydrateItem({ id: 'barbell-squat' });
    assert.equal(h.image0, `images/exercises-${g}/Barbell_Squat/0.webp`); assert.equal(h.imageLg1, `images/exercises-${g}/Barbell_Squat/1.webp`);
    const other = Object.values(C.EXERCISES).find(e => e.image && !e.ext && !C.GENDER_PICS[g].has(e.image));
    assert.ok(!C.hydrateItem({ id: other.id }).image0.includes('exercises-' + g), 'non-pilot exercise keeps the original');
  }
  C.setImageSet(null);
});
test('Image sets: every listed picture exists on disk (popular lifts, start + end frame, both sets)', () => {
  let n = 0;
  for (const g of ['m', 'f']) for (const u of C.genderPicUrls(g)) { assert.ok(fs.existsSync(path.join(APP, u)), u); n++; }
  assert.ok(n >= 60, n + ' pictures'); assert.ok(C.GENDER_PICS.m.size >= 20 && C.GENDER_PICS.f.size >= 20);
  for (const g of ['m', 'f']) C.GENDER_PICS[g].forEach(img => assert.ok(Object.values(C.EXERCISES).some(e => e.image === img), img + ' is a real exercise'));
});
test('Image sets: not precached by the service worker; cached on view in IMG_CACHE; small (≤ 3 MB both)', () => {
  const sw = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
  assert.ok(!/exercises-[mf]\//.test(sw.split('self.addEventListener')[0]), 'not in the precache lists');
  assert.ok(sw.includes('exercises-(lg|x|m|f)'));
  const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
  assert.ok(size(path.join(APP, 'images/exercises-m')) + size(path.join(APP, 'images/exercises-f')) <= 3 * 1048576);
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'deploy.sh'), 'utf8').includes('exercises-m/*/ app/images/exercises-f/*/'), 'deploy.sh uploads both sets');
});
