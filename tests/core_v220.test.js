// v2.2.0 pure-logic tests. Run: node --test tests/core_v220.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/core.js');
const day = 86400000, iso = ms => new Date(ms).toISOString();

test('F1 auto-backups: keep the newest 3 plus one snapshot per day for the last 14 days', () => {
  const now = Date.UTC(2026, 10, 18, 20), list = [];
  for (let d = 0; d < 30; d++) for (const h of [2, 6]) list.push({ id: `s${d}-${h}`, at: iso(now - d * day - h * 3600000) });
  const { keep, drop } = C.retainSnapshots(list, new Date(now));
  assert.equal(keep.length + drop.length, list.length);
  assert.deepEqual(keep.slice(0, 3).map(x => x.id), ['s0-2', 's0-6', 's1-2']);
  const days = new Set(keep.map(x => C.dayKey(new Date(x.at))));
  assert.ok(days.size >= 14 && days.size <= 15, String(days.size));
  assert.ok(keep.every(x => now - new Date(x.at).getTime() <= 15 * day));
  assert.ok(drop.some(x => x.id === 's29-2'), 'a month-old snapshot is dropped');
});
test('F1 auto-backups: same-day snapshots still roll at 3 (old behaviour kept)', () => {
  const now = Date.UTC(2026, 10, 18, 22);
  const list = [1, 2, 3, 4, 5].map(h => ({ id: 'h' + h, at: iso(now - h * 60000) }));
  assert.deepEqual(C.retainSnapshots(list, new Date(now)).keep.map(x => x.id), ['h1', 'h2', 'h3']);
});
test('F1 backup health + reminder cadence', () => {
  const now = Date.UTC(2026, 10, 18);
  assert.equal(C.backupHealth(null, now).tone, 'none');
  assert.equal(C.backupHealth(iso(now - 3 * day), now).tone, 'ok');
  assert.equal(C.backupHealth(iso(now - 9 * day), now).days, 9);
  assert.equal(C.backupHealth(iso(now - 9 * day), now).tone, 'warn');
  const o = { workouts: 6, lastExportAt: iso(now - 8 * day), workoutsAtExport: 4 };
  assert.equal(C.backupStatus(Object.assign({ remind: 'week' }, o), now).due, true);
  assert.equal(C.backupStatus(Object.assign({ remind: 'month' }, o), now).due, false);
  assert.equal(C.backupStatus(o, now).due, false, 'no remind = the old 30-day rule');
  assert.equal(C.backupStatus({ remind: 'workout', workouts: 5, lastExportAt: iso(now - 3600000), workoutsAtExport: 4 }, now).due, true);
  assert.equal(C.normBackupRemind('nope'), 'week');
});

// ===== F2 Strong / Hevy CSV import =====
const FX = p => require('fs').readFileSync(require('path').join(__dirname, 'fixtures', p), 'utf8');
test('F2 parseCSV: quotes, "" escapes, CRLF, BOM, semicolons', () => {
  const r = C.parseCSV('\uFEFFa,b,c\r\n"x, y","say ""hi""",3\r\n\r\n');
  assert.deepStrictEqual(r.rows, [['a', 'b', 'c'], ['x, y', 'say "hi"', '3']]);
  assert.strictEqual(C.parseCSV('a;b\n1,5;2').delim, ';');
});
test('F2 dates + durations in the formats Strong and Hevy write', () => {
  C.setClockZone('America/Vancouver');
  assert.strictEqual(new Date(C.parseWhen('2026-10-05 18:00:00')).toISOString(), '2026-10-06T01:00:00.000Z'); // PDT
  assert.strictEqual(new Date(C.parseWhen('12 Oct 2026, 17:29')).toISOString(), '2026-10-13T00:29:00.000Z');
  assert.strictEqual(new Date(C.parseWhen('Oct 12, 2026 5:29 PM')).toISOString(), '2026-10-13T00:29:00.000Z');
  C.setClockZone('America/Toronto'); assert.strictEqual(new Date(C.parseWhen('2026-12-01 08:00')).toISOString(), '2026-12-01T13:00:00.000Z'); // EST (winter offset)
  assert.ok(Number.isNaN(C.parseWhen('yesterday')));
  assert.strictEqual(C.parseDur('1h 9m'), 4140); assert.strictEqual(C.parseDur('48m'), 2880); assert.strictEqual(C.parseDur('3600'), 3600);
  C.setClockZone('');
});
test('F2 Strong export: workouts, set types, rest timers + cardio skipped', () => {
  const p = C.parseWorkoutCSV(FX('strong_export.csv'), { unit: 'lb' });
  assert.ok(p.ok); assert.strictEqual(p.format, 'strong'); assert.strictEqual(p.unit, null);
  assert.strictEqual(p.workouts.length, 2);
  const push = p.workouts[0]; assert.strictEqual(push.title, 'Push Day'); assert.strictEqual(push.end - push.start, 65 * 60000);
  assert.strictEqual(push.sets.length, 9); // 4 bench (1 warm-up), 2 OHP, 2 pushdown (1 drop), 1 zercher; rest timer + plank skipped
  assert.deepStrictEqual(push.sets.map(s => s.kind).filter(Boolean), ['warmup', 'drop']);
  assert.strictEqual(push.sets[1].rpe, 8); assert.strictEqual(push.sets[0].u, 'lb');
  assert.deepStrictEqual(p.skipped, { rest: 1, timed: 2, bad: 0 });
  const kg = C.parseWorkoutCSV(FX('strong_semicolon_kg.csv'), { unit: 'kg' });
  assert.ok(kg.ok); assert.strictEqual(kg.workouts[0].sets[0].w, 62.5); assert.strictEqual(kg.workouts[0].sets[0].u, 'kg');
});
test('F2 Hevy export: lbs or kg column, set types, notes-only/timed rows', () => {
  const p = C.parseWorkoutCSV(FX('hevy_export.csv'));
  assert.ok(p.ok); assert.strictEqual(p.format, 'hevy'); assert.strictEqual(p.unit, 'lb');
  assert.strictEqual(p.workouts.length, 2); assert.strictEqual(p.workouts[0].sets.length, 6);
  assert.deepStrictEqual(p.workouts[0].sets.map(s => s.kind), ['warmup', null, 'failure', null, 'drop', null]);
  assert.strictEqual(p.skipped.timed, 1);
  const k = C.parseWorkoutCSV(FX('hevy_export_kg.csv')); assert.strictEqual(k.unit, 'kg'); assert.strictEqual(k.workouts[0].sets[1].u, 'kg');
  assert.ok(!C.parseWorkoutCSV('foo,bar\n1,2').ok);
});
test('F2 name matching: Strong/Hevy names → library, yours first, unknown → new', () => {
  const m = n => C.matchImportName(n, [], null);
  assert.strictEqual(m('Bench Press (Barbell)').id, 'barbell-bench-press');
  assert.strictEqual(m('Bench Press (Dumbbell)').id, 'dumbbell-bench-press');
  assert.strictEqual(m('Squat (Barbell)').id, 'barbell-squat');
  assert.strictEqual(m('Lat Pulldown (Cable)').id, 'lat-pulldown');
  assert.strictEqual(m('Triceps Pushdown (Cable - Straight Bar)').id, 'rope-pushdown');
  assert.strictEqual(m('Romanian Deadlift (Barbell)').id, 'romanian-deadlift');
  assert.strictEqual(m('Seated Leg Curl (Machine)').id, 'seated-leg-curl');
  assert.strictEqual(m('Leg Extension (Machine)').id, 'leg-extension');
  assert.strictEqual(m('Zercher Carry Thing').kind, 'new');
  const mine = [{ id: 'u1', name: 'Bench Press' }, { id: 'u2', name: 'Zercher carry thing' }];
  assert.deepStrictEqual([C.matchImportName('Zercher Carry Thing', mine).id, C.matchImportName('Zercher Carry Thing', mine).kind], ['u2', 'mine']);
  assert.strictEqual(C.matchImportName('Bench Press (Barbell)', [{ id: 'barbell-bench-press', name: 'Barbell Bench Press' }]).kind, 'mine');
  assert.ok(C.importCandidates('Bench Press (Barbell)', [], null).some(c => c.id === 'barbell-bench-press'));
});
test('F2 build + merge: never overwrites, dedupes, importing twice adds nothing', () => {
  const p = C.parseWorkoutCSV(FX('hevy_export.csv'));
  const cur = { exercises: [{ id: 'dumbbell-bench-press', name: 'Dumbbell Bench Press' }], sessions: [{ id: 's1', day: '2026-10-12', started_at: '2026-10-12T16:00:00.000Z' }],
    sets: [{ id: 'x1', session_id: 's1', exercise_id: 'dumbbell-bench-press', weight: 60, unit: 'lb', reps: 10, logged_at: '2026-10-12T19:00:00.000Z' }], bodyweight: [], settings: { unit: 'kg' } };
  const b = C.buildCsvImport(p, cur);
  assert.strictEqual(b.duplicates, 1); // the 60 × 10 you already logged that day
  assert.strictEqual(b.counts.sets, 7); assert.strictEqual(b.counts.workouts, 2);
  const m = C.mergeData(cur, b.data);
  assert.strictEqual(m.data.sets.length, 8); assert.strictEqual(m.data.settings.unit, 'kg');
  assert.ok(m.data.sets.find(s => s.id === 'x1')); // yours untouched
  assert.strictEqual(m.data.sessions.filter(s => s.day === '2026-10-12').length, 1); // joins your session that day
  const again = C.buildCsvImport(p, m.data);
  assert.strictEqual(again.counts.sets, 0); assert.strictEqual(again.duplicates, 8);
  const v = C.validateBackup(Object.assign({ v: 1 }, m.data)); assert.ok(v.ok); assert.strictEqual(v.skipped, 0);
  // a user remap to "new" keeps the source name
  const b2 = C.buildCsvImport(p, { exercises: [], sessions: [], sets: [] }, { map: { 'Lat Pulldown (Cable)': 'new' } });
  assert.ok(b2.data.exercises.some(e => e.name === 'Lat Pulldown (Cable)'));
});

// ===== F3 bigger library =====
test('F3 library: 300+ exercises, each with cues, muscles, level, type, rep range and 2 pictures on disk', () => {
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', 'app');
  const lib = C.libraryList(); assert.ok(lib.length >= 300, 'library ' + lib.length);
  assert.equal(new Set(lib.map(e => e.id)).size, lib.length);
  const ext = lib.filter(e => e.ext); assert.ok(ext.length >= 200);
  const groups = new Set(C.MUSCLE_GROUPS.map(g => g.id));
  for (const e of ext) {
    const m = C.libMeta(e.id), h = C.hydrateItem({ id: e.id });
    assert.ok(e.cues.length >= (e.cat === 'stretch' ? 1 : 2) && e.muscles.length >= 1 && groups.has(e.muscle), e.id);
    assert.ok(m.level >= 1 && m.level <= 3 && m.reps && /compound|isolation/.test(m.type), e.id);
    assert.ok(h.image0.startsWith('images/exercises-x/') && h.imageLg0 === h.image0, e.id);
    for (const f of [h.image0, h.image1]) assert.ok(fs.statSync(path.join(root, f)).size > 2000, e.id + ' ' + f);
  }
  for (const e of lib.filter(x => !x.ext && !x.own)) assert.ok(C.hydrateItem({ id: e.id }).image0.startsWith('images/exercises/'));
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(!/exercises-x\//.test(sw.split('const IMAGES')[1].split('];')[0]), 'library additions are not precached');
  assert.ok(sw.includes("'exlib.js'"), 'exlib.js is in the app shell');
});
test('F3 search + swaps keep the well-known lifts first; stretches stay out of swaps', () => {
  const s = C.searchExercises('bench', [], C.libraryList(), 6); assert.equal(s.lib[0].e.name, 'Barbell Bench Press');
  assert.ok(C.searchExercises('zottman', [], C.libraryList()).lib.some(x => x.e.id === 'zottman-curl'));
  assert.ok(C.libMeta('quad-stretch').stretch);
  assert.ok(!C.alternativesFor('leg-extension', 12).some(e => C.libMeta(e.id).stretch));
  assert.ok(C.filterLibrary({ muscle: 'forearms' }).length >= 8);
  assert.ok(C.filterLibrary({ equipment: 'kettlebell' }).length >= 10);
  const p = C.generateProgram({ days: 3, level: 1, equipment: 'gym' }); assert.ok(p.list.every(d => d.exercises.every(x => !C.EXERCISES[x.id].ext)));
});
test('F3 import matching uses the bigger library (Strong / Hevy names)', () => {
  assert.equal(C.matchImportName('Zottman Curl (Dumbbell)', []).id, 'zottman-curl');
  assert.equal(C.matchImportName('Trap Bar Deadlift', []).id, 'trap-bar-deadlift');
  assert.equal(C.matchImportName('Bench Press (Barbell)', []).id, 'barbell-bench-press');
});

// ===== F4 training blocks =====
const blk = (tpl, lifts, start = '2026-11-16') => C.normBlock({ tpl, start, lifts });
const at = d => new Date(d + 'T12:00:00');
test('F4 5/3/1: waves on a 90% training max, AMRAP last set, deload weeks 4 + 8, max goes up in wave 2', () => {
  const b = blk('w531', [{ id: 'barbell-squat', orm: 300, u: 'lb' }, { id: 'barbell-bench-press', orm: 200, u: 'lb' }]);
  const w = d => C.blockPrescription(b, 'barbell-squat', at(d)).sets.map(s => s.w + 'x' + s.r + (s.amrap ? '+' : ''));
  assert.deepEqual(w('2026-11-18'), ['175x5', '205x5', '230x5+']); // TM 270
  assert.deepEqual(w('2026-11-25'), ['190x3', '215x3', '245x3+']);
  assert.deepEqual(w('2026-12-02'), ['205x5', '230x3', '255x1+']);
  const dl = C.blockPrescription(b, 'barbell-squat', at('2026-12-09')); assert.ok(dl.deload); assert.ok(dl.sets.every(s => !s.amrap));
  assert.equal(C.blockPrescription(b, 'barbell-squat', at('2026-12-16')).tm, 280); // +10 lb lower body
  assert.equal(C.blockPrescription(b, 'barbell-bench-press', at('2026-12-16')).tm, 185); // 180 + 5 upper body
  assert.equal(C.blockWeek(b, at('2027-01-06')).week, 8); assert.ok(C.blockWeek(b, at('2027-01-12')).done);
  assert.equal(C.blockPrescription(b, 'leg-press', at('2026-11-18')), null);
});
test('F4 week tracking: shift repeats / skips weeks, clamps, before start', () => {
  const b = blk('hyper', [{ id: 'barbell-bench-press', orm: 100, u: 'kg' }]);
  assert.equal(C.blockWeek(b, at('2026-11-24')).week, 2);
  assert.equal(C.blockWeek(Object.assign({}, b, { shift: -1 }), at('2026-11-24')).week, 1);
  assert.equal(C.blockWeek(Object.assign({}, b, { shift: 9 }), at('2026-11-24')).week, 6);
  assert.ok(C.blockWeek(b, at('2026-11-10')).before);
  const p = C.blockPrescription(b, 'barbell-bench-press', at('2026-11-24'));
  assert.equal(p.sets.length, 4); assert.ok(p.sets.every(s => s.w === 67.5 && s.r === 10)); assert.match(p.note, /2 reps left/);
  assert.ok(C.blockPrescription(b, 'barbell-bench-press', at('2026-12-22')).deload);
});
test('F4 Beginner Linear: +5/+10 lb per successful session, repeat on a miss, −10% after two misses', () => {
  const b = C.normBlock({ tpl: 'linear', start: '2026-11-16', lifts: [{ id: 'barbell-squat', orm: 225, u: 'lb', start: 135 }, { id: 'barbell-bench-press', orm: 150, u: 'lb', start: 95 }] });
  const s3 = (day, w, r = 5) => [0, 1, 2].map(() => ({ day, w, r }));
  assert.equal(C.blockPrescription(b, 'barbell-squat', at('2026-11-16'), []).sets[0].w, 135);
  assert.equal(C.blockPrescription(b, 'barbell-squat', at('2026-11-18'), s3('2026-11-16', 135)).sets[0].w, 145);
  assert.equal(C.blockPrescription(b, 'barbell-bench-press', at('2026-11-18'), s3('2026-11-16', 95)).sets[0].w, 100);
  const miss = s3('2026-11-16', 135).concat([{ day: '2026-11-18', w: 145, r: 5 }, { day: '2026-11-18', w: 145, r: 3 }, { day: '2026-11-18', w: 145, r: 3 }]);
  const p = C.blockPrescription(b, 'barbell-squat', at('2026-11-20'), miss); assert.equal(p.sets[0].w, 145); assert.match(p.note, /same weight/i);
  const miss2 = miss.concat([{ day: '2026-11-20', w: 145, r: 4 }]);
  assert.equal(C.blockPrescription(b, 'barbell-squat', at('2026-11-23'), miss2).sets[0].w, 130); // 145 × 0.9 → 130
  assert.ok(C.blockPrescription(b, 'barbell-squat', at('2026-12-29'), []).deload);
});
test('F4 blocks: kg rounding, invalid blocks dropped, next-block maxes, backups carry the block', () => {
  assert.equal(C.roundLoad(61.3, 'kg'), 62.5); assert.equal(C.roundLoad(61.3, 'lb'), 60);
  assert.equal(C.normBlock({ tpl: 'nope', start: '2026-11-16', lifts: [{ id: 'x', orm: 1 }] }), null);
  assert.equal(C.normBlock({ tpl: 'w531', start: '2026-11-16', lifts: [{ id: 'x', orm: 0 }] }), null);
  const b = blk('w531', [{ id: 'barbell-squat', orm: 300, u: 'lb' }]);
  const sets = [{ weight: 280, unit: 'lb', reps: 3, logged_at: '2026-12-02T18:00:00Z' }];
  assert.equal(C.nextBlockLifts(b, { 'barbell-squat': sets })[0].orm, 310); // estimate 308 vs +10 → 310
  assert.equal(C.liftE1rm(sets, 'kg').orm > 120, true);
  const cur = { exercises: [], sessions: [], sets: [], settings: {} };
  assert.equal(C.mergeData(cur, { block: b, blocks_done: [{ id: 'old' }] }).data.block.tpl, 'w531');
  assert.equal(C.mergeData(Object.assign({}, cur, { block: blk('hyper', [{ id: 'barbell-squat', orm: 1, u: 'lb' }]) }), { block: b }).data.block.tpl, 'hyper'); // yours wins
});
// ===== F6 starting-weight helper =====
test('F6 starting weights: cautious, scale with body weight + experience, never under the bar, per hand for dumbbells', () => {
  const sw = (id, bw, exp, u = 'lb') => C.startingWeight({ id, bw, exp, u });
  assert.equal(sw('barbell-bench-press', 180, 'new').w, 70);
  assert.ok(sw('barbell-bench-press', 180, 'year').w > sw('barbell-bench-press', 180, 'new').w);
  assert.equal(sw('barbell-bench-press', 100, 'new').w, 45); // never under the empty bar
  assert.equal(sw('barbell-bench-press', 50, 'new', 'kg').w, 20);
  const c = sw('dumbbell-curl', 180, 'new'); assert.ok(c.perHand && c.w >= 5 && c.w % 5 === 0);
  assert.equal(sw('goblet-squat', 180, 'new').perHand, false);
  assert.ok(sw('push-up', 180, 'new').bodyweight);
  const r = sw('leg-press', 180, 'new'); assert.equal(r.r, 8); assert.ok(r.orm > r.w); assert.match(r.note, /estimate/i);
  assert.ok(sw('zottman-curl', 80, 'some', 'kg').w > 0);
});

// ---------------- F5: 14 programs ----------------
test('F5 14 programs: beginner → advanced, gym / home / no equipment, all valid', () => {
  const P = C.PROGRAMS;
  assert.ok(P.length >= 12, 'at least 12');
  assert.equal(new Set(P.map(p => p.key)).size, P.length, 'unique keys');
  for (const lv of [1, 2, 3]) assert.ok(P.filter(p => p.level === lv).length >= 3, 'level ' + lv + ' has 3+');
  assert.ok(P.filter(p => p.equip !== 'gym').length >= 3, '3+ home / no-equipment');
  for (const p of P) {
    assert.equal(p.list.length, p.days, p.key + ' days');
    assert.ok(p.name && p.blurb && [1, 2, 3].includes(p.level) && ['gym', 'home', 'bodyweight'].includes(p.equip), p.key + ' meta');
    if (p.block) assert.ok(C.BLOCK_TEMPLATES[p.block], p.key + ' block ' + p.block);
    for (const d of p.list) {
      assert.ok(d.exercises.length >= 4 && d.exercises.length <= 6, p.key + ' ' + d.title + ' size');
      for (const e of d.exercises) {
        const x = C.EXERCISES[e.id]; assert.ok(x, p.key + ' ' + e.id);
        assert.ok(e.sets >= 1 && C.parseRepTarget(e.reps).min > 0, p.key + ' ' + e.id + ' sets/reps');
        assert.ok(!C.libMeta(e.id).stretch && C.libMeta(e.id).cat !== 'stretch' && x.muscle !== 'cardio', p.key + ' ' + e.id + ' not a warm-up');
        if (p.equip === 'bodyweight') assert.equal(x.equipment, 'bodyweight', p.key + ' ' + e.id + ' needs no gear');
        if (p.equip === 'home') assert.ok(['dumbbell', 'bodyweight'].includes(x.equipment), p.key + ' ' + e.id + ' home gear');
      }
    }
  }
  // the strength programs pair with the right block, and their main lifts are block lifts
  const s5 = P.find(p => p.key === 'str5'), w = P.find(p => p.key === 'w531s');
  assert.equal(s5.block, 'linear'); assert.equal(w.block, 'w531');
  for (const d of w.list) assert.ok(C.BLOCK_TEMPLATES.w531.lifts.includes(d.exercises[0].id), 'main lift ' + d.exercises[0].id);
});

// ---------------- F8: QR code for "Move to a new phone" ----------------
test('F8 qrMatrix: right version, finder patterns, valid format bits, deterministic', () => {
  const q = C.qrMatrix('https://liftlog.deed.page/');
  assert.equal(q.version, 2); assert.equal(q.size, 25); assert.equal(q.modules.length, 25);
  const M = q.modules, fin = (r0, c0) => { for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) { const on = r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4); assert.equal(M[r0 + r][c0 + c], on, `finder ${r0},${c0} @${r},${c}`); } };
  fin(0, 0); fin(0, 18); fin(18, 0);
  for (let i = 8; i < 17; i++) { assert.equal(M[6][i], i % 2 === 0); assert.equal(M[i][6], i % 2 === 0); } // timing
  assert.equal(M[25 - 8][8], true); // dark module
  // the two copies of the 15-bit format info agree and decode to level M + the chosen mask
  let a = 0, b = 0; const bitsA = [], bitsB = [];
  for (let i = 0; i <= 5; i++) bitsA[i] = M[i][8]; bitsA[6] = M[7][8]; bitsA[7] = M[8][8]; bitsA[8] = M[8][7]; for (let i = 9; i < 15; i++) bitsA[i] = M[8][14 - i];
  for (let i = 0; i < 8; i++) bitsB[i] = M[8][25 - 1 - i]; for (let i = 8; i < 15; i++) bitsB[i] = M[25 - 15 + i][8];
  bitsA.forEach((v, i) => { if (v) a |= 1 << i; }); bitsB.forEach((v, i) => { if (v) b |= 1 << i; });
  assert.equal(a, b); const f = (a ^ 0x5412) >> 10; assert.equal(f >> 3, 0, 'level M'); assert.equal(f & 7, q.mask);
  assert.deepEqual(C.qrMatrix('https://liftlog.deed.page/'), q);
  assert.equal(C.qrMatrix('x'.repeat(106)).version, 6); assert.equal(C.qrMatrix('x'.repeat(107)), null, 'too long → null (the app shows the address instead)');
});

// ---------------- hosting: the whole app must fit deed.page's free plan with room to grow ----------------
test('Hosting: app folder ≤ 22 MB (deed.page: 25 MB per site; deploy.sh stops at 24 MB; v2.3.0 adds the gender picture sets)', () => {
  const fs = require('fs'), path = require('path');
  const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
  const total = size(path.join(__dirname, '..', 'app'));
  assert.ok(total <= 22 * 1024 * 1024, `app is ${(total / 1048576).toFixed(2)} MB`);
});
