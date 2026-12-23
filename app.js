/* FitSet v1.0.3 — today's workout, guided workout mode, fast set logger. All data stays on this device
   (IndexedDB, with a localStorage safety copy). No account, no server, no framework, no build step.
   v1.0.3: gym-test fixes: live volume after editing a done set, rest bar never hides Log set on short phones, gym-name search aliases,
   "Continue training" after Finish, PRs need an earlier workout (day-1 = baseline), snapshot counts incl. warm-ups, bigger tap targets.
   v1.0.2: times follow the device zone (or Settings → Time zone, for phones whose tz rules differ from the browser's, e.g. BC 2026);
   the full backup carries the 3 snapshots (no nesting) and import restores them (Replace / Merge, validated).
   v1.0.0 pillars are marked in the code:
   PILLAR 1 = speed: supersets/circuits (rest after the round), set quick actions + Undo, Repeat This Workout
   PILLAR 2 = data safety: share-sheet backup, rolling 3 local snapshots with 1-tap restore
   PILLAR 3 = analytics: chart tabs (Max Weight / e1RM / Volume), optional RPE/RIR, progressive overload nudge
   PILLAR 4 = body heatmap (front/back SVG), exercise detail sheet
   PILLAR 5 = lock-screen rest timer (Media Session), full offline precache (sw.js), manifest shortcuts
   PILLAR 6 = IndexedDB storage (store.js) with one-time verified migration, import validator with Merge/Replace preview
   v1.0.1 polish + fixes are marked FIX 1..16 and POLISH 1..4 (see README changelog).
   v0.4.0 upgrades are still marked too:
   UPGRADE 1 = storage safeguards (persist(), quota-safe writes, backup reminder)
   UPGRADE 2 = drift-free timestamp timers, Screen Wake Lock, Web Audio chime
   UPGRADE 3 = hardened "Tap or Speak" voice logging with a confirm pill
   UPGRADE 4 = Last time + Copy Last, plate calculator, Warm-up / Failure set types
   UPGRADE 5 = metadata + <noscript> (index.html)
   v1.0.4 = V104 1: in-app "Leave workout?" on back (says what is saved) · V104 2: full-screen lift chart with pinch zoom
            V104 3: tap a PR alert → that lift's chart with the PR highlighted · new Champion Gold logo */
(() => {
  'use strict';
  const C = window.Core;
  const VERSION = '3.8.3'; // keep in sync with index.html ?v= and sw.js VERSION
  const KEY = 'liftlog.v1';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const nowISO = () => new Date().toISOString();
  const fmtN = n => (Math.round(n * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });
  const fmtNum = n => String(Math.round(n * 100) / 100);
  const fmt2 = n => (Math.round(n * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 }); // plates: 1.25 stays 1.25
  const titleCase = s => s.replace(/\s+/g, ' ').trim().replace(/\b([a-z])/g, c => c.toUpperCase());

  // ---------------- icons (inline SVG) ----------------
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    right: '<path d="M9 18l6-6-6-6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="3.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    chart: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    play: '<path d="M7 4.5v15l12.5-7.5z"/>',
    pause: '<rect x="6" y="4.5" width="4" height="15" rx="1.2"/><rect x="14" y="4.5" width="4" height="15" rx="1.2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    flame: '<path d="M12 2.5c.8 3.6 4.8 5.6 4.8 10.6a4.8 4.8 0 0 1-9.6 0c0-2.4 1.3-3.9 2.4-5 .3 1.8 1.3 2.8 2.3 3-1-2.9-.2-5.8.1-8.6z"/>',
    dumbbell: '<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    stretch: '<circle cx="12" cy="5" r="2"/><path d="M12 8v6M12 10l-5-2M12 10l5-2M12 14l-3 6M12 14l3 6"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.4"/>',
    yt: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.3l5 2.7-5 2.7z" fill="currentColor"/>',
    mic: '<rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    speaker: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9.5a3.5 3.5 0 0 1 0 5"/><path d="M16.5 6.5a6.5 6.5 0 0 1 0 11"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    moon: '<path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5.5h3V7a3.5 3.5 0 0 1-3.5 3.5M7 5.5H4V7a3.5 3.5 0 0 0 3.5 3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    next: '<path d="M5 5l9 7-9 7z"/><path d="M18.5 5v14"/>',
    prev: '<path d="M19 5l-9 7 9 7z"/><path d="M5.5 5v14"/>',
    zap: '<path d="M13 2.5 4.5 14H11l-1 7.5L18.5 10H12z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    sparkle: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7.5 3c0 5.4-7.5 10-7.5 10z"/>',
    bed: '<path d="M3 18V7M3 13h18v5M21 13a3 3 0 0 0-3-3h-7v3"/><circle cx="7" cy="10.5" r="1.8"/>',
    scale: '<path d="M12 3v18M5 7h14M5 7l-3 7a3.5 3.5 0 0 0 6 0zM19 7l-3 7a3.5 3.5 0 0 0 6 0z"/>',
    leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19l7-7"/>',
    shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/><path d="M8.8 12.2l2.2 2.2 4.4-4.6"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    bolt: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>',
    copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/>', // v2.2.0
    single: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 10h8M8 14h5"/>', // v2.2.0
  };
  const icon = (n, extra = '') => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" ${extra}>${P[n] || ''}</svg>`;
  const iconFill = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor;stroke:none">${P[n] || ''}</svg>`;
  function paintIcons(root = document) { root.querySelectorAll('i[data-icon]').forEach(i => { if (!i.firstChild) i.innerHTML = icon(i.dataset.icon); }); }

  // ---------------- storage ----------------
  function blankSettings() {
    return { backup_remind: 'week', unit: 'lb', weekly_target: 3, nudge_days: 3, nudge_enabled: true, plan_days: 5, plan_chosen: false, rest_secs: 90,
      theme: 'dark', haptics: true, goal: null, level: null, onboarded: false, sound: true,
      effort: 'off', lockscreen: false, tz: '',
      bar_lb: 45, bar_kg: 20, plates_lb: C.SPEC_PLATES.lb.slice(), plates_kg: C.SPEC_PLATES.kg.slice(), meas_unit: 'in', prog_style: 'normal', favs: [], gender: null, accent: null, look_asked: false, install_dismissed: false }; // v3.1.1 install hint · v2.3.0 look: gender 'm'|'f'|'x'|null, accent null = Classic // v1.1.0 FEATURE 4/8 · v1.0.2 tz: '' = device zone · PILLAR 3: 'off' | 'rpe' | 'rir' · PILLAR 5: lock-screen rest timer (opt-in)
  }
  function blank() {
    return { v: 1, schema: C.SCHEMA, exercises: [], sessions: [], sets: [], bodyweight: [], planCustom: {}, routines: [], measurements: [], checkins: {}, settings: blankSettings(), meta: { currentEx: null, backup: blankBackup(), rev: 0 } };
  }
  // UPGRADE 1: backup bookkeeping (optional; filled in for older data by migrate)
  function blankBackup() { return { since: nowISO(), lastExportAt: null, workoutsAtExport: 0, snoozeUntil: null };
  }
  let migrated = false;
  function migrate(d) {
    d.settings = Object.assign(blankSettings(), d.settings || {});
    d.settings.backup_remind = C.normBackupRemind(d.settings.backup_remind); // v2.2.0
    if (d.settings.wo_view && (typeof d.settings.wo_view !== 'object' || Array.isArray(d.settings.wo_view))) delete d.settings.wo_view; // v2.2.0 F7
    if (d.snapshots) delete d.snapshots; // v1.0.2: snapshots live in their own store, never inside the data
    if (typeof d.settings.tz !== 'string' || !C.zoneOk(d.settings.tz)) d.settings.tz = '';
    d.meta = d.meta || {};
    d.bodyweight = d.bodyweight || [];
    d.planCustom = d.planCustom || {};
    d.exercises = d.exercises || []; d.sessions = d.sessions || []; d.sets = d.sets || [];
    // v0.2 users already picked a plan: don't make them onboard again
    if (!d.schema || d.schema < 3) { if (d.settings.plan_chosen) d.settings.onboarded = true; d.schema = 3; migrated = true; }
    // UPGRADE 1/4 (v0.4.0, schema 4): only NEW optional fields. v0.3.1 data and old backups load unchanged.
    if (d.schema < 4) { d.schema = 4; migrated = true; }
    // PILLAR 3/6 (v1.0.0, schema 5): optional rpe / rir on sets, meta.rev save counter. Older data loads unchanged.
    if (d.schema < 5) { d.schema = 5; migrated = true; }
    d.settings.effort = C.normEffortMode(d.settings.effort); d.settings.lockscreen = d.settings.lockscreen === true;
    d.meta.rev = +d.meta.rev || 0;
    for (const s of d.sets) {
      const r = C.normRpe(s.rpe), q = C.normRir(s.rir);
      if (r == null) delete s.rpe; else s.rpe = r;
      if (q == null) delete s.rir; else s.rir = q;
      if (s.rpe != null && s.rir != null) delete s.rir; // one effort value per set
    }
    const wo = d.meta.workout;
    if (wo && wo.custom && !(wo.custom.exercises && wo.custom.exercises.length)) delete wo.custom;
    d.meta.backup = Object.assign(blankBackup(), d.meta.backup || {});
    for (const s of d.sets) { const k = C.normKind(s.kind); if (k) s.kind = k; else if ('kind' in s) delete s.kind; } // set type: 'warmup' | 'failure' | none
    if (d.meta.rest && !(d.meta.rest.end > 0)) delete d.meta.rest;
    // v1.1.0 (still schema 5): only NEW optional data. Older data and backups load unchanged.
    d.routines = (Array.isArray(d.routines) ? d.routines : []).map(C.normRoutine).filter(Boolean); // FEATURE 5
    d.measurements = (Array.isArray(d.measurements) ? d.measurements : []).map(C.normMeasurement).filter(Boolean); // FEATURE 8
    d.checkins = C.normCheckins(d.checkins);
    if (d.block != null) { const nb = C.normBlock(d.block); if (nb) d.block = nb; else delete d.block; } // v2.2.0 FEATURE 4 (optional)
    if (d.blocks_done != null && !Array.isArray(d.blocks_done)) delete d.blocks_done;
    const st = d.settings;
    st.bar_lb = C.normBar(st.bar_lb, 'lb'); st.bar_kg = C.normBar(st.bar_kg, 'kg'); // FEATURE 4
    st.plates_lb = C.normPlates(st.plates_lb, 'lb'); st.plates_kg = C.normPlates(st.plates_kg, 'kg');
    st.meas_unit = st.meas_unit === 'cm' ? 'cm' : 'in';
    for (const e of d.exercises) { // FEATURE 2/6: remembered rest + notes per exercise
      if (e.rest != null && !(+e.rest >= 15 && +e.rest <= 900)) delete e.rest;
      if (e.note != null && typeof e.note !== 'string') delete e.note;
    }
    if (d.meta.wuq && !(d.meta.wuq.sets && d.meta.wuq.sets.length)) delete d.meta.wuq;
    // v2.0.0 (still schema 5): progression style, favourites, per-exercise rep range. Only additions.
    st.prog_style = C.normProgStyle(st.prog_style); // users who never chose get 'normal'
    st.weekly_target = C.normWeeklyTarget(st.weekly_target); // keeps any saved 1–7, else 3
    st.favs = Array.isArray(st.favs) ? [...new Set(st.favs.filter(x => typeof x === 'string'))] : [];
    for (const e of d.exercises) { if (e.rep_range != null) { const r = C.normRepRange(e.rep_range); if (r) e.rep_range = r; else delete e.rep_range; } }
    if (d.meta.qlss && !(Array.isArray(d.meta.qlss.ids) && d.meta.qlss.ids.length)) delete d.meta.qlss;
    return d;
  }
  function parseDb(raw) {
    try {
      const d = raw ? JSON.parse(raw) : null;
      if (d && d.v === 1) return migrate(d);
    } catch (e) { console.warn('load failed', e); }
    return blank();
  }
  // PILLAR 6: storage engine (store.js). The in-memory db stays synchronous; boot() fills it once storage is open.
  const Store = window.LLStore;
  let db = blank(), storageInfo = { engine: 'ls' };
  // UPGRADE 1: every write is try/catch'd (C.safeWrite / IndexedDB errors). A full (QuotaExceededError) or blocked
  // storage never crashes the app: the data stays in memory and we ask the user to download a backup.
  let saveWarnAt = 0;
  function warnStorage(quota, err) {
    console.warn('FitSet: save failed', err && err.name);
    if (Date.now() - saveWarnAt > 15000) {
      saveWarnAt = Date.now();
      toast(quota ? 'Phone storage is full, so this may not be kept. Download a backup now.' : 'This browser is blocking storage. Download a backup to keep your sets.', 'Back up', () => { toastLockUntil = 0; downloadBackup(); }, 9000, true);
    }
  }
  Store.onError = (err, where, mirrorOk) => { // FIX 13: IndexedDB hiccup but the localStorage copy saved → data is safe, no scary toast
    if (where === 'idb' && mirrorOk) { console.warn('FitSet: IndexedDB write failed, localStorage copy kept', err && err.name); return; }
    warnStorage(C.isQuotaError(err), err);
  };
  function save() {
    db.meta.rev = (+db.meta.rev || 0) + 1; db.meta.savedAt = nowISO(); // PILLAR 6: newest copy wins at startup
    const r = Store.write(JSON.stringify(db), db.meta.rev);
    if (!r.ok) warnStorage(r.quota, r.error);
    syncNudgeState();
    return r.ok;
  }
  // UPGRADE 1: ask the browser to keep our storage, so iOS Safari / Chrome don't silently clear it when space runs low.
  // Runs after the first logged set or settings change of a session. persisted() is checked every time (no prompt);
  // persist() is called at most once a week (Firefox shows a prompt; Chrome decides silently).
  let persistTried = false;
  async function ensurePersist() {
    if (persistTried) return; persistTried = true;
    const st = navigator.storage;
    if (!st || typeof st.persisted !== 'function') return;
    try {
      const m = db.meta.persist || (db.meta.persist = {});
      if (await st.persisted()) { persistState = 'protected'; paintPersist(); if (!m.granted) { m.granted = true; save(); } return; }
      if (typeof st.persist !== 'function') return;
      if (m.askedAt && Date.now() - new Date(m.askedAt).getTime() < 7 * 86400000) return;
      m.askedAt = nowISO(); m.granted = !!(await st.persist()); save();
      if (m.granted) persistState = 'protected';
      renderPersistStatus();
    } catch (e) { console.warn('FitSet: persist() failed', e && e.name); }
  }

  // ---------------- queries ----------------
  const S = () => db.settings;
  const U = () => db.settings.unit;
  const exById = id => db.exercises.find(e => e.id === id);
  const w = set => C.convert(set.weight, set.unit || 'lb', U());
  const setsOf = exId => db.sets.filter(s => s.exercise_id === exId).sort((a, b) => a.logged_at.localeCompare(b.logged_at));
  const lastSetOf = exId => { const a = setsOf(exId); return a[a.length - 1] || null; };
  // UPGRADE 4: the reference for progressive overload is your last WORKING set (warm-ups skipped)
  const lastWorkingSetOf = exId => { const a = C.workingSets(setsOf(exId)); return a[a.length - 1] || null; };
  const sessionSets = sid => db.sets.filter(s => s.session_id === sid).sort((a, b) => a.logged_at.localeCompare(b.logged_at));
  const sessionsSorted = () => [...db.sessions].sort((a, b) => b.started_at.localeCompare(a.started_at));
  const todaySessions = () => { const k = C.dayKey(nowDate()); return db.sessions.filter(s => (s.day || C.dayKey(s.started_at)) === k); };
  const keptSessionIds = () => {
    const ids = new Set();
    for (const k of (Array.isArray(db.meta.unfinished_kept) ? db.meta.unfinished_kept : [])) {
      if (k && Array.isArray(k.session_ids)) k.session_ids.forEach(id => ids.add(id));
      else if (k && k.wo) staleWorkoutSessions(k.wo).forEach(s => ids.add(s.id));
    }
    return ids;
  };
  const todaySession = () => {
    const list = todaySessions();
    if (!list.length) return undefined;
    const skip = keptSessionIds();
    return list.find(s => !s.ended_at && !skip.has(s.id)) || list.filter(s => !skip.has(s.id)).slice(-1)[0] || list[list.length - 1];
  };
  const sessionDate = s => new Date(s.started_at);
  function ensureTodaySession(opts) {
    const forceNew = !!(opts && opts.forceNew);
    const aw = activeWorkout();
    if (aw && aw.resumed) { // v3.7.1: sessions of the resumed earlier-day workout
      const list = woSessionsFor(aw);
      let s = list.find(x => !x.ended_at) || (forceNew ? null : list[list.length - 1]);
      if (!s) { s = { id: uid(), day: aw.day, started_at: nowISO() }; db.sessions.push(s); }
      return s;
    }
    const skipKept = keptSessionIds();
    let s = forceNew ? null : todaySessions().find(x => !x.ended_at && !skipKept.has(x.id));
    if (!s && !forceNew) s = todaySession();
    if (s && skipKept.has(s.id)) s = null; // v3.8.2: never log a new workout's sets into a kept unfinished session saved beside it
    if (!s || (forceNew && s.ended_at)) {
      s = { id: uid(), day: woDayKey(), started_at: nowISO() }; // v3.7.1: resumed earlier-day workout keeps its own day
      db.sessions.push(s);
    }
    return s;
  }
  // ---------------- v3.7.1 ----------------
  // Bug 1: a NEW workout started after an earlier workout was already finished today only sees sets logged for itself
  // (sessions started at/after this workout began). Sets from the earlier finished workout stay in History but never
  // show as ticked rows or add to this workout's live volume. wo.fresh is saved inside db.meta.workout (no new keys).
  function woSessionsFor(wo) {
    let list = wo && wo.resumed ? db.sessions.filter(x => (x.day || C.dayKey(x.started_at)) === wo.day) : todaySessions();
    { const skip = keptSessionIds(); if (skip.size) list = list.filter(x => !skip.has(x.id)); } // v3.8.2: kept unfinished sessions saved beside this workout are not part of it
    if (!wo || !wo.fresh || !wo.started_at) return list;
    // sessions that were already finished when this workout started are excluded (by id; clock-independent)
    const prior = new Set(Array.isArray(wo.prior) ? wo.prior : []);
    if (Array.isArray(wo.prior)) return list.filter(x => !prior.has(x.id));
    return list.filter(x => !x.ended_at || String(x.started_at) >= String(wo.started_at));
  }
  const woSession = wo => { const list = woSessionsFor(wo); return list.find(x => !x.ended_at) || list[list.length - 1]; };
  // v3.8.2: every NEW workout object (empty workout, path, routine, mobility, repeat) starts clean, like startWorkout's own:
  // sessions already finished today, and kept unfinished sessions, are "prior" and never show as ticked rows or add volume.
  function markFreshWorkout(wo) {
    const skip = keptSessionIds();
    const prior = todaySessions().filter(x => x.ended_at || skip.has(x.id));
    if (prior.length) { wo.fresh = true; wo.prior = prior.map(x => x.id); }
    return wo;
  }
  // v3.8.2: the open session that belongs to the active workout (never a kept unfinished session saved beside it)
  function openSessionForWorkout(woNow) {
    const skip = keptSessionIds();
    const list = woNow ? woSessionsFor(woNow) : todaySessions();
    return list.find(x => !x.ended_at && !skip.has(x.id));
  }
  // Bug 2: an unfinished workout left over from an earlier day (db.meta.workout kept, never finished). Before v3.7.1,
  // starting today's workout silently replaced it.
  function staleWorkout() {
    const wo = db.meta.workout, todayK = C.dayKey(nowDate());
    return wo && !wo.finished && !wo.showSummary && !wo.resumed && wo.day && wo.day < todayK ? wo : null;
  }
  function staleWorkoutSessions(wo) {
    if (!wo) return [];
    return db.sessions.filter(x => (x.day || C.dayKey(x.started_at)) === wo.day && !x.ended_at);
  }
  const staleWorkoutSets = wo => staleWorkoutSessions(wo).flatMap(x => sessionSets(x.id));
  function staleWorkoutTitle(wo) {
    const t = staleWorkoutSessions(wo).map(x => x.title).find(Boolean);
    return t || (wo.custom && wo.custom.title) || (dayPlan(wo.dow != null ? wo.dow : new Date(wo.day + 'T12:00:00').getDay()) || {}).title || 'Workout';
  }
  const staleDayLabel = wo => fmtDate(wo.day + 'T12:00:00', { weekday: 'short', month: 'short', day: 'numeric' });
  // Saved (kept) unfinished workouts live in db.meta.unfinished_kept: a NEW optional field inside meta.
  const keptUnfinished = () => (Array.isArray(db.meta.unfinished_kept) ? db.meta.unfinished_kept : []).filter(k => k && k.wo && k.wo.day);
  const keptKey = k => (k && (k.keep_id || (k.wo && (k.wo.started_at || k.wo.day)))) || '';
  function sessionsForKept(k) {
    if (k && Array.isArray(k.session_ids) && k.session_ids.length) return db.sessions.filter(s => k.session_ids.includes(s.id));
    return k && k.wo ? staleWorkoutSessions(k.wo) : [];
  }
  function keepStaleWorkout(wo) {
    const sessions = (wo && wo.day === C.dayKey(nowDate()) ? woSessionsFor(wo) : staleWorkoutSessions(wo)).filter(s => !s.ended_at);
    const ids = sessions.map(s => s.id);
    const keep_id = (wo && wo.started_at) || (wo && wo.day) || nowISO();
    const list = keptUnfinished().filter(k => keptKey(k) !== keep_id && !(k.wo && wo && k.wo.day === wo.day && k.wo.started_at === wo.started_at));
    list.push({ wo: JSON.parse(JSON.stringify(wo)), kept_at: nowISO(), keep_id, session_ids: ids });
    db.meta.unfinished_kept = list;
  }
  function sessionDurationMs(s) {
    if (!s) return 0;
    if (typeof s.duration_ms === 'number' && Number.isFinite(s.duration_ms) && s.duration_ms >= 0) return s.duration_ms;
    if (s.ended_at) return Math.max(0, new Date(s.ended_at) - new Date(sessionStartFor(s)));
    return 0;
  }
  const pluralize = (n, w, many) => `${n} ${n === 1 ? w : (many || w + 's')}`; // v3.6.0 item 12: "1 set", "2 sets"
  const setsLabel = list => C.setsLabel(list); // FIX 15: "3 sets + 1 warm-up" everywhere (sets = working sets)
  const isDone = sess => C.isCompletedSession(sess, sessionSets(sess.id), C.dayKey(nowDate())); // FIX 5
  const completedSessions = () => sessionsSorted().filter(isDone);
  const finishedDates = () => completedSessions().map(sessionDate); // v3.6.0 item 7: the weekly ring / streak count finished workouts only
  function cleanupSession(sid) { if (!db.sets.some(s => s.session_id === sid)) db.sessions = db.sessions.filter(s => s.id !== sid); }
  function mainLifts(sid, n = 2) {
    const cnt = {};
    for (const s of sessionSets(sid)) cnt[s.exercise_id] = (cnt[s.exercise_id] || 0) + 1;
    return Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => exById(id)?.name).filter(Boolean);
  }
  function bestSetOf(sid) {
    let best = null;
    for (const s of C.workingSets(sessionSets(sid))) if (!best || C.e1rm(w(s), s.reps) > C.e1rm(w(best), best.reps)) best = s;
    return best;
  }
  // v3.3.0: Posture & Stretch holds are saved as an ordinary set (weight 0, reps = seconds held) plus an extra flag t:1, so old
  // data, backups and every older screen keep working. Timed sets show as "30s".
  const isTimedEx = id => { if (!id) return false; if (C.EXERCISES[id]) return !!C.EXERCISES[id].timed; const l = libIdFor(id); return !!(l && C.EXERCISES[l].timed); };
  const fmtHold = sec => { sec = Math.round(+sec) || 0; return sec >= 120 && sec % 60 === 0 ? `${sec / 60} min` : `${sec}s`; };
  const setLabel = s => s && s.t ? fmtHold(s.reps) : `${fmtN(w(s))}×${s.reps}`;
  // UPGRADE 4: W / F badges. Warm-ups show "W" instead of a number; failure sets keep their number plus an "F" tag.
  const setLabelK = s => setLabel(s) + (C.normKind(s.kind) === 'failure' ? ' F' : '');
  function setChips(list, cls = 'set', tag = 'button') {
    let n = 0;
    return list.map(s => {
      const k = C.normKind(s.kind), pr = isPR(s);
      const num = k === 'warmup' ? '<span class="n k-w" title="Warm-up set">W</span>' : `<span class="n">${++n}</span>`;
      const ftag = k === 'failure' ? '<span class="ktag k-f" title="Taken to failure">F</span>' : k === 'drop' ? '<span class="ktag k-d" title="Drop set">D</span>' : '';
      const eff = effortText(s); // PILLAR 3: "@8" (RPE) or "2 RIR"
      const base = (k === 'warmup' ? 'Warm-up set ' + setLabel(s) : 'Set ' + n + ' ' + setLabel(s) + (k === 'failure' ? ' to failure' : '')) + (pr ? ', new personal record' : '');
      const aria = (k || eff || pr) ? ' aria-label="' + esc(base + (eff ? ', ' + effortSpoken(s) : '')) + '"' : '';
      const tray = tag === 'button' ? ` aria-expanded="${trayFor === s.id}" aria-controls="tray-${s.id}"` : ''; // PILLAR 1: quick-action tray
      return `<${tag}${tag === 'button' ? ' type="button"' : ''} class="${cls}${pr ? ' pr' : ''}${k ? ' is-' + k : ''}${trayFor === s.id && tag === 'button' ? ' sel' : ''}" data-set="${s.id}"${aria}${tray}>${num}${esc(setLabel(s))}${eff ? `<small class="eff">${esc(eff)}</small>` : ''}${ftag}${pr ? '<b class="pr-new" aria-hidden="true">NEW PR</b>' : ''}</${tag}>`;
    }).join('');
  }
  // PILLAR 3: effort labels
  const effortText = s => (s.rpe != null ? '@' + s.rpe : s.rir != null ? s.rir + ' RIR' : '');
  const effortSpoken = s => (s.rpe != null ? 'RPE ' + s.rpe : s.rir != null ? s.rir + ' reps in reserve' : '');
  function addExercise(name) { const ex = { id: uid(), name: titleCase(name), created_at: nowISO() }; db.exercises.push(ex); return ex; }
  function relDays(d) { const n = C.daysBetween(d, nowDate()); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; }
  // v1.0.2: dates/times of each timestamp come from the DEVICE's own zone (no timeZone option, no offsets), unless the
  // user picked a zone in Settings → Time zone (for phones whose time-zone rules differ from the browser's, e.g. BC 2026).
  const zoneOpt = o => (C.clockZone() ? Object.assign({}, o, { timeZone: C.clockZone() }) : o);
  const fmtDate = (d, opt) => new Date(d).toLocaleDateString(undefined, zoneOpt(opt || { weekday: 'short', month: 'short', day: 'numeric' }));
  const fmtTime = d => new Date(d).toLocaleTimeString([], zoneOpt({ hour: 'numeric', minute: '2-digit' }));
  function nowDate() { return (typeof window !== 'undefined' && window.__liftlogNow != null) ? new Date(window.__liftlogNow) : new Date(); }
  const planDays = () => C.normalizePlanDays(S().plan_days);
  const dayPlan = dow => applyBlock(C.planForWeekday(dow, planDays(), db.planCustom)); // v2.2.0: + training block targets
  const todayPlan = () => dayPlan(nowDate().getDay());
  // PILLAR 1: "Repeat This Workout" puts a custom exercise list into today's active workout (db.meta.workout.custom)
  function hydrateCustom(x) {
    const lib = C.EXERCISES[x.id] ? C.hydrateItem({ id: x.id, sets: x.sets, reps: x.reps }) : null;
    const mine = exById(x.id);
    return Object.assign(lib || { id: x.id, muscle: '', muscles: [], cues: [], mistakes: [], videos: [] },
      { name: (mine && mine.name) || (lib && lib.name) || x.name || 'Exercise', sets: x.sets, reps: x.reps, prefill: x.prefill || null, superset: x.superset || null });
  }
  function customDay(wo) {
    const day = { title: wo.custom.title || 'Repeat workout', exercises: wo.custom.exercises.map(hydrateCustom), warmup: [], rest: false, recovery: false, focus: [], note: '',
      weekday: wo.dow, dayName: C.DOW_NAMES[wo.dow], dayShort: C.DOW_SHORT[wo.dow], custom: true };
    return wo.custom.mobility ? day : applyBlock(day); // v3.3.2: mobility routines skip the lifting block
  }
  const homeDay = () => { const wo = activeWorkout(); return wo && !wo.showSummary && wo.custom ? customDay(wo) : todayPlan(); };
  const ssGroups = day => C.supersetGroups((day.exercises || []).map(e => e.superset)); // PILLAR 1
  const ssName = g => (g.type === 'circuit' ? 'Circuit ' : 'Superset ') + g.letter;
  const fullRest = () => S().rest_secs || 90;
  function dayRaw(weekday) {
    const pd = String(planDays());
    const cur = db.planCustom[pd] && (db.planCustom[pd][String(weekday)] || db.planCustom[pd][weekday]);
    if (cur) return JSON.parse(JSON.stringify(cur));
    return C.rawSlotsFromDay(C.templateDay(planDays(), weekday));
  }
  function saveDayRaw(weekday, raw) { const pd = String(planDays()); db.planCustom[pd] = db.planCustom[pd] || {}; db.planCustom[pd][String(weekday)] = raw; save(); }
  function ensureExercise(planEx) {
    let e = db.exercises.find(x => x.id === planEx.id);
    if (e) return e;
    e = db.exercises.find(x => C.normName(x.name) === C.normName(planEx.name));
    if (e) return e;
    e = { id: planEx.id, name: planEx.name, created_at: nowISO(), library: true };
    db.exercises.push(e);
    return e;
  }
  const dbExFor = planEx => db.exercises.find(x => x.id === planEx.id || C.normName(x.name) === C.normName(planEx.name));
  function planSlotFor(exId) {
    const day = homeDay(), ex = exById(exId);
    if (!ex || !day.exercises) return null;
    return day.exercises.find(p => p.id === exId || C.normName(p.name) === C.normName(ex.name)) || null;
  }
  const workingSets = C.workingSets; // UPGRADE 4: warm-ups excluded from volume, muscle metrics, 1RM and PRs
  function prevSessionSets(exId) {
    const todayIds = new Set(todaySessions().map(x => x.id));
    const sets = workingSets(setsOf(exId)).filter(s => !todayIds.has(s.session_id));
    if (!sets.length) return [];
    const lastSid = sets[sets.length - 1].session_id;
    return sets.filter(s => s.session_id === lastSid);
  }
  // v3.8.3: ONE source for "last time" in a workout: the working sets of this exercise from the most recent
  // FINISHED session that contains it. Earlier finished sessions from today count too (the older prevSessionSets skipped
  // all of today). The active workout's own unfinished session(s) and kept unfinished sessions never count as "last time".
  function lastTimeSets(exId) {
    if (!exId) return [];
    const wo = activeWorkout();
    const own = new Set(wo && !wo.showSummary ? woSessionsFor(wo).filter(x => !x.ended_at).map(x => x.id) : []);
    const kept = keptSessionIds();
    const todayK = C.dayKey(nowDate());
    const fin = db.sessions.filter(x => !own.has(x.id) && !kept.has(x.id) && (x.ended_at || (x.day || C.dayKey(x.started_at)) < todayK));
    const byId = new Map(fin.map(x => [x.id, x]));
    const sets = workingSets(setsOf(exId)).filter(x => byId.has(x.session_id));
    if (!sets.length) return [];
    const when = x => String(x.ended_at || x.started_at || '');
    let lastSid = null, lastT = '';
    for (const x of sets) { const t = when(byId.get(x.session_id)); if (lastSid == null || t >= lastT) { lastSid = x.session_id; lastT = t; } }
    return sets.filter(x => x.session_id === lastSid);
  }
  const doneTodayFor = planEx => { const e = dbExFor(planEx); if (!e) return 0; return todaySessions().reduce((a, t) => a + workingSets(sessionSets(t.id)).filter(s => s.exercise_id === e.id).length, 0); };
  const libFor = e => C.EXERCISES[e.id] || C.hydrateItem({ id: e.id }) || null;
  const muscleClass = m => 'm-' + String(m || '').toLowerCase().replace(/[^a-z]/g, '');
  const mchip = (m, label) => `<span class="mchip ${muscleClass(m)}"><i></i>${esc(label || cap(m))}</span>`;
  const cap = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
  function formAnim(ex, cls, zoomable = true) {
    if (!ex || !ex.image0) return '';
    // v3.3.1: the 15 new Posture & Stretch moves (`own`) loop as a gentle CSS clip between the two existing frames
    const clip = !!(ex.own && !ex.still);
    const z = zoomable ? ` data-zoom="${esc(ex.id)}" role="button" tabindex="0" aria-label="Enlarge ${esc(ex.name)} form picture"` : ' aria-hidden="true"';
    return `<span class="form-anim${ex.still ? ' still' : ''}${clip ? ' clip' : ''}${cls ? ' ' + cls : ''}"${z} data-ph="${esc(ex.name || '')}"><img class="f0" src="${esc(ex.image0)}" alt="" loading="lazy" decoding="async"><img class="f1" src="${esc(ex.image1)}" alt="" loading="lazy" decoding="async">${zoomable ? `<span class="zoom">${icon('expand')}</span>` : ''}</span>`;
  }
  function watchBtn(ex) {
    const v = (ex && ex.videos || []).filter(Boolean)[0];
    return v ? `<a class="watch-btn" href="${esc(v)}" target="_blank" rel="noopener" data-watch="1">${icon('yt')}Watch</a>` : '';
  }
  const fmtMMSS = sec => { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
  function fmtDuration(ms) {
    const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
    return h ? (h + ':' + String(m % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')) : (m + ':' + String(s % 60).padStart(2, '0'));
  }
  const srText = e => `${e.sets} set${+e.sets === 1 ? '' : 's'} × ${e.reps}${/^\d+(-\d+)?$/.test(String(e.reps)) ? ' reps' : ''}`;
  let ringN = 0; // v2.4.0: every ring gets its own gradient id (two rings on Home shared id="rg")
  const ringSVG = (pct, size = 64, stroke = 7, color = null) => {
    const gid = 'rg' + (++ringN > 1 ? ringN : ''); if (color == null) color = `url(#${gid})`;
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(1, pct)));
    return `<svg viewBox="0 0 ${size} ${size}"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d399" style="stop-color:var(--accent-t)"/><stop offset="1" stop-color="#059669" style="stop-color:var(--accent2)"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--card3)" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/></svg>`;
  };
  const buzz = (p = 12) => { if (S().haptics !== false && navigator.vibrate && !(navigator.userActivation && !navigator.userActivation.hasBeenActive)) try { navigator.vibrate(p); } catch (e) { /* ignore */ } };

  // ---------------- navigation (history-backed, so phone back closes the top view) ----------------
  // Every history entry carries {d: depth, v: view, a: arg, layer?}. Layers (sheet, viewer, workout, onboarding steps)
  // push an entry; popstate closes any layer deeper than the entry we land on and shows that entry's view.
  const NAV = { view: 'home', arg: null, layers: [] };
  const TAB_VIEWS = ['plan', 'history', 'settings'];
  let backQueued = 0, backTimer = null, backInFlight = false, backSafety = null;
  let navSweep = false; // V104 1: true while Home / a tab closes every layer at once (not a "back")
  const deferred = [];
  const depth = () => (history.state && history.state.d) || 0;
  const busy = () => backQueued > 0 || backInFlight || !!backTimer;
  const urlFor = (v, a) => location.pathname + location.search + (v === 'home' ? '' : '#' + v + (a ? '/' + a : ''));
  function whenIdle(fn) { if (busy()) deferred.push(fn); else fn(); }
  function queueBack(n) {
    if (n <= 0) return;
    backQueued += n;
    if (backTimer) return;
    backTimer = setTimeout(() => {
      backTimer = null; const k = backQueued; backQueued = 0;
      if (k > 0) {
        backInFlight = true; history.go(-k);
        clearTimeout(backSafety);
        backSafety = setTimeout(() => { if (backInFlight) { backInFlight = false; flushDeferred(); } }, 800);
      }
    }, 0);
  }
  function flushDeferred() { while (!busy() && deferred.length) deferred.shift()(); }
  function openLayer(name, onClose) {
    const L = { name, onClose, d: null, closed: false };
    NAV.layers.push(L);
    L.run = () => { if (L.closed) return; L.d = depth() + 1; history.pushState({ d: L.d, v: NAV.view, a: NAV.arg, layer: name }, '', location.href); };
    whenIdle(L.run);
    return L;
  }
  function hideLayer(L) { if (L.closed) return; L.closed = true; try { L.onClose && L.onClose(); } catch (e) { console.error(e); } }
  function closeLayer(L) { // programmatic close (button). Hides now, then removes its history entry.
    if (!L || L.closed) return;
    const i = NAV.layers.indexOf(L); if (i >= 0) NAV.layers.splice(i, 1);
    hideLayer(L);
    if (L.d != null) queueBack(1);
    else { const k = deferred.indexOf(L.run); if (k >= 0) deferred.splice(k, 1); }
  }
  const topLayer = name => { for (let i = NAV.layers.length - 1; i >= 0; i--) if (!name || NAV.layers[i].name === name) return NAV.layers[i]; return null; };
  function closeTop() { const L = NAV.layers[NAV.layers.length - 1]; if (L) closeLayer(L); else goBack(); }
  window.addEventListener('popstate', e => {
    backInFlight = false; clearTimeout(backSafety);
    const st = e.state || { d: 0, v: 'home' };
    for (let i = NAV.layers.length - 1; i >= 0; i--) {
      const L = NAV.layers[i];
      if (L.d != null && L.d > st.d) { NAV.layers.splice(i, 1); hideLayer(L); }
    }
    if (st.v !== NAV.view || (st.a || null) !== NAV.arg) showView(st.v || 'home', st.a || null);
    flushDeferred();
  });
  function go(v, a = null) { // push a sub-view (lift, session) or tab
    whenIdle(() => { history.pushState({ d: depth() + 1, v, a }, '', urlFor(v, a)); });
    showView(v, a);
  }
  function goTab(v) {
    if (v === 'home') { goHome(); return; }
    const openLs = NAV.layers.splice(0); navSweep = true; try { openLs.forEach(hideLayer); } finally { navSweep = false; }
    const pend = openLs.filter(L => L.d == null).map(L => L.run);
    pend.forEach(r => { const k = deferred.indexOf(r); if (k >= 0) deferred.splice(k, 1); });
    const d = depth() - openLs.filter(L => L.d != null).length;
    const lay = openLs.filter(L => L.d != null).length;
    if (lay) queueBack(lay);
    whenIdle(() => {
      const cd = depth();
      if (cd === 0) history.pushState({ d: 1, v }, '', urlFor(v));
      else if (cd === 1) history.replaceState({ d: 1, v }, '', urlFor(v));
      else { queueBack(cd - 1); whenIdle(() => { history.replaceState({ d: 1, v }, '', urlFor(v)); showView(v); }); return; }
      showView(v);
    });
    if (!lay && d <= 1) { /* already handled synchronously */ }
  }
  function goHome() {
    const openLs = NAV.layers.splice(0); navSweep = true; try { openLs.forEach(hideLayer); } finally { navSweep = false; }
    openLs.filter(L => L.d == null).forEach(L => { const k = deferred.indexOf(L.run); if (k >= 0) deferred.splice(k, 1); });
    const lay = openLs.filter(L => L.d != null).length;
    if (lay) queueBack(lay);
    whenIdle(() => {
      const cd = depth();
      if (cd > 0) queueBack(cd); // popstate lands on d:0 → home
      else { showView('home'); pageScrollTo(0, true); scheduleReveal(420); } // v3.6.2 item 1: the smooth scroll to top lands after the reveal, so reveal again once it has landed
    });
    showView('home');
  }
  function goBack() { if (depth() > 0) history.back(); else goHome(); }

  const VIEW_IDS = { home: 'view-home', log: 'view-home', plan: 'view-plan', history: 'view-history', settings: 'view-settings', lift: 'view-lift', session: 'view-session', mobility: 'view-mobility', path: 'view-path', diet: 'view-diet' }; // v3.5.0 + diet
  const TAB_OF = { home: 'home', log: 'home', plan: 'plan', history: 'history', settings: 'settings', lift: 'history', session: 'history', mobility: 'plan', path: 'home', diet: 'home' };
  let liftId = null, sessionId = null;
  let suppFrom = null; // v3.8.3: bottom-tab highlight while the Supplement Guide is open (null = none)
  function showView(v, a = null) {
    if (!VIEW_IDS[v]) v = 'home';
    const changed = NAV.view !== v || NAV.arg !== a;
    if (changed && typeof stopAiSpeak === 'function') stopAiSpeak();
    if (changed && typeof stopAiMic === 'function') stopAiMic();
    const prevV = NAV.view, homeSwap = (prevV === 'home' && v === 'log') || (prevV === 'log' && v === 'home');
    NAV.view = v; NAV.arg = a;
    $('#view-home').classList.toggle('log-mode', v === 'log'); // v2.1.0: Quick log screen · v2.4.0: shown as a bottom drawer over Home
    setDrawer(v === 'log');
    if (v === 'lift') { if (liftHL && liftHL.exId !== a) liftHL = null; liftId = a; renderLift(); }
    else if (v === 'session') { sessionId = a; renderSession(); }
    else if (v === 'history') { renderHistory(); setProgTab(a === 'body' || a === 'muscles' ? a : progTab); }
    else if (v === 'plan') renderPlan();
    else if (v === 'mobility') renderMobility(a);
    else if (v === 'path') renderPath(a);
    else if (v === 'diet') renderDiet(); // v3.5.0
    else if (v === 'supp') renderSupp(); // v3.8.0
    else if (v === 'settings') renderSettings();
    else renderLog();
    $$('.view').forEach(el => el.classList.toggle('active', el.id === VIEW_IDS[v]));
    if (v === 'supp' && prevV !== 'supp') suppFrom = TAB_OF[prevV] || null; // v3.8.3: remember where the Supplement Guide was opened from
    const tabOn = v === 'supp' ? suppFrom : TAB_OF[v];
    $$('.tabs button').forEach(b => b.classList.toggle('on', !!tabOn && b.dataset.tab === tabOn));
    if (changed && !homeSwap) pageScrollTo(0);
    scheduleReveal(); // v3.6.2 item 1
  }
  // v2.4.0: Quick log drawer: lock the page behind it, make Home inert while it is open, give focus back on close
  let drawerFrom = null;
  function setDrawer(on) {
    const html = document.documentElement, was = html.classList.contains('ql-open');
    html.classList.toggle('ql-open', on);
    const launch = $('#view-home .launch'), top = $('#view-home .home-top'), bar = $('#view-home .app-bar');
    [launch, top, bar].forEach(el => { if (el) { if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert'); } });
    if (on && !was) { drawerFrom = document.activeElement; const dr = $('#ql-drawer'); if (dr) dr.scrollTop = 0; }
    if (!on && was) { const f = drawerFrom; drawerFrom = null; if (f && f.isConnected && f.focus) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function rerender() { showView(NAV.view, NAV.arg); }

  // ---------------- POLISH 4: offline exercise picture fallback ----------------
  // One capture-phase listener catches load errors from every <img>, including ones rendered later. A viewer image first
  // falls back to its small copy (data-fallback); otherwise the broken icon is hidden and a clean text placeholder with
  // the exercise name is shown. No inline onerror attributes, so a strict Content-Security-Policy is fine.
  function imgFailed(img) {
    const gm = /\/exercises-[mf]\/([^/]+)\/(\d)\.(?:webp|jpg)/.exec(img.src || ''); // v2.3.0: a missing gender picture falls back to the original
    if (gm && img.dataset.gfb !== '1') { img.dataset.gfb = '1'; img.src = (img.id && img.id.indexOf('vw-') === 0 ? 'images/exercises-lg/' : 'images/exercises/') + gm[1] + '/' + gm[2] + '.jpg'; return; }
    if (img.dataset.fallback && img.dataset.fbUsed !== '1') { img.dataset.fbUsed = '1'; img.src = img.dataset.fallback; return; }
    img.classList.add('img-bad');
    const host = img.closest('.form-anim, .hero-thumbs > span, .vw-zoom, .exd-img, [data-ph]') || img.parentElement;
    if (!host || host.querySelector(':scope > .img-ph')) return;
    const name = img.dataset.ph || (host.closest('[data-ph]') && host.closest('[data-ph]').dataset.ph) || img.alt.replace(/ (start|end) position$/, '') || 'Exercise picture';
    const ph = document.createElement('span'); ph.className = 'img-ph'; ph.setAttribute('role', 'img'); ph.setAttribute('aria-label', name + ' (picture unavailable offline)');
    ph.innerHTML = `<b>${esc(name)}</b><small>${host.matches(".vw-zoom") ? "Picture offline" : "Offline"}</small>`;
    host.classList.add('has-img-ph'); host.appendChild(ph);
    window.__llImgFallbacks = (window.__llImgFallbacks || 0) + 1; // test hook
  }
  document.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG') imgFailed(t); }, true);
  window.addEventListener('online', () => { // signal is back: try the pictures again
    $$('img.img-bad').forEach(img => { img.classList.remove('img-bad'); const h = img.closest('.has-img-ph'); if (h) { h.classList.remove('has-img-ph'); h.querySelectorAll(':scope > .img-ph').forEach(x => x.remove()); } const s0 = img.src; img.src = ''; img.src = s0; });
  });

  // v3.6.2 item 4: the "Workout still running" note is part of Home, below the greeting, so it never covers it
  let runningNoteT = 0;
  function showRunningNote(msg) {
    const n = $('#wo-running'); if (!n) { toast(msg, 'Resume', () => startWorkout(), 4500); return; }
    $('#toast').classList.add('hidden');
    n.innerHTML = `<span>${esc(msg)}</span><button type="button" id="wo-running-resume">Resume</button>`;
    n.classList.remove('hidden');
    n.querySelector('button').onclick = () => { hideRunningNote(); startWorkout(); };
    clearTimeout(runningNoteT); runningNoteT = setTimeout(hideRunningNote, 8000);
  }
  function hideRunningNote() { const n = $('#wo-running'); if (n) n.classList.add('hidden'); }

  // ---------------- toast / sheet ----------------
  let toastTimer, toastLockUntil = 0;
  function toast(msg, action, fn, ms = 3500, important = false) {
    if (!important && Date.now() < toastLockUntil) return; // UPGRADE 1: keep a storage warning on screen long enough to act on
    if (important) toastLockUntil = Date.now() + Math.min(ms, 6000);
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action)}</button>` : '');
    t.classList.remove('hidden');
    if (action) t.querySelector('button').onclick = () => { t.classList.add('hidden'); fn(); };
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
  }
  let sheetLayer = null;
  function openSheet(title, html, bind) {
    $('#sheet-title').textContent = title || '';
    const old = $('#sheet-inner'), fresh = old.cloneNode(false); old.replaceWith(fresh); // drop listeners from the previous sheet
    fresh.innerHTML = html;
    paintIcons($('#sheet-inner'));
    const sh = $('#sheet');
    if (!sheetLayer || sheetLayer.closed) {
      sh.classList.remove('hidden');
      sheetLayer = openLayer('sheet', () => { sh.classList.add('hidden'); $('#sheet-inner').innerHTML = ''; });
    }
    $('#sheet-inner').scrollTop = 0;
    bind && bind($('#sheet-inner'));
  }
  // FIX 1/14: in-app "Are you sure?" sheet. window.confirm() is suppressed in some installed PWAs and WebViews
  // (it returns false without showing anything), which made Restore look dead. Resolves true / false.
  function askConfirm(title, msg, okLabel = 'Yes', danger = false) {
    return new Promise(res => {
      let done = false; const fin = v => { if (!done) { done = true; res(v); } };
      openSheet(title, `<div class="confirm" role="alertdialog" aria-describedby="cf-msg"><p id="cf-msg" class="confirm-msg">${esc(msg).replace(/\n/g, '<br>')}</p>
        <div class="btn-row"><button type="button" class="secondary" id="cf-no">Cancel</button><button type="button" class="${danger ? 'danger' : 'primary'}" id="cf-yes">${esc(okLabel)}</button></div></div>`, el => {
        el.querySelector('#cf-no').onclick = () => { fin(false); closeSheet(); };
        el.querySelector('#cf-yes').onclick = () => { fin(true); closeSheet(); };
        setTimeout(() => { try { el.querySelector('#cf-no').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
      });
      const L = sheetLayer, iv = setInterval(() => { if (done || !L || L.closed || sheetLayer !== L) { clearInterval(iv); fin(false); } }, 150); // closed another way = Cancel
    });
  }
  function closeSheet() { if (sheetLayer && !sheetLayer.closed) closeLayer(sheetLayer); sheetLayer = null; }
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
  $('#sheet-back').onclick = closeSheet;
  // swipe the sheet header down to close
  (() => {
    let y0 = null; const head = $('.sheet-head');
    head.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
    head.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 70) closeSheet(); y0 = null; });
  })();

  // ---------------- HOME ----------------
  function chipOrder() {
    const last = {}, count = {};
    for (const s of db.sets) {
      count[s.exercise_id] = (count[s.exercise_id] || 0) + 1;
      if (!last[s.exercise_id] || s.logged_at > last[s.exercise_id]) last[s.exercise_id] = s.logged_at;
    }
    const used = db.exercises.filter(e => count[e.id]);
    const recent = [...used].sort((a, b) => last[b.id].localeCompare(last[a.id])).slice(0, 6);
    const frequent = [...used].sort((a, b) => count[b.id] - count[a.id]).filter(e => !recent.includes(e)).slice(0, 8);
    const fresh = db.exercises.filter(e => !count[e.id]).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const out = [...recent, ...frequent, ...fresh];
    if (curEx && !out.some(e => e.id === curEx)) out.unshift(exById(curEx));
    return out.filter(Boolean);
  }
  function renderChips() {
    const list = chipOrder();
    if (list.length) { $('#chips').innerHTML = list.map(e => `<button type="button" class="chip ${e.id === curEx ? 'on' : ''}" data-id="${e.id}" role="listitem">${esc(e.name)}</button>`).join(''); return; }
    const day = todayPlan();
    const planShowing = day && !day.rest && (day.exercises || []).length > 0;
    $('#chips').innerHTML = planShowing ? '' : `<span class="chip muted">Type any exercise below to start</span>`;
  }
  // v3.3.0: Hold timer (in-app sheet). 3 s to get ready, then counts the seconds you hold. "Use" puts them in the Seconds box.
  function openHoldTimer(onUse, startAt) {
    openSheet('Hold timer', `<div class="hold-sheet"><output id="hd-out" class="hd-out" role="timer" aria-live="off">${startAt > 0 ? esc(fmtHold(startAt)) : '0s'}</output>
      <p class="fine" id="hd-hint">Get into position, tap Start, and tap Stop when you let go. You get 3 seconds to get ready.</p>
      <button type="button" class="primary wide" id="hd-go">${icon('clock')}Start</button>
      <button type="button" class="secondary wide hidden" id="hd-use">${icon('check')}Use <span id="hd-use-t">0s</span></button></div>`, el => {
      const out = el.querySelector('#hd-out'), go = el.querySelector('#hd-go'), use = el.querySelector('#hd-use'), hint = el.querySelector('#hd-hint');
      let t0 = 0, ready = 0, iv = 0, secs = 0;
      const stop = () => { clearInterval(iv); iv = 0; };
      const tick = () => {
        if (!out.isConnected) { stop(); return; }
        const now = Date.now();
        if (now < ready) { out.textContent = String(Math.ceil((ready - now) / 1000)); return; }
        if (!t0) { t0 = ready; buzz(25); hint.textContent = 'Holding. Breathe slowly. Tap Stop when you let go.'; go.innerHTML = icon('x') + 'Stop'; }
        secs = Math.max(0, Math.floor((now - t0) / 1000)); out.textContent = fmtHold(secs);
      };
      go.onclick = () => {
        if (iv) { stop(); tick(); go.classList.add('hidden'); use.classList.remove('hidden'); el.querySelector('#hd-use-t').textContent = fmtHold(secs); hint.textContent = 'Nice. Use this time for your set, or close this to cancel.'; buzz(15); return; }
        t0 = 0; secs = 0; ready = Date.now() + 3000; go.innerHTML = icon('x') + 'Cancel'; hint.textContent = 'Get ready…';
        iv = setInterval(tick, 200); tick();
        if (!go.dataset.once) go.dataset.once = '1';
      };
      use.onclick = () => { closeSheet(); if (secs > 0) onUse(secs); };
    });
  }
  function holdDefault(id) { const l = libIdFor(id), m = l && C.parseRepTarget(C.libMeta(l).reps); return (m && m.min) || 30; }
  function selectExercise(id, prefill = true) {
    const ssq = activeQLSS(); // FEATURE 3: while linking, the next exercise you pick joins the superset
    if (ssPicking && ssq && exById(id) && !ssq.ids.includes(id)) {
      ssq.ids.push(id); ssPicking = false;
      setTimeout(() => toast(`Superset A: ${ssq.ids.map((x, k) => C.ssTag('A', k) + ' ' + (exById(x) || {}).name).join(' → ')}. Log one and the next loads, rest after the last.`, null, null, 3200), 0);
    }
    if (curEx !== id) { qlKind = ''; qlEffort = null; } // UPGRADE 4: set type resets to Normal for a new exercise
    curEx = id; db.meta.currentEx = id; save();
    if (prefill) { const ls = lastWorkingSetOf(id) || lastSetOf(id); $('#weight').value = ls ? fmtNum(w(ls)) : 0; $('#reps').value = ls ? ls.reps : isTimedEx(id) ? holdDefault(id) : 8; }
    if (prefill && activeWuq()) loadWuq(); // FEATURE 4
    renderLog();
  }
  function greeting() { const h = nowDate().getHours(); return h < 5 ? 'Late session?' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
  function renderHeader() {
    $('#today-date').textContent = nowDate().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    $('#hello').textContent = greeting();
    const today = todaySession();
    const past = sessionsSorted().filter(s => !today || s.id !== today.id);
    const last = past[0];
    let line;
    if (today) { line = `Today: ${setsLabel(sessionSets(today.id))} · ${mainLifts(today.id, 3).join(', ')}`; }
    else if (last) { const lifts = mainLifts(last.id); line = `Last session: ${relDays(sessionDate(last))}${lifts.length ? ` (${lifts.join(', ')})` : ''}`; }
    else line = 'No sets yet today.';
    $('#last-session').textContent = line;
    const st = C.weeklyStreak(finishedDates(), S().weekly_target, nowDate());
    st.thisWeek = C.getWorkoutsThisWeek(completedSessions(), S().week_start, nowDate()); // v3.7.1: shared weekly count
    const uq = $('#unit-quick'); // v1.0 UI: quick lb/kg toggle in the app bar
    uq.querySelectorAll('[data-u]').forEach(x => x.classList.toggle('on', x.dataset.u === U()));
    uq.setAttribute('aria-label', `Units: ${U()}. Switch to ${U() === 'lb' ? 'kg' : 'lb'}`);
    const sp = $('#streak');
    sp.className = 'streak-pill' + (st.streak ? ' hot' : '');
    sp.innerHTML = `${icon('flame')}<span>${st.streak}</span>`;
    sp.setAttribute('aria-label', st.streak ? `${st.streak}-week streak` : 'No streak yet');
    sp.title = st.streak ? `${st.streak}-week streak · this week ${st.thisWeek}/${st.target}` : `Hit ${pluralize(st.target, 'workout')} this week to start a streak`;
    $('#theme-btn').innerHTML = icon(effTheme() === 'light' ? 'moon' : 'sun');
    // in-app nudge
    const nd = $('#nudge');
    if (S().nudge_enabled && !today && last) {
      const gap = C.daysBetween(sessionDate(last), nowDate());
      if (gap >= S().nudge_days) {
        const b = bestSetOf(last.id);
        nd.innerHTML = `It's been ${pluralize(gap, 'day')}. ${b ? `Last time: ${esc(exById(b.exercise_id)?.name || '')} ${esc(setLabel(b))}. ` : ''}One set gets the streak going again.`;
        nd.classList.remove('hidden');
      } else nd.classList.add('hidden');
    } else nd.classList.add('hidden');
    $('#undo-btn').disabled = !(today && sessionSets(today.id).length);
    renderWeekStrip(st);
    renderBackupBanner();
  }
  // UPGRADE 1: non-intrusive backup reminder (Home + Settings): every 20 workouts or 30 days since the last export.
  const workoutCount = () => new Set(db.sets.map(s => s.session_id)).size;
  function backupInfo() {
    const b = db.meta.backup || {};
    return C.backupStatus({ remind: C.normBackupRemind(S().backup_remind), workouts: workoutCount(), lastExportAt: b.lastExportAt, workoutsAtExport: b.workoutsAtExport, since: b.since, snoozeUntil: b.snoozeUntil }, Date.now());
  }
  function renderBackupBanner() {
    const st = backupInfo(), had = !!(db.meta.backup && db.meta.backup.lastExportAt);
    const why = st.reason === 'workouts' ? (had ? `${pluralize(st.sinceWorkouts, 'workout')} since your last backup.` : `${pluralize(st.sinceWorkouts, 'workout')} logged and no backup yet.`)
      : (had ? `${pluralize(st.days, 'day')} since your last backup.` : 'You haven’t made a backup yet.');
    // v1.0.3: no reminder popping in above the logger mid-workout (it shifted Log set off screen); it shows after Finish / in Settings
    const ts = todaySession(), midWorkout = !!(ts && !ts.ended_at && sessionSets(ts.id).length);
    ['#backup-banner', '#backup-banner-s'].forEach(sel => {
      const el = $(sel); if (!el) return;
      if (!st.due || (midWorkout && sel === '#backup-banner')) { el.classList.add('hidden'); el.innerHTML = ''; return; }
      el.innerHTML = `<span class="bb-ic">${icon('shield')}</span><div class="bb-t"><b>Back up your workouts</b><small>${esc(why)} Your data lives only on this phone.</small></div>
        <div class="bb-btns"><button type="button" class="bb-save" data-backup-now>${icon('download')}Download backup</button><button type="button" class="bb-later" data-backup-later>Remind me later</button></div>`;
      el.classList.remove('hidden');
    });
  }
  function snoozeBackup() { db.meta.backup = Object.assign(blankBackup(), db.meta.backup || {}, { snoozeUntil: C.snoozeUntil() }); save(); renderBackupBanner(); toast(`Okay, we’ll remind you in ${C.BACKUP_SNOOZE_DAYS} days`); }
  // UPGRADE 1 + PILLAR 2: 1-click JSON backup (same file format as before; Import still accepts old backups).
  // Uses the phone's share sheet (Save to Files / Drive / AirDrop…) when navigator.canShare({files}) says a .json file
  // can be shared; otherwise (desktop, Firefox, older browsers) it downloads the file. share() is called first, inside
  // the tap, because browsers only allow it during a user gesture.
  // v1.0.2: the file also carries the newest 3 snapshots (each without nested snapshots). They come from snapCache so the
  // share sheet still opens inside the tap (no await before navigator.share).
  let snapCache = [];
  async function refreshSnapCache() { try { snapCache = (await Store.snapshotsRaw()) || []; } catch (e) { /* keep the old copy */ } return snapCache; }
  function backupObject() {
    const out = Object.assign({}, db); delete out.snapshots;
    out.snapshots = C.snapshotsForBackup(snapCache);
    return out;
  }
  function backupFile() {
    const name = `fitset-${C.dayKey(new Date())}.json`; // v3.6.0 item 5 (contents unchanged; old liftlog-*.json still import)
    const json = JSON.stringify(backupObject(), null, 2);
    return { name, json, file: typeof File === 'function' ? new File([json], name, { type: 'application/json' }) : null };
  }
  function canShareFile(file) {
    if (!file || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
    try { return !!navigator.canShare({ files: [file] }); } catch (e) { return false; }
  }
  function saveDownload(name, data, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  async function downloadBackup() {
    const b = db.meta.backup = Object.assign(blankBackup(), db.meta.backup || {});
    const prev = { lastExportAt: b.lastExportAt, workoutsAtExport: b.workoutsAtExport, snoozeUntil: b.snoozeUntil };
    b.lastExportAt = nowISO(); b.workoutsAtExport = workoutCount(); b.snoozeUntil = null; // recorded inside the file too
    const f = backupFile();
    let how = 'download';
    if (canShareFile(f.file)) {
      try { await navigator.share({ files: [f.file], title: 'FitSet backup' }); how = 'share'; }
      catch (e) {
        if (e && e.name === 'AbortError') { Object.assign(b, prev); toast('Backup not saved (share cancelled)'); return false; }
        how = 'download'; // NotAllowedError / unsupported target: fall back to a normal download
      }
    }
    if (how === 'download') saveDownload(f.name, f.json, 'application/json');
    b.lastHow = how; renderBackupCard();
    save(); renderBackupBanner(); if (NAV.view === 'settings') renderSettings();
    window.__llLastBackup = how; // test hook
    toast((how === 'share' ? 'Backup shared: ' : 'Backup saved: ') + f.name);
    return true;
  }

  // ---------------- v2.2.0 F8: move to a new phone (QR to open the app there + your backup file; no server) ----------------
  function appAddress() { const u = new URL(location.href); u.hash = ''; u.search = ''; return u.href.replace(/index\.html$/, ''); }
  function qrSVG(text) {
    const q = C.qrMatrix(text); if (!q) return '';
    let d = ''; q.modules.forEach((row, r) => row.forEach((v, c) => { if (v) d += `M${c + 4} ${r + 4}h1v1h-1z`; }));
    const n = q.size + 8;
    return `<svg class="qr" id="mv-qr" viewBox="0 0 ${n} ${n}" role="img" aria-label="QR code for ${esc(text)}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }
  function openMovePhone() {
    const addr = appAddress(), local = /^(file:|https?:\/\/(localhost|127\.|10\.|192\.168\.))/.test(addr), c = snapCounts();
    openSheet('Move to a new phone', `<div class="move-phone" id="move-sheet">
      <ol class="mv-steps">
        <li><b>Open FitSet on the new phone.</b> Scan this with its camera, then “Add to Home screen”.
          <div class="mv-qr-box">${qrSVG(addr)}<small class="mv-addr">${esc(addr)}</small></div>
          ${local ? '<p class="fine mv-warn">This is a local test address, so another phone can’t open it. Use your real web address.</p>' : ''}</li>
        <li><b>Send your data.</b> Save a backup (${c.workouts} workout${c.workouts === 1 ? '' : 's'}, ${pluralize(c.sets, 'set')}) and send the file to the new phone: Quick Share, AirDrop, email to yourself or a USB cable.
          <button type="button" class="primary" id="mv-backup">${icon('download')}Save backup to send</button></li>
        <li><b>On the new phone:</b> Settings → Data → Full backup → <b>Import</b>, and pick the file. Your history, plan, routines and settings come across; nothing is replaced on this phone.</li>
      </ol>
      <p class="fine">FitSet keeps data on the phone, tied to its web address. If you ever move the app to your own domain, move your data the same way: backup here, import there.</p></div>`, el => {
      el.querySelector('#mv-backup').onclick = () => downloadBackup();
    });
  }
  $('#move-phone') && ($('#move-phone').onclick = openMovePhone);

  // ---------------- PILLAR 2: rolling local snapshots (newest 3) ----------------
  // Taken automatically once a day (when something changed) and right before an import, a snapshot restore, or a bulk
  // delete (a whole session, an exercise with its sets, Erase everything). Stored in IndexedDB (localStorage fallback).
  const snapCounts = () => { const c = C.setCounts(db.sets); return { workouts: workoutCount(), sets: c.work, warm: c.warm }; }; // v1.0.3
  function snapshotNow(reason) {
    const json = JSON.stringify(db); // captured NOW, before the change that follows
    return Store.snapshot(reason, json, snapCounts()).then(async r => { await refreshSnapCache(); if (NAV.view === 'settings') renderSnapshots(); return r; });
  }
  async function dailySnapshot() {
    try {
      const json = JSON.stringify(db), list = await Store.listSnapshots();
      if (C.needsDailySnapshot(list, new Date(), C.hashStr(json), db.sets.length > 0)) await Store.snapshot('Daily', json, snapCounts());
    } catch (e) { /* best effort */ }
    await refreshSnapCache();
  }
  const snapWhen = at => { const d = new Date(at); return `${C.localParts(d).date === C.localParts(new Date()).date ? 'Today' : fmtDate(d)} · ${fmtTime(d)}`; };
  let snapSeq = 0;
  async function renderSnapshots() {
    const box = $('#snap-list'); if (!box) return;
    const seq = ++snapSeq; // FIX 2: only the newest render may paint (no stale "No snapshots yet" from an older, slower read)
    if (!box.querySelector('.snap')) box.innerHTML = '<p class="fine" style="margin:0">Loading snapshots…</p>';
    let list = await Store.listSnapshots();
    if (!list.length) { await new Promise(r => setTimeout(r, 250)); list = await Store.listSnapshots(); } // a write may still be landing
    refreshSnapCache();
    if (seq !== snapSeq) return;
    list = list.slice(0, C.MAX_SNAPSHOTS + C.SNAP_DAYS); // v2.2.0: 14-day archive
    box.innerHTML = list.length ? list.map(x => `<div class="snap" data-snap="${esc(x.id)}"><span><b>${esc(snapWhen(x.at))}</b><small>${esc(x.reason)} · ${x.workouts || 0} workout${x.workouts === 1 ? '' : 's'}, ${x.sets || 0} set${x.sets === 1 ? '' : 's'}${x.warm ? ` + ${x.warm} warm-up${x.warm === 1 ? '' : 's'}` : ''}</small></span>
      <span class="snap-btns"><button type="button" class="pill-btn" data-snap-dl="${esc(x.id)}" aria-label="Download snapshot from ${esc(snapWhen(x.at))}">${icon('download')}</button><button type="button" class="pill-btn" data-restore="${esc(x.id)}" aria-label="Restore snapshot from ${esc(snapWhen(x.at))}">Restore</button></span></div>`).join('')
      : `<p class="fine" style="margin:0">No snapshots yet. One is saved automatically each day you train, and before imports and big deletes.</p>`;
  }
  let restoring = false;
  async function restoreSnapshot(id) {
    if (restoring) return; restoring = true;
    try {
      const rec = await Store.getSnapshot(id); if (!rec) { toast('That snapshot is gone'); renderSnapshots(); return false; }
      let data = null; try { data = JSON.parse(rec.json); } catch (e) { data = null; }
      const v = C.validateBackup(data); if (!v.ok) { toast('That snapshot can’t be read'); return false; }
      const ok = await askConfirm('Restore snapshot?', `Are you sure? This replaces what’s on this phone with the snapshot from ${snapWhen(rec.at)} (${pluralize(v.counts.workouts, 'workout')}, ${pluralize(v.counts.sets, 'set')}).\n\nYour current data is saved as a snapshot first, so you can switch back.`, 'Restore', false);
      if (!ok) return false;
      await snapshotNow('Before restoring a snapshot');
      applyData(v.data, false);
      window.__llRestored = id; // test hook
      toast(`Restored the snapshot from ${snapWhen(rec.at)}`);
      return true;
    } finally { restoring = false; }
  }
  function applyData(data, forceOnboarded = true) { // replace everything in memory + storage, then redraw
    stopRest();
    const keepRev = +db.meta.rev || 0;
    db = migrate(data); delete db.snapshots; if (forceOnboarded) db.settings.onboarded = true;
    C.setClockZone(S().tz);
    db.meta.rev = Math.max(keepRev, +db.meta.rev || 0); // the restored copy must win at the next startup
    curEx = db.meta.currentEx && exById(db.meta.currentEx) ? db.meta.currentEx : null;
    save(); setTheme(S().theme); rerender(); renderSnapshots();
  }

  // ---------------- PILLAR 6: import validator with a Merge / Replace preview ----------------
  async function importFile(f) {
    let raw;
    let txt = ''; try { txt = await f.text(); } catch (e) { /* unreadable */ }
    if (txt && !/^\s*[{[]/.test(txt) && C.detectCsvFormat(C.parseCSV(txt.split(/\r?\n/, 1)[0]).rows[0])) { importCsvFile(f); return; } // v2.2.0: a Strong/Hevy CSV picked here
    try { raw = JSON.parse(txt); } catch (e) { toast('Could not read that file. Pick a FitSet .json backup.'); return; }
    const v = C.validateBackup(raw);
    if (!v.ok) { toast(v.error); return; }
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    const range = v.range ? `${fmtDate(v.range.from, { month: 'short', day: 'numeric', year: 'numeric' })} – ${fmtDate(v.range.to, { month: 'short', day: 'numeric', year: 'numeric' })}` : 'no sets';
    openSheet('Import backup', `<div class="imp">
      <p class="imp-found" id="imp-found" role="status">Found <b>${plural(v.counts.workouts, 'workout')}, ${plural(v.counts.sets, 'set')}</b> — Merge or Replace?</p>
      <ul class="imp-facts"><li>${esc(f.name || 'backup.json')}</li><li>${plural(v.counts.exercises, 'exercise')} · ${esc(range)}</li>
        <li>On this phone now: ${plural(workoutCount(), 'workout')}, ${plural(db.sets.length, 'set')}</li>
        <li id="imp-snaps">${v.snapshots.length ? `${plural(v.snapshots.length, 'snapshot')} in the backup (newest ${fmtDate(v.snapshots[0].at, { month: 'short', day: 'numeric' })})` : 'No snapshots in this backup'}</li>
        ${v.skipped ? `<li class="warn">${plural(v.skipped, 'damaged row')} will be skipped</li>` : ''}${(v.warnings || []).map(x => `<li class="warn">${esc(x)}</li>`).join('')}</ul>
      <div class="imp-opts">
        <button type="button" class="primary" id="imp-merge">Merge<small>Add new workouts and sets. Ones you already have are skipped. Your settings stay.</small></button>
        <button type="button" class="secondary" id="imp-replace">Replace<small>This phone’s data becomes exactly this backup.</small></button>
        <button type="button" class="secondary" id="imp-cancel">Cancel</button>
      </div>
      <p class="fine">A snapshot of your current data is saved first, so you can undo from Settings → Snapshots.</p></div>`, el => {
      el.querySelector('#imp-cancel').onclick = () => { closeSheet(); toast('Import cancelled. Nothing changed.'); };
      el.querySelector('#imp-merge').onclick = async () => {
        await snapshotNow('Before import (merge)');
        const m = C.mergeData(db, v.data);
        if (v.snapshots.length) await Store.setSnapshots(C.mergeSnapshots(await Store.snapshotsRaw(), v.snapshots)); // v1.0.2: by id/content, newest 3
        await refreshSnapCache();
        closeSheet(); applyData(m.data);
        toast(`Merged: ${plural(m.added.sets, 'new set')}, ${plural(m.added.sessions, 'new workout')}${m.duplicates ? ` · ${m.duplicates} already here` : ''}`);
      };
      el.querySelector('#imp-replace').onclick = async () => {
        const safety = await snapshotNow('Before import (replace)');
        // v1.0.2: the backup's snapshots replace this phone's; the safety snapshot just taken stays (newest), so Replace can be undone
        // (older backups without snapshots leave this phone's snapshots alone)
        if (v.snapshots.length) {
          const raw = await Store.snapshotsRaw(), keep = safety ? raw.filter(x => x.id === safety.id) : [];
          await Store.setSnapshots(C.mergeSnapshots(keep, v.snapshots));
        }
        await refreshSnapCache();
        closeSheet(); applyData(v.data);
        toast(`Backup imported: ${plural(v.counts.sets, 'set')}`);
      };
    });
  }
  function renderWeekStrip(st) {
    st = Object.assign({}, st, { thisWeek: C.getWorkoutsThisWeek(completedSessions(), S().week_start, nowDate()) }); // v3.7.1
    const start = C.weekStart(nowDate());
    const byDay = new Set(completedSessions().map(s => s.day || C.dayKey(s.started_at)));
    const todayK = C.dayKey(nowDate());
    const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    let days = '';
    for (let i = 0; i < 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const k = C.dayKey(d), dp = dayPlan(d.getDay());
      const cls = [byDay.has(k) ? 'done' : '', k === todayK ? 'today' : '', dp.rest ? 'rest' : 'train'].join(' ');
      days += `<div class="wk-d ${cls}" title="${esc(dp.dayName + ' · ' + dp.title)}"><i>${byDay.has(k) ? icon('check') : (dp.rest ? '·' : d.getDate())}</i>${letters[i]}</div>`;
    }
    const pct = st.target ? st.thisWeek / st.target : 0;
    const left = Math.max(0, st.target - st.thisWeek);
    const streakT = `<div class="wk-streak" id="wk-streak">${icon('flame')}<b>${st.streak ? `${st.streak}-week streak` : 'No streak yet'}</b><small>${left ? `${left} more workout${left > 1 ? 's' : ''} to hit your goal of ${st.target}` : `Goal of ${st.target} hit this week`}</small></div>`;
    $('#week-strip').innerHTML = streakT + `<div class="ring" role="img" aria-label="${st.thisWeek} of ${pluralize(st.target, 'workout')} this week">${ringSVG(pct)}<div class="rt"><div>${st.thisWeek}/${st.target}<small>WEEK</small></div></div></div><div class="wk-days">${days}</div>`;
  }
  function muscleChipsFor(day, max = 5) {
    const seen = []; for (const f of (day.focus && day.focus.length ? day.focus : (day.exercises || []).map(e => e.muscle))) if (f && !seen.includes(f)) seen.push(f);
    return seen.slice(0, max).map(m => mchip(m)).join('') + (seen.length > max ? `<span class="mchip">+${seen.length - max}</span>` : '');
  }
  // v3.6.1 item 3: "Finished today" belongs to the workout that was finished. Today's plan day counts only when today's finished
  // session was that plan workout (its saved title matches, or it has no title and logged one of that day's exercises) and not a routine / path / empty / repeat workout.
  // v3.6.2 item 2: adding, swapping, removing or reordering exercises in today's plan workout marks it custom.edited.
  // That is still today's plan workout, so it counts for "Finished today" (routines, paths, empty and repeat workouts still don't).
  const editedPlanWorkout = wo => !!(wo && wo.custom && wo.custom.edited && !wo.custom.empty && !wo.custom.routine && !wo.custom.path && !wo.custom.from && !wo.custom.mobility);
  function finishedThisDay(ts, day) {
    if (!ts || !day) return false;
    const wo = db.meta.workout, todayK = C.dayKey(nowDate());
    if (wo && wo.day === todayK && wo.custom && !editedPlanWorkout(wo)) {
      if (wo.custom.empty && ts.ended_at && workingSets(sessionSets(ts.id)).length > 0) return !ts.title || ts.title === day.title;
      return false;
    }
    if (editedPlanWorkout(wo) && wo.day === todayK) return !ts.title || ts.title === day.title || ts.title === wo.custom.title;
    if (ts.title) return ts.title === day.title;
    const ids = new Set((day.exercises || []).map(e => (dbExFor(e) || {}).id).filter(Boolean));
    return sessionSets(ts.id).some(x => ids.has(x.exercise_id));
  }
  // v3.7.0: one answer for "is today's plan day finished?" used by Home and the Plan screen.
  function todayFinishedState() {
    const day = todayPlan(), wo = activeWorkout();
    const live = wo && !wo.showSummary ? wo : null; // v3.8.1: Home treats a finished summary as done before Done is tapped
    const finishedTs = todaySessions().slice().reverse().find(s => !!s.ended_at && workingSets(sessionSets(s.id)).length > 0 && finishedThisDay(s, day)) || null;
    const ts = todaySession();
    const total = (day.exercises || []).reduce((a, e) => a + (+e.sets || 0), 0);
    const done = setsDoneToday(day);
    const allDone = !!(total && done >= total);
    const finished = !live && !allDone && !!(finishedTs || (ts && ts.ended_at && workingSets(sessionSets(ts.id)).length > 0 && finishedThisDay(ts, day)));
    return { day, wo, total, done, allDone, finished: !!finished };
  }
  // v3.7.0: count EVERY completed working set logged today (planned routine sets + manually added / Quick Log exercises)
  function setsDoneToday(day) {
    // v3.8.2: one answer everywhere: every completed working set logged today, in any of today's workouts
    // (planned, edited plan with added exercises, empty workout, Quick Log). Earlier logic capped planned exercises at their
    // target and skipped sets from empty workouts once a plan workout was finished, so the number changed between the
    // workout, Finish and Home. Only sets actually saved by a ✓ tick exist in db.sets, so adding an exercise or a
    // prefilled "last time" value never counts. Sessions of an earlier day (a resumed unfinished workout) are not today.
    const k = C.dayKey(nowDate());
    return db.sessions.filter(x => (x.day || C.dayKey(x.started_at)) === k).reduce((a, x) => a + workingSets(sessionSets(x.id)).length, 0);
  }
  function renderHero() {
    const day = homeDay(), box = $('#hero');
    const wo = (() => { const w = activeWorkout(); return w && !w.showSummary ? w : null; })(); // v3.8.1: summary means Home is no longer in progress
    box.className = 'hero';
    // v3.4.1: rest-day Home class so CSS can lift Quick log above the four tiles (training-day layout unchanged)
    const home = $('#view-home'), launch = home && home.querySelector('.launch');
    if (home) home.classList.toggle('home-rest', !!day.rest);
    if (launch) launch.classList.toggle('home-rest', !!day.rest);
    if (day.rest) {
      box.classList.add('rest');
      box.innerHTML = `<div class="hero-kick"><span class="dot"></span>${esc(day.dayName)} · Rest day</div>
        <h2>Recover &amp; recharge</h2><p>${esc(day.note || 'Muscles grow when you rest. A walk or a light stretch is perfect.')}</p>
        <div class="hero-acts"><button type="button" class="hero-btn" id="home-mobility">${icon('stretch')}Ease stiffness</button></div>
        <div class="hero-sub"><button type="button" class="text-btn" id="empty-workout">${icon('plus')}Empty workout</button>
        <button type="button" data-peek-plan>${icon('calendar')} See the week</button></div>`;
      renderQlLaunch(false);
      return;
    }
    const total = (day.exercises || []).reduce((a, e) => a + (+e.sets || 0), 0);
    // v3.8.2: the "sets today" ring always counts against today's planned total, so it reads the same
    // while a workout with added exercises or an empty workout is open as it does after Finish.
    const planTotal = (todayPlan().exercises || []).reduce((a, e) => a + (+e.sets || 0), 0);
    const ringTotal = planTotal || total;
    const done = setsDoneToday(day);
    const mins = C.estimateMinutes(day, S().rest_secs);
    const thumbs = (day.exercises || []).slice(0, 3).map(e => `<span data-ph="${esc(e.name || '')}"><img src="${esc(e.image1)}" alt=""></span>`).join('');
    const allDone = total && done >= total;
    if (allDone && !wo) box.classList.add('done');
    const ts = todaySession(), fs = todayFinishedState(), finished = day.title === fs.day.title && day.weekday === fs.day.weekday ? fs.finished : (!wo && !allDone && ts && ts.ended_at && workingSets(sessionSets(ts.id)).length > 0 && finishedThisDay(ts, day)); // v1.0.3 · v3.6.2 item 6: shared with the Plan screen · v3.6.1 item 3: only the workout that was finished, and only with a working set
    const kick = wo ? 'In progress' : allDone ? 'Done today' : finished ? 'Finished today' : 'Today';
    const btn = wo ? `${iconFill('play')}Resume workout` : allDone ? `${icon('check')}Workout complete` : finished ? `${iconFill('play')}Continue training` : `${iconFill('play')}Start today’s workout`;
    if (wo && !wo.showSummary) box.classList.add('live'); // v2.1.0: green Resume banner
    const tsets = ts ? sessionSets(ts.id) : [], qlOpen = !wo && tsets.length && !ts.ended_at && !allDone;
    // today's progress ring (the weekly goal ring sits in the week strip just above)
    const ring = `<div class="hero-ring" role="img" aria-label="${done} of ${pluralize(ringTotal, 'set')} done today">${ringSVG(ringTotal ? done / ringTotal : 0, 84, 8)}<span><b>${done}/${ringTotal}</b><small>sets today</small></span></div>`;
    box.innerHTML = `${ring}<div class="hero-kick"><span class="dot"></span>${esc(day.dayName)} · ${kick}</div>
      <h2 id="hero-title">${esc(day.title)}</h2>
      <div class="mchips">${muscleChipsFor(day, 3)}</div>
      <div class="hero-stats"><div><b>${day.exercises.length}</b><small>exercise${day.exercises.length === 1 ? '' : 's'}</small></div><div><b>${total}</b><small>set${total === 1 ? '' : 's'}</small></div><div><b>~${mins}</b><small>minute${mins === 1 ? '' : 's'}</small></div><div class="hero-thumbs" aria-hidden="true">${thumbs}</div></div>
      ${done ? `<div class="hero-prog"><i style="width:${Math.min(100, Math.round(done / ringTotal * 100))}%"></i></div>` : ''}
      ${wo && !wo.showSummary ? `<div class="hero-live" id="hero-live">${icon('clock')}<span>Workout running · ${esc(fmtDuration(C.elapsedMs(wo.started_at)))} · ${done}/${ringTotal} sets</span></div>` : ''}
      <button type="button" class="hero-btn" id="start-workout">${btn}</button>
      ${!wo && !db.sets.length ? `<p class="hero-alt">No weights? Choose Bodyweight below.</p>` : ''}
      ${wo ? '' : `<div class="hero-acts"><button type="button" class="text-btn" id="empty-workout">${icon('plus')}Empty workout</button></div>`}`;
    renderQlLaunch(!!wo, qlOpen ? tsets.length : 0);
  }
  // v2.4.0: one compact bar opens the Quick log drawer (hidden while a workout is running, like before)
  function renderQlLaunch(hide, n = 0) {
    const box = $('#ql-launch'); if (!box) return;
    if (hide) { box.innerHTML = ''; return; }
    // v3.5.3: mic on the right of the Home Quick log entry. Opens Quick log and starts the same voice logging as #mic-btn.
    const micOff = !SR;
    box.innerHTML = `<div class="ql-launch-row"><button type="button" class="ql-open-btn" id="quick-anyway" aria-haspopup="dialog" aria-controls="ql-drawer"><span class="qo-ic">${icon('bolt')}</span><span class="qo-t"><b>Quick log any exercise</b><small>${n ? `Quick log · ${n} set${n === 1 ? '' : 's'} today · tap to continue` : 'Log a single set in seconds · tap or speak'}</small></span><span class="qo-chev">${icon('right')}</span></button>`
      + `<button type="button" class="mic ql-home-mic${micOff ? ' disabled' : ''}" id="ql-home-mic" aria-label="${micOff ? esc(VOICE_UNSUPPORTED) : 'Quick log by voice'}"${micOff ? ` aria-disabled="true" title="${esc(VOICE_UNSUPPORTED)}" data-tip="${esc(VOICE_UNSUPPORTED)}"` : ' aria-pressed="false"'} aria-haspopup="dialog" aria-controls="ql-drawer">${icon('mic')}</button></div>`;
  }
  // v2.4.0: "Focus next": the coach's target for the next lifts, plus muscles that got less work this week
  function focusItems() {
    const out = [], day = homeDay(), now = nowDate();
    let src = day, when = 'Today';
    // v3.7.1 bug 4: once today's workout is finished, Focus next moves on to the next scheduled workout in the split
    const fs = todayFinishedState(), liveWo = (() => { const w = activeWorkout(); return w && !w.showSummary ? w : null; })(), todayDone = !liveWo && (fs.finished || fs.allDone) && day.title === fs.day.title;
    let doneNote = null;
    if (todayDone && !day.rest) {
      let nx = null, nk = 0;
      for (let k = 1; k <= 7; k++) { const d = dayPlan((now.getDay() + k) % 7); if (!d.rest && (d.exercises || []).length) { nx = d; nk = k; break; } }
      const nxWhen = !nx ? '' : nk === 1 ? 'Tomorrow' : nx.dayName;
      doneNote = { k: 'done', ic: 'check', cls: 'up', t: `${day.title} done today ✓`, b: nx ? `Next: ${nx.title} · ${nxWhen}` : 'Next workout: see your plan', tag: 'Plan' };
      if (nx) { src = nx; when = nxWhen; }
    }
    if (!todayDone && (day.rest || !(day.exercises || []).length)) { for (let k = 1; k <= 6; k++) { const d = dayPlan((now.getDay() + k) % 7); if (!d.rest && (d.exercises || []).length) { src = d; when = k === 1 ? 'Tomorrow' : d.dayName; break; } } }
    if (src && !src.rest) {
      for (const e of src.exercises || []) {
        if (out.length >= 2) break;
        const dbex = dbExFor(e); if (!dbex) continue;
        if (src === day && doneTodayFor(e) >= (+e.sets || 0) && doneTodayFor(e) > 0) continue;
        const r = coachFor(dbex.id, e.reps); if (!r) continue;
        const lbl = r.weight > 0 ? `${fmtN(r.weight)} ${U()} × ${r.reps}` : `${r.reps} reps`;
        const tag = r.kind === 'weight' ? 'Add weight' : r.kind === 'reps' ? 'Add reps' : r.kind === 'lighter' ? 'Reset lighter' : 'Match it';
        out.push({ k: 'lift', id: dbex.id, ic: r.kind === 'weight' ? 'chart' : 'target', cls: r.kind === 'weight' ? 'up' : r.kind === 'lighter' ? 'down' : '', t: `${when}: ${dbex.name}`, b: lbl, tag });
      }
    }
    if (db.sets.length) {
      try {
        const wks = muscleWeeks(4), cur = wks[3];
        const planned = new Set((src && !src.rest ? (src.focus || []).concat((src.exercises || []).map(e => e.muscle)) : []).filter(Boolean).map(x => String(x).toLowerCase())); // today's plan already covers these
        const avg = id => wks.slice(0, 3).reduce((a, wk) => a + ((wk.find(r => r.id === id) || {}).sets || 0), 0) / 3;
        const low = cur.filter(r => r.id !== 'forearms' && r.id !== 'calves' && !planned.has(r.id) && !planned.has(String(r.label).toLowerCase()) && avg(r.id) >= 2 && r.sets < avg(r.id) * 0.5).sort((a, b) => (a.sets - avg(a.id)) - (b.sets - avg(b.id))).slice(0, 3);
        if (low.length) out.push({ k: 'muscles', ic: 'info', cls: 'warn', t: 'Less work this week', b: low.map(r => r.label).join(', '), tag: 'See muscles' });
      } catch (e) { /* the muscle table is optional */ }
    }
    const st = C.weeklyStreak(finishedDates(), S().weekly_target, now); st.thisWeek = C.getWorkoutsThisWeek(completedSessions(), S().week_start, now); const left = Math.max(0, st.target - st.thisWeek); // v3.7.1
    if (!out.length) {
      if (!db.sets.length) {
        // v3.3.3: rest-day Home has no Start button — point people at Empty workout instead
        if (day.rest) out.push({ k: 'start', ic: 'sparkle', cls: '', t: 'Your first workout', b: 'Rest day today. Tap Empty workout to train anyway', tag: 'Train' });
        else out.push({ k: 'start', ic: 'sparkle', cls: '', t: 'Your first workout', b: 'Tap Start today’s workout above to begin', tag: 'Start' });
      }
      else if (left) out.push({ k: 'start', ic: 'flame', cls: '', t: 'Weekly goal', b: `${left} more workout${left > 1 ? 's' : ''} to hit ${st.target} this week`, tag: 'Start' });
      else out.push({ k: 'progress', ic: 'check', cls: 'up', t: 'Goal hit this week', b: 'Every main muscle is on track. Check your trends', tag: 'Progress' });
    }
    if (doneNote) return [doneNote].concat(out).slice(0, 3);
    return out.slice(0, 3);
  }
  function renderFocus() {
    const box = $('#focus'); if (!box) return;
    const items = focusItems();
    box.innerHTML = `<div class="dc-h"><span class="dc-ic">${icon('target')}</span><b>Focus next</b><small>from your coach</small></div>
      <ul class="fc-list">${items.map(x => `<li><button type="button" class="fc-row ${x.cls}" data-focus="${x.k}"${x.id ? ` data-ex="${esc(x.id)}"` : ''}><span class="fc-ic">${icon(x.ic)}</span><span class="fc-t"><small>${esc(x.t)}</small><b>${esc(x.b)}</b></span><span class="fc-tag">${esc(x.tag)}</span></button></li>`).join('')}</ul>`;
  }
  function renderPeek() {
    const tmr = dayPlan((nowDate().getDay() + 1) % 7);
    $('#peek').innerHTML = `<button type="button" class="peek-card" data-day="${tmr.weekday}"><span class="pk-ic">${icon(tmr.rest ? 'bed' : 'calendar')}</span><span class="t"><small>Tomorrow · ${esc(tmr.dayName)}</small><b>${esc(tmr.rest ? 'Rest day' : tmr.title)}${tmr.rest ? '' : ` · ${pluralize(tmr.exercises.length, 'exercise')}`}</b></span><span class="chev">${icon('right')}</span></button>`;
  }
  let wuOpen = false;
  function renderTodayPlan() {
    const box = $('#today-plan'), day = homeDay();
    const head = `<div class="day-head sec-head" data-day="${esc(day.dayName)} · ${esc(day.title)}"><h3>Today’s exercises</h3><small>${day.rest ? 'Rest day' : (day.recovery ? 'Keep it easy' : 'Tap a picture to enlarge')}</small></div>`;
    if (day.rest) { box.innerHTML = `<div class="hidden">${head}</div><div class="hidden" data-testid="rest-day"></div>`; box.__llHtml = null; return; }
    const wu = day.warmup || [];
    const wuSummary = wu.map(e => e.name).join(' · ');
    const wuHtml = wu.length ? `<div class="wu-block"><button type="button" class="wu-toggle${wuOpen ? ' open' : ''}" id="wu-toggle" aria-expanded="${wuOpen}"><span class="wu-ic">${icon('flame')}</span><span class="t"><b>Warm-up · ${wu.length} moves</b><small>${esc(wuSummary)}</small></span><span class="chev">${icon('down')}</span></button>
      <div class="wu-body${wuOpen ? '' : ' hidden'}" id="wu-body">${wu.map((e, i) => planCard(e, 'wu', i)).join('')}</div></div>` : '';
    const groups = ssGroups(day);
    const cards = (day.exercises || []).map((e, i) => planCard(e, 'ex', i, groups[i])).join('');
    const html = head + wuHtml + `<div id="plan-ex-list" class="ex-list">${cards}</div>` + (day.note ? `<p class="fine">${esc(day.note)}</p>` : '');
    // v3.3.5: coming back to the app re-renders Home; rewriting identical cards replayed their rise-in animation (a blink)
    if (box.__llHtml === html && box.querySelector('#plan-ex-list')) return;
    box.innerHTML = html; box.__llHtml = html;
  }
  function planCard(e, kind, i, g) {
    const dbex = dbExFor(e);
    const prev = dbex && kind === 'ex' ? prevSessionSets(dbex.id) : [];
    const sug = prev.length ? C.overloadSuggestion(prev.map(s => ({ weight: w(s), reps: s.reps })), e.reps, U(), progressOptsFor(dbex && dbex.id)) : null;
    const done = kind === 'ex' ? doneTodayFor(e) : 0;
    const full = done >= (+e.sets || 0) && done > 0;
    const ssCls = g ? ` ss ss-${g.letter.toLowerCase()}${g.pos === 0 ? ' ss-first' : ''}${g.last ? ' ss-last' : ''}` : ''; // PILLAR 1: colored left border
    return `<div class="ex-card${full ? ' done' : ''}${ssCls}" data-kind="${kind}" data-idx="${i}" data-ex="${esc(e.id)}" data-muscle="${esc(e.muscle || '')}"${g ? ` data-ss="${g.letter}"` : ''} role="button" tabindex="0" aria-label="${esc(e.name)}, ${esc(srText(e))}${g ? ', ' + esc(ssName(g)) + ' ' + (g.pos + 1) + ' of ' + g.size : ''}">
      <span style="position:relative">${kind === 'ex' ? `<span class="ex-num">${i + 1}</span>` : ''}${formAnim(e, kind === 'wu' ? 'md' : '')}</span>
      <div class="meta">
        <b>${esc(e.name)}</b>
        <div class="sr"><span>${esc(srText(e))}</span>${g ? `<span class="ss-badge ss-${g.letter.toLowerCase()}">${esc(ssName(g))} · ${g.pos + 1}/${g.size}</span>` : ''}${done ? `<span class="done-badge">${icon('check')}${done}/${e.sets}</span>` : ''}</div>
        ${e.detail ? `<div class="prev">${esc(e.detail)}</div>` : ''}
        ${prev.length ? `<div class="prev">Last: ${esc(prev.map(s => setLabel(s)).join(', '))}</div>` : ''}
        ${sug && !full ? `<div class="tip">${esc(sug.message)}</div>` : ''}
      </div>
      <div class="side">
        <button type="button" class="form-btn" data-form="${esc(e.id)}" aria-label="Form tips for ${esc(e.name)}">${icon('info')}Form</button>
        ${watchBtn(e)}
      </div>
    </div>`;
  }
  function renderToday() {
    const s = todaySession(), box = $('#today');
    if (!s || !sessionSets(s.id).length) {
      box.innerHTML = `<div class="empty-msg"><span class="em-ic">${icon('dumbbell')}</span><b>No sets yet today</b>Pick an exercise above and log your first set. Your sets show up here.</div>`; return;
    }
    const groups = [];
    for (const set of sessionSets(s.id)) { let g = groups.find(g => g.ex === set.exercise_id); if (!g) groups.push(g = { ex: set.exercise_id, sets: [] }); g.sets.push(set); }
    box.innerHTML = groups.reverse().map(g => {
      const ex = exById(g.ex);
      const vol = C.volumeOf(g.sets, w); // UPGRADE 4: working-set volume only
      const open = g.sets.find(x => x.id === trayFor);
      return `<div class="group"><div class="group-h"><span>${esc(ex?.name || '?')}</span><small>${setsLabel(g.sets)} · ${fmtN(vol)} ${U()}</small>
          <button type="button" class="dup-last" data-dup-last="${esc(g.ex)}" aria-label="Log another ${esc(ex?.name || '')} set like the last one">${icon('plus')}Same</button></div>
        <div class="sets">${setChips(g.sets)}</div>${open ? trayHTML(open) : ''}</div>`;
    }).join('') + (s.ended_at ? '' : `<button type="button" class="finish-big" id="finish-big">${icon('check')}<span><b>Finish Workout</b><small>${esc(setsLabel(sessionSets(s.id)))} · see your recap</small></span></button>`);
  }
  function isPR(set) {
    if (!C.isWorkingSet(set)) return false; // UPGRADE 4: warm-ups never make a PR
    const v = C.e1rm(w(set), set.reps); if (!v) return false;
    const earlier = workingSets(db.sets).filter(s => s.exercise_id === set.exercise_id && s.logged_at < set.logged_at);
    // v1.0.3: a PR needs an earlier WORKOUT to beat; better sets in your very first session are part of the baseline
    return earlier.some(s => s.session_id !== set.session_id) && earlier.every(s => C.e1rm(w(s), s.reps) < v);
  }
  function renderLogger() {
    const ex = curEx && exById(curEx);
    const b = $('#cur-ex');
    b.textContent = ex ? ex.name : 'Pick or add an exercise';
    b.classList.toggle('empty', !ex);
    $('#ex-info').classList.toggle('hidden', !ex); // PILLAR 4 · v3.1.0: your own exercises get a basic guide too
    $$('.unit-label').forEach(e => (e.textContent = U()));
    const ls = ex && lastWorkingSetOf(ex.id); // FIX 9: warm-ups are never copied by Same again
    const same = $('#same-btn');
    same.disabled = !ls;
    same.innerHTML = ls ? `Same again<br><small style="color:var(--mute);font-weight:600">${esc(setLabel(ls))}</small>` : 'Same again';
    // UPGRADE 4: previous set reference + 1-tap Copy Last (pre-fills weight and reps; you still tap Log set)
    const tm = !!(ex && isTimedEx(ex.id)); // v3.3.0: Posture & Stretch hold = seconds x sets
    const lgr = $('#logger'); lgr.classList.toggle('timed', tm);
    $('#reps-label').firstChild.textContent = tm ? 'Seconds held' : 'Reps';
    $('#reps').setAttribute('aria-label', tm ? 'Seconds held' : 'Reps');
    $('#hold-btn').classList.toggle('hidden', !tm);
    const lw = ex && (lastWorkingSetOf(ex.id) || lastSetOf(ex.id));
    const lr = $('#last-ref');
    if (lw) {
      const eff = lw.rpe != null ? ` @ RPE ${lw.rpe}` : lw.rir != null ? ` @ ${lw.rir} RIR` : ''; // FEATURE 1
      $('#last-ref-t').innerHTML = `Last time: <b>${esc(lw.t ? fmtHold(lw.reps) + ' hold' : C.formatSetPill('', w(lw), U(), lw.reps, 1, lw.kind))}${esc(eff)}</b><small>${esc(relDays(lw.logged_at))}</small>`;
      $('#copy-last').setAttribute('aria-label', lw.t ? `Copy last hold: ${fmtHold(lw.reps)}` : `Copy last set: ${fmtN(w(lw))} ${U()} × ${lw.reps}${eff}`);
      lr.classList.remove('hidden');
    } else lr.classList.add('hidden');
    renderSetType();
    renderEffortQL();
    const prev = ex && prevSessionSets(ex.id);
    const pl = $('#prev-line'), pb = $('#progress-badge');
    let nudge = null;
    if (prev && prev.length) {
      const slot = planSlotFor(ex.id);
      const pts = prev.map(s => ({ weight: w(s), reps: s.reps }));
      const popts = progressOptsFor(ex.id);
      nudge = tm ? null : C.progressNudge(pts, slot ? slot.reps : null, U(), popts); // PILLAR 3: green "Ready to progress" badge
      const sug = nudge || tm ? null : C.overloadSuggestion(pts, slot ? slot.reps : null, U(), popts);
      pl.innerHTML = `Last session: <b>${esc(prev.map(s => setLabelK(s)).join(', '))}</b>${sug ? ` · ${esc(sug.message)}` : ''}`;
      pl.classList.remove('hidden');
    } else { pl.classList.add('hidden'); pl.innerHTML = ''; }
    if (nudge) {
      const a = nudge.weight ? `${fmt2(nudge.weight)} × ${nudge.reps}` : `${nudge.reps} reps`, b2 = nudge.weight ? `${fmt2(nudge.altWeight)} × ${nudge.altReps}` : '';
      pb.innerHTML = `<span class="pg-ic">${icon('chart')}</span><span class="pg-t" id="progress-text">${esc(nudge.text)}</span>
        <span class="pg-btns"><button type="button" data-prog="a" aria-label="Use ${esc(a)}">${esc(a)}</button>${b2 ? `<button type="button" data-prog="b" aria-label="Use ${esc(b2)}">${esc(b2)}</button>` : ''}</span>`;
      pb.dataset.a = JSON.stringify([nudge.weight, nudge.reps]); pb.dataset.b = JSON.stringify([nudge.altWeight, nudge.altReps]);
      pb.classList.remove('hidden');
    } else { pb.classList.add('hidden'); pb.innerHTML = ''; }
    // FEATURE 1: "Target: 205 lb × 7 or 210 lb × 6" (beat last time by a rep or a small jump). Tap one to pre-fill it.
    const tl = $('#target-line'), tb = !nudge && !tm && ex ? targetBase(ex.id) : null;
    const tg = tb ? C.targetNudge({ weight: w(tb), reps: tb.reps }, (planSlotFor(ex.id) || {}).reps || null, U(), stepFor('weight'), progressOptsFor(ex.id)) : null;
    if (tg) {
      const lab = x => (x.weight ? `${fmt2(x.weight)} ${U()} × ${x.reps}` : `${x.reps} reps`);
      tl.innerHTML = `<span class="tg-l">${icon('chart')}Target</span><button type="button" data-tg="a" aria-label="Use ${esc(lab(tg.a))}">${esc(lab(tg.a))}</button>${tg.b ? `<span class="tg-or">or</span><button type="button" data-tg="b" aria-label="Use ${esc(lab(tg.b))}">${esc(lab(tg.b))}</button>` : ''}<small class="tg-vs">to beat ${esc(lab({ weight: w(tb), reps: tb.reps }))}${tb.session_id !== (todaySession() || {}).id ? ' from last session' : ''}</small>`;
      tl.dataset.a = JSON.stringify([tg.a.weight, tg.a.reps]); tl.dataset.b = tg.b ? JSON.stringify([tg.b.weight, tg.b.reps]) : '';
      tl.setAttribute('aria-label', tg.text); tl.classList.remove('hidden');
    } else { tl.classList.add('hidden'); tl.innerHTML = ''; }
    renderWuq(); renderExRestBtn(); renderNotes(); renderQLSuperset(); renderRoutineStrip();
  }
  // FEATURE 1: the set to beat = your best working set of the last session (or your last working set)
  function targetBase(exId) {
    const prev = (prevSessionSets(exId) || []).filter(C.isWorkingSet);
    if (prev.length) return prev.reduce((a, s) => (C.e1rm(w(s), s.reps) > C.e1rm(w(a), a.reps) ? s : a));
    return lastWorkingSetOf(exId);
  }
  // PILLAR 3: optional RPE (6–10) / RIR (0–4) pills for working sets (Settings → Effort tracking, off by default)
  let qlEffort = null;
  function effortHTML(id, mode, val) {
    const opts = mode === 'rpe' ? [6, 7, 8, 9, 10] : [0, 1, 2, 3, 4];
    return `<div class="effort" id="${id}" role="radiogroup" aria-label="${mode === 'rpe' ? 'Effort (RPE 6 to 10, optional)' : 'Reps in reserve (0 to 4, optional)'}"><span class="ef-l" aria-hidden="true">${mode === 'rpe' ? 'RPE' : 'RIR'}</span>${opts.map(v =>
      `<button type="button" role="radio" data-ef="${v}" aria-checked="${val === v}" class="${val === v ? 'on' : ''}" aria-label="${mode === 'rpe' ? 'RPE ' + v : v + ' reps in reserve'}">${v}</button>`).join('')}</div>`;
  }
  function renderEffortQL() {
    const box = $('#effort-wrap'), mode = S().effort;
    if (mode === 'off' || qlKind === 'warmup') { box.innerHTML = ''; box.classList.add('hidden'); return; }
    box.innerHTML = effortHTML('effort-ql', mode, qlEffort); box.classList.remove('hidden');
  }
  const effortOpts = v => { const m = S().effort; return v == null || m === 'off' ? {} : m === 'rpe' ? { rpe: v } : { rir: v }; };
  function renderLog() { renderHeader(); renderLookCard(); renderInstallUI(); renderHero(); renderStartPaths(); renderDietLaunch(); renderDash(); renderProgressStrip(); renderFocus(); renderTodayPlan(); renderPeek(); renderChips(); renderLogger(); renderToday(); renderClock(); }

  // ---------------- logging ----------------
  let curEx = null; // set in boot() once storage is open
  // UPGRADE 4: Quick Log set type: '' (normal) | 'warmup' (W) | 'failure' (F)
  let qlKind = '';
  function renderSetType() {
    $$('#set-type button').forEach(b => { const on = (b.dataset.k || '') === qlKind; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  }
  const stepFor = f => (f === 'reps' ? 1 : U() === 'kg' ? 2.5 : 5);
  function logSet(exId, weight, reps, unit = U(), count = 1, kind, opts = {}) {
    const woNow = activeWorkout();
    const openToday = openSessionForWorkout(woNow); // v3.7.1 · v3.8.2: skips kept unfinished sessions and earlier finished workouts
    const sess = openToday ? openToday : (woNow && !woNow.showSummary && todaySessions().some(x => x.ended_at) ? ensureTodaySession({ forceNew: true }) : ensureTodaySession());
    if (sess.ended_at && !woNow) delete sess.ended_at;
    const made = [], timed = isTimedEx(exId); // v3.3.0 / v3.7.0: seconds held x sets (weight stays 0)
    if (timed) weight = 0;
    for (let i = 0; i < count; i++) {
      const t = new Date(Date.now() + i);
      const set = { id: uid(), session_id: sess.id, exercise_id: exId, weight: +weight, unit, reps: +reps, logged_at: t.toISOString() };
      if (timed) { set.t = 1; set.duration_unit = 'seconds'; }
      if (kind) set.kind = kind;
      if (kind !== 'warmup') { const r = C.normRpe(opts.rpe), q = C.normRir(opts.rir); if (r != null) set.rpe = r; else if (q != null) set.rir = q; } // PILLAR 3
      db.sets.push(set); made.push(set);
    }
    const wuMsg = !opts.quiet ? advanceWuq(exId, kind) : ''; // FEATURE 4: next queued warm-up (or your work set) is loaded
    save(); buzz(opts.quiet ? 10 : 18);
    ensurePersist(); // UPGRADE 1: first logged set → protect storage
    if (isHomeV()) renderLog();
    const ex = exById(exId);
    const pr = made.some(isPRany); // v2.1.0: est. 1RM or weight record
    const firstEver = kind !== 'warmup' && !workingSets(db.sets).some(x => x.exercise_id === exId && !made.includes(x)); // FIX 6: baseline
    const prSet = made.find(isPRany);
    if (pr) celebratePR(prSet);
    const flow = kind !== 'warmup' && !opts.noRest ? (supersetFlow(exId) || qlSupersetFlow(exId)) : null; // PILLAR 1 · FEATURE 3
    const rtMsg = kind !== 'warmup' && !opts.noRest && !flow ? routineAdvance(exId) : ''; // FEATURE 5: routine moves on after its target sets
    if (!opts.quiet) toast(`${pr ? '🏆 PR! ' : firstEver ? '📌 Baseline set: ' : 'Logged '}${ex.name} ${timed ? fmtHold(reps) + ' hold' : fmtN(C.convert(+weight, unit, U())) + '×' + reps}${count > 1 ? ` ×${count} sets` : ''}${kind === 'warmup' ? ' (warm-up)' : kind === 'failure' ? ' (to failure)' : ''}${flow && flow.next && !flow.rest ? ` · ${flow.tag ? flow.tag + ' ' : ssName(flow.g) + ': '}${flow.next.name} next` : ''}${wuMsg}${rtMsg}`, 'Undo', () => {
      db.sets = db.sets.filter(s => !made.includes(s)); cleanupSession(sess.id); save(); renderLog();
    });
    if (pr && !opts.quiet) prToastLink(prSet); // V104 3: tap the PR toast → this lift's chart with the PR highlighted
    if (kind !== 'warmup' && !opts.noRest) {
      if (!flow) startRest(restSecsFor(exId), rtMsg ? rtMsg.replace(/^ · /, '') : '', ex.name, exId);
      else applyQuickFlow(flow, ex.name, exId);
    }
    return made;
  }
  // FEATURE 2: every exercise remembers its own rest (falls back to Settings → Rest timer, 90 s by default)
  function resolveExForRest(exId) {
    if (!exId) return null;
    let ex = exById(exId);
    if (ex) return ex;
    const slots = (activeWorkout() ? woSlots() : []);
    const slot = slots.find(x => x.id === exId) || findSlot(exId);
    if (slot) {
      ex = dbExFor(slot) || db.exercises.find(x => C.normName(x.name) === C.normName(slot.name));
      if (ex) return ex;
    }
    const lib = C.EXERCISES[exId];
    if (lib) return db.exercises.find(x => C.normName(x.name) === C.normName(lib.name)) || null;
    return null;
  }
  function restSecsFor(exId) { return C.restFor(resolveExForRest(exId), S()); }
  const fmtRest = s => (s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : s >= 120 ? `${s / 60} min` : `${s}s`);
  function rememberRest(exId, secs) {
    const ex = resolveExForRest(exId); if (!ex) return false;
    secs = Math.max(15, Math.min(900, Math.round(secs / 5) * 5));
    if (ex.rest === secs) return false;
    ex.rest = secs; save(); return true;
  }
  // PILLAR 1: Quick Log in a superset/circuit from today's plan → jump to the next paired exercise with no rest;
  // the rest timer starts only after the LAST exercise of the round.
  function supersetFlow(exId) {
    const day = homeDay(), slots = day.exercises || [], ex = exById(exId);
    if (day.rest || !slots.length || !ex) return null;
    const i = slots.findIndex(p => p.id === exId || C.normName(p.name) === C.normName(ex.name)); if (i < 0) return null;
    const g = ssGroups(day)[i]; if (!g) return null;
    const nx = C.supersetNext(g.members.map(m => ({ done: doneTodayFor(slots[m]), target: +slots[m].sets || 3 })), g.pos);
    const after = slots[g.members[g.size - 1] + 1] || null;
    return { g, rest: nx.rest, roundDone: !!nx.roundDone, groupDone: !!nx.groupDone, next: nx.nextPos != null ? slots[g.members[nx.nextPos]] : after };
  }
  function applyQuickFlow(flow, exName, exId) {
    if (!flow.rest) { if (flow.next) autoSelect(flow.next); return; }
    startRest(restSecsFor(exId), flow.next ? (flow.roundDone ? `Round done · Next: ${flow.next.name}` : `Next up: ${flow.next.name}`) : '', exName, exId);
    if (flow.next) autoSelect(flow.next);
  }
  function autoSelect(planEx) { const e = ensureExercise(planEx); selectExercise(e.id, true); }
  // V104 3: the PR burst is a button for 2.6 s: tap it to see that lift's chart with the new PR highlighted
  let lastPR = null;
  const prRef = s => (s ? { exId: s.exercise_id, setId: s.id, sid: s.session_id } : null);
  function celebratePR(set) {
    lastPR = prRef(set);
    const el = $('#pr-burst'); el.innerHTML = `🏆 New PR!${lastPR ? '<small>Tap to see the chart</small>' : ''}`; el.classList.remove('hidden');
    el.classList.toggle('tappable', !!lastPR);
    clearTimeout(celebratePR.t); celebratePR.t = setTimeout(() => el.classList.add('hidden'), lastPR ? 2600 : 1400);
    confetti(70);
  }
  function prToastLink(set) {
    const sp = $('#toast span'); if (!sp || !set) return;
    sp.textContent += ' · View chart ›';
    sp.classList.add('toast-link'); sp.setAttribute('role', 'button'); sp.tabIndex = 0; sp.dataset.prSet = set.id;
  }
  function openPRChart(ref) {
    if (!ref || !exById(ref.exId)) return;
    $('#pr-burst').classList.add('hidden'); $('#toast').classList.add('hidden');
    liftHL = Object.assign({}, ref); metric = 'e1rm'; // PRs are judged on estimated 1RM
    window.__llPRChart = ref; // test hook
    if (woLayer && !woLayer.closed) { openChartFull(ref.exId); return; } // over the workout: Back returns to it
    if (chartLayer && !chartLayer.closed) closeLayer(chartLayer);
    if (sheetLayer && !sheetLayer.closed) closeSheet();
    go('lift', ref.exId);
  }
  $('#pr-burst').addEventListener('click', () => openPRChart(lastPR));
  $('#toast').addEventListener('click', e => { const t = e.target.closest('[data-pr-set]'); if (!t) return; const s = db.sets.find(x => x.id === t.dataset.prSet); if (s) openPRChart(prRef(s)); });
  $('#toast').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-pr-set]')) { e.preventDefault(); e.target.click(); } });
  document.addEventListener('click', e => { const p = e.target.closest('[data-pr-open]'); if (!p) return; const s = db.sets.find(x => x.id === p.dataset.prOpen); if (s) openPRChart(prRef(s)); });
  function confetti(n = 140) {
    const cv = $('#confetti'); if (!cv.getContext) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; cv.classList.remove('hidden');
    const cols = ['#34d399', '#059669', '#f59e0b', '#34d399', '#60a5fa', '#a78bfa', '#ffffff'];
    const ps = Array.from({ length: n }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 120, y: innerHeight * .35, vx: (Math.random() - .5) * 13, vy: -Math.random() * 13 - 4, r: 4 + Math.random() * 5, c: cols[Math.floor(Math.random() * cols.length)], a: Math.random() * 6, va: (Math.random() - .5) * .4 }));
    const t0 = performance.now();
    cancelAnimationFrame(confetti.raf);
    const tick = t => {
      const el = t - t0; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of ps) { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.globalAlpha = Math.max(0, 1 - el / 2400); ctx.fillStyle = p.c; ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); }
      if (el < 2400) confetti.raf = requestAnimationFrame(tick); else { ctx.clearRect(0, 0, innerWidth, innerHeight); cv.classList.add('hidden'); }
    };
    confetti.raf = requestAnimationFrame(tick);
  }

  $('#hold-btn').onclick = () => openHoldTimer(sec => { $('#reps').value = sec; buzz(10); toast(`${fmtHold(sec)} ready. Tap Log set to save it.`, null, null, 1800); }, parseInt($('#reps').value, 10) || 0);
  $('#log-btn').onclick = () => {
    if (!curEx) { $('#new-ex').focus(); toast('Pick or add an exercise first'); return; }
    const wt = parseFloat($('#weight').value) || 0, r = parseInt($('#reps').value, 10) || 0;
    if (r <= 0) { toast(isTimedEx(curEx) ? 'Seconds must be at least 1' : 'Reps must be at least 1'); return; }
    logSet(curEx, wt, r, U(), 1, qlKind || undefined, effortOpts(qlEffort));
    qlEffort = null; renderEffortQL();
  };
  $('#same-btn').onclick = () => {
    const ls = curEx && lastWorkingSetOf(curEx); if (!ls) return; // FIX 9: copy the last working set, skip warm-ups
    $('#weight').value = fmtNum(w(ls)); $('#reps').value = ls.reps;
    const kind = qlKind === 'warmup' ? (C.normKind(ls.kind) || undefined) : (qlKind || C.normKind(ls.kind) || undefined);
    logSet(curEx, w(ls), ls.reps, U(), 1, kind, effortOpts(qlEffort));
    qlEffort = null; renderEffortQL();
  };
  // UPGRADE 4: Copy Last pre-fills weight + reps from your last working set
  $('#copy-last').onclick = () => {
    const ls = curEx && (lastWorkingSetOf(curEx) || lastSetOf(curEx)); if (!ls) return;
    $('#weight').value = fmtNum(w(ls)); $('#reps').value = ls.reps; buzz(8);
    const em = S().effort; // FEATURE 1: Copy Last also copies the effort you logged (if effort tracking is on)
    if (em === 'rpe' && ls.rpe != null) qlEffort = ls.rpe; else if (em === 'rir' && ls.rir != null) qlEffort = ls.rir;
    renderEffortQL();
    ['#weight', '#reps'].forEach(sel => { const el = $(sel); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); });
    toast(`Copied ${fmtN(w(ls))} ${U()} × ${ls.reps}${ls.rpe != null && em === 'rpe' ? ' @ RPE ' + ls.rpe : ls.rir != null && em === 'rir' ? ' @ ' + ls.rir + ' RIR' : ''}. Tap Log set when done.`, null, null, 2200);
  };
  $('#set-type').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b) return; qlKind = b.dataset.k || ''; renderSetType(); renderEffortQL(); buzz(6); });
  $('#effort-wrap').addEventListener('click', e => { const b = e.target.closest('[data-ef]'); if (!b) return; const v = +b.dataset.ef; qlEffort = qlEffort === v ? null : v; renderEffortQL(); buzz(6); try { $('#effort-ql [data-ef="' + v + '"]').focus(); } catch (err) { /* ignore */ } });
  $('#progress-badge').addEventListener('click', e => { // PILLAR 3: tap a suggestion to pre-fill it
    const b = e.target.closest('[data-prog]'); if (!b) return;
    const [wt, r] = JSON.parse($('#progress-badge').dataset[b.dataset.prog] || '[0,0]');
    $('#weight').value = fmtNum(wt); $('#reps').value = r; buzz(8);
    ['#weight', '#reps'].forEach(sel => { const el = $(sel); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); });
    toast(`Set to ${fmtN(wt)} ${U()} × ${r}. Tap Log set when done.`, null, null, 2200);
  });
  $('#target-line').addEventListener('click', e => { // FEATURE 1
    const b = e.target.closest('[data-tg]'); if (!b) return;
    const v = $('#target-line').dataset[b.dataset.tg]; if (!v) return;
    const [wt, r] = JSON.parse(v);
    if (wt) $('#weight').value = fmtNum(wt); $('#reps').value = r; buzz(8);
    ['#weight', '#reps'].forEach(sel => { const el = $(sel); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); });
    toast(`Target set: ${wt ? fmtN(wt) + ' ' + U() + ' × ' : ''}${r}${wt ? '' : ' reps'}. Tap Log set when done.`, null, null, 2200);
  });
  $('#ex-info').onclick = () => { const id = libIdFor(curEx); if (id) openFormSheet(id); else if (curEx) openFormSheet(curEx); };
  $('#plate-inline').onclick = () => openPlates();
  $('#undo-btn').onclick = () => {
    const s = todaySession(); if (!s) return;
    const ts = sessionSets(s.id); const last = ts[ts.length - 1]; if (!last) return;
    db.sets = db.sets.filter(x => x !== last); cleanupSession(s.id); save(); renderLog();
    toast(`Removed ${exById(last.exercise_id)?.name || ''} ${setLabel(last)}`, 'Restore', () => { db.sets.push(last); if (!db.sessions.some(x => x.id === s.id)) db.sessions.push(s); save(); renderLog(); });
  };
  $$('#logger .step').forEach(b => b.addEventListener('click', () => {
    const f = b.dataset.f, el = $('#' + f);
    const hold = f === 'reps' && curEx && isTimedEx(curEx); // v3.3.0: seconds go up and down by 5
    let v = (parseFloat(el.value) || 0) + (hold ? 5 : stepFor(f)) * +b.dataset.d;
    v = Math.max(0, f === 'reps' ? Math.round(v) : Math.round(v * 100) / 100);
    el.value = fmtNum(v); buzz(8);
  }));
  ['weight', 'reps'].forEach(id => $('#' + id).addEventListener('focus', e => e.target.select()));
  $('#chips').addEventListener('click', e => { const c = e.target.closest('.chip[data-id]'); if (c) { buzz(8); selectExercise(c.dataset.id); } });
  $('#cur-ex').onclick = () => { if (curEx) go('lift', curEx); else $('#new-ex').focus(); };
  $('#today').addEventListener('click', e => onSetsClick(e));

  // ----- inline add with fuzzy duplicate matching -----
  const newEx = $('#new-ex'), sug = $('#ex-suggest');
  function suggestions(q) { // FIX 3: your exercises first, then the full built-in library
    const names = db.exercises.map(e => e.name);
    const r = C.searchExercises(q, db.exercises, C.libraryList(), 6);
    return { scored: r.mine, lib: r.lib, exact: C.findMatch(q, names, 0.97) || C.libraryList().find(e => C.normName(e.name) === C.normName(q)) };
  }
  function renderSuggest() {
    const q = newEx.value.trim();
    if (!q) { sug.classList.add('hidden'); return; }
    const { scored, lib, exact } = suggestions(q);
    let html = scored.map(x => `<button type="button" data-use="${x.e.id}">${esc(x.e.name)}<small>${x.s >= 0.78 ? 'Already in your list, use this' : 'Similar exercise'}</small></button>`).join('');
    html += lib.map(x => `<button type="button" data-lib="${esc(x.e.id)}" class="sg-lib">${esc(x.e.name)}<small>Library · ${esc(cap(x.e.muscle || ''))}${x.e.equipment ? ' · ' + esc(x.e.equipment) : ''}</small></button>`).join('');
    if (!exact) html += `<button type="button" data-add="1">+ Add “${esc(titleCase(q))}”<small>${scored.some(x => x.s >= 0.78) ? 'Only if it is really a different exercise' : 'New exercise'}</small></button>`;
    sug.innerHTML = html; sug.classList.remove('hidden');
  }
  newEx.addEventListener('input', renderSuggest);
  newEx.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = newEx.value.trim(); if (!q) return;
    const m = C.findMatch(q, db.exercises.map(x => x.name));
    if (m) { pickNew(db.exercises.find(x => x.name === m.name).id, q); return; }
    const libExact = C.libraryList().find(e => C.normName(e.name) === C.normName(q)); // FIX 3: exact library name → the library exercise
    if (libExact) pickLib(libExact.id); else pickNew(null, q); // anything else: tap a suggestion, or Enter adds it as typed
  });
  sug.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.lib) { pickLib(b.dataset.lib); return; } pickNew(b.dataset.use || null, newEx.value.trim()); });
  function pickLib(libId) { // FIX 3: a library exercise becomes one of yours (same id, so pictures + form tips work)
    const lib = C.EXERCISES[libId]; if (!lib) return;
    const e = ensureExercise({ id: libId, name: lib.name }); save();
    newEx.value = ''; sug.classList.add('hidden'); newEx.blur();
    selectExercise(e.id);
  }
  function pickNew(id, q) {
    const created = !id;
    if (!id) { id = addExercise(q).id; save(); }
    newEx.value = ''; sug.classList.add('hidden'); newEx.blur();
    selectExercise(id);
    if (created) { // v1.1.0: say a NEW custom exercise was made (Undo removes it while it has no sets)
      const ex = exById(id);
      toast(`Added “${ex.name}” to your exercises`, 'Undo', () => {
        if (db.sets.some(s => s.exercise_id === id)) { toast('It has sets now, so it stays. Rename or delete it in Settings → My exercises.'); return; }
        db.exercises = db.exercises.filter(x => x.id !== id);
        if (curEx === id) { curEx = null; db.meta.currentEx = null; }
        const q2 = db.meta.qlss; if (q2) { q2.ids = q2.ids.filter(x => x !== id); if (!q2.ids.length) delete db.meta.qlss; }
        save(); renderLog();
      }, 3500);
    }
  }
  document.addEventListener('click', e => { if (!e.target.closest('.add-row')) sug.classList.add('hidden'); });

  const stepperHTML = (id, label, val, mode) => `<div class="stepper"><div class="label">${label}</div><div class="row"><button type="button" class="step" data-e="${mode}" data-d="-1" aria-label="Less">−</button><input id="${id}" class="val" type="number" inputmode="${mode === 'w' ? 'decimal' : 'numeric'}" step="any" value="${val}" aria-label="${label}"><button type="button" class="step" data-e="${mode}" data-d="1" aria-label="More">+</button></div></div>`;
  const sessCache = {};
  // UPGRADE 4: shared Normal / W / F picker (radio group, keyboard + screen-reader friendly)
  const setTypeHTML = (id, k) => `<div class="set-type" id="${id}" role="radiogroup" aria-label="Set type">${[['', 'Normal', ''], ['warmup', 'Warm-up', 'W'], ['failure', 'Failure', 'F'], ['drop', 'Drop', 'D']].map(([v, t, l]) =>
    `<button type="button" role="radio" data-k="${v}" aria-checked="${v === k}" class="${v === k ? 'on' : ''}">${l ? `<b class="${v === 'warmup' ? 'k-w' : v === 'drop' ? 'k-d' : 'k-f'}">${l}</b>` : ''}${t}</button>`).join('')}</div>`;
  function editSet(id) {
    const s = db.sets.find(x => x.id === id); if (!s) return;
    const ex = exById(s.exercise_id);
    const effMode = S().effort !== 'off' ? S().effort : s.rpe != null ? 'rpe' : s.rir != null ? 'rir' : 'off';
    sessCache[s.session_id] = db.sessions.find(x => x.id === s.session_id);
    openSheet('Edit set', `<p class="fine" style="margin-top:0"><b style="color:var(--text);font-size:16px">${esc(ex?.name)}</b><br>${fmtDate(s.logged_at)} · <span class="set-time">${fmtTime(s.logged_at)}</span></p>
      <div class="steppers">${stepperHTML('ew', 'Weight ' + U(), fmtNum(w(s)), 'w')}${stepperHTML('er', 'Reps', s.reps, 'r')}</div>
      ${setTypeHTML('es-type', C.normKind(s.kind) || '')}
      <div id="es-eff">${effMode !== 'off' ? effortHTML('es-effort', effMode, effMode === 'rpe' ? s.rpe ?? null : s.rir ?? null) : ''}</div>
      <div class="btn-row"><button type="button" class="danger" id="del">Delete</button><button type="button" class="primary" id="ok">Save</button></div>`, el => {
      let k = C.normKind(s.kind) || '';
      let ef = effMode === 'rpe' ? (s.rpe ?? null) : effMode === 'rir' ? (s.rir ?? null) : null; // PILLAR 3
      el.querySelector('#es-eff').addEventListener('click', e => { const b = e.target.closest('[data-ef]'); if (!b) return; const v = +b.dataset.ef; ef = ef === v ? null : v; el.querySelector('#es-eff').innerHTML = effortHTML('es-effort', effMode, ef); });
      el.querySelector('#es-type').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (!b) return; k = b.dataset.k || ''; el.querySelectorAll('#es-type button').forEach(x => { const on = (x.dataset.k || '') === k; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); });
      el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => {
        const inp = el.querySelector(b.dataset.e === 'w' ? '#ew' : '#er');
        inp.value = fmtNum(Math.max(0, (parseFloat(inp.value) || 0) + stepFor(b.dataset.e === 'w' ? 'weight' : 'reps') * +b.dataset.d));
      });
      el.querySelector('#ok').onclick = () => {
        const r = parseInt(el.querySelector('#er').value, 10);
        if (!(r > 0)) { toast('Reps must be at least 1'); return; }
        const nw = parseFloat(el.querySelector('#ew').value) || 0;
        if (nw !== parseFloat(fmtNum(w(s)))) { s.weight = nw; s.unit = U(); } // FIX 16: unchanged weight keeps its original unit + value
        s.reps = r;
        if (s.t === 1) s.duration_unit = 'seconds';
        if (k) s.kind = k; else delete s.kind;
        if (effMode !== 'off') { delete s.rpe; delete s.rir; if (ef != null && k !== 'warmup') s[effMode] = ef; }
        carryEditedSet(s.id); // v3.6.2 item 5
        trayFor = null; save(); closeSheet(); rerender(); if ($('#workout') && !$('#workout').classList.contains('hidden') && activeWorkout() && !activeWorkout().showSummary) renderWorkout(); syncQuickLogFrom(s); toast('Set updated');
      };
      el.querySelector('#del').onclick = () => { closeSheet(); trayFor = null; deleteSetWithUndo(s); };
    });
  }

  // ---------------- VOICE ----------------
  // UPGRADE 3: hardened "Tap or Speak". Feature-detected; unsupported browsers get a visibly disabled mic with a tooltip.
  // Nothing is saved until you tap Confirm on the pill that shows exactly what was heard and parsed.
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const VOICE_UNSUPPORTED = "Voice logging isn't supported in this browser";
  let rec = null, listening = false, pressT = 0, heard = '';
  let voiceStart = null; // v3.5.3: the #mic-btn start(), reused by the Home Quick log mic
  (function setupMic() {
    const mic = $('#mic-btn'), hint = $('#mic-hint');
    mic.classList.remove('hidden');
    if (!SR) {
      mic.classList.add('disabled');
      mic.setAttribute('aria-disabled', 'true');
      mic.setAttribute('aria-label', VOICE_UNSUPPORTED);
      mic.title = VOICE_UNSUPPORTED; mic.dataset.tip = VOICE_UNSUPPORTED;
      mic.addEventListener('click', () => { hint.textContent = VOICE_UNSUPPORTED + '. Try Chrome on Android, or type it in.'; buzz(6); });
      return;
    }
    mic.title = 'Tap or hold, then say “bench 185 for 8”';
    const start = () => {
      if (listening) { try { rec.stop(); } catch (e) { /* already stopped */ } return; }
      heard = ''; $('#voice-card').classList.add('hidden');
      try {
        rec = new SR();
        rec.lang = navigator.language || 'en-US'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
        rec.onresult = e => { heard = [...e.results].map(r => r[0].transcript).join(' '); hint.textContent = '“' + heard + '”'; }; // live transcript
        rec.onerror = e => {
          if (e.error === 'aborted') return;
          hint.textContent = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone is blocked. Allow it in your browser settings.'
            : e.error === 'no-speech' ? 'Didn’t catch that. Try again.' : e.error === 'audio-capture' ? 'No microphone found.'
            : e.error === 'network' ? 'Voice needs an internet connection on this phone.' : 'Voice error: ' + e.error;
        };
        rec.onend = () => { listening = false; mic.classList.remove('live'); mic.setAttribute('aria-pressed', 'false'); if (heard.trim()) handleVoice(heard.trim()); else if (hint.textContent === 'Listening…') hint.textContent = ''; };
        rec.start(); listening = true; mic.classList.add('live'); mic.setAttribute('aria-pressed', 'true'); hint.textContent = 'Listening…'; buzz();
      } catch (err) { listening = false; mic.classList.remove('live'); hint.textContent = 'Voice could not start here. Type it instead.'; }
    };
    voiceStart = start; // v3.5.3
    mic.addEventListener('pointerdown', e => { e.preventDefault(); pressT = Date.now(); start(); });
    const release = () => { if (listening && pressT && Date.now() - pressT > 450) { try { rec.stop(); } catch (e) { /* ignore */ } } pressT = 0; };
    mic.addEventListener('pointerup', release); mic.addEventListener('pointercancel', release);
    mic.addEventListener('contextmenu', e => e.preventDefault());
    mic.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); start(); } });
    hint.textContent = 'Tap the mic and say “bench 135 for 8”';
  })();

  // v3.5.2: speak-into-the-box for AI fields, and Listen on diet / pain results.
  // Reuses Web Speech Recognition (same API as Quick log). Permission is requested only on tap.
  // Spoken text fills the box so the user can edit it — never auto-submits. No new storage keys.
  let aiRec = null, aiMicBtn = null, aiMicHint = null, aiListening = false;
  const AI_SPEECH_LANG = { en: 'en-US', hi: 'hi-IN', hinglish: 'hi-IN', pa: 'pa-IN', 'pa-latn': 'pa-IN', gu: 'gu-IN', bn: 'bn-IN', ta: 'ta-IN', ur: 'ur-PK', es: 'es-ES', fr: 'fr-FR', ar: 'ar-SA', zh: 'zh-CN' };
  function aiSpeechLang(code) {
    if (!code) return (typeof navigator !== 'undefined' && (navigator.language || (navigator.languages && navigator.languages[0]))) || 'en-US';
    const c = String(code);
    if (AI_SPEECH_LANG[c]) return AI_SPEECH_LANG[c];
    if (/^[a-z]{2}(-[A-Za-z]+)?$/.test(c)) return c;
    return 'en-US';
  }
  function stopAiMic() {
    if (!aiListening) return;
    try { if (aiRec) aiRec.stop(); } catch (e) { /* ignore */ }
    aiListening = false;
    if (aiMicBtn) { aiMicBtn.classList.remove('live'); aiMicBtn.setAttribute('aria-pressed', 'false'); }
    if (aiMicHint && /Listening/i.test(aiMicHint.textContent || '')) aiMicHint.textContent = '';
    aiRec = null; aiMicBtn = null;
  }
  function fillSpoken(input, text) {
    if (!input) return;
    input.value = text;
    try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* ignore */ }
    try { input.focus(); } catch (e) { /* ignore */ }
  }
  function startAiMic(btn, input, hint, langFn) {
    if (!SR || !btn || !input) return;
    if (aiListening && aiMicBtn === btn) { stopAiMic(); return; }
    stopAiMic();
    if (listening && rec) { try { rec.stop(); } catch (e) { /* Quick log mic */ } }
    const lang = (typeof langFn === 'function' ? langFn() : langFn) || aiSpeechLang();
    try {
      aiRec = new SR();
      aiRec.lang = lang;
      aiRec.interimResults = true; aiRec.continuous = false; aiRec.maxAlternatives = 1;
      let heardAi = '';
      aiRec.onresult = e => { heardAi = [...e.results].map(r => r[0].transcript).join(' '); if (hint) hint.textContent = '“' + heardAi + '”'; };
      aiRec.onerror = e => {
        if (!hint || e.error === 'aborted') return;
        hint.textContent = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone is blocked. Allow it in your browser settings.'
          : e.error === 'no-speech' ? 'Didn’t catch that. Try again.' : e.error === 'audio-capture' ? 'No microphone found.'
          : e.error === 'network' ? 'Voice needs an internet connection on this phone.' : 'Voice error: ' + e.error;
      };
      aiRec.onend = () => {
        const text = heardAi.trim();
        const thisBtn = btn, thisHint = hint, thisInput = input;
        aiListening = false;
        thisBtn.classList.remove('live'); thisBtn.setAttribute('aria-pressed', 'false');
        if (aiMicBtn === thisBtn) { aiMicBtn = null; aiRec = null; }
        if (text) fillSpoken(thisInput, text);
        else if (thisHint && thisHint.textContent === 'Listening…') thisHint.textContent = '';
      };
      aiRec.start(); // permission is requested here, only after the tap
      aiListening = true; aiMicBtn = btn; aiMicHint = hint || null;
      btn.classList.remove('hidden'); btn.classList.add('live'); btn.setAttribute('aria-pressed', 'true');
      if (hint) hint.textContent = 'Listening…';
      buzz();
    } catch (err) {
      aiListening = false;
      btn.classList.remove('live');
      if (hint) hint.textContent = 'Voice could not start here. Type it instead.';
    }
  }
  function bindAiMic(btn, input, opts) {
    opts = opts || {};
    if (!btn || !input) return;
    if (!SR) { btn.classList.add('hidden'); btn.setAttribute('aria-hidden', 'true'); return; }
    btn.classList.remove('hidden');
    btn.removeAttribute('aria-hidden');
    const wrap = btn.closest('.ai-speak-wrap, .add-row');
    if (wrap) wrap.classList.add('has-mic');
    const hint = opts.hintEl || null;
    const langFn = typeof opts.lang === 'function' ? opts.lang : () => opts.lang || aiSpeechLang();
    btn.onclick = e => { e.preventDefault(); e.stopPropagation(); startAiMic(btn, input, hint, langFn); };
    btn.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startAiMic(btn, input, hint, langFn); } };
  }

  let speakUtter = null, speakBtn = null;
  function voiceForLang(lang) {
    if (!window.speechSynthesis || typeof speechSynthesis.getVoices !== 'function') return null;
    const want = aiSpeechLang(lang).toLowerCase(), base = want.split('-')[0];
    const voices = speechSynthesis.getVoices() || [];
    return voices.find(v => (v.lang || '').toLowerCase() === want)
      || voices.find(v => (v.lang || '').toLowerCase().startsWith(base + '-'))
      || voices.find(v => (v.lang || '').toLowerCase().split('-')[0] === base)
      || null;
  }
  function canListen(lang) {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return false;
    const voices = speechSynthesis.getVoices() || [];
    if (!voices.length) return true; // voices often arrive later; show, then hide in voiceschanged if none match
    return !!voiceForLang(lang);
  }
  function stopAiSpeak() {
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    speakUtter = null;
    if (speakBtn) {
      speakBtn.classList.remove('live');
      speakBtn.setAttribute('aria-pressed', 'false');
      speakBtn.innerHTML = icon('speaker') + 'Listen';
      paintIcons(speakBtn);
      speakBtn = null;
    }
  }
  function startAiSpeak(btn, text, lang) {
    if (!btn || !text || !window.speechSynthesis) return;
    if (speakBtn === btn && speechSynthesis.speaking) { stopAiSpeak(); return; }
    stopAiSpeak();
    const voices = speechSynthesis.getVoices() || [];
    const v = voiceForLang(lang);
    if (voices.length && !v) { btn.classList.add('hidden'); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = aiSpeechLang(lang);
    if (v) u.voice = v;
    u.onend = u.onerror = () => { if (speakUtter === u) stopAiSpeak(); };
    speakUtter = u; speakBtn = btn;
    btn.classList.remove('hidden'); btn.classList.add('live'); btn.setAttribute('aria-pressed', 'true');
    btn.innerHTML = icon('speaker') + 'Stop'; paintIcons(btn);
    speechSynthesis.speak(u);
  }
  function painSpeechText(r) {
    if (!r || !r.plan) return '';
    const p = r.plan, parts = [p.title, p.why];
    (p.moves || []).forEach(m => {
      const name = (C.EXERCISES[m.id] && C.EXERCISES[m.id].name) || m.id;
      parts.push(name + (m.sets || m.reps ? ', ' + (m.sets ? m.sets + (+m.sets === 1 ? ' set' : ' sets') : '') + (m.reps ? ' ' + m.reps : '') : '') + (m.note ? '. ' + m.note : ''));
    });
    if (p.safety) parts.push(p.safety);
    return parts.filter(Boolean).join('. ');
  }
  function dietSpeechText(chart) {
    if (!chart) return '';
    const parts = [chart.title];
    (chart.days || []).forEach(d => {
      parts.push(d.day + (d.kcal ? ', about ' + d.kcal + ' calories' : ''));
      (d.meals || []).forEach(m => parts.push((m.meal || 'Meal') + ': ' + (m.food || '') + (m.kcal ? ', ' + m.kcal + ' calories' : '')));
      if (d.kcalNote) parts.push(d.kcalNote);
    });
    (chart.tips || []).forEach(tip => parts.push(tip));
    return parts.filter(Boolean).join('. ');
  }
  function bindListen(btn, textFn, langFn) {
    if (!btn) return;
    const lang = typeof langFn === 'function' ? langFn() : langFn;
    const text = typeof textFn === 'function' ? textFn() : textFn;
    if (!canListen(lang) || !text) { btn.classList.add('hidden'); return; }
    btn.classList.remove('hidden');
    btn.onclick = e => { e.preventDefault(); e.stopPropagation(); startAiSpeak(btn, typeof textFn === 'function' ? textFn() : text, typeof langFn === 'function' ? langFn() : lang); };
  }
  function wireAiVoiceUi() {
    bindAiMic($('#aip-mic'), $('#aip-q'), { hintEl: $('#aip-mic-hint'), lang: () => aiSpeechLang(typeof navigator !== 'undefined' ? navigator.language : 'en-US') });
    bindAiMic($('#lib-mic'), $('#lib-search'), { hintEl: $('#lib-mic-hint'), lang: () => aiSpeechLang(typeof navigator !== 'undefined' ? navigator.language : 'en-US') });
    bindAiMic($('#diet-mic'), $('#diet-allergy'), { hintEl: $('#diet-mic-hint'), lang: () => aiSpeechLang(($('#diet-lang') && $('#diet-lang').value) || (typeof phoneLang === 'function' ? phoneLang() : 'en')) });
    bindListen($('#aip-listen'), () => painSpeechText(aiPainLast), () => (aiPainLast && aiPainLast.lang) || 'en');
    bindListen($('#diet-listen'), () => {
      const c = (dietDraft && dietDraft.chart) || (AI && AI.loadDiet() && AI.loadDiet().chart);
      return dietSpeechText(c);
    }, () => {
      const c = (dietDraft && dietDraft.chart) || (AI && AI.loadDiet() && AI.loadDiet().chart);
      return (c && c.lang) || 'en';
    });
    if (!wireAiVoiceUi._voices && window.speechSynthesis && typeof speechSynthesis.addEventListener === 'function') {
      wireAiVoiceUi._voices = true;
      speechSynthesis.addEventListener('voiceschanged', () => wireAiVoiceUi());
    }
  }
  function planFromPhrase(text) {
    // UPGRADE 3: fuzzy match against your exercises first, then the built-in library
    const lib = C.libraryList();
    const p = C.parseVoiceSet(text, [db.exercises.map(e => e.name), lib.map(e => e.name)]);
    if (!p) return { error: `Couldn’t understand “${text}”. Try “bench 185 for 8”.` };
    let exId = null, exName = null, isNew = false, libEx = null;
    if (p.match && p.matchFrom === 0) { const e = db.exercises.find(x => x.name === p.match); exId = e.id; exName = e.name; }
    else if (p.match) { libEx = lib.find(x => x.name === p.match); const e = dbExFor(libEx); if (e) { exId = e.id; exName = e.name; } else { exName = libEx.name; isNew = true; } }
    else if (p.exercise) { exName = titleCase(p.exercise); isNew = true; }
    else if (curEx) { exId = curEx; exName = exById(curEx).name; }
    else return { error: 'Say the exercise too, like “squat 225 for 5”.' };
    const ls = exId && (lastWorkingSetOf(exId) || lastSetOf(exId));
    const weight = p.weight != null ? C.convert(p.weight, p.unit || U(), U()) : ls ? w(ls) : null;
    const reps = p.reps != null ? p.reps : ls ? ls.reps : null;
    if (weight == null && reps == null) return { error: `Heard “${text}”, but no weight or reps.` };
    if (reps == null || reps <= 0) return { error: `Heard “${text}”, but no reps. Try “${exName.toLowerCase()} ${weight} for 8”.` };
    return { exId, exName, isNew, libEx, weight: weight || 0, reps, sets: p.sets || 1, kind: p.kind || '', text };
  }
  function handleVoice(text) {
    $('#mic-hint').textContent = '';
    const plan = planFromPhrase(text);
    const card = $('#voice-card');
    if (plan.error) { card.innerHTML = `<div class="parsed err">${esc(plan.error)}</div>`; card.classList.remove('hidden'); clearTimeout(handleVoice.t); handleVoice.t = setTimeout(() => card.classList.add('hidden'), 5000); return; }
    clearTimeout(handleVoice.t);
    const label = C.formatSetPill(plan.exName, plan.weight, U(), plan.reps, plan.sets, plan.kind);
    card.innerHTML = `<div class="heard">Heard: “${esc(text)}”</div>
      <div class="vpill" id="voice-pill"><span class="vp-ic">${icon('mic')}</span><span class="parsed">${esc(label)}</span>${plan.isNew ? `<small class="vp-new">${plan.libEx ? 'from library' : 'new exercise'}</small>` : ''}</div>
      <div class="btns"><button type="button" class="primary" id="v-ok">${icon('check')}Confirm</button><button type="button" class="secondary" id="v-edit">Edit</button><button type="button" class="icon-btn" id="v-cancel" aria-label="Cancel, don’t log">${icon('x')}</button></div>`;
    card.classList.remove('hidden');
    $('#v-ok').onclick = () => { card.classList.add('hidden'); commitPlan(plan); };
    $('#v-edit').onclick = () => { card.classList.add('hidden'); prefillFromPlan(plan); };
    $('#v-cancel').onclick = () => { card.classList.add('hidden'); $('#mic-hint').textContent = 'Cancelled. Nothing was logged.'; };
    try { $('#v-ok').focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
    card.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); // keep Confirm above the tab bar
  }
  function exIdForPlan(plan) {
    if (plan.exId) return plan.exId;
    if (plan.libEx) { const e = ensureExercise(plan.libEx); return e.id; }
    const m = C.findMatch(plan.exName, db.exercises.map(e => e.name), 0.97);
    return m ? db.exercises.find(x => x.name === m.name).id : addExercise(plan.exName).id;
  }
  function commitPlan(plan) {
    const id = exIdForPlan(plan);
    if (curEx !== id) qlKind = '';
    curEx = id; db.meta.currentEx = id;
    $('#weight').value = fmtNum(plan.weight); $('#reps').value = plan.reps;
    logSet(id, plan.weight, plan.reps, U(), plan.sets, plan.kind || undefined);
  }
  // UPGRADE 3: Edit pre-fills the Quick Log fields (nothing saved). A brand-new name goes into the search box to confirm.
  function prefillFromPlan(plan) {
    if (plan.exId || plan.libEx) selectExercise(exIdForPlan(plan), false);
    else { $('#new-ex').value = plan.exName; renderSuggest(); }
    $('#weight').value = fmtNum(plan.weight); $('#reps').value = plan.reps;
    qlKind = plan.kind || ''; renderSetType();
    $('#mic-hint').textContent = plan.sets > 1 ? `Fix anything, then tap Log set (${plan.sets}×).` : 'Fix anything, then tap Log set.';
    const target = plan.exId || plan.libEx ? $('#weight') : $('#new-ex');
    setTimeout(() => { $('#logger').scrollIntoView({ block: 'center', behavior: 'smooth' }); try { target.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
  }

  // ---------------- HISTORY ----------------
  function renderHistory() {
    const lastBy = {}, sessCount = {}, best = {};
    const done = completedSessions(), doneIds = new Set(done.map(x => x.id)); // FIX 5: only finished workouts count
    for (const s of db.sets) {
      if (!lastBy[s.exercise_id] || s.logged_at > lastBy[s.exercise_id]) lastBy[s.exercise_id] = s.logged_at;
      sessCount[s.exercise_id] = sessCount[s.exercise_id] || new Set();
      if (doneIds.has(s.session_id)) sessCount[s.exercise_id].add(s.session_id);
      if (C.isWorkingSet(s)) best[s.exercise_id] = Math.max(best[s.exercise_id] || 0, C.e1rm(w(s), s.reps)); // UPGRADE 4
    }
    renderProgress(); // v2.0.0: range stats (7D … All), weekly charts, records, body
    const exs = db.exercises.filter(e => lastBy[e.id]).sort((a, b) => lastBy[b.id].localeCompare(lastBy[a.id]));
    const empty = (t, s) => `<div class="empty-msg"><span class="em-ic">${icon('chart')}</span><b>${t}</b>${s}</div>`;
    $('#hist-lifts').innerHTML = exs.length ? exs.map(e => `<button type="button" class="list-item" data-lift="${e.id}"><span><b>${esc(e.name)}</b><small>${sessCount[e.id].size ? `${sessCount[e.id].size} session${sessCount[e.id].size > 1 ? 's' : ''}` : 'in progress'} · last ${relDays(lastBy[e.id])}</small></span>
      <span class="r">${fmtN(best[e.id] || 0)} ${U()}<small>best est. 1RM</small></span></button>`).join('') : empty('Your progress lives here', 'Finish a workout and each lift gets its own chart and PRs.');
    const ss = done, skipKept = keptSessionIds(), open = sessionsSorted().filter(x => !doneIds.has(x.id) && !skipKept.has(x.id) && sessionSets(x.id).length);
    const openNote = open.length ? `<p class="fine hist-open" id="hist-open">${open.length === 1 ? 'One workout is' : open.length + ' workouts are'} in progress. ${open.length === 1 ? 'It’s' : 'They’re'} marked below; tap Finish to count ${open.length === 1 ? 'it' : 'them'}.</p>` : '';
    const openRows = open.map(s => { // v3.6.0 item 3: the workout you haven't finished yet, marked "in progress"
      const sets = sessionSets(s.id), c = C.setCounts(sets);
      const names = [...new Set(sets.map(x => exById(x.exercise_id)?.name))].filter(Boolean);
      return `<button type="button" class="list-item sess-open" data-open-session="${s.id}" aria-label="${esc(fmtDate(s.started_at))}, in progress: ${esc(names.join(', '))}. ${pluralize(c.work, 'set')}"><span><b>${fmtDate(s.started_at)} <i class="ip-tag">In progress</i></b><small>${esc(names.join(', '))}</small></span><span class="r">${c.work}<small>set${c.work === 1 ? '' : 's'}${c.warm ? ` + ${c.warm} W` : ''}</small></span></button>`;
    }).join('');
    // v3.7.1 bug 2: unfinished workouts from earlier days that were kept (or are still waiting for an answer) stay listed here
    const savedUnfin = [];
    { const st = staleWorkout(); if (st) savedUnfin.push({ wo: st, stale: true, key: st.day, sessions: staleWorkoutSessions(st) });
      for (const k of keptUnfinished()) savedUnfin.push({ wo: k.wo, stale: false, key: keptKey(k), sessions: sessionsForKept(k), kept: k }); }
    const savedIds = new Set(savedUnfin.flatMap(x => (x.sessions || []).map(s => s.id)));
    const savedRows = savedUnfin.map(({ wo, stale, key, sessions }) => {
      const sets = (sessions || []).flatMap(x => sessionSets(x.id)), c = C.setCounts(sets), title = staleWorkoutTitle(wo);
      const names = [...new Set(sets.map(x => exById(x.exercise_id)?.name))].filter(Boolean);
      return `<div class="list-item sess-open sess-saved" id="saved-unfin-${esc(key)}"><span><b>${esc(staleDayLabel(wo))} <i class="ip-tag">Unfinished · saved</i></b><small>${esc(title)}${names.length ? ' · ' + esc(names.join(', ')) : ''} · ${c.work} set${c.work === 1 ? '' : 's'}</small></span>
        <button type="button" class="pill-btn saved-resume" data-resume-unfin="${esc(key)}"${stale ? ' data-stale="1"' : ''}>${iconFill('play')}Resume</button></div>`;
    }).join('');
    $('#hist-sessions').innerHTML = savedRows + openNote + openRows + (ss.length || savedRows ? ss.filter(s => !savedIds.has(s.id)).map(s => {
      const sets = sessionSets(s.id), c = C.setCounts(sets);
      const names = [...new Set(sets.map(x => exById(x.exercise_id)?.name))].filter(Boolean);
      return `<button type="button" class="list-item" data-session="${s.id}"><span><b>${fmtDate(s.started_at)}</b><small>${esc(names.join(', '))}</small></span><span class="r">${c.work}<small>set${c.work === 1 ? '' : 's'}${c.warm ? ` + ${c.warm} W` : ''}</small></span></button>`;
    }).join('') : (openRows ? '' : empty('No finished workouts yet', 'Finish a workout and it shows up here, newest first.')));
    if (!$('#hist-cal').classList.contains('hidden')) renderCalendar();
  }
  $('#hist-seg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#hist-seg button').forEach(x => x.classList.toggle('on', x === b));
    $('#hist-lifts').classList.toggle('hidden', b.dataset.v !== 'lifts');
    $('#hist-sessions').classList.toggle('hidden', b.dataset.v !== 'sessions');
    $('#hist-cal').classList.toggle('hidden', b.dataset.v !== 'cal');
    if (b.dataset.v === 'cal') renderCalendar();
  });
  $('#hist-lifts').addEventListener('click', e => { const b = e.target.closest('[data-lift]'); if (b) go('lift', b.dataset.lift); });
  $('#hist-sessions').addEventListener('click', e => { const rb = e.target.closest('[data-resume-unfin]'); if (rb) { // v3.7.1
      const key = rb.dataset.resumeUnfin;
      if (rb.dataset.stale) { const st = staleWorkout(); if (st) resumeStaleWorkout(st); return; }
      resumeKeptWorkout(key); return; }
    const o = e.target.closest('[data-open-session]'); if (o) { go('session', o.dataset.openSession); return; } const b = e.target.closest('[data-session]'); if (b) go('session', b.dataset.session); }); // v3.6.0 item 3: the in-progress row opens too

  // PILLAR 3: Lift Chart metric tabs. Max Weight / e1RM (Epley w × (1 + reps/30)) / Session Volume, all from working sets only
  let metric = 'e1rm', rangeDays = 91;
  const METRIC_NAME = { e1rm: 'e1RM', top: 'Max weight', vol: 'Volume' };
  const METRIC_CAP = { top: 'Heaviest working set each session.', e1rm: 'Estimated 1-rep max: weight × (1 + reps ÷ 30), best working set each session. Warm-ups are left out.', vol: 'Session volume: weight × reps added up over all working sets.' };
  const liftSeries = exId => C.liftSeries(setsOf(exId), db.sessions, w);
  let liftHL = null; // V104 3: { exId, setId, sid } of a PR to highlight on this lift's chart
  function hlPoint(all) { return liftHL && liftHL.exId === liftId ? all.find(p => p.sid === liftHL.sid) || null : null; }
  function renderLift() {
    const ex = exById(liftId); if (!ex) { $('#lift-title').textContent = 'Lift'; $('#chart').innerHTML = ''; return; }
    $('#lift-title').textContent = ex.name;
    $$('#metric-seg [role=tab]').forEach(b => { const on = b.dataset.v === metric; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    $('#metric-cap').textContent = METRIC_CAP[metric];
    const all = liftSeries(liftId);
    const hp = hlPoint(all);
    if (hp && rangeDays && hp.t < Date.now() - rangeDays * 86400000) { rangeDays = 0; $$('#range-seg button').forEach(x => x.classList.toggle('on', x.dataset.v === '0')); } // keep the PR in view
    const hlBox = $('#lift-hl'), hs = hp && db.sets.find(x => x.id === liftHL.setId);
    if (hlBox) { hlBox.classList.toggle('hidden', !hs); hlBox.innerHTML = hs ? `${icon('trophy')}<span><b>New PR · ${esc(fmtDate(hs.logged_at))}</b>${esc(setLabel(hs))} = ${esc(fmtN(C.e1rm(w(hs), hs.reps)))} ${U()} estimated 1-rep max. It’s the gold ring on the chart.</span>` : ''; }
    const cutoff = rangeDays ? Date.now() - rangeDays * 86400000 : -Infinity;
    const pts = all.filter(p => p.t >= cutoff);
    const sum = $('#chart-summary');
    if (pts.length) {
      const lastV = pts[pts.length - 1][metric], firstV = pts[0][metric];
      const allBest = all.reduce((a, p) => (p[metric] > a[metric] ? p : a), all[0]);
      const d = lastV - firstV;
      sum.innerHTML = `<span>Latest<b>${fmtN(lastV)} <small>${U()}</small></b></span>
        <span>Change<b class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : ''}${fmtN(d)}</b></span>
        <span style="text-align:right">All-time best<b style="color:var(--gold)">${fmtN(allBest[metric])}</b></span>`;
    } else sum.innerHTML = '';
    $('#chart').innerHTML = chartSVG(pts, metric, { hlSid: hp ? hp.sid : null });
    renderLiftRecords(); // v2.0.0
    $('#chart-expand').classList.toggle('hidden', !pts.length);
    $('#lift-sessions').innerHTML = [...all].reverse().map(p => `<button type="button" class="list-item${hp && p.sid === hp.sid ? ' hl' : ''}" data-session="${p.sid}"${hp && p.sid === hp.sid ? ' aria-current="true"' : ''}><span><b>${fmtDate(p.t)}</b><small>${esc(p.sets.map(setLabelK).join(', '))}</small></span><span class="r">${fmtN(p[metric])}<small>${METRIC_NAME[metric]}</small></span></button>`).join('')
      || `<div class="empty-msg">No sets yet.</div>`;
  }
  function chartSVG(pts, key, o = {}) {
    const W = o.W || 340, H = o.H || 220, L = 40, R = o.hlSid ? 22 : 12, T = 28, Bm = 28; // v1.0.3: room for the PR legend above the top grid line
    if (!pts.length) return `<div class="empty-msg">No sessions in this range.</div>`;
    const zoomed = o.t0 != null && o.t1 != null; // V104 2: a time window (full-screen chart, pinch zoom)
    const vis = zoomed ? pts.filter(p => p.t >= o.t0 && p.t <= o.t1) : pts;
    const ys = (vis.length ? vis : pts).map(p => p[key]);
    let ymin = Math.min(...ys), ymax = Math.max(...ys);
    const pad = (ymax - ymin) * 0.15 || Math.max(ymax * 0.1, 5);
    ymin = Math.max(0, ymin - pad); ymax += pad;
    let t0 = zoomed ? o.t0 : pts[0].t, t1 = zoomed ? o.t1 : pts[pts.length - 1].t;
    if (t1 === t0) { t0 -= 3 * 86400000; t1 += 3 * 86400000; }
    const X = t => L + ((t - t0) / (t1 - t0)) * (W - L - R);
    const Y = v => T + (1 - (v - ymin) / (ymax - ymin)) * (H - T - Bm);
    const fs = o.W ? 12 : 10;
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = ymin + (ymax - ymin) * i / 4, y = Y(v); g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${y + 4}" fill="#8c93a8" font-size="${fs}" text-anchor="end">${Math.round(v)}</text>`; }
    const lbl = zoomed ? [0, 0.25, 0.5, 0.75, 1].slice(0, W < 420 ? 5 : 5).filter((f, i) => W >= 420 || i % 2 === 0).map(f => t0 + (t1 - t0) * f)
      : [pts[0].t, pts.length > 2 ? pts[Math.floor(pts.length / 2)].t : null, pts.length > 1 ? pts[pts.length - 1].t : null].filter(Boolean);
    lbl.forEach((t, i) => { g += `<text x="${X(t)}" y="${H - 8}" fill="#8c93a8" font-size="${fs}" text-anchor="${lbl.length === 1 ? 'middle' : i === 0 ? 'start' : i === lbl.length - 1 ? 'end' : 'middle'}">${fmtDate(t, { month: 'short', day: 'numeric' })}</text>`; });
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(' ');
    const area = `${path} L${X(pts[pts.length - 1].t).toFixed(1)},${H - Bm} L${X(pts[0].t).toFixed(1)},${H - Bm} Z`;
    let trend = '';
    const lr = C.linreg(pts.map(p => ({ x: (p.t - t0) / 86400000, y: p[key] })));
    if (lr && pts.length >= 2) {
      const yA = lr.b, yB = lr.m * ((pts[pts.length - 1].t - t0) / 86400000) + lr.b;
      trend = `<line x1="${X(pts[0].t)}" y1="${Y(yA)}" x2="${X(pts[pts.length - 1].t)}" y2="${Y(yB)}" stroke="#60a5fa" stroke-width="2" stroke-dasharray="6 5" opacity=".9"/>`;
      const perMonth = lr.m * 30;
      trend += `<text x="${W - R}" y="12" fill="#60a5fa" font-size="11" text-anchor="end">trend ${perMonth >= 0 ? '+' : ''}${fmtN(perMonth)} ${U()}/month</text>`;
    }
    const big = o.W ? 1.25 : 1;
    const dots = pts.map(p => { const pr = p['pr_' + key], sel = o.selSid && p.sid === o.selSid; return `<circle cx="${X(p.t)}" cy="${Y(p[key])}" r="${(pr ? 6 : 4) * big + (sel ? 2 : 0)}" fill="${pr ? '#f59e0b' : '#10b981'}" stroke="${sel ? 'var(--text)' : 'var(--card)'}" stroke-width="2" data-pt="${esc(p.sid)}"/>`; }).join('');
    const bpool = vis.length ? vis : pts, bys = bpool.map(p => p[key]);
    const bi = bys.indexOf(Math.max(...bys)), bp = bpool[bi], bx = X(bp.t), by = Y(bp[key]);
    const lab = `<text x="${Math.min(Math.max(bx, L + 16), W - R - 16)}" y="${Math.max(by - 11, 11)}" fill="#f59e0b" font-size="${fs + 1}" font-weight="700" text-anchor="middle">🏆 ${fmtN(bp[key])}</text>`;
    const legend = `<g font-size="${fs}" fill="#8c93a8"><circle cx="${L + 4}" cy="9" r="4" fill="#f59e0b"/><text x="${L + 12}" y="12">PR</text></g>`;
    // V104 3: highlighted PR: a pulsing gold ring + "PR" tag on that session's point
    const hp = o.hlSid && pts.find(p => p.sid === o.hlSid);
    const hl = hp ? `<g class="hl-pr" data-hl="${esc(hp.sid)}"><circle class="hl-ring" cx="${X(hp.t)}" cy="${Y(hp[key])}" r="${12 * big}" fill="none" stroke="#fbbf24" stroke-width="3"/><text x="${Math.min(Math.max(X(hp.t), L + 22), W - R - 22)}" y="${Math.min(Y(hp[key]) + 30 * big, H - Bm - 4)}" fill="#fbbf24" font-size="${fs + 1}" font-weight="800" text-anchor="middle">NEW PR</text></g>` : '';
    const clip = zoomed ? `<clipPath id="cv-clip"><rect x="${L}" y="0" width="${W - L - R}" height="${H - Bm + 6}"/></clipPath>` : '';
    const body = `${pts.length > 1 ? `<path d="${area}" fill="url(#ga)"/><path d="${path}" fill="none" stroke="url(#gl)" stroke-width="3" stroke-linejoin="round"/>` : ''}${trend}${dots}${hl}`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${METRIC_NAME[key]} chart${hp ? ', new PR highlighted' : ''}"${o.W ? ` width="${W}" height="${H}"` : ''}>
      <defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#059669" stop-opacity=".3" style="stop-color:var(--accent2)"/><stop offset="1" stop-color="#059669" stop-opacity="0" style="stop-color:var(--accent2)"/></linearGradient><linearGradient id="gl" x1="0" x2="1"><stop offset="0" stop-color="#34d399" style="stop-color:var(--accent-t)"/><stop offset="1" stop-color="#059669" style="stop-color:var(--accent2)"/></linearGradient>${clip}</defs>
      ${g}${zoomed ? `<g clip-path="url(#cv-clip)">${body}</g>` : body}${lab}${legend}</svg>
      ${pts.length < 2 ? '<div class="fine">Log this lift in another session to see a trend line.</div>' : ''}`;
  }
  $('#metric-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; metric = b.dataset.v; renderLift(); });
  $('#metric-seg').addEventListener('keydown', e => { // tablist keyboard: ← → Home End
    const tabs = $$('#metric-seg [role=tab]'), i = tabs.findIndex(t => t.dataset.v === metric);
    const j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i + tabs.length - 1) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
    if (j < 0) return; e.preventDefault(); metric = tabs[j].dataset.v; renderLift(); tabs[j].focus();
  });
  $('#range-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; rangeDays = +b.dataset.v; $$('#range-seg button').forEach(x => x.classList.toggle('on', x === b)); renderLift(); });
  $('#lift-sessions').addEventListener('click', e => { const b = e.target.closest('[data-session]'); if (b) go('session', b.dataset.session); });
  // V104 2: tap the chart (or Expand) → full-screen chart with pinch / wheel / button zoom, drag to pan, tap a point for details
  $('#chart').addEventListener('click', () => { if (liftId && $('#chart svg')) openChartFull(liftId); });
  $('#chart-expand').onclick = () => { if (liftId) openChartFull(liftId); };
  let chartLayer = null;
  const CZ = { exId: null, t0: 0, t1: 0, f0: 0, f1: 0, sel: null, raf: 0 };
  const DAY = 86400000, CZ_MIN = 4 * DAY;
  function czClamp() {
    const full = CZ.f1 - CZ.f0; let span = Math.min(full, Math.max(Math.min(CZ_MIN, full), CZ.t1 - CZ.t0));
    let a = CZ.t0, mid = (CZ.t0 + CZ.t1) / 2; a = mid - span / 2;
    if (a < CZ.f0) a = CZ.f0; if (a + span > CZ.f1) a = CZ.f1 - span;
    CZ.t0 = a; CZ.t1 = a + span;
  }
  function openChartFull(exId) {
    const ex = exById(exId); if (!ex) return;
    const all = liftSeries(exId); if (!all.length) { toast('No sessions to chart yet'); return; }
    let f0 = all[0].t, f1 = all[all.length - 1].t;
    if (f1 - f0 < 6 * DAY) { const m = (f0 + f1) / 2; f0 = m - 3 * DAY; f1 = m + 3 * DAY; }
    const padT = (f1 - f0) * 0.04; f0 -= padT; f1 += padT;
    Object.assign(CZ, { exId, f0, f1, t0: f0, t1: f1, sel: null });
    const hp = liftHL && liftHL.exId === exId ? all.find(p => p.sid === liftHL.sid) : null;
    if (hp) CZ.sel = hp.sid;
    else if (rangeDays && exId === liftId) { CZ.t0 = Math.max(f0, Date.now() - rangeDays * DAY); czClamp(); }
    const v = $('#chartview');
    v.innerHTML = `<header class="subbar"><button type="button" class="icon-btn" id="cv-back" aria-label="Back">${icon('back')}</button><h2>${esc(ex.name)}</h2><button type="button" class="icon-btn" data-home aria-label="Home">${icon('home')}</button></header>
      <div class="seg tabs3 cv-metric" id="cv-metric" role="group" aria-label="Chart metric">${['top', 'e1rm', 'vol'].map(k => `<button type="button" data-cm="${k}" class="${k === metric ? 'on' : ''}" aria-pressed="${k === metric}">${k === 'top' ? 'Max Weight' : k === 'e1rm' ? 'e1RM' : 'Volume'}</button>`).join('')}</div>
      ${hp ? `<div class="pr-hl" id="cv-hl">${icon('trophy')}<span><b>New PR · ${esc(fmtDate(hp.t))}</b>It’s the gold ring on the chart.</span></div>` : ''}
      <div class="cv-stage" id="cv-stage" aria-label="Chart. Pinch or use the zoom buttons to zoom, drag to move, tap a point for details"><div id="cv-chart"></div></div>
      <div class="cv-ctrl" role="group" aria-label="Zoom"><button type="button" class="secondary" id="cv-out" aria-label="Zoom out">−</button><button type="button" class="secondary" id="cv-reset">Show all</button><button type="button" class="secondary" id="cv-in" aria-label="Zoom in">+</button></div>
      <div class="cv-info" id="cv-info" aria-live="polite"></div>
      <p class="fine cv-hint">Pinch to zoom · drag to move · double-tap to reset · tap a point for its sets</p>`;
    v.classList.remove('hidden'); v.scrollTop = 0;
    if (!chartLayer || chartLayer.closed) chartLayer = openLayer('chart', () => { v.classList.add('hidden'); v.innerHTML = ''; chartLayer = null; window.removeEventListener('resize', czPaintSoon); });
    v.querySelector('#cv-back').onclick = () => { if (chartLayer) closeLayer(chartLayer); };
    v.querySelector('#cv-in').onclick = () => czZoom(0.6);
    v.querySelector('#cv-out').onclick = () => czZoom(1 / 0.6);
    v.querySelector('#cv-reset').onclick = () => { CZ.t0 = CZ.f0; CZ.t1 = CZ.f1; czPaint(); };
    v.querySelector('#cv-metric').addEventListener('click', e => { const b = e.target.closest('[data-cm]'); if (!b) return; metric = b.dataset.cm; v.querySelectorAll('[data-cm]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); czPaint(); if (NAV.view === 'lift') renderLift(); });
    bindChartGestures(v.querySelector('#cv-stage'));
    window.addEventListener('resize', czPaintSoon);
    czPaint();
  }
  const czR = () => (liftHL && liftHL.exId === CZ.exId ? 22 : 12); // right margin used by chartSVG (wider when a PR ring is drawn)
  function czZoom(f, fx = 0.5) { const span = CZ.t1 - CZ.t0, tc = CZ.t0 + span * fx, ns = span * f; CZ.t0 = tc - ns * fx; CZ.t1 = CZ.t0 + ns; czClamp(); czPaint(); buzz(6); }
  function czPaintSoon() { if (CZ.raf) return; CZ.raf = requestAnimationFrame(() => { CZ.raf = 0; czPaint(); }); }
  function czGeom() { const st = $('#cv-stage'); const r = st ? st.getBoundingClientRect() : { width: 340, height: 300, left: 0 }; return { W: Math.max(280, Math.round(r.width)), H: Math.max(220, Math.round(r.height)), left: r.left }; }
  function czPaint() {
    const box = $('#cv-chart'); if (!box) return;
    const all = liftSeries(CZ.exId), gm = czGeom();
    const hp = liftHL && liftHL.exId === CZ.exId ? all.find(p => p.sid === liftHL.sid) : null;
    box.innerHTML = chartSVG(all, metric, { W: gm.W, H: gm.H, t0: CZ.t0, t1: CZ.t1, hlSid: hp ? hp.sid : null, selSid: CZ.sel });
    const span = CZ.t1 - CZ.t0, full = CZ.f1 - CZ.f0;
    $('#cv-reset').disabled = span >= full - 1; $('#cv-in').disabled = span <= Math.min(CZ_MIN, full) + 1; $('#cv-out').disabled = span >= full - 1;
    const info = $('#cv-info'), p = CZ.sel && all.find(x => x.sid === CZ.sel);
    info.innerHTML = p ? `<b>${esc(fmtDate(p.t, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</b> · ${esc(METRIC_NAME[metric])} <b>${esc(fmtN(p[metric]))} ${U()}</b>${p['pr_' + metric] ? ' <span class="pr-tag">PR</span>' : ''}<small>${esc(p.sets.map(setLabelK).join(', '))}</small>`
      : `<small>${all.filter(x => x.t >= CZ.t0 && x.t <= CZ.t1).length} of ${pluralize(all.length, 'session')} shown. Tap a point for its sets.</small>`;
    window.__llChartZoom = { t0: CZ.t0, t1: CZ.t1, f0: CZ.f0, f1: CZ.f1, sel: CZ.sel, W: gm.W }; // test hook
  }
  function bindChartGestures(stage) {
    const pts = new Map(); let pinch = null, drag = null, lastTap = 0;
    const L = 40, R = czR();
    const fxAt = x => { const gm = czGeom(); return Math.max(0, Math.min(1, (x - gm.left - L) / (gm.W - L - R))); };
    stage.addEventListener('pointerdown', e => {
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, t0: CZ.t0, t1: CZ.t1, fx: fxAt((a.x + b.x) / 2) }; drag = null; }
      else if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, t0: CZ.t0, t1: CZ.t1, at: Date.now(), moved: false };
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const span0 = pinch.t1 - pinch.t0, ns = span0 * pinch.d / d, tc = pinch.t0 + span0 * pinch.fx;
        CZ.t0 = tc - ns * pinch.fx; CZ.t1 = CZ.t0 + ns; czClamp(); czPaintSoon();
      } else if (pts.size === 1 && drag) {
        const dx = e.clientX - drag.x; if (Math.abs(dx) > 6 || Math.abs(e.clientY - drag.y) > 6) drag.moved = true;
        const gm = czGeom(), span = drag.t1 - drag.t0; CZ.t0 = drag.t0 - dx / (gm.W - L - R) * span; CZ.t1 = CZ.t0 + span; czClamp(); czPaintSoon();
      }
    });
    const end = e => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 0 && drag) {
        if (!drag.moved && Date.now() - drag.at < 350) {
          const now = Date.now();
          if (now - lastTap < 320) { CZ.t0 = CZ.f0; CZ.t1 = CZ.f1; lastTap = 0; czPaint(); }
          else { lastTap = now; czPick(e.clientX); }
        }
        drag = null;
      }
    };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', e => { e.preventDefault(); czZoom(e.deltaY < 0 ? 0.85 : 1 / 0.85, fxAt(e.clientX)); }, { passive: false });
  }
  function czPick(clientX) { // nearest session to the tap (within 28 px)
    const all = liftSeries(CZ.exId), gm = czGeom(), L = 40, R = czR();
    const X = t => gm.left + L + ((t - CZ.t0) / (CZ.t1 - CZ.t0)) * (gm.W - L - R);
    let best = null, bd = 29; for (const p of all) { const d = Math.abs(X(p.t) - clientX); if (d < bd) { bd = d; best = p; } }
    CZ.sel = best ? best.sid : null; if (best) buzz(6); czPaint();
  }

  function renderSession() {
    const s = db.sessions.find(x => x.id === sessionId);
    if (!s) { $('#session-title').textContent = 'Session'; $('#session-body').innerHTML = `<div class="empty-msg">This session was deleted.</div>`; return; }
    $('#session-title').textContent = fmtDate(s.started_at);
    const groups = [];
    for (const set of sessionSets(s.id)) { let g = groups.find(g => g.ex === set.exercise_id); if (!g) groups.push(g = { ex: set.exercise_id, sets: [] }); g.sets.push(set); }
    const sets = workingSets(sessionSets(s.id));
    const vol = sets.reduce((a, x) => a + w(x) * x.reps, 0);
    const dur = (s.ended_at || s.duration_ms != null) ? fmtDuration(sessionDurationMs(s)) : '—'; // v3.7.0
    const wuN = sessionSets(s.id).length - sets.length; // FIX 15
    $('#session-body').innerHTML = `<div class="stat-row"><div class="stat"><b>${sets.length}</b><small>set${sets.length === 1 ? '' : 's'}${wuN ? ` + ${wuN} warm-up${wuN === 1 ? '' : 's'}` : ''}</small></div><div class="stat"><b>${fmtN(vol)}</b><small>${U()} volume</small></div><div class="stat"><b>${dur}</b><small>time</small></div></div>`
      + (sets.length ? `<button type="button" class="primary repeat-btn" id="repeat-workout">${icon('swap')}Repeat this workout</button><p class="fine" style="margin-top:6px">Loads these exercises and set targets into today’s workout.</p>` : '')
      + groups.map(g => { const open = g.sets.find(x => x.id === trayFor); return `<div class="group"><div class="group-h"><span>${esc(exById(g.ex)?.name)}</span><small>${setsLabel(g.sets)}</small></div>
      <div class="sets">${setChips(g.sets)}</div>${open ? trayHTML(open) : ''}</div>`; }).join('')
      + `<p class="fine">Tap a set for quick actions: duplicate, adjust, edit or delete.</p><button type="button" class="danger small" id="del-session" style="width:100%">Delete this session</button>`;
    const rp = $('#repeat-workout'); if (rp) rp.onclick = () => repeatWorkout(s.id);
    $('#del-session').onclick = async () => {
      if (!(await askConfirm('Delete this session?', 'Delete this whole session and its sets? A snapshot is saved first, and you can Undo right after.', 'Delete', true))) return; // V104: in-app confirm
      snapshotNow('Before deleting a session'); // PILLAR 2
      const removed = sessionSets(s.id);
      db.sets = db.sets.filter(x => x.session_id !== s.id); db.sessions = db.sessions.filter(x => x !== s); save();
      whenIdle(() => { goBack(); setTimeout(() => toast('Session deleted', 'Undo', () => { db.sessions.push(s); db.sets.push(...removed); save(); rerender(); }), 50); });
    };
  }
  $('#session-body').addEventListener('click', e => onSetsClick(e));
  // ---------------- PILLAR 1: Repeat This Workout ----------------
  function repeatWorkout(sid, force) {
    if (!staleAsked && staleWorkout()) { askStaleWorkout(() => repeatWorkout(sid, force)); return; } // v3.7.1 bug 2
    const sess = db.sessions.find(x => x.id === sid); if (!sess) return;
    const plan = C.repeatPlan(sessionSets(sid));
    if (!plan.length) { toast('Nothing to repeat: no working sets in this session'); return; }
    const cur = activeWorkout();
    if (cur && !cur.showSummary && !force && !liveAsked) { askLiveUnfinished(() => repeatWorkout(sid, true)); return; } // v3.8.1: three choices
    liveAsked = false;
    const today = nowDate();
    const exercises = plan.map(p => ({ id: p.id, name: exById(p.id)?.name || 'Exercise', sets: p.sets, reps: p.reps, prefill: p.prefill }));
    db.meta.workout = { day: C.dayKey(today), dow: today.getDay(), started_at: cur ? cur.started_at : nowISO(), idx: 0, rows: {},
      custom: { title: 'Repeat · ' + fmtDate(sess.started_at, { weekday: 'short', month: 'short', day: 'numeric' }), from: sid, exercises } };
    markFreshWorkout(db.meta.workout); // v3.8.2
    save(); buzz(15);
    goHome(); setTimeout(() => { rerender(); startWorkout(0); }, 60);
    toast(`Loaded ${exercises.length} exercise${exercises.length === 1 ? '' : 's'} from ${fmtDate(sess.started_at)}`);
  }
  // ---------------- PILLAR 1: set quick actions (tap a set: duplicate, ± weight / reps, edit, delete + Undo) ----------------
  let trayFor = null, swipeAt = 0;
  function trayHTML(s) {
    const name = exById(s.exercise_id)?.name || '';
    return `<div class="set-tray" id="tray-${s.id}" data-tray="${s.id}" role="group" aria-label="Quick actions: ${esc(name)} ${esc(setLabel(s))}">
      <div class="st-adj" role="group" aria-label="Weight"><button type="button" data-qa="w-" aria-label="${stepFor('weight')} ${U()} less">−</button><output aria-live="polite" id="st-w">${fmtN(w(s))}<small>${U()}</small></output><button type="button" data-qa="w+" aria-label="${stepFor('weight')} ${U()} more">+</button></div>
      <div class="st-adj" role="group" aria-label="Reps"><button type="button" data-qa="r-" aria-label="One rep less">−</button><output aria-live="polite" id="st-r">${s.reps}<small>reps</small></output><button type="button" data-qa="r+" aria-label="One rep more">+</button></div>
      <div class="st-acts"><button type="button" data-qa="dup">${icon('copy')}Duplicate</button><button type="button" data-qa="edit">Edit</button><button type="button" data-qa="del" class="st-del">${icon('x')}Delete</button></div></div>`;
  }
  function rerenderSets(focusSel) {
    if (NAV.view === 'session') renderSession(); else renderToday();
    if (focusSel) { const el = document.querySelector(focusSel); if (el) try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function onSetsClick(e) {
    const qa = e.target.closest('[data-qa]');
    if (qa) { quickAction(qa.closest('[data-tray]').dataset.tray, qa.dataset.qa); return; }
    const dl = e.target.closest('[data-dup-last]');
    if (dl) { const t = todaySession(); const all = t ? sessionSets(t.id).filter(x => x.exercise_id === dl.dataset.dupLast) : [], list = C.workingSets(all).length ? C.workingSets(all) : all; if (list.length) duplicateSet(list[list.length - 1]); return; } // FIX 9
    const b = e.target.closest('[data-set]');
    if (!b || Date.now() - swipeAt < 450) return;
    trayFor = trayFor === b.dataset.set ? null : b.dataset.set; buzz(6);
    rerenderSets(trayFor ? `[data-tray="${trayFor}"] [data-qa="dup"]` : `[data-set="${b.dataset.set}"]`);
  }
  function quickAction(id, act) {
    const s = db.sets.find(x => x.id === id);
    if (!s) { trayFor = null; rerenderSets(); return; }
    if (act === 'w-' || act === 'w+') { s.weight = Math.max(0, Math.round((w(s) + stepFor('weight') * (act === 'w+' ? 1 : -1)) * 100) / 100); s.unit = U(); save(); buzz(6); }
    else if (act === 'r-' || act === 'r+') { s.reps = Math.max(1, s.reps + (act === 'r+' ? 1 : -1)); save(); buzz(6); }
    else if (act === 'dup') { duplicateSet(s); return; }
    else if (act === 'edit') { editSet(id); return; }
    else if (act === 'del') { trayFor = null; deleteSetWithUndo(s); return; }
    syncQuickLogFrom(s); // FIX 8
    if (isHomeV()) renderLog(); rerenderSets(`[data-tray="${id}"] [data-qa="${act}"]`);
  }
  // FIX 8: after editing the latest set of the selected exercise, the Quick Log boxes show the new numbers
  function syncQuickLogFrom(s) {
    if (!s || s.exercise_id !== curEx) return;
    const last = lastSetOf(curEx); if (!last || last.id !== s.id) return;
    $('#weight').value = fmtNum(w(s)); $('#reps').value = s.reps; wMemo = null;
  }
  function duplicateSet(s) {
    const t = todaySession();
    if (t && s.session_id === t.id) { logSet(s.exercise_id, w(s), s.reps, U(), 1, C.normKind(s.kind) || undefined, { rpe: s.rpe, rir: s.rir }); return; } // like logging it again
    const list = sessionSets(s.session_id), next = list[list.indexOf(s) + 1]; // past session: insert right after the original
    const t0 = new Date(s.logged_at).getTime(), t1 = next ? new Date(next.logged_at).getTime() : t0 + 60000;
    const copy = Object.assign({}, s, { id: uid(), logged_at: new Date(t1 - t0 > 1 ? Math.round((t0 + t1) / 2) : t0 + 1).toISOString() });
    db.sets.push(copy); save(); rerender();
    toast('Set duplicated', 'Undo', () => { db.sets = db.sets.filter(x => x !== copy); save(); rerender(); });
  }
  function deleteSetWithUndo(s) {
    const sess = db.sessions.find(x => x.id === s.session_id), name = exById(s.exercise_id)?.name || '';
    db.sets = db.sets.filter(x => x !== s); cleanupSession(s.session_id); save(); rerender(); buzz(12);
    toast(`Deleted ${name} ${setLabel(s)}`, 'Undo', () => { db.sets.push(s); if (sess && !db.sessions.some(x => x.id === sess.id)) db.sessions.push(sess); save(); rerender(); }, 6000);
  }
  ['#today', '#session-body'].forEach(sel => {
    const box = $(sel);
    box.addEventListener('keydown', e => { // keyboard: Delete removes the focused set (with Undo)
      const b = e.target.closest && e.target.closest('.set[data-set]');
      if (b && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); const s = db.sets.find(x => x.id === b.dataset.set); if (s) { trayFor = null; deleteSetWithUndo(s); } }
    });
    let st = null; // touch: swipe a set left to delete it (with Undo)
    box.addEventListener('pointerdown', e => { const c = e.target.closest('.set[data-set]'); if (!c || e.pointerType === 'mouse') return; st = { c, x: e.clientX, y: e.clientY, id: c.dataset.set }; }, { passive: true });
    box.addEventListener('pointermove', e => {
      if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (Math.abs(dy) > 20 && Math.abs(dy) > Math.abs(dx)) { st.c.style.transform = ''; st.c.style.opacity = ''; st = null; return; }
      if (dx < 0) { st.c.style.transform = `translateX(${Math.max(dx, -96)}px)`; st.c.style.opacity = String(Math.max(0.35, 1 + dx / 150)); }
    }, { passive: true });
    const end = e => { if (!st) return; const dx = e.clientX - st.x, c = st.c, id = st.id; st = null; c.style.transform = ''; c.style.opacity = '';
      if (dx < -72) { swipeAt = Date.now(); const s = db.sets.find(x => x.id === id); if (s) { trayFor = null; deleteSetWithUndo(s); } } };
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', () => { if (st) { st.c.style.transform = ''; st.c.style.opacity = ''; } st = null; });
  });

  // ---------------- SETTINGS ----------------
  const GOALS = { muscle: { t: 'Build muscle', s: 'Bigger, fuller muscles', ic: 'dumbbell', rest: 90 }, strength: { t: 'Get stronger', s: 'Lift heavier on the big lifts', ic: 'zap', rest: 150 },
    fat: { t: 'Lose fat', s: 'Keep muscle, move more', ic: 'flame', rest: 60 }, fit: { t: 'Stay fit', s: 'Feel good, stay healthy', ic: 'heart', rest: 75 } };
  const LEVELS = { beginner: { t: 'Beginner', s: 'New or back after a long break' }, intermediate: { t: 'Intermediate', s: 'Training regularly 6+ months' }, advanced: { t: 'Advanced', s: 'Several years of steady lifting' } };
  function renderSettings() {
    $$('#unit-seg button').forEach(b => b.classList.toggle('on', b.dataset.v === U()));
    $$('#theme-seg button').forEach(b => b.classList.toggle('on', b.dataset.v === (S().theme || 'dark')));
    $$('#gender-seg button').forEach(b => { const on = b.dataset.v === (S().gender || 'x'); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    $$('#text-seg button').forEach(b => { const on = b.dataset.v === (S().text_size === 'large' ? 'large' : 'standard'); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
    const pair = GENDER_ACCENT[S().gender || 'x'], mm = $('#accent-match');
    if (mm) { const show = accentOf() !== pair; mm.classList.toggle('hidden', !show); mm.textContent = `Match my look (${ACCENTS[pair].t})`; }
    $('#accent-grid').innerHTML = Object.entries(ACCENTS).map(([k, a]) => `<button type="button" role="radio" data-a="${k}" class="${k === accentOf() ? 'on' : ''}" aria-checked="${k === accentOf()}"><span class="sw">${a.sw.map(c => `<i style="background:${c}"></i>`).join('')}</span>${a.t}</button>`).join('');
    $('#target-val').textContent = S().weekly_target;
    $$('#goal-seg button').forEach(b => { const on = +b.dataset.v === S().weekly_target; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); // v2.0.0: 1–7 picker
    $('#nudge-val').textContent = S().nudge_days;
    $('#rest-val').textContent = (S().rest_secs || 90) + 's';
    renderBody(); // FEATURE 8
    const own = db.exercises.filter(e => e.rest); // FEATURE 2
    $('#rest-own-row').classList.toggle('hidden', !own.length);
    $('#rest-own').textContent = own.length ? own.slice(0, 3).map(e => `${e.name} ${fmtRest(e.rest)}`).join(' · ') + (own.length > 3 ? ` · +${own.length - 3} more` : '') : '';
    $('#nudge-on').checked = S().nudge_enabled;
    $('#haptic-on').checked = S().haptics !== false;
    $('#sound-on').checked = S().sound !== false;
    renderBackupBanner(); renderPersistStatus(); renderInstallUI(); // POLISH 1: re-checked every time Settings opens · v3.1.1 install row
    $$('#prog-seg button').forEach(b => { const on = b.dataset.v === S().prog_style; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); // v2.0.0
    $$('#effort-seg button').forEach(b => { const on = b.dataset.v === (S().effort || 'off'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); // PILLAR 3
    const lk = $('#lock-on'); lk.checked = !!S().lockscreen && mediaSupported(); lk.disabled = !mediaSupported(); // PILLAR 5
    $('#lock-note').textContent = mediaSupported() ? 'Shows the countdown on the lock screen with +30s and Skip. Plays silent audio while resting, which can pause your music.' : 'Not supported in this browser.';
    $('#storage-status').textContent = storageText(); // PILLAR 6 (also set at boot: POLISH 1)
    renderSnapshots(); // PILLAR 2
    renderBackupCard(); // v2.2.0
    renderClockRow(); // v1.0.2
    const bl = db.meta.backup && db.meta.backup.lastExportAt;
    $('#backup-last').textContent = bl ? 'last backup ' + relDays(bl) : 'everything, including your plan · no backup yet';
    $('#ex-count').textContent = `${db.exercises.length} saved`;
    $('#ver').textContent = 'v' + VERSION;
    $('#goal-line').textContent = [S().goal && GOALS[S().goal] ? GOALS[S().goal].t : 'No goal set', S().level && LEVELS[S().level] ? LEVELS[S().level].t : ''].filter(Boolean).join(' · ');
    $('#plan-seg').innerHTML = planSegHTML();
    renderBodyweight();
    const st = $('#notif-status'), nb = $('#notif-btn');
    if (!('Notification' in window)) { st.textContent = 'Not supported here. On iPhone, add to Home Screen first (iOS 16.4+).'; nb.classList.add('hidden'); }
    else if (Notification.permission === 'granted') { st.textContent = notifNote(); nb.textContent = 'Test'; nb.classList.remove('hidden'); }
    else if (Notification.permission === 'denied') { st.textContent = 'Blocked. Allow notifications in browser settings.'; nb.classList.add('hidden'); }
    else { st.textContent = 'Off. The in-app reminder still shows when you open the app.'; nb.textContent = 'Allow'; nb.classList.remove('hidden'); }
    if (window.LiftLogSignIn && typeof window.LiftLogSignIn.renderSettingsCard === 'function') window.LiftLogSignIn.renderSettingsCard();
  }
  // UPGRADE 1: show whether the browser has promised to keep our data
  // POLISH 1: resolves right at startup (also offline). persisted() gets a 1.5 s timeout, so a missing or hanging API
  // can never leave "Checking…" on screen. FIX 12: "Enable protection" calls persist() and shows the new state.
  let persistState = null;
  const PERSIST_TEXT = { protected: 'Protected: the browser won’t clear your data to free space.', standard: 'Standard (not yet protected): the browser may clear data if space runs low. Keep backups.',
    na: 'Standard: this browser can’t protect storage. Keep regular backups.', unknown: 'Standard (couldn’t confirm). Keep regular backups.' };
  function paintPersist() {
    const el = $('#persist-status'), b = $('#persist-btn'); if (!el) return;
    el.textContent = PERSIST_TEXT[persistState || 'unknown'];
    el.dataset.state = persistState || 'unknown';
    if (b) b.classList.toggle('hidden', !(persistState === 'standard' || persistState === 'unknown') || !(navigator.storage && typeof navigator.storage.persist === 'function'));
  }
  async function renderPersistStatus() {
    if (persistState) paintPersist(); // instant: last known value
    const st = await C.persistedState(navigator.storage, 1500);
    if (st !== 'unknown' || !persistState) persistState = st;
    paintPersist();
  }
  function renderStorageRows() { // POLISH 1: both Data rows, on boot and whenever Settings opens
    const ss = $('#storage-status'); if (ss) ss.textContent = storageText();
    renderPersistStatus();
  }
  async function enableProtection() {
    const b = $('#persist-btn'); if (b) { b.disabled = true; b.textContent = 'Asking…'; }
    let granted = false;
    try { granted = !!(await Promise.race([navigator.storage.persist(), new Promise(r => setTimeout(() => r(false), 4000))])); } catch (e) { granted = false; }
    const m = db.meta.persist || (db.meta.persist = {}); m.askedAt = nowISO(); m.granted = granted; save();
    persistState = granted ? 'protected' : 'standard'; paintPersist();
    if (b) { b.disabled = false; b.textContent = 'Enable protection'; }
    toast(granted ? 'Storage is now protected' : 'The browser said no for now. Installing the app (Add to Home Screen) and using it often usually unlocks this. Keep backups.', null, null, granted ? 2500 : 6000);
    return granted;
  }
  function storageText() {
    const e = Store.engine, m = Store.migration;
    if (e === 'idb') return 'IndexedDB, with a safety copy in localStorage' + (m && m.verified ? ` · moved from v0.4 storage ${relDays(m.at)}` : '') + (Store.mirrorOk === false ? ' · safety copy full' : '') + '.';
    return 'localStorage (IndexedDB isn’t available here' + (Store.note ? ': ' + Store.note : '') + '). Keep backups.';
  }
  $('#goal-seg').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; S().weekly_target = C.normWeeklyTarget(+b.dataset.v); save(); renderSettings(); buzz(6); });
  $('#prog-seg').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; S().prog_style = C.normProgStyle(b.dataset.v); save(); renderSettings(); buzz(6); });
  $('#effort-seg').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; S().effort = C.normEffortMode(b.dataset.v); save(); renderSettings(); if (isHomeV()) renderLogger(); buzz(6); });
  $('#tz-btn') && ($('#tz-btn').onclick = openTzSheet); // v1.0.2
  $('#lock-on').addEventListener('change', e => { S().lockscreen = e.target.checked; save(); if (!e.target.checked) mediaStop(); else if (restIv) mediaStart(); });
  const planSegHTML = () => C.PLAN_LENGTHS.map(n => `<button type="button" data-v="${n}" class="${n === planDays() ? 'on' : ''}" title="${esc(C.PLAN_META[n].blurb)}" aria-label="${n} days per week">${n}</button>`).join('');
  let periodicOK = null;
  const notifNote = () => periodicOK ? 'On. Background check about twice a day (Chrome may skip it).' : 'Allowed, but this browser can’t check in the background, so reminders show when you open the app.';
  let wMemo = null; // FIX 16: value before the last unit switch, so lb → kg → lb gives back exactly 135
  function setUnit(u) {
    const oldU = U(); if (u === oldU) return;
    const r = C.convertKeep(parseFloat($('#weight').value) || 0, oldU, u, wMemo);
    $('#weight').value = fmtNum(r.value); wMemo = r.memo;
    S().unit = u; save(); ensurePersist();
  }
  // v3.0.0: Dark / Light / System. 'system' follows the phone's dark-mode setting live.
  const sysMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  const effTheme = () => S().theme === 'system' ? (sysMQ && sysMQ.matches ? 'light' : 'dark') : (S().theme === 'light' ? 'light' : 'dark');
  const calmMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let fadeT = 0;
  function themeFade() { // brief colour cross-fade when the look changes; skipped when the phone asks for less motion
    if (calmMQ && calmMQ.matches) return;
    const r = document.documentElement; r.classList.add('theme-fade'); clearTimeout(fadeT); fadeT = setTimeout(() => r.classList.remove('theme-fade'), 420);
  }
  function paintTheme() { const e = effTheme(); if (document.documentElement.dataset.theme !== e) { themeFade(); document.documentElement.dataset.theme = e; } applyLook(); }
  function setTheme(t) {
    S().theme = t === 'light' || t === 'system' ? t : 'dark'; save(); ensurePersist();
    paintTheme();
  }
  if (sysMQ) { const onSys = () => { if (S().theme === 'system') { paintTheme(); renderHeader(); } }; sysMQ.addEventListener ? sysMQ.addEventListener('change', onSys) : sysMQ.addListener && sysMQ.addListener(onSys); }
  // ---------------- v2.3.0: look (gender → default colour theme + who demonstrates the exercises) ----------------
  const ACCENTS = {
    classic: { t: 'Classic', sw: ['#34d399', '#10b981', '#f59e0b'], bg: ['#09090b', '#f5f6f5'] },
    navy: { t: 'Navy Gold', sw: ['#172554', '#1e3a8a', '#f5b942'], bg: ['#070b16', '#f4f6fb'] },
    royal: { t: 'Royal Blue', sw: ['#60a5fa', '#2563eb', '#1e40af'], bg: ['#070a12', '#f5f7fb'] },
    rose: { t: 'Rose Violet', sw: ['#f9a8d4', '#f472b6', '#c084fc'], bg: ['#0b070c', '#faf6f8'] },
    orchid: { t: 'Orchid', sw: ['#f0abfc', '#e879f9', '#a21caf'], bg: ['#0a070d', '#faf6fb'] },
  };
  const GENDER_ACCENT = { m: 'navy', f: 'rose', x: 'classic' };
  const accentOf = () => ACCENTS[S().accent] ? S().accent : 'classic';
  function applyLook(previewAccent) {
    const a = previewAccent || accentOf(), root = document.documentElement;
    if (a === 'classic') delete root.dataset.accent; else root.dataset.accent = a;
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = ACCENTS[a].bg[effTheme() === 'light' ? 1 : 0];
    C.setImageSet(S().gender);
  }
  let warmed = '';
  function warmPics() { // fetch the chosen picture set once in the background so it works offline (service worker caches it)
    const g = S().gender; if ((g !== 'm' && g !== 'f') || warmed === g || !navigator.onLine) return; warmed = g;
    setTimeout(() => { C.genderPicUrls(g).forEach((u, i) => setTimeout(() => fetch(u).catch(() => {}), i * 60)); }, 3000);
  }
  function setGender(g, keepAccent) {
    g = g === 'm' || g === 'f' ? g : 'x';
    // v3.0.0: the colour theme follows your look unless you picked a different one yourself (accent_manual)
    const before = accentOf();
    S().gender = g; S().look_asked = true; if (!keepAccent && !S().accent_manual) S().accent = GENDER_ACCENT[g];
    if (accentOf() !== before) themeFade();
    save(); ensurePersist(); applyLook(); warmPics();
  }
  function setAccent(a) {
    a = ACCENTS[a] ? a : 'classic'; if (a !== accentOf()) themeFade();
    S().accent = a; S().accent_manual = a !== GENDER_ACCENT[S().gender || 'x'];
    save(); ensurePersist(); applyLook();
  }
  function renderLookCard() {
    const el = $('#look-card'); if (!el) return;
    const show = S().onboarded && !S().gender && !S().look_asked;
    el.classList.toggle('hidden', !show); if (!show) { el.innerHTML = ''; return; }
    el.innerHTML = `<b>New: pick your look</b><p>Choose who demonstrates the exercises and a matching colour theme. You can change both in Settings.</p><div class="lk-row"><button type="button" class="go" data-look="f">Female</button><button type="button" class="go" data-look="m">Male</button><button type="button" data-look="later">Not now</button></div>`;
  }
  $('#look-card').addEventListener('click', e => {
    const b = e.target.closest('[data-look]'); if (!b) return;
    if (b.dataset.look === 'later') { S().look_asked = true; save(); ensurePersist(); }
    else { const was = accentOf(); setGender(b.dataset.look); toast(accentOf() === was ? 'Saved. Change it any time in Settings.' : `${ACCENTS[accentOf()].t} theme on. Change it in Settings.`); }
    buzz(8); renderLookCard(); rerender();
  });

  // ---------------- v3.1.1: Add to Home Screen (PWA install) ----------------
  function isStandalone() {
    try {
      if (window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: minimal-ui)').matches)) return true;
    } catch (e) { /* ignore */ }
    return !!window.navigator.standalone;
  }
  function isAppleDevice() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function installEvent() { return (window.__llInstall && window.__llInstall.prompt) || null; }
  function renderInstallUI() {
    const installed = isStandalone() || !!(window.__llInstall && window.__llInstall.done);
    const note = $('#install-note'), btn = $('#install-btn');
    if (note) note.textContent = installed ? 'FitSet is already on this phone' : 'Keep FitSet on your phone like other apps';
    if (btn) { btn.classList.toggle('hidden', installed); btn.textContent = 'Add'; }
    const card = $('#install-card'); if (!card) return;
    const show = !installed && !S().install_dismissed && !!S().onboarded;
    card.classList.toggle('hidden', !show);
    if (!show) { card.innerHTML = ''; return; }
    card.innerHTML = `<img class="ic-app" src="icons/icon-96.png" width="48" height="48" alt="">
      <div><b>Add FitSet to your Home Screen</b><p>Open it like any other app, even when you’re offline.</p></div>
      <div class="ic-btns"><button type="button" class="ic-add" data-install="add">Add</button><button type="button" class="ic-later" data-install="later">Not now</button></div>`;
  }
  function openInstallHelp() {
    const ios = isAppleDevice();
    const html = ios
      ? `<div class="install-help"><p>This puts FitSet on your Home Screen, just like other apps. It still works offline and keeps your workouts on this phone.</p>
          <ol>
            <li>Tap the <b>Share</b> button (the square with the arrow) at the bottom of Safari.</li>
            <li>Scroll and tap <b>Add to Home Screen</b>.</li>
            <li>Tap <b>Add</b>.</li>
          </ol>
          <p>Then open FitSet from the new icon on your Home Screen.</p></div>`
      : `<div class="install-help"><p>This puts FitSet on your Home Screen, just like other apps. It still works offline and keeps your workouts on this phone.</p>
          <ol>
            <li>Tap the browser menu (three dots, or the share icon).</li>
            <li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li>
            <li>Confirm with <b>Install</b> or <b>Add</b>.</li>
          </ol>
          <p>On a computer, look for the install icon in the address bar, or use the browser menu.</p></div>`;
    openSheet('Add to Home Screen', html);
  }
  async function startInstall() {
    if (isStandalone() || (window.__llInstall && window.__llInstall.done)) { toast('FitSet is already on your Home Screen'); return; }
    const ev = installEvent();
    if (ev && typeof ev.prompt === 'function') {
      try {
        ev.prompt();
        const choice = ev.userChoice ? await ev.userChoice : null;
        if (window.__llInstall) window.__llInstall.prompt = null;
        if (choice && choice.outcome === 'accepted') { if (window.__llInstall) window.__llInstall.done = true; toast('Added to your Home Screen'); renderInstallUI(); return; }
        if (choice && choice.outcome === 'dismissed') return;
      } catch (e) { /* fall through to the how-to */ }
    }
    openInstallHelp();
  }
  function dismissInstallCard() { S().install_dismissed = true; save(); renderInstallUI(); }
  const _installCard = $('#install-card');
  if (_installCard) _installCard.addEventListener('click', e => {
    const b = e.target.closest('[data-install]'); if (!b) return;
    if (b.dataset.install === 'later') dismissInstallCard();
    else startInstall();
    buzz(8);
  });
  const _installBtn = $('#install-btn');
  if (_installBtn) _installBtn.onclick = () => { buzz(8); startInstall(); };
  window.addEventListener('ll-install-ready', renderInstallUI);
  window.addEventListener('ll-installed', () => { toast('Added to your Home Screen'); renderInstallUI(); });
  try { const mq = window.matchMedia('(display-mode: standalone)'); if (mq.addEventListener) mq.addEventListener('change', renderInstallUI); } catch (e) { /* ignore */ }

  $('#gender-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setGender(b.dataset.v); renderSettings(); buzz(8); });
  // v3.0.0: Text size (Standard / Large), stored as settings.text_size; a new field only
  function applyTextSize() { const r = document.documentElement; if (S().text_size === 'large') r.dataset.text = 'large'; else delete r.dataset.text; }
  $('#text-seg').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; S().text_size = b.dataset.v === 'large' ? 'large' : 'standard'; save(); ensurePersist(); applyTextSize(); renderSettings(); buzz(8); });
  $('#accent-match').addEventListener('click', () => { S().accent_manual = false; setAccent(GENDER_ACCENT[S().gender || 'x']); renderSettings(); buzz(8); });
  $('#accent-grid').addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (!b) return; setAccent(b.dataset.a); renderSettings(); buzz(8); });
  function setPlanDays(n) { S().plan_days = C.normalizePlanDays(n); S().plan_chosen = true; save(); ensurePersist(); toast('Using the ' + S().plan_days + '-day plan'); }
  $('#unit-quick').onclick = () => { const u = U() === 'lb' ? 'kg' : 'lb'; setUnit(u); renderHeader(); renderLogger(); if (isHomeV()) renderLog(); buzz(8); toast('Units: ' + u, null, null, 1400); };
  $('#unit-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setUnit(b.dataset.v); renderSettings(); });
  $('#theme-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setTheme(b.dataset.v); renderSettings(); });
  $('#theme-btn').onclick = () => { setTheme(effTheme() === 'light' ? 'dark' : 'light'); renderHeader(); buzz(8); };
  $('#plan-seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setPlanDays(+b.dataset.v); renderSettings(); });
  $('#plan-seg2').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setPlanDays(+b.dataset.v); renderPlan(); });
  $$('.mini-step button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.s === 'target') S().weekly_target = Math.max(1, Math.min(7, S().weekly_target + +b.dataset.d));
    else if (b.dataset.s === 'rest') { S().rest_secs = Math.max(30, Math.min(300, (S().rest_secs || 90) + +b.dataset.d)); S().rest_custom = true; } // v3.6.0 item 2: your pick sticks
    else S().nudge_days = Math.max(1, Math.min(14, S().nudge_days + +b.dataset.d));
    save(); ensurePersist(); renderSettings(); buzz(6);
  }));
  $('#nudge-on').addEventListener('change', e => { S().nudge_enabled = e.target.checked; save(); ensurePersist(); });
  $('#rest-reset').onclick = () => { // FEATURE 2: every exercise back to the default rest
    const own = db.exercises.filter(e => e.rest); if (!own.length) return;
    const was = own.map(e => [e, e.rest]); own.forEach(e => delete e.rest); save(); renderSettings(); buzz(6);
    toast(`${own.length} exercise${own.length === 1 ? '' : 's'} use the default rest again`, 'Undo', () => { was.forEach(([e, r]) => (e.rest = r)); save(); renderSettings(); });
  };
  $('#ex-rest-btn').onclick = () => { if (curEx) openExRest(curEx); };
  $('#haptic-on').addEventListener('change', e => { S().haptics = e.target.checked; save(); ensurePersist(); buzz(20); });
  $('#sound-on').addEventListener('change', e => { S().sound = e.target.checked; save(); ensurePersist(); if (e.target.checked) { unlockAudio(); chime(); } }); // UPGRADE 2
  $('#redo-onboard').onclick = () => openGoalSheet(); // FIX 10: compact editor, not the 4-step wizard
  // ---------------- v1.0.2: Time zone (clock check) ----------------
  const deviceZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };
  const TZ_CHOICES = [
    ['', 'Automatic', 'this device’s time zone'],
    ['America/Los_Angeles', 'Pacific (US rules)', 'UTC−8 in winter, UTC−7 in summer'],
    ['Etc/GMT+8', 'Always UTC−8', 'Pacific Standard Time all year'],
    ['Etc/GMT+7', 'Always UTC−7', 'BC from Nov 2026, Yukon, Arizona'],
    ['America/Denver', 'Mountain (US rules)', 'UTC−7 in winter, UTC−6 in summer'],
    ['America/Chicago', 'Central (US rules)', 'UTC−6 in winter, UTC−5 in summer'],
    ['America/New_York', 'Eastern (US rules)', 'UTC−5 in winter, UTC−4 in summer'],
  ];
  const timeIn = (zone, d = new Date()) => d.toLocaleTimeString([], zone ? { hour: 'numeric', minute: '2-digit', timeZone: zone } : { hour: 'numeric', minute: '2-digit' });
  function clockText() {
    const now = new Date(), z = C.clockZone(), dz = deviceZone(), chk = C.clockCheck(now, dz);
    const which = z ? `${(TZ_CHOICES.find(c => c[0] === z) || [z, z])[1]} (${C.fmtOffset(C.zoneOffset(now, z))})` : `Automatic: ${dz || 'device zone'} (${C.fmtOffset(chk.offset)})`;
    let t = `${which} · now ${timeIn(z, now)}. This should match your phone’s clock.`;
    if (!z && chk.changed2026 && chk.noDst) t += ' Note: BC stopped changing clocks on Nov 1, 2026 (UTC−7 all year) and this browser uses the new rule. If your phone shows an hour earlier, its time-zone data is older: pick “Always UTC−8” or “Pacific (US rules)”.';
    return t;
  }
  function renderClockRow() { const el = $('#tz-status'); if (el) el.textContent = clockText(); }
  function openTzSheet() {
    let pick = C.clockZone(); const now = new Date();
    openSheet('Time zone', `<div class="gl"><div class="gl-opts tz-opts" role="radiogroup" aria-label="Time zone">${TZ_CHOICES.map(([z, t, sub]) => `<button type="button" role="radio" class="gl-opt${z === pick ? ' on' : ''}" aria-checked="${z === pick}" data-tz="${z}"><b>${esc(t)} · ${esc(timeIn(z, now))}</b><small>${esc(z ? sub : `${deviceZone() || 'device'}, ${C.fmtOffset(-now.getTimezoneOffset())}`)}</small></button>`).join('')}</div>
      <p class="fine">FitSet stores every set in universal time, so changing this only changes how times are shown (and the CSV). Pick the one whose time matches your phone’s clock.</p>
      <div class="btn-row"><button type="button" class="secondary" id="tz-cancel">Cancel</button><button type="button" class="primary" id="tz-save">Save</button></div></div>`, el => {
      el.addEventListener('click', e => { const b = e.target.closest('[data-tz]'); if (!b) return; pick = b.dataset.tz; el.querySelectorAll('[data-tz]').forEach(x => { const on = x.dataset.tz === pick; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); });
      el.querySelector('#tz-cancel').onclick = closeSheet;
      el.querySelector('#tz-save').onclick = () => { S().tz = C.setClockZone(pick); save(); closeSheet(); renderSettings(); toast(pick ? 'Times now shown in ' + (TZ_CHOICES.find(c => c[0] === pick) || [, pick])[1] : 'Times follow this device again'); };
    });
  }
  function openGoalSheet() {
    let g = S().goal || 'muscle', l = S().level || 'beginner';
    const opts = (name, obj, cur) => `<div class="gl-opts" role="radiogroup" aria-label="${name}">${Object.keys(obj).map(k => `<button type="button" role="radio" class="gl-opt${k === cur ? ' on' : ''}" aria-checked="${k === cur}" data-${name.toLowerCase()}="${k}"><b>${esc(obj[k].t)}</b><small>${esc(obj[k].s)}</small></button>`).join('')}</div>`;
    openSheet('Goal & level', `<div class="gl"><h4 class="gl-h">Goal</h4>${opts('Goal', GOALS, g)}<h4 class="gl-h">Level</h4>${opts('Level', LEVELS, l)}
      <p class="fine">Your plan, sets and history stay as they are. The goal sets your default rest time.</p>
      <div class="btn-row"><button type="button" class="secondary" id="gl-cancel">Cancel</button><button type="button" class="primary" id="gl-save">Save</button></div></div>`, el => {
      const pick = (attr, v) => el.querySelectorAll(`[data-${attr}]`).forEach(b => { const on = b.dataset[attr] === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
      el.addEventListener('click', e => {
        const gb = e.target.closest('[data-goal]'), lb = e.target.closest('[data-level]');
        if (gb) { g = gb.dataset.goal; pick('goal', g); } else if (lb) { l = lb.dataset.level; pick('level', l); }
      });
      el.querySelector('#gl-cancel').onclick = closeSheet;
      el.querySelector('#gl-save').onclick = () => {
        const oldDefault = GOALS[S().goal] ? GOALS[S().goal].rest : null;
        if (S().rest_secs != null && oldDefault != null && S().rest_secs !== oldDefault) S().rest_custom = true; // v3.6.0 item 2: a rest that isn't the goal default was picked by you
        if (GOALS[g] && !S().rest_custom && (S().rest_secs == null || S().rest_secs === oldDefault)) S().rest_secs = GOALS[g].rest; // only if you never changed it yourself
        S().goal = g; S().level = l; save(); closeSheet(); renderSettings(); toast('Goal & level saved'); buzz(8);
      };
    });
  }
  $('#notif-btn').onclick = async () => {
    if (Notification.permission !== 'granted') {
      const p = await Notification.requestPermission();
      if (p === 'granted') await setupPeriodic();
      renderSettings();
      if (p !== 'granted') return;
    }
    showNotif('FitSet', 'Notifications are on. You’ll get one nudge per gap, max.');
  };
  async function showNotif(title, body) {
    try {
      const reg = await navigator.serviceWorker?.ready;
      if (reg) await reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'liftlog-nudge' });
      else new Notification(title, { body });
    } catch (e) { console.warn(e); toast('Could not show a notification here'); }
  }
  async function setupPeriodic() {
    try {
      const reg = await navigator.serviceWorker?.ready;
      if (reg && 'periodicSync' in reg) {
        const st = await navigator.permissions.query({ name: 'periodic-background-sync' }).catch(() => ({ state: 'denied' }));
        if (st.state === 'granted') { await reg.periodicSync.register('liftlog-nudge', { minInterval: 12 * 3600 * 1000 }); periodicOK = true; return; }
      }
    } catch (e) { console.warn('periodic sync unavailable', e); }
    periodicOK = false;
  }
  $('#export-btn').onclick = async () => {
    const rows = C.csvRows(db); // UPGRADE 4 set_type + PILLAR 3 rpe, rir: new columns appended, old columns unchanged
    const sorted = { length: rows.length - 1 };
    const csv = C.toCSV(rows), name = `fitset-${C.dayKey(new Date())}.csv`; // v3.6.0 item 5
    const blob = new Blob([csv], { type: 'text/csv' });
    const file = typeof File !== 'undefined' ? new File([blob], name, { type: 'text/csv' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer:coarse)').matches) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(`Exported ${pluralize(sorted.length, 'set')}`);
  };
  $('#manage-ex').onclick = openManage;
  function openManage() {
    const html = () => db.exercises.length ? [...db.exercises].sort((a, b) => a.name.localeCompare(b.name)).map(e => `<div class="ex-edit" data-ex="${e.id}"><input value="${esc(e.name)}" aria-label="Exercise name">${C.EXERCISES[e.id] || libIdFor(e.id) ? '' : `<select data-act="muscle" aria-label="Main muscle for ${esc(e.name)}"><option value="">Muscle…</option>${C.MUSCLE_GROUPS.map(g => `<option value="${g.id}"${e.muscle === g.id ? ' selected' : ''}>${g.label}</option>`).join('')}</select>`}<button type="button" class="pill-btn" data-act="save">Save</button><button type="button" class="danger small" data-act="del" aria-label="Delete ${esc(e.name)}">✕</button></div>`).join('') : `<div class="empty-msg"><span class="em-ic">${icon('dumbbell')}</span><b>No exercises yet</b>They appear here once you log a set.</div>`;
    openSheet('My exercises', `<p class="fine" style="margin-top:0">Rename, merge or delete. Give your own exercises a main muscle so they count in the muscle map.</p><div id="ex-manage">${html()}</div>`, el => {
      el.querySelector('#ex-manage').addEventListener('change', e => { const sl = e.target.closest('select[data-act="muscle"]'); if (!sl) return; const ex = exById(sl.closest('[data-ex]').dataset.ex); if (!ex) return; if (sl.value) ex.muscle = sl.value; else delete ex.muscle; save(); toast(`${ex.name}: ${sl.value ? cap(sl.value) : 'no muscle'}`, null, null, 1400); });
      el.querySelector('#ex-manage').addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        const row = b.closest('[data-ex]'), ex = exById(row.dataset.ex);
        if (b.dataset.act === 'del') {
          const n = setsOf(ex.id).length;
          if (!b.dataset.sure) { // v2.0.0 fix: in-app confirm (window.confirm is blocked in home-screen apps)
            askConfirm('Delete exercise?', n ? `Delete ${ex.name} and its ${pluralize(n, 'set')}? A snapshot is saved first.` : `Delete ${ex.name}?`, 'Delete', true).then(ok => { openManage(); if (ok) setTimeout(() => { const again = $(`#ex-manage [data-ex="${ex.id}"] [data-act="del"]`); if (again) { again.dataset.sure = '1'; again.click(); } }, 30); });
            return;
          }
          snapshotNow('Before deleting ' + ex.name); // PILLAR 2
          const sids = new Set(setsOf(ex.id).map(s => s.session_id));
          db.sets = db.sets.filter(s => s.exercise_id !== ex.id); db.exercises = db.exercises.filter(x => x !== ex);
          sids.forEach(cleanupSession); if (curEx === ex.id) { curEx = null; db.meta.currentEx = null; }
        } else {
          const name = titleCase(row.querySelector('input').value); if (!name) return;
          const dup = db.exercises.find(x => x !== ex && C.normName(x.name) === C.normName(name));
          if (dup) {
            if (!b.dataset.sure) {
              askConfirm('Merge exercises?', `“${dup.name}” already exists. Merge ${ex.name} into it? Its sets move over.`, 'Merge').then(ok => { openManage(); if (ok) setTimeout(() => { const r2 = $(`#ex-manage [data-ex="${ex.id}"]`); if (r2) { r2.querySelector('input').value = name; const sv = r2.querySelector('[data-act="save"]'); sv.dataset.sure = '1'; sv.click(); } }, 30); });
              return;
            }
            db.sets.forEach(s => { if (s.exercise_id === ex.id) s.exercise_id = dup.id; });
            db.exercises = db.exercises.filter(x => x !== ex); if (curEx === ex.id) { curEx = dup.id; db.meta.currentEx = dup.id; }
          } else ex.name = name;
        }
        save(); el.querySelector('#ex-manage').innerHTML = html(); renderSettings(); toast('Saved');
      });
    });
  }
  $('#wipe-btn').onclick = async () => {
    const ok = await askConfirm('Erase everything?', 'Are you sure? This erases ALL sets, sessions, exercises, body weight entries and your custom plan on this phone.\n\nA backup snapshot of your current data is saved first, so you can undo this from Settings → Snapshots.', 'Erase everything', true);
    if (!ok) return;
    const snap = await snapshotNow('Before erasing everything'); // FIX 14: saved (and awaited) before anything is erased
    if (!snap && !(await askConfirm('No snapshot saved', 'The backup snapshot could not be saved on this phone. Erase anyway? Download a backup first if you are unsure.', 'Erase anyway', true))) return;
    const keep = { theme: S().theme, unit: U(), gender: S().gender, accent: S().accent, look_asked: S().look_asked, accent_manual: S().accent_manual, text_size: S().text_size };
    db = blank(); Object.assign(db.settings, keep, { onboarded: true, plan_chosen: true }); curEx = null; save(); renderSettings(); toast('Everything erased');
  };

  async function syncNudgeState() {
    if (!('caches' in window)) return;
    try {
      const today = todaySession(), last = sessionsSorted()[0], b = last && bestSetOf(last.id);
      const cache = await caches.open('liftlog-state');
      const prevRes = await cache.match('nudge.json');
      const prev = prevRes ? await prevRes.json() : {};
      const state = { enabled: S().nudge_enabled, nudgeDays: S().nudge_days, lastSessionId: last ? last.id : null, lastSessionAt: last ? last.started_at : null,
        summary: b ? `${exById(b.exercise_id)?.name} ${setLabel(b)}` : '', nudgedFor: prev.lastSessionId === (last && last.id) ? prev.nudgedFor : null, hasToday: !!today };
      await cache.put('nudge.json', new Response(JSON.stringify(state), { headers: { 'content-type': 'application/json' } }));
    } catch (e) { /* non-fatal */ }
  }

  // ---------------- form sheet ----------------
  function libItem(id) { const base = C.EXERCISES[id]; return base ? C.hydrateItem({ id, sets: 3, reps: (C.libMeta(id) && C.libMeta(id).reps) || '8-10' }) : null; }
  function findSlot(id) {
    const day = homeDay();
    return (day.exercises || []).concat(day.warmup || []).find(e => e.id === id) || null;
  }
  // PILLAR 4: exercise detail: primary / secondary muscles, equipment, 3 key form cues, the picture (tap → big viewer)
  function libIdFor(exId) {
    const ex = exById(exId); if (!ex) return null;
    if (C.EXERCISES[ex.id]) return ex.id;
    const hit = C.libraryList().find(x => C.normName(x.name) === C.normName(ex.name)); return hit ? hit.id : null;
  }
  // ---------------- v3.1.0: technique guides (guides.js, lazy-loaded, precached for offline) ----------------
  let guidesP = null;
  function loadGuides() {
    if (window.LiftGuides) return Promise.resolve(window.LiftGuides);
    if (!guidesP) guidesP = new Promise(res => {
      const sc = document.createElement('script'); sc.src = 'guides.js?v=' + VERSION; sc.async = true;
      sc.onload = () => res(window.LiftGuides || null); sc.onerror = () => { guidesP = null; sc.remove(); res(null); };
      document.head.appendChild(sc);
    });
    return guidesP;
  }
  const EQUIP_WORDS = [[/\bez\b|ez.bar/, 'ez-bar'], [/barbell|\bbb\b|smith/, 'barbell'], [/dumbbell|\bdbs?\b/, 'dumbbell'], [/cable|rope|pulley/, 'cable'], [/machine|leverage|hammer strength|pec deck/, 'machine'], [/kettlebell|\bkb\b/, 'kettlebell'], [/band/, 'band'], [/push.?up|pull.?up|chin.?up|dip|plank|bodyweight/, 'bodyweight']];
  const PAT_WORDS = [[/overhead|shoulder press|military|arnold/, 'v-push'], [/fly|flye|crossover|pec deck/, 'fly'], [/bench|chest press|push.?up|dip|floor press/, 'h-push'], [/pulldown|pull.?up|chin/, 'v-pull'], [/row/, 'h-pull'],
    [/lunge|split squat|step.?up/, 'lunge'], [/squat|leg press|hack/, 'squat'], [/leg curl|hamstring curl/, 'leg-curl'], [/deadlift|rdl|hip thrust|bridge|good morning|swing/, 'hinge'], [/extension|pushdown|kickback|skull/, 'tri-ext'], [/curl/, 'curl'], [/raise|lateral/, 'raise'], [/shrug/, 'shrug'], [/calf/, 'calf'], [/crunch|plank|sit.?up|twist|rollout/, 'core'], [/carry|farmer/, 'carry']];
  const guessBy = (list, name) => { const n = ' ' + String(name || '').toLowerCase() + ' '; const hit = list.find(([re]) => re.test(n)); return hit ? hit[1] : ''; };
  const EQUIP_NAME = { barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', cable: 'Cable', bodyweight: 'Body weight', kettlebell: 'Kettlebell', band: 'Band', 'ez-bar': 'EZ bar', other: 'Other' };
  function guideFor(ex, libId) { // full guide by id / name / alias, else a generic safe one built from what we know
    const G = window.LiftGuides; if (!G) return null;
    const full = G.find(libId || ex.id, ex.name) || (libId && C.EXERCISES[libId] ? G.find(null, C.EXERCISES[libId].name) : null);
    if (full) return full;
    const lib = libId && C.EXERCISES[libId];
    return G.generic({ equipment: (lib && lib.equipment) || guessBy(EQUIP_WORDS, ex.name), pattern: (libId && C.patternOf(libId)) || guessBy(PAT_WORDS, ex.name) });
  }
  function guideHTML(g, ex) {
    const li = a => (a || []).map(x => `<li>${esc(x)}</li>`).join('');
    if (!g) return `<span class="sr-only" id="tg-loading">Loading the full technique guide</span>`
      + ((ex.cues || []).length ? `<details class="exd-more exd-steps" open><summary>How to do it, step by step</summary><ol class="cues steps" id="exd-steps">${li(ex.cues)}</ol></details>` : '')
      + ((ex.mistakes || []).length ? `<h4>Common mistakes</h4><ul class="mistakes" id="tg-mistakes">${li(ex.mistakes.slice(0, 3))}</ul>` : '');
    const steps = g.full ? g.st : ((ex.cues || []).length ? ex.cues : g.st), mis = g.full ? g.m : ((ex.mistakes || []).length ? ex.mistakes.slice(0, 3) : g.m);
    return `<div class="tg-kind ${g.full ? 'full' : 'basic'}" id="tg-kind">${icon(g.full ? 'check' : 'info')}${g.full ? 'Full technique guide' : (ex.cues || []).length ? 'Library steps + general safe-form tips' : 'Basic guide: general safe-form tips for this kind of exercise'}</div>
      <details class="exd-more" open><summary>Starting Position</summary><p class="tg-start" id="tg-start">${esc(g.s)}</p></details>
      <details class="exd-more exd-steps" open><summary>How to do it, step by step</summary><ol class="cues steps" id="exd-steps">${li(steps)}</ol></details>
      <h4>Common mistakes</h4><ul class="mistakes" id="tg-mistakes">${li(mis)}</ul>
      <h4>Safety</h4><ul class="tg-safety" id="tg-safety">${li(g.sf)}</ul>`;
  }
  function openFormSheet(id, slot) {
    const ex = slot || findSlot(id) || libItem(id) || customSlotFor(id); if (!ex) return;
    const libId = C.EXERCISES[ex.id] ? ex.id : (() => { const h = C.libraryList().find(x => C.normName(x.name) === C.normName(ex.name)); return h ? h.id : null; })();
    const det = C.exerciseDetail(libId || ex.id) || { primary: (ex.muscles || []).slice(0, 1), secondary: (ex.muscles || []).slice(1), equipment: guessBy(EQUIP_WORDS, ex.name), cues3: (ex.cues || []).slice(0, 3) };
    const custom = !libId;
    const known = custom ? [det.equipment ? `equipment looks like ${EQUIP_NAME[det.equipment] || det.equipment} (from the name)` : '', det.primary.length ? 'muscles you set' : ''].filter(Boolean) : [];
    const chips = list => list.map(m => mchip(C.muscleGroupOf(m) || m, cap(m))).join('');
    const target = slot || findSlot(id);
    openSheet(ex.name, `<div class="form-sheet ex-detail">
      <div class="form-hero">${formAnim(ex, 'xl') || `<span class="tg-noimg" aria-hidden="true">${icon('dumbbell')}</span>`}</div>
      ${custom ? `<p class="fine tg-custom" id="tg-custom">This is your own exercise, so there's no picture or full guide yet.${known.length ? ` Shown below: ${esc(known.join(' and '))}.` : ''} Add your own notes below.</p>` : ''}
      ${target && target.sets ? `<div class="vw-sr"><span class="mchip" style="font-size:14px">${icon('layers')}${esc(srText(target))}</span></div>` : ''}
      <dl class="exd-facts">
        <div><dt>Primary</dt><dd id="exd-primary">${chips(det.primary) || '—'}</dd></div>
        <div><dt>Secondary</dt><dd id="exd-secondary">${chips(det.secondary) || '<span class="fine">None</span>'}</dd></div>
        <div><dt>Equipment</dt><dd id="exd-equipment">${esc(custom ? (EQUIP_NAME[det.equipment] || 'Not set') : (cap(det.equipment) || 'Body weight'))}</dd></div>
      </dl>
      ${det.cues3.length && !(C.EXERCISES[libId] || {}).post ? `<h4>Key form cues</h4><ol class="cues exd-cues" id="exd-cues">${det.cues3.map(c => `<li>${esc(c)}</li>`).join('')}</ol>` : ''}
      <section class="tech-guide" id="tg" aria-label="Technique guide">${(C.EXERCISES[libId] || {}).own ? postureGuideHTML(libId) : guideHTML(guideFor(ex, libId), ex)}</section>
      <div class="exd-note"><h4>Your notes</h4><textarea id="exd-note" rows="2" maxlength="1000" placeholder="Seat height, grip width, what to feel…" aria-label="Your notes for ${esc(ex.name)}">${esc((dbExFor(ex) || {}).note || '')}</textarea><small class="fine">Saved on this phone. Also shown in Quick Log and the workout.</small></div>
      ${libId ? exDetailExtraHTML(libId) : '<p class="fine exd-safe">General training tips, not medical advice.</p>'}
      <div class="btn-row">${watchBtn(ex)}<button type="button" class="primary" id="log-this">${icon('check')}Log this</button></div>
    </div>`, el => {
      el.querySelector('#log-this').onclick = () => { closeSheet(); pickPlanExercise(ex); };
      const nt = el.querySelector('#exd-note'); // FEATURE 6
      const keep = () => { const mine = dbExFor(ex) || (nt.value.trim() ? ensureExercise(ex) : null); if (mine) { saveNote(mine.id, nt.value); renderNotes(); } };
      nt.addEventListener('input', () => { clearTimeout(nt.t); nt.t = setTimeout(keep, 400); });
      nt.addEventListener('blur', () => { clearTimeout(nt.t); keep(); });
      el.addEventListener('click', e => { if (e.target.closest('[data-zoom]')) openViewer(ex.id, ex); });
      if (!window.LiftGuides && !(C.EXERCISES[libId] || {}).own) loadGuides().then(G => { const t = el.querySelector('#tg'); if (!t || !t.isConnected) return;
        t.innerHTML = guideHTML(G ? guideFor(ex, libId) : { full: false, s: 'Set up in a stable position with your core braced.', st: ['Do a light warm-up set first.', 'Move slowly and with control.', 'Stop the set when your form changes.'], m: [], sf: ['Stop if you feel sharp or joint pain.'] }, ex); });
    });
  }
  function customSlotFor(id) { // v3.1.0: your own exercise (no library match) still opens a guide sheet
    const mine = exById(id); if (!mine) return null;
    return { id: mine.id, name: mine.name, muscle: mine.muscle || '', muscles: mine.muscle ? [mine.muscle] : [], cues: [], mistakes: [], videos: [] };
  }
  function pickPlanExercise(planEx) {
    const e = ensureExercise(planEx); save();
    selectExercise(e.id, true);
    setTimeout(() => $('#logger').scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);
  }

  // ---------------- big picture viewer ----------------
  let viewerLayer = null, vwTimer = null;
  const VW = { playing: true, speed: 1, frame: 0, scale: 1, tx: 0, ty: 0 };
  function openViewer(id, slotIn) {
    const ex = slotIn || findSlot(id) || (activeWorkout() && woSlots().find(s => s.id === id)) || libItem(id);
    if (!ex) return;
    const lg0 = ex.imageLg0 || ex.image0, lg1 = ex.imageLg1 || ex.image1;
    const cues = (ex.cues || []).map(c => `<li>${esc(c)}</li>`).join('');
    const mis = (ex.mistakes || []).map(c => `<li>${esc(c)}</li>`).join('');
    const mus = (ex.muscles || []).map((m, i) => mchip(i === 0 ? ex.muscle : m, m)).join('');
    // v3.3.1: new posture clips use a slower, smoother loop in the big view; reduced-motion starts paused on the start frame
    const clip = !!(ex.own && !ex.still);
    const calm = !!(calmMQ && calmMQ.matches);
    Object.assign(VW, { playing: !ex.still && !(calm && clip), speed: 1, frame: 0, scale: 1, tx: 0, ty: 0, clip });
    const v = $('#viewer');
    v.innerHTML = `<header class="subbar"><button type="button" class="icon-btn" id="vw-back" aria-label="Back">${icon('back')}</button><h2>${esc(ex.name)}</h2><button type="button" class="icon-btn" data-home aria-label="Home">${icon('home')}</button></header>
      <div class="vw-stage" id="vw-stage"><div class="vw-zoom" id="vw-zoom"><img id="vw-f0" src="${esc(lg0)}" alt="${esc(ex.name)} start position" data-fallback="${esc(ex.image0)}" data-ph="${esc(ex.name)}"><img id="vw-f1" class="off" src="${esc(lg1)}" alt="${esc(ex.name)} end position" data-fallback="${esc(ex.image1)}" data-ph="${esc(ex.name)}"></div>
        <span class="vw-label" id="vw-label">Start</span><span class="vw-hint">Pinch or double-tap to zoom</span></div>
      <div class="vw-ctrl">
        <button type="button" class="play" id="vw-play" aria-label="Pause">${icon('pause')}</button>
        <div class="frames" role="group" aria-label="Show position"><button type="button" data-fr="0" class="on">Start</button><button type="button" data-fr="1">End</button></div>
        <button type="button" id="vw-speed" aria-label="Animation speed">${icon('zap')}<span id="vw-speed-t">1×</span></button>
      </div>
      <div class="viewer-info">
        <h2>${esc(ex.name)}</h2>
        <div class="vw-sr">${ex.sets ? `<span class="big" id="vw-sr">${esc(srText(ex))}</span>` : ''}${mus}</div>
        ${ex.detail ? `<p class="fine">${esc(ex.detail)}</p>` : ''}
        <h4>How to do it</h4><ol class="cues">${cues}</ol>
        ${mis ? `<h4>Common mistakes</h4><ul class="mistakes">${mis}</ul>` : ''}
        <div class="btn-row">${watchBtn(ex)}<button type="button" class="secondary" id="vw-close">${icon('x')}Close</button></div>
      </div>`;
    v.classList.remove('hidden'); v.scrollTop = 0;
    if (!viewerLayer || viewerLayer.closed) viewerLayer = openLayer('viewer', () => { clearInterval(vwTimer); v.classList.add('hidden'); v.innerHTML = ''; });
    v.querySelector('#vw-back').onclick = closeViewer;
    v.querySelector('#vw-close').onclick = closeViewer;
    v.querySelector('#vw-play').onclick = () => { VW.playing = !VW.playing; vwSchedule(); vwPaint(); buzz(6); };
    v.querySelector('#vw-speed').onclick = () => { VW.speed = VW.speed === 1 ? 0.5 : VW.speed === 0.5 ? 2 : 1; vwSchedule(); vwPaint(); };
    v.querySelectorAll('[data-fr]').forEach(b => b.onclick = () => { VW.playing = false; VW.frame = +b.dataset.fr; vwSchedule(); vwPaint(); });
    bindStageGestures(v.querySelector('#vw-stage'));
    vwSchedule(); vwPaint();
  }
  function closeViewer() { if (viewerLayer && !viewerLayer.closed) closeLayer(viewerLayer); viewerLayer = null; }
  function vwSchedule() {
    clearInterval(vwTimer);
    if (!VW.playing) return;
    const ms = (VW.clip ? 1800 : 1100) / VW.speed; // clip: ~3.6 s start→end→start, with a longer fade
    const xf = (VW.clip ? Math.min(.7, 0.5 / VW.speed) : Math.min(.6, ms / 2400)) + 's';
    $('#vw-zoom') && $('#vw-zoom').style.setProperty('--xf', xf);
    $$('#vw-zoom img').forEach(i => i.style.setProperty('--xf', xf));
    vwTimer = setInterval(() => { VW.frame = 1 - VW.frame; vwPaint(); }, ms);
  }
  function vwPaint() {
    const f1 = $('#vw-f1'); if (!f1) return;
    f1.classList.toggle('off', VW.frame === 0);
    $('#vw-label').textContent = VW.frame ? 'End' : 'Start';
    $$('#viewer [data-fr]').forEach(b => b.classList.toggle('on', +b.dataset.fr === VW.frame));
    const p = $('#vw-play'); p.innerHTML = icon(VW.playing ? 'pause' : 'play'); p.setAttribute('aria-label', VW.playing ? 'Pause' : 'Play');
    $('#vw-speed-t').textContent = (VW.speed === 0.5 ? '½' : VW.speed) + '×';
    const z = $('#vw-zoom'); z.style.transform = `translate(${VW.tx}px,${VW.ty}px) scale(${VW.scale})`;
  }
  function bindStageGestures(stage) {
    const pts = new Map(); let start = null, lastTap = 0, swipe = null;
    const z = stage.querySelector('#vw-zoom');
    const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    stage.addEventListener('pointerdown', e => {
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* synthetic or already released */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) start = { d: dist(), s: VW.scale };
      else if (pts.size === 1) swipe = { x: e.clientX, y: e.clientY, tx: VW.tx, ty: VW.ty, t: Date.now() };
      z.classList.add('dragging');
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && start) { VW.scale = Math.max(1, Math.min(4, start.s * dist() / start.d)); vwPaint(); }
      else if (pts.size === 1 && swipe) {
        const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
        if (VW.scale > 1) { VW.tx = swipe.tx + dx; VW.ty = swipe.ty + dy; vwPaint(); }
        else if (dy > 0) { stage.style.transform = `translateY(${dy * 0.6}px)`; stage.style.opacity = String(Math.max(.4, 1 - dy / 400)); }
      }
    });
    const end = e => {
      const had = pts.has(e.pointerId); pts.delete(e.pointerId);
      z.classList.remove('dragging');
      if (!had) return;
      if (pts.size < 2) start = null;
      if (VW.scale <= 1.02) { VW.scale = 1; VW.tx = 0; VW.ty = 0; vwPaint(); }
      if (pts.size === 0 && swipe) {
        const dy = e.clientY - swipe.y, dx = e.clientX - swipe.x;
        stage.style.transform = ''; stage.style.opacity = '';
        if (VW.scale === 1 && dy > 90 && Math.abs(dx) < 120) { swipe = null; closeViewer(); return; }
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Date.now() - swipe.t < 300) {
          const now = Date.now();
          if (now - lastTap < 320) { VW.scale = VW.scale > 1 ? 1 : 2.2; VW.tx = 0; VW.ty = 0; vwPaint(); lastTap = 0; }
          else lastTap = now;
        }
        swipe = null;
      }
    };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); VW.scale = Math.max(1, Math.min(4, VW.scale * (e.deltaY < 0 ? 1.1 : 0.9))); vwPaint(); }, { passive: false });
  }
  // tap on the dark background (outside the picture and text) closes
  $('#viewer').addEventListener('click', e => { if (e.target.id === 'viewer' || e.target.classList.contains('vw-ctrl')) closeViewer(); });

  // ---------------- rest timer (shared by home and workout) ----------------
  // UPGRADE 2: drift-free. The only truth is the end timestamp (restEnd, saved in db.meta.rest so it survives a reload or
  // the app being killed). Remaining = endTime - Date.now(); setInterval only repaints, so throttled/locked tabs stay accurate.
  let restIv = null, restTotal = 90, restEnd = 0, restNext = '', restFiredFor = 0, restExId = null; // FEATURE 2: whose rest this is
  let restPaused = null; // FIX 4: ms left while paused (null = running). The countdown is still restEnd − Date.now() when running.
  const restEndNow = () => (restPaused != null ? Date.now() + restPaused : restEnd);
  function persistRest() { if (restIv) db.meta.rest = Object.assign({ end: restEnd, total: restTotal, next: restNext }, restPaused != null ? { paused: restPaused } : {}, restExId ? { ex: restExId } : {}); else delete db.meta.rest; save(); }
  function runRestTicker() { clearInterval(restIv); restIv = setInterval(tickRest, 250); }
  function startRest(secs, nextLabel, exName, exId) {
    restTotal = Math.max(5, secs || S().rest_secs || 90);
    restEnd = Date.now() + restTotal * 1000; restPaused = null;
    restNext = nextLabel || '';
    restExId = exId && exById(exId) ? exId : null;
    if (exName) restExName = exName;
    const rbp = $('#rb-presets'); if (rbp) rbp.innerHTML = restPresetsHTML();
    $('#rest-bar').classList.remove('done');
    $('#rest-label').textContent = 'Rest';
    runRestTicker(); persistRest(); syncWakeLock();
    tickRest();
    requestAnimationFrame(() => { syncRestBarSpace(); keepLogButtonClear(); }); setTimeout(keepLogButtonClear, 250); // FIX 11 (v2.1.0: re-check once late layout settles on the Quick log screen)
    keepAliveStart(); // POLISH 2: silent Web Audio keep-alive + the 0:00 chime scheduled on the audio clock
    mediaStart(); // PILLAR 5 (opt-in): lock-screen countdown
  }
  function resumeRest() { // boot: pick up a rest that was running before a reload / app switch
    const r = db.meta.rest; if (!r || !(r.end > 0)) return;
    if (!(r.paused > 0) && r.end <= Date.now()) { delete db.meta.rest; save(); return; } // finished while closed: no late chime
    restEnd = r.end; restTotal = r.total || 90; restNext = r.next || ''; restPaused = r.paused > 0 ? r.paused : null;
    restExId = r.ex && exById(r.ex) ? r.ex : null; if (restExId) restExName = exById(restExId).name;
    if (restPaused != null) restEnd = Date.now() + restPaused;
    runRestTicker(); tickRest();
  }
  const restActive = () => !!restIv;
  function tickRest() {
    const endT = restEndNow(), left = C.restRemaining(endT, Date.now());
    const pct = restTotal ? Math.min(1, (endT - Date.now()) / (restTotal * 1000)) : 0;
    const inWo = woLayer && !woLayer.closed;
    const show = !(inWo || (!restIv && left > 0)), mini = show && !!S().rest_bar_min; // v3.6.0 item 1: minimized → small chip
    $('#rest-bar').classList.toggle('hidden', !show || mini);
    $('#rest-chip').classList.toggle('hidden', !mini);
    document.documentElement.classList.toggle('resting', show && !mini);
    document.documentElement.classList.toggle('resting-min', mini);
    syncPageScroller(); // v3.6.1 item 1
    syncRestBarSpace();
    syncRestClip(); // v3.6.2 item 1
    if (bodyScrolls() && !wasRestClip) scheduleReveal();
    wasRestClip = bodyScrolls();
    $('#rest-time').textContent = fmtMMSS(left);
    $('#rb-ring').innerHTML = ringSVG(pct, 44, 5);
    if (mini) { $('#rc-time').textContent = fmtMMSS(left); $('#rc-ring').innerHTML = ringSVG(pct, 32, 4); $('#rest-chip').classList.toggle('done', left <= 0); }
    const wr = $('#wo-rest');
    if (wr) { wr.querySelector('#wr-time').textContent = fmtMMSS(left); wr.querySelector('#wr-ring').innerHTML = ringSVG(pct, 44, 5); }
    const rf = $('#rest-full'); // FIX 4: expanded timer view
    if (rf) { rf.querySelector('#rf-time').textContent = fmtMMSS(left); rf.querySelector('#rf-ring').innerHTML = ringSVG(pct, 220, 12); }
    paintPauseButtons();
    if (mediaOn && left > 0) { mediaPaint(); mediaKeepPlaying(); }
    if (left <= 0 && restIv) { clearInterval(restIv); restIv = null; onRestDone(); }
  }
  // FIX 11: the floating rest bar reserves its real height (page padding + toasts sit above it), and right after a set
  // is logged the Log set button is scrolled clear of it, so nothing covers the button or the bottom navigation.
  // v3.6.1 item 1: while the rest timer is docked outside a workout, <body> is the scroll box (it ends above the timer strip),
  // so page scrolling goes through body then; otherwise the page scrolls as before.
  const bodyScrolls = () => { const h = document.documentElement; return (h.classList.contains('resting') || h.classList.contains('resting-min')) && !h.classList.contains('kb-open') && getComputedStyle(document.body).overflowY === 'auto'; };
  function pageScrollTo(top, smooth) { if (bodyScrolls()) document.body.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' }); else window.scrollTo(smooth ? { top, behavior: 'smooth' } : { top, left: 0 }); }
  function pageScrollBy(dy) { if (bodyScrolls()) document.body.scrollTop += dy; else window.scrollBy(0, dy); }
  // v3.6.2 item 1: size the scroll box from the docked timer's real position instead of 100dvh minus a
  // calculated reserve. Fixed elements sit on the layout viewport; the visible area is visualViewport, so the scroll
  // box ends at the timer's top, or at the visible bottom if that is higher, minus a small gap.
  function syncRestClip() {
    const b = document.body, root = document.documentElement;
    if (!bodyScrolls()) { b.classList.remove('rest-clip'); b.style.removeProperty('--rest-clip-h'); return; }
    const bar = !$('#rest-bar').classList.contains('hidden') ? $('#rest-bar') : $('#rest-chip');
    if (!bar || bar.classList.contains('hidden')) return;
    const vv = window.visualViewport;
    let visBottom = innerHeight;
    if (vv && !root.classList.contains('kb-open')) visBottom = Math.min(visBottom, vv.offsetTop + vv.height);
    const limit = Math.min(bar.getBoundingClientRect().top, visBottom) - 6;
    const top = b.getBoundingClientRect().top;
    const h = Math.max(160, Math.floor(limit - top));
    b.style.setProperty('--rest-clip-h', h + 'px'); b.classList.add('rest-clip');
  }
  // v3.6.2 item 1: on first open, a tappable that straddles the bottom edge of the scroll area is pulled fully into
  // view (scrolled up just enough), so nothing looks cut off by the timer. Only when the screen is at its top.
  function revealCutTappables() {
    if (!bodyScrolls()) return;
    const b = document.body; if (!revealArmed) return; revealArmed = false; // only right after a screen opens or the timer appears / changes
    const clipB = b.getBoundingClientRect().top + b.clientHeight;
    let need = 0;
    document.querySelectorAll('.view.active button, .view.active input, .view.active select, .view.active a, .view.active [role=button], .view.active [role=tab], .view.active [tabindex="0"]').forEach(e => {
      if (e.closest('#ql-drawer') || !e.getClientRects().length) return;
      const r = e.getBoundingClientRect();
      if (r.top < clipB - 0.5 && r.bottom > clipB + 0.5 && r.height <= b.clientHeight - 8) need = Math.max(need, r.bottom - clipB + 6);
    });
    if (need > 0) b.scrollTop += Math.ceil(need);
  }
  let revealT = 0, revealArmed = true, wasRestClip = false;
  ['wheel', 'touchmove', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (bodyScrolls()) revealArmed = false; }, { capture: true, passive: true })); // only the user's own scrolling cancels the reveal
  function scheduleReveal(ms = 60) { revealArmed = true; clearTimeout(revealT); revealT = setTimeout(() => { syncRestClip(); requestAnimationFrame(() => revealCutTappables()); if (ms < 300) { clearTimeout(revealT2); revealT2 = setTimeout(() => { revealArmed = true; syncRestClip(); revealCutTappables(); }, 360); } }, ms); } // a second pass catches content that grows after images / charts load
  let revealT2 = 0;
  addEventListener('resize', () => { syncRestClip(); scheduleReveal(); });
  addEventListener('orientationchange', () => setTimeout(() => { syncRestClip(); scheduleReveal(); }, 250));
  if (window.visualViewport) { visualViewport.addEventListener('resize', () => { syncRestClip(); scheduleReveal(); }); visualViewport.addEventListener('scroll', () => syncRestClip()); }
  let wasBodyScroll = false;
  function syncPageScroller() { // keep your place when the timer appears or goes away
    const now = bodyScrolls(); if (now === wasBodyScroll) return;
    if (now) { const y = window.scrollY || document.documentElement.scrollTop || 0; window.scrollTo(0, 0); document.body.scrollTop = y; }
    else { const y = document.body.scrollTop; document.body.scrollTop = 0; window.scrollTo(0, y); }
    wasBodyScroll = now;
  }
  let rbhPx = 0;
  function syncRestBarSpace() {
    const bar = $('#rest-bar'); if (bar.classList.contains('hidden')) return;
    const h = Math.round(bar.getBoundingClientRect().height); if (h && h !== rbhPx) { rbhPx = h; document.documentElement.style.setProperty('--rbh', h + 'px'); }
    syncRestClip();
  }
  function keepLogButtonClear() {
    if (!isHomeV() || (woLayer && !woLayer.closed)) return;
    const bar = $('#rest-bar'), btn = $('#log-btn'); if (!bar || !btn || bar.classList.contains('hidden')) return;
    const top = bar.getBoundingClientRect().top, r = btn.getBoundingClientRect();
    if (r.bottom > top - 8) pageScrollBy(r.bottom - top + 16); // v1.0.3: also when fully hidden or pushed down
  }
  function onRestDone() {
    if (restFiredFor === restEnd) return; // never chime/vibrate twice for the same rest
    restFiredFor = restEnd;
    delete db.meta.rest; save(); mediaStop();
    $('#rest-bar').classList.add('done');
    const scheduled = keepAliveChimed(restEnd); // POLISH 2: the audio clock already played it (even if timers were throttled)
    if (Date.now() - restEnd < 15000) { if (scheduled) window.__llChimes = (window.__llChimes || 0) + 1; else chime(); buzz([180, 80, 180]); } // skip a stale alert if the tab was frozen for long
    keepAliveStop();
    const rfl = $('#rest-full'); if (rfl) { rfl.querySelector('#rf-label').textContent = 'Go!'; setTimeout(() => { if ($('#rest-full') && !restIv) closeSheet(); }, 1500); }
    $('#rest-label').textContent = 'Go!';
    setTimeout(() => { if (!restIv) { $('#rest-bar').classList.add('hidden'); $('#rest-chip').classList.add('hidden'); document.documentElement.classList.remove('resting', 'resting-min'); syncPageScroller(); syncRestClip(); $('#rest-label').textContent = 'Rest'; } }, 2000);
    if ($('#wo-rest')) renderWorkout();
    syncWakeLock();
  }
  function stopRest() { keepAliveStop(); restPaused = null; if ($('#rest-full')) closeSheet(); mediaStop(); clearInterval(restIv); restIv = null; if (db.meta.rest) persistRest(); $('#rest-bar').classList.add('hidden'); $('#rest-chip').classList.add('hidden'); document.documentElement.classList.remove('resting', 'resting-min'); syncPageScroller(); syncRestClip(); if ($('#wo-rest')) renderWorkout(); syncWakeLock(); }
  function addRest(s) {
    if (!restIv) { if (s > 0) startRest(Math.max(15, s)); return; }
    if (restPaused != null) restPaused = Math.max(1000, restPaused + s * 1000);
    else { restEnd += s * 1000; if (restEnd < Date.now() + 1000) restEnd = Date.now() + 1000; }
    restTotal = Math.max(restTotal + s, 5);
    if (restExId) { rememberRest(restExId, restTotal); restMemNote(); } // FEATURE 2: adjusting a rest remembers it for this exercise
    persistRest(); scheduleChime(); tickRest(); mediaPaint(true);
  }
  // FEATURE 2: say that the new length is now this exercise's rest (without hiding a Logged · Undo toast)
  function restMemNote() {
    const ex = restExId && exById(restExId); if (!ex) return;
    const txt = `${ex.name} rest: ${fmtRest(ex.rest || restTotal)} (remembered)`;
    $$('[data-rest-mem]').forEach(n => (n.textContent = txt));
    $$('.rest-presets').forEach(g => (g.innerHTML = restPresetsHTML()));
    clearTimeout(restMemNote.t);
    restMemNote.t = setTimeout(() => { if ($('#toast').classList.contains('hidden')) toast(txt, null, null, 1800); }, 700);
    if ($('#ex-rest-btn')) renderExRestBtn();
  }
  const restMemHTML = () => { const ex = restExId && exById(restExId); return `<div class="rest-mem" data-rest-mem>${ex ? esc(`${ex.name} rest: ${fmtRest(restSecsFor(ex.id))}${ex.rest ? ' (remembered)' : ' (default)'} · ±15s or a preset changes it for this exercise`) : ''}</div>`; };
  // FIX 4: pause / resume (the remaining time is frozen while paused, then becomes a new end timestamp)
  function pauseRest() {
    if (!restIv || restPaused != null) return;
    restPaused = Math.max(1000, restEnd - Date.now()); cancelChime();
    persistRest(); tickRest(); mediaPaint(true); buzz(8);
  }
  function resumeRestTimer() {
    if (!restIv || restPaused == null) return;
    restEnd = Date.now() + restPaused; restPaused = null;
    persistRest(); keepAliveStart(); tickRest(); mediaPaint(true); buzz(8);
  }
  const toggleRestPause = () => (restPaused != null ? resumeRestTimer() : pauseRest());
  function paintPauseButtons() {
    const p = restPaused != null;
    $$('[data-rest-pause]').forEach(b => { b.setAttribute('aria-pressed', String(p)); b.innerHTML = p ? `${icon('play')}Resume` : `${icon('pause')}Pause`; b.setAttribute('aria-label', p ? 'Resume rest timer' : 'Pause rest timer'); });
    $('#rest-bar').classList.toggle('paused', p);
    const lab = $('#rest-label'); if (lab && restIv) lab.textContent = p ? 'Paused' : 'Rest';
    const rfl = $('#rf-label'); if (rfl && restIv) rfl.textContent = p ? 'Paused' : 'Rest';
  }
  const restCustomSecs = v => { const s = String(v || '').trim(), m = s.match(/^(\d{1,2}):(\d{2})$/), n = m ? +m[1] * 60 + +m[2] : /^\d{1,3}$/.test(s) ? +s : 0; return n >= 15 && n <= 900 ? n : 0; };
  function openRestFull() { // FIX 4: tap the floating bar → full timer view
    if (!restIv) return;
    openSheet('Rest timer', `<div class="rest-full" id="rest-full" role="timer" aria-label="Rest timer"><div class="big-ring"><div id="rf-ring"></div><div class="rt"><small id="rf-label">Rest</small><b id="rf-time">0:00</b></div></div>
      ${restNext || restExName ? `<div class="rs-next">${esc(restNext || 'After ' + restExName)}</div>` : ''}
      <div class="rest-presets big" role="group" aria-label="Restart rest at">${restPresetsHTML()}</div>${restMemHTML()}
      <div class="rs-custom"><input id="rf-custom" type="text" inputmode="numeric" placeholder="Custom, e.g. 2:30" aria-label="Custom rest length (seconds or minutes:seconds)"><button type="button" class="secondary" data-rf="custom">Set</button></div>
      <div class="rs-btns four"><button type="button" class="secondary" data-rf="-15" aria-label="15 seconds less">−15s</button><button type="button" class="secondary" data-rf="15" aria-label="15 seconds more">+15s</button><button type="button" class="secondary" data-rf="30" aria-label="30 seconds more">+30s</button><button type="button" class="secondary" data-rest-pause data-rf="pause">Pause</button><button type="button" class="primary" data-rf="skip">Skip</button></div></div>`, el => {
      el.addEventListener('click', e => { const b = e.target.closest('[data-rf]'); if (!b) return; const a = b.dataset.rf;
        if (a === 'skip') stopRest(); else if (a === 'pause') toggleRestPause(); else if (a === 'custom') { const v = restCustomSecs(el.querySelector('#rf-custom').value); if (v) useRestPreset(v); else toast('Type the rest in seconds, or like 2:30'); } else addRest(+a); });
    });
    tickRest();
  }

  // ---------------- PILLAR 5: lock-screen rest timer (Media Session API, opt-in in Settings) ----------------
  // Browsers only show media controls while audio plays, so during a rest we loop a tiny generated silent WAV
  // (started inside the tap that began the rest). Stops the moment the rest ends or is skipped. Degrades to nothing.
  let mediaOn = false, mediaTitle = '', mediaEl = null, mediaUrl = null, restExName = '';
  const mediaSupported = () => 'mediaSession' in navigator && typeof window.MediaMetadata === 'function';
  function silentWavUrl() {
    if (mediaUrl) return mediaUrl;
    const sr = 8000, n = sr * 6, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true);
    new Uint8Array(buf, 44).fill(128); // 8-bit PCM silence
    return (mediaUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })));
  }
  function mediaHandlers(on) {
    const ms = navigator.mediaSession, set = (a, fn) => { try { ms.setActionHandler(a, on ? fn : null); } catch (e) { /* action not supported */ } };
    set('seekforward', () => addRest(30));
    set('seekbackward', () => addRest(-15));
    set('nexttrack', () => stopRest());
    set('stop', () => stopRest());
    set('pause', () => pauseRest()); // FIX 4: lock-screen pause / play pause and resume the rest
    set('play', () => { if (mediaEl) mediaEl.play().catch(() => {}); resumeRestTimer(); });
  }
  function mediaStart() {
    if (!S().lockscreen || !mediaSupported() || !restIv || !hasActivated()) return;
    try {
      if (!mediaEl) { mediaEl = new Audio(); mediaEl.loop = true; mediaEl.setAttribute('playsinline', ''); }
      if (mediaEl.src !== silentWavUrl()) mediaEl.src = silentWavUrl();
      const p = mediaEl.play(); if (p && p.catch) p.catch(() => { mediaOn = false; });
      mediaHandlers(true); mediaOn = true; mediaPaint(true);
    } catch (e) { mediaOn = false; }
  }
  function mediaPaint(force) {
    if (!mediaOn) return;
    const t = (restPaused != null ? 'Paused ' : 'Rest ') + fmtMMSS(C.restRemaining(restEndNow(), Date.now()));
    if (t === mediaTitle && !force) return; mediaTitle = t;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: t, artist: restExName || 'FitSet', album: restNext || 'FitSet rest timer',
        artwork: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
      navigator.mediaSession.playbackState = restPaused != null ? 'paused' : 'playing';
      if (force && typeof navigator.mediaSession.setPositionState === 'function') {
        const pos = Math.max(0, Math.min(restTotal, restTotal - (restEndNow() - Date.now()) / 1000));
        navigator.mediaSession.setPositionState({ duration: restTotal, position: pos, playbackRate: restPaused != null ? 0 : 1 });
      }
    } catch (e) { /* older browsers */ }
  }
  // POLISH 2: if the OS paused our silent clip (interruption, app switch), start it again while the rest runs
  let mediaKickAt = 0;
  function mediaKeepPlaying() {
    if (!mediaEl || !mediaEl.paused || Date.now() - mediaKickAt < 2000) return;
    mediaKickAt = Date.now();
    try { const p = mediaEl.play(); if (p && p.catch) p.catch(() => { /* needs a tap; the audio-clock chime still fires */ }); } catch (e) { /* ignore */ }
  }
  function mediaStop() {
    if (!mediaOn && !mediaEl) return;
    mediaOn = false; mediaTitle = '';
    try { if (mediaEl) { mediaEl.pause(); mediaEl.currentTime = 0; } } catch (e) { /* ignore */ }
    if (mediaSupported()) { try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch (e) { /* ignore */ } mediaHandlers(false); }
  }

  // UPGRADE 2: Web Audio chime: two soft synthesized notes, no audio files. Mobile browsers only allow sound after a
  // tap, so the AudioContext is created/resumed inside the first real user gesture and reused afterwards.
  let audioCtx = null;
  // POLISH 2: rest keep-alive. While a rest counts down we play an inaudible looped buffer through Web Audio (keeps the
  // audio clock running when the screen locks) and schedule the 0:00 chime ON THE AUDIO CLOCK, so it sounds on time even
  // if the page's timers are throttled. "ambient" audio session (where supported, iOS 17+) mixes with your music instead
  // of stopping it. Stopped the moment the rest ends, is skipped or cancelled. The countdown itself is still Date.now().
  let keep = null;
  function setAudioSession(type) { try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch (e) { /* unsupported */ } }
  function keepAliveStart() {
    if (S().sound === false && !S().lockscreen) return;
    const ac = audio(hasActivated()); if (!ac) return;
    setAudioSession(S().lockscreen ? 'auto' : 'ambient');
    if (ac.state === 'suspended') ac.resume().catch(() => { /* resumes on the next tap */ });
    try {
      if (!keep) {
        const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 1e-5; // −100 dB: inaudible, but not "digital silence"
        const src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(ac.destination); src.start();
        keep = { src, chime: null };
      }
      scheduleChime();
    } catch (e) { keep = null; }
    window.__llKeep = () => ({ on: !!keep, chimeAt: keep && keep.chime ? keep.chime.at : null, state: audioCtx ? audioCtx.state : null }); // test hook
  }
  function scheduleChime() {
    if (!keep || !audioCtx) return;
    cancelChime();
    if (S().sound === false || restPaused != null || !restIv) return;
    const left = (restEnd - Date.now()) / 1000; if (left <= 0.05) return;
    keep.chime = { at: restEnd, nodes: chimeNodes(audioCtx, audioCtx.currentTime + left) };
  }
  function cancelChime() { if (keep && keep.chime) { keep.chime.nodes.forEach(n => { try { n.stop(); } catch (e) { /* already stopped */ } }); keep.chime = null; } }
  const keepAliveChimed = end => !!(keep && keep.chime && keep.chime.at === end && audioCtx && audioCtx.state === 'running');
  function keepAliveStop() {
    if (!keep) return;
    const k = keep; keep = null;
    if (k.chime && restIv) k.chime.nodes.forEach(n => { try { n.stop(); } catch (e) { /* ignore */ } }); // cancelled/skipped: no chime
    try { k.src.stop(); k.src.disconnect(); } catch (e) { /* ignore */ }
  }
  document.addEventListener('visibilitychange', () => { // back on screen during a rest: re-arm audio + lock-screen session
    if (document.visibilityState === 'visible' && restIv) { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {}); scheduleChime(); if (S().lockscreen && !mediaOn) mediaStart(); }
  });
  const hasActivated = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
  function audio(create) {
    if (audioCtx || !create) return audioCtx;
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return null;
    try { audioCtx = new Ctx(); } catch (e) { audioCtx = null; }
    return audioCtx;
  }
  function unlockAudio() {
    if (S().sound === false) return;
    if (navigator.userActivation && !navigator.userActivation.isActive) return; // only inside a real gesture
    const ac = audio(true);
    if (ac && ac.state === 'suspended') ac.resume().catch(() => { /* will retry on the next tap */ });
  }
  ['pointerdown', 'keydown', 'touchend'].forEach(t => document.addEventListener(t, unlockAudio, { capture: true, passive: true }));
  function chime() {
    if (S().sound === false) return;
    window.__llChimes = (window.__llChimes || 0) + 1; // test hook
    try {
      const ac = audio(hasActivated()); if (!ac) return;
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      chimeNodes(ac, ac.currentTime + 0.03);
    } catch (e) { /* sound is a nice-to-have */ }
  }
  function chimeNodes(ac, t0) { // two soft notes A5 → E6 starting at audio time t0; returns the oscillators (to cancel)
    const note = (t, f, dur) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
      return o;
    };
    return [note(t0, 880, 0.4), note(t0 + 0.18, 1318.5, 0.6)];
  }
  $('#rest-skip').onclick = () => stopRest();
  // v1.0 UI: rest presets 60 / 90 / 120 s: restart the current rest at that length and remember it as the default
  // FEATURE 2: during a rest (or for the current workout exercise) a preset is remembered for THAT exercise;
  // with no exercise it sets the default in Settings.
  const RPRESETS = [60, 90, 120];
  function restPresetsHTML(exHint) {
    const hintId = exHint ? ((exById(exHint) || (woSlots().find(x => x.id === exHint) && dbExFor(woSlots().find(x => x.id === exHint))) || {}).id || null) : null;
    const id = (restIv && restExId) || hintId, cur = id ? restSecsFor(id) : (S().rest_secs || 90);
    return RPRESETS.map(n => `<button type="button" class="rp${n === cur ? ' on' : ''}" data-rp="${n}"${exHint ? ` data-rp-ex="${esc(exHint)}"` : ''} aria-pressed="${n === cur}">${n}s</button>`).join('');
  }
  function useRestPreset(n, exHint) {
    let target = (restIv && restExId) || (exHint && exById(exHint) ? exHint : null);
    if (!target && exHint) { const sl = woSlots().find(x => x.id === exHint); if (sl) target = ensureExercise(sl).id; } // first time on this exercise
    if (target) rememberRest(target, n); else { S().rest_secs = n; S().rest_custom = true; }
    save(); buzz(8);
    startRest(n, restNext, target ? exById(target).name : restExName, target);
    if (target) restMemNote();
    $$('.rest-presets').forEach(g => (g.innerHTML = restPresetsHTML()));
    if ($('#workout') && !$('#workout').classList.contains('hidden')) renderWorkout();
    if (NAV.view === 'settings') renderSettings();
  }
  document.addEventListener('click', e => { const b = e.target.closest('[data-rp]'); if (b) useRestPreset(+b.dataset.rp, b.dataset.rpEx || null); });
  // FEATURE 2: Quick Log "Rest" pill: pick this exercise's rest (or go back to the default)
  function renderExRestBtn() {
    const b = $('#ex-rest-btn'); if (!b) return;
    const ex = curEx && exById(curEx); b.classList.toggle('hidden', !ex); if (!ex) return;
    b.innerHTML = `${icon('clock')}Rest ${fmtRest(restSecsFor(ex.id))}${ex.rest ? '<i class="own-dot" aria-hidden="true"></i>' : ''}`;
    b.setAttribute('aria-label', `Rest for ${ex.name}: ${fmtRest(restSecsFor(ex.id))}${ex.rest ? ', remembered for this exercise' : ', the default'}. Change`);
  }
  function openExRest(exId) {
    const ex = exById(exId); if (!ex) return;
    const opts = [45, 60, 90, 120, 150, 180, 240, 300];
    const body = () => { const cur = restSecsFor(ex.id); return `<p class="fine" style="margin-top:0">The rest timer starts by itself after each ${esc(ex.name)} set. Changing the timer during a rest (±15s or a preset) also updates this.</p>
      <div class="rest-grid">${opts.map(n => `<button type="button" class="rg${n === cur ? ' on' : ''}" data-er="${n}" aria-pressed="${n === cur}">${fmtRest(n)}</button>`).join('')}</div>
      <div class="pc-in"><button type="button" class="step" data-erd="-15" aria-label="15 seconds less">−</button><b class="val" id="er-val">${fmtRest(cur)}</b><button type="button" class="step" data-erd="15" aria-label="15 seconds more">+</button></div>
      <div class="btn-row"><button type="button" class="secondary" id="er-default"${ex.rest ? '' : ' disabled'}>Use default (${fmtRest(S().rest_secs || 90)})</button><button type="button" class="primary" id="ok">Done</button></div>`; };
    openSheet(`Rest · ${ex.name}`, `<div id="er-body">${body()}</div>`, el => {
      const redraw = () => { el.querySelector('#er-body').innerHTML = body(); renderExRestBtn(); };
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-er],[data-erd],#er-default,#ok'); if (!b) return;
        if (b.id === 'ok') { closeSheet(); return; }
        if (b.id === 'er-default') { delete ex.rest; save(); buzz(6); redraw(); toast(`${ex.name} uses the default rest again`, null, null, 1600); return; }
        rememberRest(ex.id, b.dataset.er ? +b.dataset.er : restSecsFor(ex.id) + +b.dataset.erd); buzz(6); redraw();
      });
    });
  }
  // v1.0.3: fixing a typo on a completed row updates the header volume right away
  function refreshWoLive() { const v = $('#wo-vol'); if (v) v.innerHTML = icon('dumbbell') + liveVolume(); }
  function liveVolume() { // working-set volume of today's session, in the current unit
    const t = woSession(activeWorkout()); // v3.7.1 bug 1: 0 for a fresh workout until a set is logged
    const v = t ? workingSets(sessionSets(t.id)).reduce((a, x) => a + w(x) * x.reps, 0) : 0;
    return `${v >= 10000 ? fmtN(Math.round(v / 100) / 10) + 'k' : fmtN(v)} ${U()}`;
  }
  $('#rest-add').onclick = () => addRest(30); // v2.1.0 dock: −15s · +30s · Pause · Skip
  $('#rest-minus').onclick = () => addRest(-15); // FIX 4
  $('#rest-pause').onclick = () => toggleRestPause();
  $('#rest-open').onclick = () => openRestFull();
  // v3.6.0 item 1: minimize / show again (remembered until you tap the chip; the countdown and chime keep running)
  $('#rest-min').onclick = () => { S().rest_bar_min = true; save(); tickRest(); buzz(6); const c = $('#rest-chip'); if (c && !c.classList.contains('hidden')) c.focus({ preventScroll: true }); };
  $('#rest-chip').onclick = () => { S().rest_bar_min = false; save(); tickRest(); requestAnimationFrame(syncRestBarSpace); buzz(6); };

  // UPGRADE 2: Screen Wake Lock: keeps the screen on during an active workout (and while a rest timer runs).
  // The browser drops the lock when the app is hidden, so it is re-requested on visibilitychange. Released when done.
  let wakeSentinel = null, wakeBusy = false, wakeAgain = false;
  const wakeSupported = () => !!(navigator.wakeLock && typeof navigator.wakeLock.request === 'function');
  const wakeWanted = () => { const wo = activeWorkout(); return !!((wo && !wo.showSummary) || restIv); };
  async function wakeStep() {
    const want = wakeWanted() && document.visibilityState === 'visible';
    if (want && !wakeSentinel) {
      const sen = await navigator.wakeLock.request('screen');
      wakeSentinel = sen;
      sen.addEventListener('release', () => { if (wakeSentinel === sen) wakeSentinel = null; });
      if (!wakeWanted()) wakeAgain = true; // workout ended while we were waiting
    } else if (!wakeWanted() && wakeSentinel) {
      const sen = wakeSentinel; wakeSentinel = null; await sen.release();
    }
  }
  async function syncWakeLock() {
    if (!wakeSupported()) return;
    if (wakeBusy) { wakeAgain = true; return; }
    wakeBusy = true;
    try { do { wakeAgain = false; try { await wakeStep(); } catch (e) { wakeSentinel = null; /* low battery / not allowed: the app works without it */ } } while (wakeAgain); }
    finally { wakeBusy = false; }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (restIv) tickRest(); // repaint from the timestamp right away (no catch-up drift)
    renderClock();
    syncWakeLock();
  });

  // ---------------- session clock / finish ----------------
  // UPGRADE 2: the workout clock is always (Date.now() - started_at); the 1 s interval only repaints it.
  let clockIv = null;
  function renderClock() {
    const s = todaySession(), el = $('#session-clock'), fb = $('#finish-btn');
    const n = s ? sessionSets(s.id).length : 0;
    if (!s || !n) { el.classList.add('hidden'); fb.classList.add('hidden'); }
    else {
      const end = s.ended_at ? new Date(s.ended_at).getTime() : Date.now();
      el.textContent = fmtDuration(C.elapsedMs(s.started_at, end));
      el.classList.remove('hidden'); fb.classList.toggle('hidden', !!s.ended_at);
    }
    const wc = $('#wo-clock'); const wo = activeWorkout();
    if (wc && wo) wc.textContent = fmtDuration(C.elapsedMs(wo.started_at));
  }
  function startClockTick() { clearInterval(clockIv); clockIv = setInterval(renderClock, 1000); }
  // v3.6.2 item 3: a workout's duration runs from when the workout was started (saved on the session as wo_started_at
  // when it finishes) to when it ended. Older sessions without it keep their session start.
  function sessionStartFor(s) {
    if (s.wo_started_at) return s.wo_started_at;
    const wo = db.meta.workout;
    if (wo && wo.started_at && wo.day === (s.day || C.dayKey(s.started_at)) && !s.ended_at) return wo.started_at;
    return s.started_at;
  }
  function summaryData() {
    const s = woSession(activeWorkout()); if (!s) return null; // v3.7.1: a fresh workout's summary is its own session
    const sets = workingSets(sessionSets(s.id));
    const startT = sessionStartFor(s); // v3.6.2 item 3: same start as History
    const end = s.ended_at || nowISO();
    const base = C.baselineSets(sets, db.sets), baseEx = new Set(base.map(x => x.exercise_id)); // FIX 6
    const prs = sets.filter(x => isPRany(x) && !baseEx.has(x.exercise_id));
    const all = sessionSets(s.id), warm = all.filter(x => C.normKind(x.kind) === 'warmup').length; // FEATURE 7
    const durMs = (s.ended_at && typeof s.duration_ms === 'number' && s.duration_ms >= 0) ? s.duration_ms : Math.max(0, new Date(end) - new Date(startT));
    return { s, sets, warm, muscles: C.musclesWorked(sets, exGroupInfo), dur: fmtDuration(durMs), vol: sets.reduce((a, x) => a + w(x) * x.reps, 0), prs, base, records: prs.concat(base), names: [...new Set(sets.map(x => exById(x.exercise_id)?.name).filter(Boolean))] };
  }
  // FEATURE 7: which muscle group an exercise trains (library exercises; your own ones count as "Other")
  function exGroupInfo(exId) {
    const lid = libIdFor(exId), it = lid && C.EXERCISES[lid]; if (!it) return { group: 'other', label: 'Other' };
    const gid = C.muscleGroupOf((it.muscles || [])[0] || it.muscle) || C.muscleGroupOf(it.muscle);
    const g = C.MUSCLE_GROUPS.find(x => x.id === gid); return g ? { group: g.id, label: g.label } : { group: 'other', label: 'Other' };
  }
  function recapData(d) {
    const groups = [];
    for (const x of d.sets) { let g = groups.find(g => g.ex === x.exercise_id); if (!g) groups.push(g = { ex: x.exercise_id, sets: [] }); g.sets.push(x); }
    return { title: (activeWorkout() ? woDay() : homeDay()).title, date: fmtDate(nowDate(), { weekday: 'short', month: 'short', day: 'numeric' }), dur: d.dur, work: d.sets.length, warm: d.warm,
      volTxt: (d.vol >= 10000 ? fmtN(Math.round(d.vol / 100) / 10) + 'k' : fmtN(d.vol)) + ' ' + U(), muscles: d.muscles,
      prs: d.prs.map(p => `${exById(p.exercise_id)?.name || ''} ${setLabel(p)}`), exercises: groups.map(g => ({ name: exById(g.ex)?.name || '', sets: g.sets.map(setLabel).join(', ') })) };
  }
  async function shareRecap() {
    const d = summaryData(); if (!d) return;
    const text = C.recapText(recapData(d)); window.__llRecapText = text; // test hook
    const showText = () => { const ta = $('#recap-text'); if (ta) { ta.value = text; ta.classList.remove('hidden'); ta.focus(); ta.select(); } };
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ title: 'Workout summary', text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); toast('Summary copied. Paste it anywhere.', null, null, 2200); window.__llRecapCopied = true; return; } catch (e) { /* fall through */ }
    showText(); try { if (document.execCommand('copy')) { toast('Summary copied. Paste it anywhere.', null, null, 2200); window.__llRecapCopied = true; return; } } catch (e) { /* ignore */ }
    toast('Press and hold the text to copy it', null, null, 2400);
  }
  document.addEventListener('click', e => {
    if (e.target.closest('#recap-share')) { shareRecap(); return; }
    if (e.target.closest('#finish-big')) finishFromHome();
  });
  function summaryHTML(d) {
    return `<div class="summary-wrap" id="summary"><div class="trophy">${icon('trophy')}</div><h2>Workout complete!</h2><p class="fine" style="margin:0">${esc((activeWorkout() ? woDay() : todayPlan()).title)} · ${esc(fmtDate(nowDate()))}</p><p class="sum-head" id="sum-head">${esc(recapHeadline(d))}</p>
      ${sumStatsHTML(d)}
      ${d.records.length ? `<div class="sec-head" style="margin-top:6px"><h3>New personal records</h3><small>${d.prs.length ? `${d.prs.length} PR${d.prs.length > 1 ? 's' : ''}` : ''}${d.prs.length && d.base.length ? ' · ' : ''}${d.base.length ? `${d.base.length} baseline${d.base.length > 1 ? 's' : ''}` : ''}</small></div><div class="pr-list">${d.prs.map(p => `<button type="button" class="pr-item" data-pr-open="${esc(p.id)}" aria-label="New PR: ${esc(exById(p.exercise_id)?.name || '')} ${esc(setLabel(p))}. Open its chart">${icon('trophy')}<span>${esc(exById(p.exercise_id)?.name || '')} · ${esc(setLabel(p))}<small>Tap to see the chart</small></span></button>`).join('')}${d.base.map(p => `<div class="pr-item base" data-baseline="${esc(p.exercise_id)}">${icon('flag')}<span>${esc(exById(p.exercise_id)?.name || '')} · ${esc(setLabel(p))}<small>First time: baseline record set</small></span></div>`).join('')}</div>` : `<p class="fine">No PRs today — consistency is what builds them. 💪</p>`}
      ${d.muscles && d.muscles.length ? `<div class="sum-mus" id="sum-muscles"><small>Muscles worked · working sets</small><div class="mchips">${d.muscles.map(m => `<span class="mchip" data-mg="${esc(m.id)}">${esc(m.label)} <b>${m.sets}</b></span>`).join('')}</div></div>` : ''}
      ${sumBackupHTML()}
      <p class="fine sum-volnote">Volume counts working sets only.</p>
      ${recapCompareHTML(d)}
      <button type="button" class="secondary wide recap-share" id="recap-share">${icon('copy')}Copy / Share Summary</button>
      <textarea id="recap-text" class="recap-text hidden" readonly aria-label="Workout summary text"></textarea>
      ${flexCardHTML(d)}
      ${summaryBreakdown(d)}</div>`;
  }
  // ---------------- v1.0 UI: shareable "Flex Card" (real numbers only) ----------------
  function flexData(d) {
    const st = C.weeklyStreak(finishedDates(), S().weekly_target, nowDate()); st.thisWeek = C.getWorkoutsThisWeek(completedSessions(), S().week_start, nowDate()); // v3.7.1
    return { title: (activeWorkout() ? woDay() : todayPlan()).title, date: fmtDate(nowDate(), { weekday: 'short', month: 'short', day: 'numeric' }),
      vol: d.vol, volTxt: (d.vol >= 10000 ? fmtN(Math.round(d.vol / 100) / 10) + 'k' : fmtN(d.vol)) + ' ' + U(), sets: d.sets.length, prs: d.prs, base: d.base, dur: d.dur, // v3.6.0 item 4: PRs exclude baselines (a first-ever lift is a baseline)
      streak: st.streak, thisWeek: st.thisWeek, target: st.target };
  }
  function flexCardHTML(d) {
    const f = flexData(d);
    return `<div class="flex-card" id="flex-card" role="group" aria-label="Workout summary card">
      <div class="fc-top"><span class="brand-ic logo"><img src="icons/icon-96.png" alt="" width="32" height="32"></span><b>FitSet</b><small>${esc(f.date)}</small></div>
      <div class="fc-title">${esc(f.title)}</div>
      <div class="fc-grid">
        <div><small>Volume</small><b>${esc(f.volTxt)}</b></div><div><small>Sets</small><b>${f.sets}</b></div>
        <div><small>PRs</small><b class="${f.prs.length ? 'gold' : ''}">${f.prs.length}</b></div><div><small>Time</small><b>${esc(f.dur)}</b></div>
      </div>
      <div class="fc-streak">${icon('flame')}${f.streak ? `${f.streak}-week streak` : `${f.thisWeek}/${pluralize(f.target, 'workout')} this week`}</div>
      <button type="button" class="primary fc-share" id="flex-share">${icon('download')}Share Workout Card</button></div>`;
  }
  function flexText(f) {
    return `💪 ${f.title} · ${f.date}\n${f.volTxt} lifted · ${pluralize(f.sets, 'set')} · ${f.dur}` + (f.prs.length ? `\n🏆 ${f.prs.length} new PR${f.prs.length > 1 ? 's' : ''}: ` + f.prs.slice(0, 3).map(p => `${exById(p.exercise_id)?.name || ''} ${setLabel(p)}`).join(', ') : '')
      + (f.streak ? `\n🔥 ${f.streak}-week streak` : '') + '\nLogged with FitSet';
  }
  let logoImg = null;
  const loadLogo = () => new Promise(res => { if (logoImg && logoImg.complete) return res(); logoImg = new Image(); logoImg.onload = logoImg.onerror = () => res(); logoImg.src = 'icons/icon-192.png'; setTimeout(res, 1500); });
  async function flexPNG(f) { await loadLogo(); return flexPNGDraw(f); }
  function flexPNGDraw(f) { // draws the card on a canvas (no libraries); resolves to a PNG Blob or null
    return new Promise(res => {
      try {
        const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const g = cv.getContext('2d'); if (!g || !cv.toBlob) return res(null);
        const font = (wt, px) => `${wt} ${px}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
        g.fillStyle = '#09090b'; g.fillRect(0, 0, W, H);
        let rg = g.createRadialGradient(W, 0, 0, W, 0, 900); rg.addColorStop(0, 'rgba(16,185,129,.45)'); rg.addColorStop(1, 'rgba(16,185,129,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
        rg = g.createRadialGradient(0, H, 0, 0, H, 700); rg.addColorStop(0, 'rgba(245,158,11,.18)'); rg.addColorStop(1, 'rgba(245,158,11,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H);
        const rr = (x, y, w2, h2, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w2, y, x + w2, y + h2, r); g.arcTo(x + w2, y + h2, x, y + h2, r); g.arcTo(x, y + h2, x, y, r); g.arcTo(x, y, x + w2, y, r); g.closePath(); };
        const chrome = g.createLinearGradient(40, 40, W - 40, H - 40);
        chrome.addColorStop(0, 'rgba(228,228,231,.75)');
        chrome.addColorStop(0.5, 'rgba(52,211,153,.65)');
        chrome.addColorStop(1, 'rgba(161,161,170,.45)');
        g.strokeStyle = chrome; g.lineWidth = 4; rr(40, 40, W - 80, H - 80, 56); g.stroke();
        // brand: the FitSet logo; falls back to the drawn bolt if the icon isn't loaded
        if (logoImg && logoImg.complete && logoImg.naturalWidth) g.drawImage(logoImg, 90, 100, 80, 80);
        else {
          const lg = g.createLinearGradient(90, 100, 170, 180); lg.addColorStop(0, '#34d399'); lg.addColorStop(1, '#059669'); g.fillStyle = lg; rr(90, 100, 80, 80, 22); g.fill();
          g.fillStyle = '#03140d'; g.beginPath(); [[136, 112], [104, 152], [128, 152], [124, 168], [156, 128], [132, 128]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
        }
        g.fillStyle = '#f4f4f5'; g.font = font(800, 44); g.fillText('FitSet', 190, 156);
        g.fillStyle = '#a1a1aa'; g.font = font(600, 34); g.textAlign = 'right'; g.fillText(f.date, W - 90, 154); g.textAlign = 'left';
        g.fillStyle = '#34d399'; g.font = font(800, 30); g.fillText('WORKOUT COMPLETE', 90, 300);
        g.fillStyle = '#f4f4f5'; g.font = font(850, 84); let t = f.title; while (g.measureText(t).width > W - 180 && t.length > 4) t = t.slice(0, -2) + '…'; g.fillText(t, 90, 392);
        const cells = [['VOLUME', f.volTxt], ['SETS', String(f.sets)], ['PRs', String(f.prs.length)], ['TIME', f.dur]];
        cells.forEach(([k, v], i) => {
          const x = 90 + (i % 2) * 460, y = 470 + Math.floor(i / 2) * 250;
          g.fillStyle = '#121216'; rr(x, y, 440, 220, 36); g.fill(); g.strokeStyle = '#24242c'; g.lineWidth = 2; g.stroke();
          g.fillStyle = '#a1a1aa'; g.font = font(800, 28); g.fillText(k, x + 36, y + 64);
          g.fillStyle = k === 'PRs' && f.prs.length ? '#fbbf24' : '#f4f4f5'; g.font = font(850, 78); g.fillText(v, x + 36, y + 166);
        });
        let y = 1030;
        f.prs.slice(0, 2).forEach(p => { g.fillStyle = '#fbbf24'; g.font = font(750, 34); let s2 = '🏆 ' + (exById(p.exercise_id)?.name || '') + ' · ' + setLabel(p); while (g.measureText(s2).width > W - 180) s2 = s2.slice(0, -2); g.fillText(s2, 90, y); y += 56; });
        g.fillStyle = '#f59e0b'; g.font = font(800, 38); g.fillText(f.streak ? `🔥 ${f.streak}-week streak` : `${f.thisWeek}/${pluralize(f.target, 'workout')} this week`, 90, Math.max(y + 20, 1150));
        g.fillStyle = '#71717a'; g.font = font(600, 28); g.fillText('Logged offline with FitSet', 90, H - 90);
        cv.toBlob(b => res(b), 'image/png');
      } catch (e) { res(null); }
    });
  }
  async function shareFlex() {
    const d = summaryData(); if (!d) return;
    const f = flexData(d), text = flexText(f);
    const png = await flexPNG(f);
    const file = png && typeof File === 'function' ? new File([png], `fitset-${C.dayKey(nowDate())}.png`, { type: 'image/png' }) : null;
    let how = null;
    try {
      if (file && canShareFile(file)) { await navigator.share({ files: [file], text, title: 'My workout' }); how = 'share-png'; }
      else if (typeof navigator.share === 'function') { await navigator.share({ text, title: 'My workout' }); how = 'share-text'; }
    } catch (e) { if (e && e.name === 'AbortError') { window.__llLastFlex = 'cancelled'; return; } how = null; }
    if (!how) {
      try { await navigator.clipboard.writeText(text); how = 'clipboard'; toast('Workout summary copied. Paste it anywhere.'); }
      catch (e) { if (png) { saveDownload(file.name, png, 'image/png'); how = 'download'; toast('Saved the card as an image'); } else toast('Sharing isn’t available here'); }
    }
    window.__llLastFlex = how; window.__llFlexText = text; // test hooks
  }
  document.addEventListener('click', e => { if (e.target.closest('#flex-share')) shareFlex(); });
  function summaryBreakdown(d) {
    const groups = [];
    for (const x of d.sets) { let g = groups.find(g => g.ex === x.exercise_id); if (!g) groups.push(g = { ex: x.exercise_id, sets: [] }); g.sets.push(x); }
    return `<div class="sec-head" style="margin-top:8px"><h3>Exercises</h3><small>${groups.length}</small></div>` + groups.map(g => `<div class="group" style="text-align:left"><div class="group-h"><span>${esc(exById(g.ex)?.name || '')}</span><small>${setsLabel(g.sets)}</small></div><div class="sets">${setChips(g.sets, 'set', 'span')}</div></div>`).join('');
  }
  function finishFromHome() { if (activeWorkout()) { startWorkout(); finishWorkoutMode(); } else finishWorkout(); } // FEATURE 7
  function finishWorkout() { // quick-log finish (no workout mode)
    const d = summaryData();
    if (!d || !d.sets.length) { toast('No completed working sets to finish yet.'); return; }
    d.s.ended_at = nowISO();
    d.s.duration_ms = Math.max(0, new Date(d.s.ended_at) - new Date(sessionStartFor(d.s)));
    d.s.duration = fmtDuration(d.s.duration_ms);
    save(); renderLog(); stopRest(); afterWorkoutBackup(); // v3.7.0
    const d2 = summaryData();
    openSheet('Workout done', summaryHTML(d2) + `<div class="btn-row"><button type="button" class="primary" id="ok">Done</button></div>`, el => { el.querySelector('#ok').onclick = closeSheet; });
    confetti();
  }

  // UPGRADE 4: plate calculator: plates per side for a standard bar (45 lb / 20 kg, from your unit setting).
  // Shows a barbell picture, the per-side list, and the closest loadable weight when it can't be made exactly.
  const PLATE_COLORS = { lb: { 45: '#3b82f6', 35: '#facc15', 25: '#22c55e', 10: '#e5e7eb', 5: '#60a5fa', 2.5: '#4ade80' },
    kg: { 25: '#ef4444', 20: '#3b82f6', 15: '#facc15', 10: '#22c55e', 5: '#e5e7eb', 2.5: '#f87171', 1.25: '#cbd5e1' } };
  // FEATURE 4: your bar weight and the plates your gym has (Settings → kept in settings.bar_* / plates_*)
  const barW = (unit = U()) => (unit === 'kg' ? C.normBar(S().bar_kg, 'kg') : C.normBar(S().bar_lb, 'lb'));
  const plateSet = (unit = U()) => C.normPlates(unit === 'kg' ? S().plates_kg : S().plates_lb, unit);
  function plateOut(wt, unit) {
    const r = C.platePlan(wt, unit, barW(unit), plateSet(unit)), max = Math.max(...plateSet(unit));
    if (r.error) return `<p class="pc-msg">${esc(r.error === 'Below bar weight' ? `That’s less than the ${r.bar} ${unit} bar.` : 'Enter a weight.')}</p>`;
    const plate = p => `<i class="pl" style="--h:${Math.round(38 + 62 * p / max)}%;--c:${PLATE_COLORS[unit][p] || '#9ca3af'};--wd:${p >= max * 0.5 ? 14 : p >= max * 0.2 ? 10 : 7}px" title="${p} ${unit}"></i>`;
    const left = r.perSide.slice().reverse().map(plate).join(''), right = r.perSide.map(plate).join('');
    const list = r.sides.length ? r.sides.map(p => `<div class="plate"><b>${p.count}×</b> ${p.weight}<small>${unit} plate${p.count > 1 ? 's' : ''}</small></div>`).join('') : `<p class="pc-msg">Just the empty bar.</p>`;
    return `<div class="pc-bar" role="img" aria-label="${esc(r.perSide.length ? 'Each side: ' + r.perSide.join(' + ') + ' ' + unit : 'Empty bar')}"><span class="sleeve">${left}</span><span class="shaft"><small>${r.bar} ${unit} bar</small></span><span class="sleeve r">${right}</span></div>
      <div class="pc-sum">Each side: <b id="pc-side">${r.perSide.length ? esc(r.perSide.join(' + ')) + ' ' + unit : 'nothing'}</b></div>
      <div class="plates">${list}</div>
      ${r.exact ? `<p class="pc-ok">${icon('check')}Exactly ${fmt2(wt)} ${unit} = ${r.bar} bar + 2 × ${fmt2(r.perSideTotal)}</p>`
        : `<p class="pc-warn" id="pc-rem">Can’t make ${fmt2(wt)} ${unit} exactly: ${fmt2(r.leftover)} ${unit} per side left over. Closest: <b>${fmt2(r.closest)} ${unit}</b>. <button type="button" class="linkish" id="pc-closest">Use ${fmt2(r.closest)}</button></p>`}`;
  }
  function wuGenLabel(wt, unit) { const n = C.warmupQueue(wt, unit, barW(unit), plateSet(unit)).length; return n ? `Queue ${n} warm-up set${n === 1 ? '' : 's'}` : 'No warm-up needed'; }
  function wuListHTML(wt, unit) {
    if (!(wt > barW(unit))) return `<p class="fine" id="wu-none">Set a work weight above the ${fmt2(barW(unit))} ${unit} bar to get warm-up sets.</p>`;
    const ramp = C.warmupQueue(wt, unit, barW(unit), plateSet(unit));
    if (!ramp.length) return `<p class="fine" id="wu-none">${fmt2(wt)} ${unit} is close to the empty bar, so your first set is the warm-up.</p>`;
    return `<ol class="wu-list" id="wu-list">${ramp.map(s => `<li><span class="wu-pct">${esc(s.label || s.pct + '%')}</span><b>${fmt2(s.weight)} ${unit} × ${s.reps}</b><small>${esc((C.platePlan(s.weight, unit, barW(unit), plateSet(unit)).perSide.join(' + ') || 'empty bar') + (C.platePlan(s.weight, unit, barW(unit), plateSet(unit)).perSide.length ? ' each side' : ''))}</small></li>`).join('')}</ol>`;
  }
  function plateOptsHTML(unit) {
    const bar = barW(unit), choices = C.BAR_CHOICES[unit], custom = !choices.includes(bar), ps = plateSet(unit);
    return `<div class="pc-opt"><span class="pc-lab">Bar</span><div class="pc-chips" id="pc-bars" role="group" aria-label="Bar weight">${choices.map(b => `<button type="button" data-bar="${b}" aria-pressed="${b === bar}" class="${b === bar ? 'on' : ''}">${b} ${unit}</button>`).join('')}<button type="button" data-bar="custom" aria-pressed="${custom}" class="${custom ? 'on' : ''}">${custom ? fmt2(bar) + ' ' + unit : 'Other'}</button></div></div>
      <div class="pc-opt pc-custom hidden" id="pc-bar-custom"><label>Bar weight <input id="pc-bar-in" type="number" inputmode="decimal" step="any" min="0" max="100" value="${fmtNum(bar)}" aria-label="Custom bar weight in ${unit}"> ${unit}</label><button type="button" class="pill-btn" id="pc-bar-set">Set</button></div>
      <div class="pc-opt"><span class="pc-lab">Plates</span><div class="pc-chips" id="pc-plates" role="group" aria-label="Plates you have">${C.ALL_PLATES[unit].map(p => `<button type="button" data-pp="${p}" aria-pressed="${ps.includes(p)}" class="${ps.includes(p) ? 'on' : ''}">${p}</button>`).join('')}</div></div>`;
  }
  function openPlates(weightIn, onUse, opts = {}) {
    const unit = U();
    let wt = weightIn != null ? +weightIn || 0 : (parseFloat($('#weight').value) || 0);
    const canWarm = !!(opts.onWarmup || curEx);
    openSheet('Plates / Warm-up', `<div class="pc">
        <div class="pc-in"><button type="button" class="step" data-pd="-1" aria-label="Less weight">−</button>
          <label><input id="pc-w" class="val" type="number" inputmode="decimal" step="any" min="0" value="${fmtNum(wt)}" aria-label="Target weight in ${unit}"><span>${unit}</span></label>
          <button type="button" class="step" data-pd="1" aria-label="More weight">+</button></div>
        <div id="pc-out" aria-live="polite">${plateOut(wt, unit)}</div>
        <div class="btn-row"><button type="button" class="secondary" id="pc-use">Use this weight</button><button type="button" class="primary" id="ok">Done</button></div>
        ${canWarm ? `<div class="wu-gen" id="wu-gen-box"><div class="wu-h">${icon('flame')}<b>Warm-up for <span id="wu-for">${fmt2(wt)} ${unit}</span></b></div><div id="wu-out">${wuListHTML(wt, unit)}</div>
          <button type="button" class="primary wide" id="wu-gen">${icon('flame')}<span id="wu-gen-t">${wuGenLabel(wt, unit)}</span></button><p class="fine">Scales with the weight: heavy lifts get bar × 10, 50% × 8, 70% × 4, 85% × 2; lighter lifts get fewer, shorter ramps. Rounded to plates you can load. Tagged Warm-up, so they never count toward volume or PRs.</p></div>` : ''}
        <div id="pc-opts" class="pc-opts">${plateOptsHTML(unit)}</div></div>`, el => {
      const inp = el.querySelector('#pc-w');
      const redraw = () => {
        el.querySelector('#pc-out').innerHTML = plateOut(wt, unit);
        const wo = el.querySelector('#wu-out'); if (wo) { wo.innerHTML = wuListHTML(wt, unit); el.querySelector('#wu-for').textContent = `${fmt2(wt)} ${unit}`; el.querySelector('#wu-gen').disabled = !C.warmupQueue(wt, unit, barW(unit), plateSet(unit)).length; el.querySelector('#wu-gen-t').textContent = wuGenLabel(wt, unit); }
      };
      const saveOpts = () => { save(); el.querySelector('#pc-opts').innerHTML = plateOptsHTML(unit); redraw(); buzz(6); };
      el.querySelector('#pc-opts').addEventListener('click', e => {
        const b = e.target.closest('[data-bar],[data-pp],#pc-bar-set'); if (!b) return;
        const key = unit === 'kg' ? 'kg' : 'lb';
        if (b.id === 'pc-bar-set') { S()['bar_' + key] = C.normBar(parseFloat(el.querySelector('#pc-bar-in').value), unit); saveOpts(); return; }
        if (b.dataset.bar === 'custom') { el.querySelector('#pc-bar-custom').classList.remove('hidden'); const bi = el.querySelector('#pc-bar-in'); bi.focus(); bi.select(); return; }
        if (b.dataset.bar) { S()['bar_' + key] = +b.dataset.bar; saveOpts(); return; }
        const p = +b.dataset.pp, cur = plateSet(unit), next = cur.includes(p) ? cur.filter(x => x !== p) : cur.concat(p);
        if (!next.length) { toast('Keep at least one plate size', null, null, 1600); return; }
        S()['plates_' + key] = C.normPlates(next, unit); saveOpts();
      });
      if (opts.focus === 'wu') setTimeout(() => { const box = el.querySelector('#wu-gen-box'); if (box) box.scrollIntoView({ block: 'center' }); }, 60);
      const wg = el.querySelector('#wu-gen');
      if (wg) {
        wg.disabled = !C.warmupQueue(wt, unit, barW(unit), plateSet(unit)).length;
        wg.onclick = () => {
          const sets = C.warmupQueue(wt, unit, barW(unit), plateSet(unit)); if (!sets.length) return;
          if (opts.onWarmup) { closeSheet(); opts.onWarmup(sets); return; }
          closeSheet(); queueWarmups(wt, sets);
        };
      }
      const setW = v => { wt = Math.max(0, Math.round(v * 100) / 100); inp.value = fmtNum(wt); redraw(); };
      const use = v => { if (onUse) onUse(v); else $('#weight').value = fmtNum(v); closeSheet(); toast(`Weight set to ${fmtN(v)} ${unit}`, null, null, 1800); };
      inp.addEventListener('input', () => { wt = parseFloat(inp.value) || 0; redraw(); });
      inp.addEventListener('focus', () => inp.select());
      el.querySelectorAll('[data-pd]').forEach(b => b.onclick = () => { setW(wt + stepFor('weight') * +b.dataset.pd); buzz(6); });
      el.addEventListener('click', e => { if (e.target.closest('#pc-closest')) use(C.platePlan(wt, unit, barW(unit), plateSet(unit)).closest); });
      el.querySelector('#pc-use').onclick = () => use(wt);
      el.querySelector('#ok').onclick = closeSheet;
    });
  }
  function openWarmupCalc() {
    if (!curEx) { toast('Pick an exercise first'); return; }
    openPlates(null, null, { focus: 'wu' });
  }
  // FEATURE 4: queued warm-ups in Quick Log: each one is pre-filled (tagged W); log it and the next loads, then your work set
  function activeWuq() { const q = db.meta.wuq; return q && q.ex === curEx && q.day === C.dayKey(nowDate()) && q.i < q.sets.length ? q : null; }
  function queueWarmups(work, sets) {
    if (!curEx) { toast('Pick an exercise first'); return; }
    db.meta.wuq = { ex: curEx, day: C.dayKey(nowDate()), unit: U(), work, workReps: parseInt($('#reps').value, 10) || 8, i: 0, sets: sets.map(s => ({ w: s.weight, r: s.reps, pct: s.pct, l: s.label })) };
    save(); loadWuq(); renderLogger(); buzz(10);
    toast(`${sets.length} warm-up set${sets.length === 1 ? '' : 's'} queued. Log each one; your ${fmtN(work)} ${U()} work set loads after.`, null, null, 2600);
    requestAnimationFrame(() => { const b = $('#log-btn'); if (b) b.scrollIntoView({ block: 'nearest' }); });
  }
  function loadWuq() {
    const q = activeWuq(); if (!q) return;
    const s = q.sets[q.i]; $('#weight').value = fmtNum(C.convert(s.w, q.unit, U())); $('#reps').value = s.r;
    qlKind = 'warmup'; qlEffort = null;
  }
  function endWuq(restore) {
    const q = db.meta.wuq; if (!q) return; delete db.meta.wuq;
    if (restore && q.ex === curEx) { $('#weight').value = fmtNum(C.convert(q.work, q.unit, U())); $('#reps').value = q.workReps; qlKind = ''; }
  }
  function advanceWuq(exId, kind) { // called from logSet; returns extra toast text
    const q = db.meta.wuq; if (!q || q.ex !== exId || kind !== 'warmup' || q.day !== C.dayKey(nowDate())) return '';
    q.i++;
    if (q.i < q.sets.length) { loadWuq(); return ` · Warm-up ${q.i + 1} of ${q.sets.length} ready`; }
    const msg = ` · Warm-ups done: ${fmtN(C.convert(q.work, q.unit, U()))} ${U()} × ${q.workReps} work set ready`;
    endWuq(true); return msg;
  }
  function renderWuq() {
    const box = $('#wuq'); if (!box) return;
    const q = activeWuq(); if (!q) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.innerHTML = `<span class="wq-ic">${icon('flame')}</span><span class="wq-t"><b>Warm-up ${q.i + 1} of ${q.sets.length}</b><span class="wq-steps">${q.sets.map((s, k) => `<span class="${k < q.i ? 'done' : k === q.i ? 'cur' : ''}">${esc(s.l || s.pct + '%')} ${fmtN(C.convert(s.w, q.unit, U()))}×${s.r}</span>`).join('')}</span></span><button type="button" class="pill-btn" id="wuq-skip">Skip</button>`;
    box.classList.remove('hidden');
  }
  document.addEventListener('click', e => { if (!e.target.closest('#wuq-skip')) return; endWuq(true); save(); renderLogger(); toast('Warm-ups skipped. Work set loaded.', null, null, 1600); });


  // =====================================================================================
  // v1.1.0 FEATURE 3: "Link Superset" in Quick Log (A1 → A2 → rest after the round)
  // =====================================================================================
  let ssPicking = false;
  function activeQLSS() { const q = db.meta.qlss; return q && q.day === C.dayKey(nowDate()) && Array.isArray(q.ids) && q.ids.length ? q : null; }
  function qlSupersetFlow(exId) {
    const q = activeQLSS(); if (!q || q.ids.length < 2) return null;
    const ids = q.ids.filter(id => exById(id)), pos = ids.indexOf(exId); if (pos < 0 || ids.length < 2) return null;
    const st = C.qlSupersetStep(ids.length, pos), nx = exById(ids[st.nextPos]);
    return { tag: C.ssTag('A', st.nextPos), next: { id: nx.id, name: nx.name }, rest: st.rest, roundDone: st.roundDone, g: { type: ids.length > 2 ? 'circuit' : 'superset', letter: 'A' } };
  }
  function renderQLSuperset() {
    const btn = $('#ss-link'), strip = $('#ss-strip'); if (!btn) return;
    const q = activeQLSS(), on = !!q;
    if (!on) ssPicking = false;
    btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on));
    btn.innerHTML = `${icon('layers')}<span>${on ? (q.ids.length > 2 ? 'Circuit linked' : 'Superset linked') : 'Link Superset'}</span><i class="sw-dot" aria-hidden="true"></i>`;
    if (!on) { strip.classList.add('hidden'); strip.innerHTML = ''; return; }
    const ids = q.ids.filter(id => exById(id));
    const items = ids.map((id, k) => `<button type="button" class="ss-m${id === curEx ? ' cur' : ''}" data-ss-go="${esc(id)}" aria-label="${C.ssTag('A', k)}: ${esc(exById(id).name)}${id === curEx ? ', selected' : ''}"><b>${C.ssTag('A', k)}</b><span>${esc(exById(id).name)}</span></button>`).join('<span class="ss-arrow" aria-hidden="true">→</span>');
    const tail = ssPicking ? `<span class="ss-pick" role="status">${ids.length < 2 ? 'Now pick A2: tap a chip or search' : 'Pick one more, or tap Done'}</span><button type="button" class="pill-btn" id="ss-done">Done</button>`
      : ids.length < 4 ? `<button type="button" class="pill-btn ss-add" id="ss-add" aria-label="Add an exercise to the superset">${icon('plus')}Add</button>` : '';
    strip.innerHTML = `<div class="ss-items">${items}${tail}</div>${ids.length >= 2 && !ssPicking ? `<small class="ss-note">Log ${C.ssTag('A', 0)} and ${C.ssTag('A', 1)} loads with no rest. The rest timer starts after ${C.ssTag('A', ids.length - 1)}.</small>` : ''}`;
    strip.classList.remove('hidden');
  }
  $('#ss-link').onclick = () => {
    if (activeQLSS()) { delete db.meta.qlss; ssPicking = false; save(); renderLogger(); buzz(6); toast('Superset unlinked', null, null, 1400); return; }
    if (!curEx) { toast('Pick the first exercise, then tap Link Superset'); return; }
    db.meta.qlss = { day: C.dayKey(nowDate()), ids: [curEx] }; ssPicking = true; save(); renderLogger(); buzz(8);
    toast(`${exById(curEx).name} is A1. Now pick A2 from your chips or search.`, null, null, 2600);
  };
  $('#ss-strip').addEventListener('click', e => {
    const go = e.target.closest('[data-ss-go]'); if (go) { ssPicking = false; selectExercise(go.dataset.ssGo); return; }
    if (e.target.closest('#ss-add')) { ssPicking = true; renderQLSuperset(); toast('Pick the next exercise from your chips or search', null, null, 2000); return; }
    if (e.target.closest('#ss-done')) { ssPicking = false; const q = activeQLSS(); if (q && q.ids.length < 2) { delete db.meta.qlss; save(); } renderLogger(); }
  });

  // =====================================================================================
  // v1.1.0 FEATURE 6: persistent notes per exercise
  // =====================================================================================
  function saveNote(exId, val) {
    const ex = exById(exId); if (!ex) return;
    const v = String(val || '').slice(0, 1000);
    if ((ex.note || '') === (v.trim() ? v : '')) return;
    if (v.trim()) ex.note = v; else delete ex.note;
    save();
  }
  const notePeek = n => (n ? n.split('\n')[0].slice(0, 46) + (n.length > 46 || n.includes('\n') ? '…' : '') : 'Seat height, grip, cues…');
  function renderNotes() {
    const box = $('#ex-notes'); if (!box) return;
    const ex = curEx && exById(curEx); box.classList.toggle('hidden', !ex); if (!ex) return;
    const ta = $('#ex-note');
    if (document.activeElement !== ta || ta.dataset.ex !== ex.id) { ta.value = ex.note || ''; ta.dataset.ex = ex.id; }
    $('#ex-note-peek').textContent = notePeek(ex.note);
    box.classList.toggle('has', !!ex.note);
  }
  (() => {
    const ta = $('#ex-note'); if (!ta) return;
    ta.addEventListener('input', () => { const id = ta.dataset.ex, v = ta.value; clearTimeout(ta.t); ta.t = setTimeout(() => { saveNote(id, v); $('#ex-note-peek').textContent = notePeek(v.trim() ? v : ''); $('#ex-notes').classList.toggle('has', !!v.trim()); }, 400); });
    ta.addEventListener('blur', () => { clearTimeout(ta.t); saveNote(ta.dataset.ex, ta.value); renderNotes(); });
  })();

  // =====================================================================================
  // v1.1.0 FEATURE 5: routines (Plan tab): build, edit, Start Routine → the queue on Home
  // =====================================================================================
  const RT_TEMPLATES = {
    Push: { name: 'Push Day', ex: [['barbell-bench-press', 4, '6-10'], ['overhead-press', 3, '6-10'], ['incline-dumbbell-press', 3, '8-12'], ['lateral-raise', 3, '12-15'], ['rope-pushdown', 3, '10-12'], ['overhead-rope-extension', 3, '10-12']] },
    Pull: { name: 'Pull Day', ex: [['barbell-row', 4, '6-10'], ['lat-pulldown', 3, '8-12'], ['seated-cable-row', 3, '10-12'], ['face-pull', 3, '12-15'], ['barbell-curl', 3, '8-12'], ['hammer-curl', 3, '10-12']] },
    Legs: { name: 'Leg Day', ex: [['barbell-squat', 4, '5-8'], ['romanian-deadlift', 3, '8-10'], ['leg-press', 3, '10-12'], ['lying-leg-curl', 3, '10-12'], ['standing-calf-raise', 4, '12-15']] },
    Upper: { name: 'Upper Body', ex: [['barbell-bench-press', 4, '6-8'], ['barbell-row', 4, '6-8'], ['overhead-press', 3, '8-10'], ['lat-pulldown', 3, '8-12'], ['barbell-curl', 2, '10-12'], ['rope-pushdown', 2, '10-12']] },
    Lower: { name: 'Lower Body', ex: [['barbell-squat', 4, '5-8'], ['romanian-deadlift', 3, '8-10'], ['dumbbell-lunge', 3, '10-12'], ['leg-extension', 3, '12-15'], ['standing-calf-raise', 3, '12-15'], ['hanging-leg-raise', 3, '10-15']] },
  };
  const rtName = e => (exById(e.id) || {}).name || (C.EXERCISES[e.id] && C.EXERCISES[e.id].name) || e.name || 'Exercise';
  const activeRoutineId = () => { const wo = activeWorkout(); return wo && wo.custom && wo.custom.routine ? wo.custom.routine : null; };
  function renderRoutines() {
    const box = $('#routines'); if (!box) return;
    const list = db.routines || [], act = activeRoutineId();
    const cards = list.map(r => {
      const sets = r.exercises.reduce((a, e) => a + (+e.sets || 0), 0), on = r.id === act;
      return `<div class="rt-card${on ? ' on' : ''}" data-rt="${esc(r.id)}"><div class="rt-main"><b>${esc(r.name)}</b><small>${r.exercises.length} exercise${r.exercises.length === 1 ? '' : 's'} · ${pluralize(sets, 'set')}${on ? ' · loaded today' : ''}</small>
        <div class="rt-names">${esc(r.exercises.map(e => `${rtName(e)} ${e.sets}×${e.reps}`).join(' · ') || 'No exercises yet')}</div></div>
        <div class="rt-btns"><button type="button" class="secondary" data-rt-edit="${esc(r.id)}">Edit</button><button type="button" class="primary" data-rt-start="${esc(r.id)}"${r.exercises.length ? '' : ' disabled'}>${iconFill('play')}${on ? 'Go to Home' : 'Start Routine'}</button></div></div>`;
    }).join('');
    box.innerHTML = (cards || `<div class="empty-msg rt-empty"><span class="em-ic">${icon('layers')}</span><b>No routines yet</b>Save your own Push, Pull, Legs, Upper or Lower day with target sets and rep ranges.</div>`)
      + `<div class="rt-tpl"><small>${list.length ? 'Add another from a template' : 'Start from a template'}</small><div class="pc-chips">${Object.keys(RT_TEMPLATES).map(k => `<button type="button" data-rt-tpl="${k}">${k}</button>`).join('')}<button type="button" data-rt-new>${icon('plus')}Blank</button></div></div>`;
  }
  $('#routines').addEventListener('click', e => {
    const s = e.target.closest('[data-rt-start]'); if (s) { s.dataset.rtStart === activeRoutineId() ? goHome() : startRoutine(s.dataset.rtStart); return; }
    const ed = e.target.closest('[data-rt-edit]'); if (ed) { openRoutineEditor(ed.dataset.rtEdit); return; }
    const t = e.target.closest('[data-rt-tpl]'); if (t) { openRoutineEditor(null, t.dataset.rtTpl); return; }
    if (e.target.closest('[data-rt-new]')) openRoutineEditor(null);
  });
  $('#rt-new').onclick = () => openRoutineEditor(null);
  function openRoutineEditor(id, tplKey) {
    const src = id ? (db.routines || []).find(r => r.id === id) : null;
    const tpl = tplKey && RT_TEMPLATES[tplKey];
    let name0 = src ? src.name : tpl ? tpl.name : 'My routine';
    if (!src) { let n = 2; const base = name0; while ((db.routines || []).some(r => C.normName(r.name) === C.normName(name0))) name0 = `${base} ${n++}`; }
    const draft = src ? JSON.parse(JSON.stringify(src)) : { id: uid(), name: name0, created_at: nowISO(),
      exercises: tpl ? tpl.ex.filter(([i]) => C.EXERCISES[i]).map(([i, s, r]) => ({ id: i, name: C.EXERCISES[i].name, sets: s, reps: r })) : [] };
    let picking = false, pickLayer = null, confirmDel = false;
    const rowHTML = (e, i, n) => `<div class="rt-row" data-i="${i}"><span class="rt-n">${i + 1}</span><div class="rt-ex"><b>${esc(rtName(e))}</b>
        <div class="rt-ctl"><span class="mini-step"><button type="button" data-rs="-1" aria-label="One set less for ${esc(rtName(e))}">−</button><b>${e.sets}</b><button type="button" data-rs="1" aria-label="One set more for ${esc(rtName(e))}">+</button></span><span class="rt-u">sets ×</span>
        <input class="rt-reps" data-rr type="text" inputmode="text" maxlength="9" value="${esc(e.reps)}" aria-label="Target reps for ${esc(rtName(e))}, like 8-12"><span class="rt-u">reps</span></div></div>
        <div class="rt-move"><button type="button" data-mv="-1" aria-label="Move ${esc(rtName(e))} up"${i === 0 ? ' disabled' : ''}>↑</button><button type="button" data-mv="1" aria-label="Move ${esc(rtName(e))} down"${i === n - 1 ? ' disabled' : ''}>↓</button><button type="button" data-rm aria-label="Remove ${esc(rtName(e))}">${icon('x')}</button></div></div>`;
    const editorHTML = () => `<label class="rt-name-l">Routine name<input id="rt-name" type="text" maxlength="40" value="${esc(draft.name)}" autocomplete="off"></label>
      <div class="rt-rows" id="rt-rows">${draft.exercises.map((e, i) => rowHTML(e, i, draft.exercises.length)).join('') || '<p class="fine">No exercises yet. Add some below.</p>'}</div>
      <button type="button" class="add-set" id="rt-add">${icon('plus')}Add exercise</button>
      <p class="fine">Reps can be a range (8-12), a number (5) or seconds (30s). Start Routine loads these onto Home in this order.</p>
      ${confirmDel ? `<div class="rt-confirm" role="alertdialog"><p>Delete “${esc(draft.name)}”? Sets you logged stay in your history.</p><div class="btn-row"><button type="button" class="secondary" id="rt-del-no">Keep it</button><button type="button" class="danger" id="rt-del-yes">Delete</button></div></div>` : ''}
      <div class="btn-row rt-actions">${src ? `<button type="button" class="danger" id="rt-del">Delete</button>` : ''}<button type="button" class="secondary" id="rt-save">Save</button><button type="button" class="primary" id="rt-save-start">${iconFill('play')}Save &amp; start</button></div>`;
    const pickerHTML = () => `<div class="add-row"><i data-icon="search" class="add-ico"></i><input id="rtp-q" type="search" placeholder="Search exercises or muscles…" autocomplete="off" aria-label="Search exercises"></div><div id="rtp-list" class="lib-list"></div>`;
    const drawPicker = host => {
      const q = host.querySelector('#rtp-q').value.trim();
      const mine = db.exercises.filter(x => !C.EXERCISES[x.id] && (!q || C.normName(x.name).includes(C.normName(q))));
      const lib = C.searchLibrary(q);
      host.querySelector('#rtp-list').innerHTML = mine.map(x => `<button type="button" class="lib-item" data-pick="${esc(x.id)}"><span class="ph-mini">${icon('dumbbell')}</span><span><b>${esc(x.name)}</b><small>Your exercise</small></span></button>`).join('')
        + lib.map(x => `<button type="button" class="lib-item" data-pick="${esc(x.id)}">${formAnim(C.hydrateItem({ id: x.id, sets: 3, reps: '8-12' }), 'sm', false)}<span><b>${esc(x.name)}</b><small>${esc((x.muscles || []).join(' · '))}</small></span></button>`).join('') || '<p class="fine">No matches.</p>';
    };
    const title = () => (picking ? 'Add exercise' : src ? 'Edit routine' : 'New routine');
    const draw = () => {
      const host = $('#sheet-inner'); if (!host || !$('#rt-ed')) return;
      $('#sheet-title').textContent = title();
      const box = host.querySelector('#rt-ed'); box.innerHTML = picking ? pickerHTML() : editorHTML(); paintIcons(box);
      if (picking) { const qi = box.querySelector('#rtp-q'); qi.addEventListener('input', () => drawPicker(box)); drawPicker(box); setTimeout(() => { try { qi.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30); }
    };
    const commit = () => {
      draft.name = (draft.name || '').trim().slice(0, 40) || 'My routine';
      if (!draft.exercises.length) { toast('Add at least one exercise first'); return null; }
      draft.exercises.forEach(e => { e.reps = String(e.reps || '').trim() || '8-12'; });
      const clean = C.normRoutine(Object.assign({}, draft, { updated_at: nowISO() }));
      db.routines = db.routines || [];
      const k = db.routines.findIndex(r => r.id === clean.id);
      if (k >= 0) db.routines[k] = clean; else db.routines.push(clean);
      save(); renderRoutines(); return clean;
    };
    openSheet(title(), `<div id="rt-ed" class="rt-ed">${editorHTML()}</div>`, el => {
      el.addEventListener('input', e => {
        if (e.target.id === 'rt-name') draft.name = e.target.value;
        if (e.target.matches('[data-rr]')) { const i = +e.target.closest('[data-i]').dataset.i; draft.exercises[i].reps = e.target.value.slice(0, 9); }
      });
      el.addEventListener('click', e => {
        const pk = e.target.closest('[data-pick]');
        if (pk) { e.stopPropagation(); const id2 = pk.dataset.pick; const nm = (exById(id2) || {}).name || (C.EXERCISES[id2] || {}).name || 'Exercise';
          draft.exercises.push({ id: id2, name: nm, sets: 3, reps: '8-12' }); buzz(8); toast(`Added ${nm}`, null, null, 1200); if (pickLayer) closeLayer(pickLayer); return; }
        const row = e.target.closest('[data-i]'), i = row ? +row.dataset.i : -1;
        const rs = e.target.closest('[data-rs]'); if (rs) { const x = draft.exercises[i]; x.sets = Math.max(1, Math.min(12, x.sets + +rs.dataset.rs)); buzz(6); draw(); return; }
        const mv = e.target.closest('[data-mv]'); if (mv) { const j = i + +mv.dataset.mv; if (j < 0 || j >= draft.exercises.length) return; const t = draft.exercises[i]; draft.exercises[i] = draft.exercises[j]; draft.exercises[j] = t; buzz(6); draw(); return; }
        if (e.target.closest('[data-rm]')) { const gone = draft.exercises.splice(i, 1)[0]; draw(); toast(`Removed ${rtName(gone)}`, 'Undo', () => { draft.exercises.splice(i, 0, gone); draw(); }, 3000); return; }
        if (e.target.closest('#rt-add')) { picking = true; draw(); pickLayer = openLayer('swap', () => { pickLayer = null; picking = false; draw(); }); return; }
        if (e.target.closest('#rt-del')) { confirmDel = true; draw(); const c = $('#rt-del-no'); if (c) c.scrollIntoView({ block: 'center' }); return; }
        if (e.target.closest('#rt-del-no')) { confirmDel = false; draw(); return; }
        if (e.target.closest('#rt-del-yes')) { db.routines = (db.routines || []).filter(r => r.id !== draft.id); save(); closeSheet(); renderRoutines(); toast(`Deleted “${draft.name}”`, 'Undo', () => { db.routines.push(src); save(); renderRoutines(); }); return; }
        if (e.target.closest('#rt-save')) { const r = commit(); if (r) { closeSheet(); toast(`Saved “${r.name}”`, null, null, 1600); } return; }
        if (e.target.closest('#rt-save-start')) { const r = commit(); if (r) { closeSheet(); whenIdle(() => startRoutine(r.id)); } }
      });
    });
  }
  function startRoutine(id, force) {
    if (!staleAsked && staleWorkout()) { askStaleWorkout(() => startRoutine(id, force)); return; } // v3.7.1 bug 2
    const r = (db.routines || []).find(x => x.id === id); if (!r || !r.exercises.length) return;
    const cur = activeWorkout();
    if (cur && !cur.showSummary && !force && !(cur.custom && cur.custom.routine === id) && !liveAsked) { askLiveUnfinished(() => startRoutine(id, true)); return; }
    liveAsked = false;
    const today = nowDate();
    db.meta.workout = { day: C.dayKey(today), dow: today.getDay(), started_at: cur && !cur.showSummary ? cur.started_at : nowISO(), idx: 0, rows: {},
      custom: { title: r.name, routine: r.id, exercises: r.exercises.map(e => ({ id: e.id, name: rtName(e), sets: e.sets, reps: e.reps, superset: e.superset || null })) } };
    markFreshWorkout(db.meta.workout); // v3.8.2
    save(); buzz(15);
    goHome();
    setTimeout(() => {
      rerender(); const slots = woSlots(), j = Math.max(0, nextOpenSlot(slots, -1));
      if (slots[j]) { activeWorkout().idx = j; autoSelect(slots[j]); }
      startWorkout(j); // v2.1.0: a routine opens the full-screen workout (its queue is still in Quick log)
      const st = $('#rt-strip'); if (st && !st.classList.contains('hidden')) st.scrollIntoView({ block: 'center' });
    }, 60);
    toast(`“${r.name}” loaded: ${pluralize(r.exercises.length, 'exercise')}. Log in Quick Log, or tap Start workout.`, null, null, 3200);
  }
  function nextOpenSlot(slots, from) {
    for (let k = 1; k <= slots.length; k++) { const j = ((from + k) % slots.length + slots.length) % slots.length; if (doneTodayFor(slots[j]) < (+slots[j].sets || 0)) return j; }
    return -1;
  }
  function routineSlotIndex(exId) {
    const ex = exById(exId); if (!ex) return -1;
    return woSlots().findIndex(p => p.id === exId || C.normName(p.name) === C.normName(ex.name));
  }
  // after a Quick Log set: once this exercise's target sets are done, the next one in the routine is selected
  function routineAdvance(exId) {
    if (!activeRoutineId() || (woLayer && !woLayer.closed)) return '';
    const slots = woSlots(), i = routineSlotIndex(exId); if (i < 0) return '';
    if (doneTodayFor(slots[i]) < (+slots[i].sets || 0)) return '';
    const j = nextOpenSlot(slots, i);
    if (j < 0) return ' · Routine done! Tap Finish Workout';
    activeWorkout().idx = j; save(); autoSelect(slots[j]);
    return ` · Next: ${slots[j].name}`;
  }
  function renderRoutineStrip() {
    const box = $('#rt-strip'); if (!box) return;
    const rid = activeRoutineId();
    if (!rid) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    const wo = activeWorkout(), slots = woSlots(), ci = curEx ? routineSlotIndex(curEx) : -1;
    const allDone = slots.every(s => doneTodayFor(s) >= (+s.sets || 0)), nx = nextOpenSlot(slots, ci);
    box.innerHTML = `<div class="rt-h"><span class="rt-ttl">${icon('layers')}<span><b>${esc(wo.custom.title)}</b><small>${ci >= 0 ? `Exercise ${ci + 1} of ${slots.length}` : pluralize(slots.length, 'exercise')} · routine</small></span></span>
        ${allDone ? `<span class="rt-done">${icon('check')}All done</span>` : nx >= 0 && nx !== ci ? `<button type="button" class="pill-btn" id="rt-next" data-rt-go="${nx}">Next: ${esc(slots[nx].name)} ›</button>` : ''}
        <button type="button" class="icon-btn rt-x" id="rt-stop" aria-label="Stop following this routine">${icon('x')}</button></div>
      <div class="rt-q" role="list">${slots.map((s, k) => { const d = doneTodayFor(s), full = d >= (+s.sets || 0);
        return `<button type="button" role="listitem" class="rt-i${k === ci ? ' cur' : ''}${full ? ' done' : ''}" data-rt-go="${k}"${k === ci ? ' aria-current="true"' : ''} aria-label="${esc(s.name)}: ${Math.min(d, s.sets)} of ${s.sets} sets, ${esc(s.reps)} reps"><span class="n">${full ? icon('check') : k + 1}</span><span class="t"><b>${esc(s.name)}</b><small>${Math.min(d, s.sets)}/${s.sets} · ${esc(String(s.reps))}</small></span></button>`; }).join('')}</div>`;
    box.classList.remove('hidden');
    const cur = box.querySelector('.rt-i.cur'); if (cur && box.querySelector('.rt-q').scrollWidth > box.clientWidth) { const q = box.querySelector('.rt-q'); q.scrollLeft = Math.max(0, cur.offsetLeft - 24); }
  }
  $('#rt-strip').addEventListener('click', e => {
    const g = e.target.closest('[data-rt-go]');
    if (g) { const slots = woSlots(), k = +g.dataset.rtGo; if (!slots[k]) return; const wo = activeWorkout(); if (wo) { wo.idx = k; save(); } buzz(6); autoSelect(slots[k]); return; }
    if (e.target.closest('#rt-stop')) {
      askConfirm('Stop this routine?', 'Today’s plan comes back on Home. Sets you already logged stay.', 'Stop routine').then(ok => {
        if (!ok) return; const wo = activeWorkout(); if (!wo) return;
        const t = todaySession(); if (!t || !sessionSets(t.id).length) delete db.meta.workout; else { delete wo.custom; wo.idx = 0; wo.rows = {}; }
        save(); whenIdle(() => { renderLog(); toast('Routine stopped', null, null, 1400); });
      });
    }
  });

  // =====================================================================================
  // v1.1.0 FEATURE 8: Settings → Body: measurements with trend + daily check-ins
  // =====================================================================================
  const MEAS_LABEL = { waist: 'Waist', chest: 'Chest', arms: 'Arms', thighs: 'Thighs' };
  const CHECK_LABEL = { protein: 'Protein goal hit', creatine: 'Creatine taken', water: 'Hydration goal' };
  const measUnit = () => (S().meas_unit === 'cm' ? 'cm' : 'in');
  const fmt1 = v => (Math.round(v * 10) / 10).toFixed(Math.abs(v * 10 % 10) < 1e-9 ? 0 : 1);
  function sparkSVG(pts) {
    if (pts.length < 2) return '<span class="mt-spark"></span>';
    const vs = pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), W = 72, H = 22, n = pts.length - 1;
    const xy = pts.map((p, i) => `${(i / n * (W - 4) + 2).toFixed(1)},${(hi === lo ? H / 2 : H - 2 - (p.v - lo) / (hi - lo) * (H - 4)).toFixed(1)}`).join(' ');
    return `<svg class="mt-spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${xy}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  function renderBody() {
    if (!$('#meas-trend')) return;
    const mu = measUnit(), list = db.measurements || [];
    $$('#meas-unit button').forEach(b => { const on = b.dataset.v === mu; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    $$('.meas-u').forEach(e => (e.textContent = mu));
    C.MEAS_KEYS.forEach(k => { const t = C.measureTrend(list, k, mu), inp = $('#m-' + k); if (inp) { inp.placeholder = t ? fmt1(t.last) : '—'; inp.setAttribute('aria-label', `${MEAS_LABEL[k]} in ${mu === 'cm' ? 'centimeters' : 'inches'}`); } });
    const rows = C.MEAS_KEYS.map(k => {
      const t = C.measureTrend(list, k, mu); if (!t) return '';
      const d = t.prevDelta, f = t.firstDelta;
      return `<div class="mt-row" data-mt="${k}"><span class="mt-k">${MEAS_LABEL[k]}</span><b>${fmt1(t.last)} ${mu}</b>
        <span class="mt-d">${d == null ? 'first entry' : `${d > 0 ? '+' : d < 0 ? '−' : '±'}${fmt1(Math.abs(d))} ${mu} vs last`}${f != null && t.points.length > 2 ? `<small>${f > 0 ? '+' : f < 0 ? '−' : '±'}${fmt1(Math.abs(f))} since ${esc(fmtDate(t.points[0].date + 'T12:00:00', { month: 'short', day: 'numeric' }))}</small>` : ''}</span>${sparkSVG(t.points)}</div>`;
    }).join('');
    $('#meas-trend').innerHTML = list.length ? `${rows}<button type="button" class="linkish" id="meas-hist">History · ${list.length} entr${list.length === 1 ? 'y' : 'ies'}</button>` : '<p class="fine">No measurements yet. Measure the same spot, same time of day, relaxed.</p>';
    // daily check-ins (today + the last 7 days)
    const today = C.dayKey(nowDate()), ci = (db.checkins || {})[today] || {};
    C.CHECK_KEYS.forEach(k => { const el = $('#ci-' + k); if (el) el.checked = !!ci[k]; });
    const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(nowDate()); d.setDate(d.getDate() - i); days.push(d); }
    $('#ci-week').innerHTML = `<div class="ciw-head"><span></span>${days.map(d => `<span>${C.DOW_SHORT[d.getDay()].slice(0, 2)}</span>`).join('')}</div>` + C.CHECK_KEYS.map(k => {
      const n = days.filter(d => ((db.checkins || {})[C.dayKey(d)] || {})[k]).length;
      return `<div class="ciw-row" data-ciw="${k}"><span>${esc(CHECK_LABEL[k].split(' ')[0])} <small>${n}/7</small></span>${days.map(d => { const on = !!((db.checkins || {})[C.dayKey(d)] || {})[k]; return `<i class="${on ? 'on' : ''}" title="${esc(fmtDate(d))}: ${on ? 'yes' : 'no'}"></i>`; }).join('')}</div>`;
    }).join('');
  }
  $('#meas-unit').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; S().meas_unit = b.dataset.v === 'cm' ? 'cm' : 'in'; save(); renderBody(); buzz(6); });
  $('#meas-save').onclick = () => {
    const mu = measUnit(), vals = {};
    C.MEAS_KEYS.forEach(k => { const v = parseFloat($('#m-' + k).value); if (v > 0 && v < 400) vals[k] = v; });
    if (!Object.keys(vals).length) { toast('Enter at least one measurement'); return; }
    const date = C.dayKey(nowDate()); db.measurements = db.measurements || [];
    const old = db.measurements.find(m => m.date === date), entry = { date, unit: mu };
    if (old) C.MEAS_KEYS.forEach(k => { if (old[k] != null) entry[k] = C.convLen(old[k], old.unit || 'in', mu); }); // same day: update it
    Object.assign(entry, vals);
    const clean = C.normMeasurement(entry); if (!clean) return;
    db.measurements = db.measurements.filter(m => m.date !== date).concat(clean);
    save(); ensurePersist(); C.MEAS_KEYS.forEach(k => { $('#m-' + k).value = ''; }); renderBody(); buzz(10);
    toast(`Measurements saved: ${Object.keys(vals).map(k => `${MEAS_LABEL[k]} ${fmt1(vals[k])} ${mu}`).join(', ')}`, null, null, 2400);
  };
  $('#ci-list').addEventListener('change', e => {
    const k = e.target.dataset.ci; if (!k) return;
    const today = C.dayKey(nowDate()); db.checkins = db.checkins || {};
    const day = Object.assign({}, db.checkins[today] || {});
    if (e.target.checked) day[k] = true; else delete day[k];
    if (Object.keys(day).length) db.checkins[today] = day; else delete db.checkins[today];
    save(); ensurePersist(); renderBody(); buzz(e.target.checked ? 10 : 6);
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('#meas-hist')) return;
    const mu = measUnit();
    const body = () => { const list = (db.measurements || []).slice().sort((a, b) => b.date.localeCompare(a.date));
      return list.length ? `<div class="meas-list">${list.map(m => `<div class="list-item meas-item"><span><b>${esc(fmtDate(m.date + 'T12:00:00', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</b><small>${C.MEAS_KEYS.filter(k => m[k] != null).map(k => `${MEAS_LABEL[k]} ${fmt1(C.convLen(m[k], m.unit || 'in', mu))} ${mu}`).join(' · ')}</small></span><button type="button" class="icon-btn" data-mdel="${esc(m.date)}" aria-label="Delete the ${esc(m.date)} entry">${icon('x')}</button></div>`).join('')}</div>` : '<p class="fine">No entries.</p>'; };
    openSheet('Measurement history', `<div id="mh-body">${body()}</div>`, el => {
      el.addEventListener('click', ev => { const b = ev.target.closest('[data-mdel]'); if (!b) return;
        const gone = db.measurements.find(m => m.date === b.dataset.mdel); db.measurements = db.measurements.filter(m => m !== gone); save();
        el.querySelector('#mh-body').innerHTML = body(); paintIcons(el); renderBody();
        toast('Entry deleted', 'Undo', () => { db.measurements.push(gone); save(); renderBody(); const mb = $('#mh-body'); if (mb) { mb.innerHTML = body(); paintIcons(mb); } }); });
    });
  });

  // ---------------- WORKOUT MODE ----------------
  let woLayer = null;
  // v3.7.1 bug 2: a resumed earlier-day unfinished workout (wo.resumed) stays active until it is finished
  function activeWorkout() { const wo = db.meta.workout; return wo && (wo.day === C.dayKey(nowDate()) || (wo.resumed && wo.day)) && !wo.finished ? wo : null; }
  const woDayKey = () => { const wo = activeWorkout(); return wo && wo.resumed ? wo.day : C.dayKey(nowDate()); };
  function woDay() { const wo = activeWorkout(); return wo ? (wo.custom ? customDay(wo) : dayPlan(wo.dow)) : todayPlan(); }
  function woSlots() { return woDay().exercises || []; }
  // v3.7.1 bug 2: in-app question (never window.confirm) before a new workout replaces an unfinished one from an earlier day
  function askStaleWorkout(proceed) {
    const wo = staleWorkout(); if (!wo) { proceed(); return; }
    const sets = staleWorkoutSets(wo), title = staleWorkoutTitle(wo), when = staleDayLabel(wo);
    const info = sets.length ? `${esc(setsLabel(sets))} logged` : 'no sets logged';
    openSheet('Unfinished workout', `<div class="leave-wo stale-wo" id="stale-wo" role="alertdialog" aria-describedby="sw-msg"><div id="sw-msg">
        <p class="lv-warn">${icon('info')}<span><b>${esc(title)}</b> from ${esc(when)} was never finished (${info}). What should happen to it?</span></p>
        <p class="fine lv-note">Nothing is deleted unless you choose Discard. Kept workouts stay listed in History → Sessions as “Unfinished · saved”.</p></div>
      <div class="lv-btns"><button type="button" class="primary" id="sw-resume">${iconFill('play')}Resume Unfinished Session</button>
        <button type="button" class="secondary" id="sw-keep">Keep It Saved &amp; Start New</button>
        <button type="button" class="danger" id="sw-discard">Discard Unfinished</button>
        <button type="button" class="text-btn" id="sw-cancel">Cancel</button></div></div>`, el => {
      el.querySelector('#sw-resume').onclick = () => { closeSheet(); whenIdle(() => resumeStaleWorkout(wo)); };
      el.querySelector('#sw-keep').onclick = () => { const cur = staleWorkout(); if (cur) keepStaleWorkout(cur); staleAsked = true; closeSheet(); whenIdle(() => { proceed(); renderLog(); toast(`${title} from ${when} kept. Find it in History → Sessions.`, null, null, 3200); }); };
      el.querySelector('#sw-discard').onclick = () => {
        closeSheet();
        askConfirm('Discard unfinished workout?', `Discard the unfinished ${title} from ${when}?${sets.length ? ` Its ${setsLabel(sets)} will be removed. A snapshot is saved first, and you can undo right after.` : ''}`, 'Discard', true).then(ok => {
          if (!ok) { whenIdle(() => askStaleWorkout(proceed)); return; }
          snapshotNow('Before discarding an unfinished workout');
          const cur = staleWorkout(), goneS = cur ? staleWorkoutSessions(cur) : [], ids = new Set(goneS.map(x => x.id)), goneSets = db.sets.filter(x => ids.has(x.session_id));
          db.sets = db.sets.filter(x => !ids.has(x.session_id)); db.sessions = db.sessions.filter(x => !ids.has(x.id));
          if (cur) delete db.meta.workout;
          staleAsked = true; save(); whenIdle(() => { proceed(); toast('Unfinished workout discarded', goneSets.length ? 'Undo' : null, () => { db.sessions.push(...goneS); db.sets.push(...goneSets); save(); rerender(); }, 5000); });
        });
      };
      el.querySelector('#sw-cancel').onclick = () => closeSheet();
      setTimeout(() => { try { el.querySelector('#sw-resume').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
    });
  }
  // v3.8.1: same three choices when a same-day unfinished workout would otherwise be replaced (path / mobility / routine / repeat)
  let liveAsked = false;
  function liveUnfinishedSessions(wo) {
    if (!wo) return [];
    return woSessionsFor(wo).filter(s => !s.ended_at);
  }
  function liveUnfinishedSets(wo) { return liveUnfinishedSessions(wo).flatMap(s => sessionSets(s.id)); }
  function liveUnfinishedTitle(wo) {
    const t = liveUnfinishedSessions(wo).map(x => x.title).find(Boolean);
    return t || (wo && wo.custom && wo.custom.title) || todayPlan().title || 'Workout';
  }
  function askLiveUnfinished(proceed) {
    const wo = activeWorkout(); if (!wo || wo.showSummary) { proceed(); return; }
    const sets = liveUnfinishedSets(wo), title = liveUnfinishedTitle(wo), when = 'today';
    const info = sets.length ? `${esc(setsLabel(sets))} logged` : 'no sets logged';
    openSheet('Unfinished workout', `<div class="leave-wo stale-wo" id="stale-wo" role="alertdialog" aria-describedby="sw-msg"><div id="sw-msg">
        <p class="lv-warn">${icon('info')}<span><b>${esc(title)}</b> from ${esc(when)} was never finished (${info}). What should happen to it?</span></p>
        <p class="fine lv-note">Nothing is deleted unless you choose Discard. Kept workouts stay listed in History → Sessions as “Unfinished · saved”.</p></div>
      <div class="lv-btns"><button type="button" class="primary" id="sw-resume">${iconFill('play')}Resume Unfinished Session</button>
        <button type="button" class="secondary" id="sw-keep">Keep It Saved &amp; Start New</button>
        <button type="button" class="danger" id="sw-discard">Discard Unfinished</button>
        <button type="button" class="text-btn" id="sw-cancel">Cancel</button></div></div>`, el => {
      el.querySelector('#sw-resume').onclick = () => { closeSheet(); whenIdle(() => startWorkout()); };
      el.querySelector('#sw-keep').onclick = () => {
        const cur = activeWorkout(); if (cur && !cur.showSummary) keepStaleWorkout(cur);
        delete db.meta.workout; liveAsked = true; save();
        if (typeof woLayer !== 'undefined' && woLayer && !woLayer.closed) { woCloseCause = 'home'; closeLayer(woLayer); }
        closeSheet(); whenIdle(() => { proceed(); renderLog(); toast(`${title} kept. Find it in History → Sessions.`, null, null, 3200); });
      };
      el.querySelector('#sw-discard').onclick = () => {
        closeSheet();
        askConfirm('Discard unfinished workout?', `Discard the unfinished ${title} from ${when}?${sets.length ? ` Its ${setsLabel(sets)} will be removed. A snapshot is saved first, and you can undo right after.` : ''}`, 'Discard', true).then(ok => {
          if (!ok) { whenIdle(() => askLiveUnfinished(proceed)); return; }
          snapshotNow('Before discarding an unfinished workout');
          const cur = activeWorkout(), goneS = cur ? liveUnfinishedSessions(cur) : [], ids = new Set(goneS.map(x => x.id)), goneSets = db.sets.filter(x => ids.has(x.session_id));
          db.sets = db.sets.filter(x => !ids.has(x.session_id)); db.sessions = db.sessions.filter(x => !ids.has(x.id));
          if (cur) delete db.meta.workout;
          liveAsked = true; save();
          if (typeof woLayer !== 'undefined' && woLayer && !woLayer.closed) { woCloseCause = 'home'; closeLayer(woLayer); }
          whenIdle(() => { proceed(); toast('Unfinished workout discarded', goneSets.length ? 'Undo' : null, () => { db.sessions.push(...goneS); db.sets.push(...goneSets); save(); rerender(); }, 5000); });
        });
      };
      el.querySelector('#sw-cancel').onclick = () => closeSheet();
      setTimeout(() => { try { el.querySelector('#sw-resume').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
    });
  }
  function resumeStaleWorkout(wo) {
    const cur = db.meta.workout; if (!cur || cur !== wo && cur.day !== wo.day) return;
    cur.resumed = true; cur.open = true; save(); buzz(15);
    goHome(); setTimeout(() => { rerender(); startWorkout(); }, 60);
    toast(`Resumed ${staleWorkoutTitle(cur)} from ${staleDayLabel(cur)}. Finish it, then start today’s workout.`, null, null, 3400);
  }
  function resumeKeptWorkout(key) {
    const k = keptUnfinished().find(x => keptKey(x) === key || x.wo.day === key); if (!k) return;
    const live = activeWorkout();
    const go = () => {
      db.meta.unfinished_kept = keptUnfinished().filter(x => keptKey(x) !== keptKey(k));
      const cur = db.meta.workout;
      if (cur && !cur.finished && !cur.showSummary && cur.day === C.dayKey(nowDate())) keepStaleWorkoutAsToday(cur);
      const wo = JSON.parse(JSON.stringify(k.wo)); wo.resumed = wo.day !== C.dayKey(nowDate()); wo.open = true; delete wo.finished;
      // v3.8.2: a saved unfinished workout resumed on the same day only shows its own sets, never sets from the workout started beside it
      if (!wo.resumed) {
        const own = new Set(Array.isArray(k.session_ids) ? k.session_ids : []);
        const prior = todaySessions().filter(x => !own.has(x.id)).map(x => x.id);
        if (prior.length) { wo.fresh = true; wo.prior = prior; }
      }
      db.meta.workout = wo; save();
      goHome(); setTimeout(() => { rerender(); startWorkout(); }, 60);
    };
    if (live && !live.showSummary && live.day === C.dayKey(nowDate())) {
      askConfirm('Resume the saved workout?', 'Today’s workout is still running. It will be kept as “Unfinished · saved” in History → Sessions.', 'Resume saved').then(ok => { if (ok) whenIdle(go); });
      return;
    }
    go();
  }
  function keepStaleWorkoutAsToday(cur) {
    keepStaleWorkout(cur);
  }
  let staleAsked = false; // v3.7.1 bug 2: the unfinished-workout question was answered for this start
  // v3.8.2: starting today's planned workout from Plan while an unfinished session exists asks first (same four choices)
  function startPlannedFromPlan(atIdx) {
    const cur = activeWorkout();
    if (cur && !cur.showSummary && !liveAsked) { askLiveUnfinished(() => startPlannedFromPlan(atIdx)); return; }
    liveAsked = false; // v3.8.2: the one-time "already asked" flag must not skip the dialog on a later start
    startWorkout(atIdx);
  }
  function startWorkout(atIdx) {
    let wo = activeWorkout();
    if (!wo && !staleAsked && staleWorkout()) { askStaleWorkout(() => startWorkout(atIdx)); return; }
    staleAsked = false;
    const day = wo ? woDay() : todayPlan();
    if (!(wo && wo.custom && wo.custom.empty) && (day.rest || !(day.exercises || []).length)) { toast('Rest day — tap Empty workout or Quick log to train anyway'); return; }
    if (!wo) {
      wo = db.meta.workout = { day: C.dayKey(nowDate()), dow: day.weekday, started_at: nowISO(), idx: 0, rows: {} };
      // v3.7.1 bug 1: an earlier workout was finished today and nothing is open → this is a brand-new workout, start clean
      // v3.8.1: a kept unfinished session stays open beside the new workout, so the new one still starts clean
      { const skip = keptSessionIds();
        const openLive = todaySessions().some(x => !x.ended_at && !skip.has(x.id));
        if ((!openLive && todaySessions().some(x => x.ended_at)) || skip.size) {
          wo.fresh = true;
          wo.prior = todaySessions().filter(x => x.ended_at || skip.has(x.id)).map(x => x.id);
        } }
      // start where you left off if some sets are already done today
      const firstOpen = wo.fresh ? 0 : (day.exercises || []).findIndex(e => doneTodayFor(e) < (+e.sets || 0));
      wo.idx = firstOpen >= 0 ? firstOpen : 0;
      save();
    }
    if (atIdx != null) wo.idx = Math.max(0, Math.min(woSlots().length - 1, atIdx));
    if (wo.custom && wo.custom.empty && !woSlots().length) wo.idx = 0;
    if (!wo.open) { wo.open = true; save(); } // v1.1.0: reopen the workout screen if the app reloads mid-workout
    const el = $('#workout');
    el.classList.remove('hidden');
    if (!woLayer || woLayer.closed) woLayer = openLayer('workout', () => {
      el.classList.add('hidden'); el.innerHTML = ''; woLayer = null; if (db.meta.workout && db.meta.workout.open) { db.meta.workout.open = false; save(); } if (isHomeV()) renderLog(); if (restIv) tickRest();
      // V104 1: the phone's back gesture / the Back arrow asks first and says exactly what is saved. Home / tabs: a short note.
      const cause = woCloseCause || (navSweep ? 'home' : 'back'); woCloseCause = null;
      const w2 = activeWorkout(); if (!w2 || w2.showSummary) return;
      if (cause === 'back') setTimeout(() => whenIdle(askLeaveWorkout), 0);
      else if (cause === 'home') setTimeout(() => showRunningNote(`Workout still running · ${savedText()}`), 0); // v3.6.2 item 4: in the Home flow, under the greeting
    });
    buzz(15);
    renderWorkout();
    syncWakeLock(); // UPGRADE 2: keep the screen awake for the whole session (even when minimised to Home)
  }
  let woCloseCause = null; // 'back' | 'silent' (programmatic) | null → decided in the layer's onClose
  function closeWorkout(cause = 'silent') { if (woLayer && !woLayer.closed) { woCloseCause = cause; closeLayer(woLayer); } }
  // V104 1: what is saved right now, in plain words
  function savedText() { const t = woSession(activeWorkout()), list = t ? sessionSets(t.id) : []; // v3.7.1
    return list.length ? `${setsLabel(list)} saved` : 'nothing logged yet'; }
  function askLeaveWorkout() {
    const wo = activeWorkout(); if (!wo || wo.showSummary || (woLayer && !woLayer.closed)) return;
    const t = woSession(wo), list = t ? sessionSets(t.id) : [], n = list.length; // v3.7.1
    const msg = n ? `<p class="lv-ok">${icon('check')}<span><b>Your progress is saved.</b> ${esc(setsLabel(list))} ${n === 1 ? 'is' : 'are'} stored on this phone.</span></p>`
      : `<p class="lv-warn">${icon('info')}<span><b>Nothing is logged yet.</b> Only sets you tick ✓ are saved.</span></p>`;
    openSheet('Leave workout?', `<div class="leave-wo" id="leave-wo" role="alertdialog" aria-describedby="lv-msg"><div id="lv-msg">${msg}
        <p class="fine lv-note">The workout clock keeps running (${esc(fmtDuration(C.elapsedMs(wo.started_at)))} so far). Tap <b>Resume workout</b> on Home to pick up where you left off.${n ? ' Sets without a ✓ tick are only targets and aren’t saved.' : ''}</p></div>
      <div class="lv-btns"><button type="button" class="primary" id="lv-stay">${iconFill('play')}Keep training</button>
        <button type="button" class="secondary" id="lv-leave">Leave · keep it running</button>
        ${n ? `<button type="button" class="secondary" id="lv-finish">${icon('check')}Finish workout now</button>` : `<button type="button" class="danger" id="lv-discard">End workout (nothing to save)</button>`}</div></div>`, el => {
      el.querySelector('#lv-stay').onclick = () => { closeSheet(); startWorkout(); };
      el.querySelector('#lv-leave').onclick = () => { closeSheet(); toast(`Workout still running · ${savedText()}. Resume it from Home.`); };
      const fin = el.querySelector('#lv-finish'); if (fin) fin.onclick = () => { closeSheet(); startWorkout(); finishWorkoutMode(); };
      const dis = el.querySelector('#lv-discard'); if (dis) dis.onclick = () => { closeSheet(); delete db.meta.workout; save(); stopRest(); syncWakeLock(); renderLog(); toast('Workout ended. Nothing was logged.'); };
      setTimeout(() => { try { el.querySelector('#lv-stay').focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 30);
    });
  }
  function cmpTag(r, p, kk) { // v2.0.0: tiny ▲ / = / ▼ against the same set last time (once ticked, work sets only)
    if (!r.setId || !p || kk === 'warmup') return '';
    const a = C.e1rm(+r.w, +r.r), b = C.e1rm(w(p), p.reps), d = Math.round((a - b) * 10) / 10;
    return `<i class="cmp ${d > 0 ? 'up' : d < 0 ? 'down' : 'eq'}" title="vs last time">${d > 0 ? '▲' : d < 0 ? '▼' : '='}</i>`;
  }
  // v3.7.1 bug 5: measure the docked workout rest timer and reserve that space at the bottom of the workout scroll area
  function syncWoRestPad() {
    const el = $('#workout'); if (!el) return;
    const wr = el.querySelector('#wo-rest');
    el.classList.toggle('wo-resting', !!wr);
    if (wr) { const h = Math.ceil(wr.getBoundingClientRect().height); if (h) el.style.setProperty('--wo-rest-h', h + 'px'); }
    else el.style.removeProperty('--wo-rest-h');
  }
  let woPadTimer = 0;
  window.addEventListener('resize', () => { clearTimeout(woPadTimer); woPadTimer = setTimeout(syncWoRestPad, 120); });
  function woDoneFor(slot) { // v3.7.1: like doneTodayFor, but a fresh workout ignores workouts finished earlier today
    const wo = activeWorkout();
    if (!wo || !wo.fresh) return doneTodayFor(slot);
    const e = dbExFor(slot); if (!e) return 0;
    return woSessionsFor(wo).reduce((a, t) => a + workingSets(sessionSets(t.id)).filter(s => s.exercise_id === e.id).length, 0);
  }
  function woRowsFor(slot) {
    const wo = activeWorkout(); const key = slot.id;
    wo.rows[key] = wo.rows[key] || [];
    const rows = wo.rows[key];
    const e = dbExFor(slot);
    const today = woSession(wo); // v3.7.1 bug 1: a fresh workout ignores sets of a workout finished earlier today
    const mine = new Set(woSessionsFor(wo).map(x => x.id));
    const doneSets = e && today ? woSessionsFor(wo).flatMap(t => workingSets(sessionSets(t.id))).filter(s => s.exercise_id === e.id).sort((a, b) => a.logged_at.localeCompare(b.logged_at)) : [];
    // reconcile: rows that point at deleted sets become open again
    rows.forEach(r => { if (r.setId && !db.sets.some(s => s.id === r.setId)) r.setId = null; });
    if (wo.fresh) rows.forEach(r => { const ls = r.setId && db.sets.find(s => s.id === r.setId); if (ls && !mine.has(ls.session_id)) r.setId = null; }); // v3.7.1
    rows.forEach(r => { // FIX 16: rows carry their unit; logged rows always show the stored set
      const ls = r.setId && db.sets.find(s => s.id === r.setId);
      if (ls) { r.w = w(ls); r.u = U(); return; }
      if (r.u && r.u !== U()) { const c = C.convertKeep(r.w, r.u, U(), r.wm); r.w = c.value; r.wm = c.memo; }
      r.u = U();
    });
    // sets logged elsewhere today (quick log) count as done rows
    const linked = new Set(rows.map(r => r.setId).filter(Boolean));
    const extra = doneSets.filter(s => !linked.has(s.id));
    const prev = e ? prevSessionSets(e.id) : [];
    const target = C.parseRepTarget(slot.reps);
    const sugg = e && prev.length ? coachFor(e.id, slot.reps) : null; // v2.0.0: smart, optional progression (Settings → Progression)
    const n = Math.max(+slot.sets || 3, rows.length, doneSets.length);
    for (let i = 0; i < n; i++) {
      if (!rows[i]) {
        const pf = slot.prefill && (slot.prefill[i] || slot.prefill[slot.prefill.length - 1]); // PILLAR 1: Repeat This Workout targets
        if (pf) { rows[i] = { w: C.convert(pf.w, pf.unit, U()), r: pf.r, setId: null, u: U() }; continue; }
        const p = prev[i] || prev[prev.length - 1];
        const ls = e && lastSetOf(e.id);
        rows[i] = { w: sugg && sugg.weight != null ? sugg.weight : p ? w(p) : ls ? w(ls) : 0, r: sugg && sugg.reps ? sugg.reps : p ? p.reps : (target.min || 10), setId: null, u: U() };
      }
    }
    for (const s of extra) { const free = rows.find(r => !r.setId); if (free) { free.setId = s.id; free.w = w(s); free.r = s.reps; free.kind = C.normKind(s.kind) || ''; } }
    return { rows, prev, sugg, e };
  }
  function renderWorkout() {
    const el = $('#workout'); const wo = activeWorkout();
    if (!wo || !woLayer || woLayer.closed) return;
    if (wo.showSummary) { renderWorkoutSummary(); return; }
    const slots = woSlots();
    if (!slots.length) { renderEmptyWorkout(); return; } // v2.1.0: Empty workout
    const i = Math.max(0, Math.min(slots.length - 1, wo.idx || 0)); wo.idx = i;
    const slot = slots[i]; const next = slots[i + 1];
    const { rows, prev, sugg } = woRowsFor(slot);
    const lastT = lastTimeSets((dbExFor(slot) || {}).id || ''); // v3.8.3: Previous column + "Last time" line share one source
    const gs = C.supersetGroups(slots.map(x => x.superset)), g = gs[i]; // PILLAR 1
    const dots = slots.map((s, k) => { const d = woDoneFor(s) >= (+s.sets || 0); return `<button type="button" data-goto="${k}" class="${k === i ? 'cur' : d ? 'done' : isSkipped(s) ? 'skip' : ''}${gs[k] ? ' ss ss-' + gs[k].letter.toLowerCase() : ''}" aria-label="Exercise ${k + 1}: ${esc(s.name)}${gs[k] ? ', ' + ssName(gs[k]) : ''}"></button>`; }).join('');
    const effRow = S().effort !== 'off' ? rows.reduce((a, r, k) => (r.setId && C.normKind(r.kind) !== 'warmup' ? k : a), -1) : -1; // PILLAR 3
    const effSet = effRow >= 0 ? db.sets.find(x => x.id === rows[effRow].setId) : null;
    const mus = (slot.muscles || []).slice(0, 3).map((m, k) => mchip(k === 0 ? slot.muscle : m, m)).join('');
    let wn = 0;
    const tmEx = isTimedEx(slot.id); // v3.3.0
    const rowsHTML = rows.map((r, k) => {
      const kk = C.normKind(r.kind) || '';
      if (kk !== 'warmup') wn++;
      const p = kk === 'warmup' ? null : lastT[wn - 1]; // v2.1.0: working set N ↔ last time's working set N (warm-ups show their ramp %)
      const set = r.setId ? db.sets.find(x => x.id === r.setId) : null, pr = set && isPRany(set);
      // v2.1.0: tap the badge to cycle 1 → W (warm-up) → F (failure) → D (drop) → 1
      const badge = kk === 'warmup' ? '<b class="k-w">W</b>' : kk === 'failure' ? '<b class="k-f">F</b>' : kk === 'drop' ? '<b class="k-d">D</b>' : `<b class="k-n">${wn}</b>`;
      const amrap = slot.block && kk !== 'warmup' && slot.block.amrap.includes(wn - 1); // v2.2.0: "+" set = as many reps as you can
      return `<div class="set-row2${r.setId ? ' done' : ''}${pr ? ' pr' : ''}${kk ? ' is-' + kk : ''}${amrap ? ' amrap' : ''}${tmEx ? ' timed' : ''}" data-row="${k}">
        <button type="button" class="sn kind-btn" data-kind-row="${k}" aria-label="Set ${k + 1} type: ${kk === 'warmup' ? 'warm-up' : kk === 'failure' ? 'failure' : kk === 'drop' ? 'drop set' : 'working'}. Tap to change">${badge}</button>
        <button type="button" class="prev-cell" data-prev-row="${k}" ${p ? `aria-label="Previous: ${esc(setLabel(p))}. Tap to copy"` : 'disabled aria-label="No previous set"'}>${p ? esc(setLabel(p)).replace('×', '<wbr>×') : (r.ramp ? esc(r.ramp) : '—')}${cmpTag(r, p, kk)}</button>
        ${tmEx ? `<button type="button" class="hold-cell" data-hold="${k}" aria-label="Hold timer for set ${k + 1}">${icon('clock')}<span>Timer</span></button>` : `<div class="mini" data-l="${U()}"><button type="button" data-adj="w" data-d="-1" aria-label="Less weight (${U() === 'kg' ? '2.5 kg' : '5 lb'})">−</button><input type="number" inputmode="decimal" step="any" value="${fmtNum(r.w)}" data-in="w"${String(fmtNum(r.w)).length > 4 ? ' class="long"' : ''} aria-label="Set ${k + 1} weight in ${U()}"><button type="button" data-adj="w" data-d="1" aria-label="More weight (${U() === 'kg' ? '2.5 kg' : '5 lb'})">+</button></div>`}
        <div class="mini" data-l="${tmEx ? 'sec' : 'reps'}"><button type="button" data-adj="r" data-d="-1" aria-label="${tmEx ? '5 seconds less' : 'Fewer reps'}">−</button><input type="number" inputmode="numeric" value="${r.r}" data-in="r" aria-label="Set ${k + 1} ${tmEx ? 'seconds held' : 'reps'}"><button type="button" data-adj="r" data-d="1" aria-label="${tmEx ? '5 seconds more' : 'More reps'}">+</button></div>
        <button type="button" class="chk${pr ? ' pr-chk' : ''}" data-done="${k}" aria-pressed="${!!r.setId}" aria-label="${pr ? 'Personal record! ' : ''}${r.setId ? 'Undo' : 'Complete'} set ${k + 1}">${pr ? `<span class="pr-badge">${icon('star')}<small>PR</small></span>` : icon('check')}</button>
      </div>`;
    }).join('');
    const allDone = slots.every(s => isSkipped(s) || woDoneFor(s) >= (+s.sets || 0));
    const resting = restActive();
    const listMode = woListMode(); // v2.2.0 FEATURE 7
    const keepScroll = listMode ? { all: (el.querySelector('#wo-all') || {}).scrollTop || 0, body: (el.querySelector('.wo-scroll') || {}).scrollTop || 0 } : null;
    el.innerHTML = `<div class="wo-top"><button type="button" class="icon-btn" id="wo-back" aria-label="Back (workout keeps running)">${icon('back')}</button>
        <div class="wo-title"><b>${esc(woDay().title)}</b><span class="wo-live"><small id="wo-clock">${fmtDuration(Date.now() - new Date(wo.started_at).getTime())}</small><small class="wo-vol" id="wo-vol" aria-live="polite" title="Session volume (working sets)">${icon('dumbbell')}${liveVolume()}</small></span></div>
        <div style="display:flex;gap:6px"><button type="button" class="icon-btn wo-view" id="wo-view" aria-pressed="${listMode}" aria-label="${listMode ? 'Show one exercise at a time' : 'Show all exercises in a list'}" title="${listMode ? 'One at a time' : 'All exercises'}">${icon(listMode ? 'single' : 'list')}</button><button type="button" class="icon-btn" data-home aria-label="Home">${icon('home')}</button><button type="button" class="wo-finish" id="wo-finish">Finish</button></div></div>
      <div class="wo-dots">${dots}</div>
      <div class="wo-scroll"><div class="wo-body">
        <div class="wo-grid${listMode ? ' list-mode' : ''}">
          ${listMode ? `<div class="wo-all" id="wo-all" aria-label="All exercises">${woAllHTML(slots, i, gs)}</div>` : `<div>${formAnim(slot, 'xl')}</div>`}
          <div>${listMode ? formAnim(slot, 'xl') : ''}
            <div class="wo-ex-name${g ? ' ss ss-' + g.letter.toLowerCase() : ''}"><div><small>Exercise ${i + 1} of ${slots.length}${g ? ` <span class="ss-badge ss-${g.letter.toLowerCase()}" id="wo-ss">${esc(ssName(g))} · ${g.pos + 1}/${g.size}</span>` : ''}</small><h2 id="wo-name">${esc(slot.name)}</h2></div>
              <span class="wo-ex-btns"><button type="button" class="form-btn" data-form="${esc(slot.id)}">${icon('info')}Form</button><button type="button" class="icon-btn wo-more" id="wo-menu" aria-label="Exercise options: replace, skip, reorder, add">${icon('more')}</button></span></div>${isSkipped(slot) ? `<div class="wo-skip-note">${icon('skipf')}Skipped for today. Log a set to bring it back, or use ⋯ → Un-skip.</div>` : ''}
            <div class="wo-target"><span class="big">${esc(srText(slot))}</span>${mus}${watchBtn(slot)}</div>
            ${slot.block ? blockChipHTML(slot.block) : ''}
            ${lastT.length ? `<div class="wo-prev">Last time: <b>${esc(lastT.map(setLabel).join(', '))}</b></div>` : `<div class="wo-prev">First time? Start light and nail the form.${!slot.block && libOf(slot.id) && !['bodyweight', 'band'].includes((C.EXERCISES[libOf(slot.id)] || {}).equipment) && !rows.some(r => r.setId) ? ` <button type="button" class="pill-btn est-btn" id="wo-start-est">${icon('info')}Starting weight?</button>` : ''}</div>`}
            ${(() => { const note = (dbExFor(slot) || {}).note || ''; return `<details class="wo-notes ex-notes${note ? ' has' : ''}"${note ? ' open' : ''}><summary>${icon('info')}<span>Notes</span><small>${note ? '' : 'Seat height, grip, cues…'}</small></summary><textarea id="wo-note" rows="2" maxlength="1000" placeholder="Seat height, grip width, what to feel…" aria-label="Notes for ${esc(slot.name)}">${esc(note)}</textarea></details>`; })()}
            ${slot.block ? '' : coachHTML(slot, sugg)}
            ${g ? `<div class="wo-ss-note">${icon('layers')}${esc(ssName(g))}: ${g.members.map(m => esc(slots[m].name)).join(' → ')}. No rest between them; rest after the round.</div>` : ''}
            <div class="set-card" id="set-card"><div class="set-card-h"><b>Sets</b><span class="sc-btns">${heavyBarbell(slot) ? `<button type="button" class="pill-btn" id="wo-warmup">${icon('flame')}+ Warm-up sets</button>` : ''}${lastT.length ? `<button type="button" class="pill-btn" id="wo-copy-all">${icon('copy')}Copy all</button>` : ''}</span></div>
            <div class="set-table"><div class="set-hd"><span>Set</span><span>Previous</span><span>${tmEx ? 'Hold' : U()}</span><span>${tmEx ? 'Seconds' : 'Reps'}</span><span>✓</span></div>${rowsHTML}</div></div>
            ${effSet ? `<div class="wo-eff"><small>Effort for set ${effRow + 1} (optional)</small>${effortHTML('effort-wo', S().effort, S().effort === 'rpe' ? effSet.rpe ?? null : effSet.rir ?? null)}</div>` : ''}
            <p class="fine kind-hint">Tap a set number to mark it <b class="k-w">W</b> warm-up, <b class="k-f">F</b> failure or <b class="k-d">D</b> drop set. Tap a Previous number to copy it. Warm-ups don’t count toward volume or PRs.</p>
            <div class="add-row2"><button type="button" class="add-set" id="wo-add-set">+ Add set</button><button type="button" class="add-set rm" id="wo-rm-set"${rows.length > 1 && !rows[rows.length - 1].setId ? '' : ' disabled'} aria-label="Remove the last empty set">− Remove set</button></div>
            <div class="tool-row"><button type="button" class="pill-btn" id="wo-plates">${icon('disc')}Plates / Warm-up</button><button type="button" class="pill-btn" id="wo-rest-btn">${icon('clock')}Rest ${fmtRest(restSecsFor(dbExFor(slot) ? dbExFor(slot).id : slot.id))}</button></div>
            <div class="rest-presets" role="group" aria-label="Rest length for ${esc(slot.name)}">${restPresetsHTML(slot.id)}</div>
            ${next ? `<button type="button" class="wo-next" data-goto="${i + 1}">${formAnim(next, 'sm', false)}<span class="t"><small>Up next</small><b>${esc(next.name)}</b><span class="fine" style="margin:0">${esc(srText(next))}</span></span><span class="chev">${icon('right')}</span></button>`
              : `<div class="wo-next" style="cursor:default"><span class="pk-ic" style="color:var(--ok)">${icon('trophy')}</span><span class="t"><small>Last exercise</small><b>${allDone ? 'All sets done — tap Finish!' : 'Finish strong'}</b></span></div>`}
          </div>
        </div>
      </div></div>
      <div class="wo-bar">${woNowHTML(slot, rows, lastT, next, allDone, resting)}<button type="button" class="secondary" id="wo-prev" ${i === 0 ? 'disabled' : ''}>${icon('prev')}Previous</button>
        ${next ? `<button type="button" class="${rows.some(r => !r.setId) && !isSkipped(slot) ? 'secondary' : 'primary'}" id="wo-next"><span class="nx-t"><b>Next exercise</b><small>${esc(next.name)}</small></span>${icon('next')}</button>` : `<button type="button" class="primary" id="wo-finish2">${icon('check')}Finish workout</button>`}</div>
      ${resting ? `<div class="wo-rest dock" id="wo-rest" role="timer" aria-label="Rest timer">
        <div class="wr-top"><button type="button" class="wr-open" id="wr-open" aria-label="Open the full rest timer"><span class="wr-ring" id="wr-ring"></span><span class="wr-t"><small class="rs-next">${esc(restNext || (rows.some(r => !r.setId) ? `Next: set ${rows.findIndex(r => !r.setId) + 1} of ${slot.name}` : next ? `Next: ${next.name}` : 'Then finish!'))}</small><b id="wr-time">0:00</b></span></button>
        <div class="rest-presets" role="group" aria-label="Restart rest at">${restPresetsHTML()}</div></div>
        <div class="rs-btns four"><button type="button" class="secondary" id="wr-minus" aria-label="15 seconds less">−15s</button><button type="button" class="secondary" id="wr-plus30" aria-label="30 seconds more">+30s</button><button type="button" class="secondary" id="wr-pause" data-rest-pause>Pause</button><button type="button" class="primary" id="wr-skip">Skip</button></div></div>` : ''}`;
    if (resting) tickRest();
    syncWoRestPad(); // v3.7.1 bug 5
    if (keepScroll) { const a = el.querySelector('#wo-all'), sc = el.querySelector('.wo-scroll'); if (a) a.scrollTop = keepScroll.all; if (sc) sc.scrollTop = keepScroll.body; }
    bindWorkout(slot, rows);
  }
  // ---------------- v2.2.0 FEATURE 7: all exercises in one scrolling list (wide screens by default; toggle anywhere) ----------------
  const woWide = () => innerWidth >= 700;
  try { matchMedia('(min-width:700px)').addEventListener('change', () => { if (activeWorkout() && woLayer && !woLayer.closed && !activeWorkout().showSummary) renderWorkout(); }); } catch (e) { /* old browsers: the layout updates on the next render */ }
  function woListMode() { const v = S().wo_view || {}; return woWide() ? v.wide !== 'focus' : v.narrow === 'list'; }
  function bindWoAll() { // v2.2.0 F7
    const el = $('#workout'), wo = activeWorkout(); if (!el.querySelector('#wo-all')) return;
    el.querySelectorAll('[data-li-goto]').forEach(b => b.onclick = () => { wo.idx = +b.dataset.liGoto; save(); renderWorkout(); if (!woWide()) { const d = el.querySelector('.wo-ex-name'), sc = el.querySelector('.wo-scroll'); if (d && sc) sc.scrollTop = Math.max(0, sc.scrollTop + d.getBoundingClientRect().top - sc.getBoundingClientRect().top - 12); } });
    el.querySelectorAll('[data-li-set]').forEach(b => b.onclick = () => { const [k, j] = b.dataset.liSet.split(':').map(Number), sl = woSlots()[k]; if (!sl) return; wo.idx = k;
      if (b.dataset.needW) { save(); renderWorkout(); const inp = el.querySelectorAll('#set-card .set-row2')[j]; const wi = inp && inp.querySelector('[data-in="w"]'); if (wi) { wi.scrollIntoView({ block: 'center' }); wi.focus(); } toast(`Enter the weight for ${sl.name} first`, null, null, 1800); return; }
      const rr = woRowsFor(sl).rows; if (rr[j]) toggleWorkoutSet(sl, rr, j); });
  }
  function refreshWoAll() { // patch the list in place: replacing it mid-tap (input blur → change) would swallow the tap
    const a = $('#wo-all'); if (!a) return; const wo = activeWorkout(), slots = woSlots(), t = document.createElement('div');
    t.innerHTML = woAllHTML(slots, wo.idx || 0, C.supersetGroups(slots.map(x => x.superset)));
    const olds = a.querySelectorAll('button'), news = t.querySelectorAll('button');
    if (olds.length !== news.length) { a.innerHTML = t.innerHTML; bindWoAll(); return; }
    news.forEach((n, k) => { const o = olds[k]; [...o.attributes].forEach(at => { if (!n.hasAttribute(at.name)) o.removeAttribute(at.name); }); [...n.attributes].forEach(at => { if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value); }); if (o.innerHTML !== n.innerHTML) o.innerHTML = n.innerHTML; });
    const oc = a.querySelectorAll('.wo-li'), nc = t.querySelectorAll('.wo-li'); nc.forEach((n, k) => { if (oc[k]) oc[k].className = n.className; });
  }
  // v2.5.0: gym-floor "Now" strip above the bottom bar: the next set's target + last time, one big ✓, and what's up next
  function woNowHTML(slot, rows, prev, next, allDone, resting) {
    const k = rows.findIndex(r => !r.setId);
    if (isSkipped(slot)) return '';
    if (k < 0) {
      const upT = next ? `<small>Up next</small><b>${esc(next.name)}</b><span>${esc(srText(next))}</span>` : `<small>${allDone ? 'Workout complete' : 'Last exercise done'}</small><b>${allDone ? 'Tap Finish workout' : 'Check the list for sets left'}</b>`;
      return `<div class="wo-now done" id="wo-now" role="status"><span class="wn-ic">${icon(next ? 'next' : 'trophy')}</span><span class="wn-t">${upT}</span></div>`;
    }
    const r = rows[k], kk = C.normKind(r.kind) || '', wk = rows.slice(0, k + 1).filter(x => C.normKind(x.kind) !== 'warmup').length;
    const working = rows.filter(x => C.normKind(x.kind) !== 'warmup').length;
    const p = kk === 'warmup' ? null : prev[wk - 1];
    const lab = woNowLabel(slot, r);
    const head = kk === 'warmup' ? 'Warm-up set' : `Set ${wk} of ${working}`;
    return `<div class="wo-now" id="wo-now" role="group" aria-label="Next set"><span class="wn-t"><small>${esc(head)}${p ? ` · last ${esc(setLabel(p))}` : ''}${next && !resting ? ` · then ${esc(next.name)}` : ''}</small><b id="wn-target">${esc(lab)}</b></span>
      <button type="button" class="primary wn-log" id="wo-log-next" data-now-row="${k}" aria-label="Log ${esc(head.toLowerCase())}: ${esc(lab)}">${icon('check')}Log set</button></div>`;
  }
  function woNowLabel(slot, r) {
    const lx = C.EXERCISES[libOf(slot.id)], loaded = !!lx && !['bodyweight', 'band'].includes(lx.equipment);
    return isTimedEx(slot.id) ? `Hold ${fmtHold(r.r)}` : +r.w > 0 ? `${fmtN(+r.w)} ${U()} × ${r.r}` : loaded ? `Set weight × ${r.r}` : `${r.r} reps`;
  }
  // v3.6.0 item 11: repaint the Now strip from the row being typed in (live values; the row itself changes on "change")
  function paintWoNowLive(slot, rows, k, live) {
    const t = $('#wn-target'), btn = $('#wo-log-next'); if (!t || !btn || +btn.dataset.nowRow !== k || !rows[k]) return;
    const r = Object.assign({}, rows[k]); for (const f of Object.keys(live || {})) { const v = parseFloat(live[f]); if (Number.isFinite(v) && v >= 0) r[f] = v; }
    const lab = woNowLabel(slot, r); if (t.textContent !== lab) t.textContent = lab;
    btn.setAttribute('aria-label', btn.getAttribute('aria-label').replace(/: .*$/, ': ' + lab));
  }
  function woAllHTML(slots, cur, gs) {
    return slots.map((s, k) => {
      const rows = k === cur ? (activeWorkout().rows[s.id] || []) : woRowsFor(s).rows, doneN = woDoneFor(s), tot = Math.max(+s.sets || 0, rows.filter(r => C.normKind(r.kind) !== 'warmup').length);
      const g = gs[k], sk = isSkipped(s), fin = !sk && doneN >= tot && tot > 0;
      const lx = C.EXERCISES[libOf(s.id)], tmS = isTimedEx(s.id), loaded = !!lx && !tmS && !['bodyweight', 'band'].includes(lx.equipment); // a loaded lift with no weight yet: open it instead of logging 0
      const sets = rows.map((r, j) => { const wu = C.normKind(r.kind) === 'warmup', bw = tmS || !(+r.w > 0), need = bw && loaded && !r.setId, lab = need ? `? × ${r.r}` : tmS ? fmtHold(r.r) : `${bw ? '' : fmtNum(r.w) + '×'}${r.r}${bw ? ' reps' : ''}`;
        return `<button type="button" class="li-set${r.setId ? ' on' : ''}${wu ? ' w' : ''}${need ? ' need-w' : ''}" data-li-set="${k}:${j}"${need ? ' data-need-w="1"' : ''} aria-pressed="${!!r.setId}" aria-label="${esc(s.name)} set ${j + 1}${wu ? ' (warm-up)' : ''}: ${need ? `no weight yet, ${r.r} reps. Tap to enter the weight` : `${tmS ? 'hold ' : ''}${lab}${bw ? '' : ' ' + U()}. ${r.setId ? 'Done, tap to undo' : 'Tap to log'}`}">${wu ? '<i>W</i>' : ''}${lab}${r.setId ? icon('check') : ''}</button>`; }).join('');
      return `<div class="wo-li${k === cur ? ' cur' : ''}${fin ? ' fin' : ''}${sk ? ' skip' : ''}${g ? ' ss ss-' + g.letter.toLowerCase() : ''}" data-li="${k}">
        <button type="button" class="wo-li-h" data-li-goto="${k}" aria-current="${k === cur ? 'step' : 'false'}" aria-label="Exercise ${k + 1}: ${esc(s.name)}. ${doneN} of ${tot} sets done. Open"><span class="li-n">${fin ? icon('check') : k + 1}</span><span class="t"><b>${esc(s.name)}</b><small>${esc(srText(s))}${g ? ' · ' + esc(ssName(g)) : ''}${sk ? ' · skipped' : ''}</small></span><span class="li-c">${doneN}/${tot}</span>${k === cur ? '<span class="li-now">Now</span>' : ''}</button>
        <div class="wo-li-sets">${sets}</div></div>`;
    }).join('') + `<p class="fine li-hint">Tap a set to log it with the weight shown, or tap an exercise to change weights, reps and set types.</p>`;
  }
  function bindWorkout(slot, rows) {
    const est = $('#wo-start-est'); // v2.2.0 FEATURE 6
    if (est) est.onclick = () => openStartHelper(libOf(slot.id), r => { if (r.bodyweight) return; rows.forEach(x => { if (!x.setId && C.normKind(x.kind) !== 'warmup') { x.w = r.w; x.r = r.r; x.u = U(); } }); save(); renderWorkout(); toast(`Estimate filled in: ${fmtNum(r.w)} ${U()} × ${r.r}. Adjust after your first set.`); });
    const prev = lastTimeSets((dbExFor(slot) || {}).id || '') || []; // v3.8.3: same source as the Previous column / Last time line
    const el = $('#workout'); const wo = activeWorkout();
    el.querySelector('#wo-back').onclick = () => closeWorkout('back');
    const vw = el.querySelector('#wo-view'); if (vw) vw.onclick = () => { const on = woListMode(); S().wo_view = Object.assign({}, S().wo_view || {}, { [woWide() ? 'wide' : 'narrow']: on ? 'focus' : 'list' }); save(); renderWorkout(); el.querySelector('.wo-scroll').scrollTop = 0; buzz(6); };
    bindWoAll();
    el.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => { wo.idx = +b.dataset.goto; save(); renderWorkout(); el.querySelector('.wo-scroll').scrollTop = 0; });
    const nx = el.querySelector('#wo-next'); if (nx) nx.onclick = () => { wo.idx++; save(); renderWorkout(); buzz(8); };
    const pv = el.querySelector('#wo-prev'); if (pv) pv.onclick = () => { wo.idx = Math.max(0, wo.idx - 1); save(); renderWorkout(); };
    el.querySelector('#wo-finish').onclick = finishWorkoutMode;
    const f2 = el.querySelector('#wo-finish2'); if (f2) f2.onclick = finishWorkoutMode;
    const wn = el.querySelector('#wo-note'); // FEATURE 6
    if (wn) { const keep = () => { if (wn.value.trim() || dbExFor(slot)) saveNote(ensureExercise(slot).id, wn.value); };
      wn.addEventListener('input', () => { clearTimeout(wn.t); wn.t = setTimeout(keep, 400); }); wn.addEventListener('blur', () => { clearTimeout(wn.t); keep(); }); }
    el.querySelectorAll('[data-prev-row]').forEach(b => b.onclick = () => { const k = +b.dataset.prevRow, r = rows[k], p = r && C.normKind(r.kind) !== 'warmup' ? prev[rows.slice(0, k).filter(x => C.normKind(x.kind) !== 'warmup').length] : null; if (!p || !r || r.setId) return; r.w = w(p); r.r = p.reps; r.touched = true; save(); buzz(6); renderWorkout(); });
    const ca = el.querySelector('#wo-copy-all'); if (ca) ca.onclick = () => { coachApply(slot, rows, prev, 'last'); };
    const wu = el.querySelector('#wo-warmup'); if (wu) wu.onclick = () => woAddWarmups(slot, rows);
    el.querySelector('#wo-add-set').onclick = () => { const last = rows[rows.length - 1]; rows.push({ w: last ? last.w : 0, r: last ? last.r : 10, setId: null }); save(); renderWorkout(); };
    const rm = el.querySelector('#wo-rm-set'); if (rm) rm.onclick = () => { if (rows.length > 1 && !rows[rows.length - 1].setId) { rows.pop(); save(); buzz(6); renderWorkout(); } };
    el.querySelector('#wo-menu').onclick = () => openWoMenu(wo.idx);
    const cu = el.querySelector('#coach-use'); if (cu) cu.onclick = () => coachApply(slot, rows, prevSessionSets((dbExFor(slot) || {}).id), 'use');
    const ce = el.querySelector('#coach-edit'); if (ce) ce.onclick = () => openCoachEdit(slot);
    const ln = el.querySelector('#wo-log-next'); if (ln) ln.onclick = () => { const c = el.querySelector(`#set-card [data-done="${ln.dataset.nowRow}"]`); if (c) c.click(); };
    const cl = el.querySelector('#coach-last'); if (cl) cl.onclick = () => coachApply(slot, rows, prevSessionSets((dbExFor(slot) || {}).id), 'last');
    const ch = el.querySelector('#coach-hide'); if (ch) ch.onclick = () => { wo.coach = wo.coach || {}; wo.coach[slot.id] = 'hide'; save(); renderWorkout(); };
    const cs = el.querySelector('#coach-show'); if (cs) cs.onclick = () => { if (wo.coach) delete wo.coach[slot.id]; save(); renderWorkout(); };
    const cr = el.querySelector('#coach-range'); if (cr) cr.onclick = () => { const mine = ensureExercise(slot); save(); openRepRange(mine.id, () => { if (wo.rows) delete wo.rows[slot.id]; renderWorkout(); }); };
    el.querySelector('#wo-plates').onclick = () => { const r = rows.find(x => !x.setId && C.normKind(x.kind) !== 'warmup') || rows.find(x => !x.setId) || rows[rows.length - 1]; openPlates(r ? +r.w : 0, v => { if (r) { r.w = v; if (r.setId) { const s = db.sets.find(x => x.id === r.setId); if (s) { s.weight = v; s.unit = U(); } } save(); renderWorkout(); } }, {
      onWarmup: sets => { // FEATURE 4 (v2.1.0: scaled ramp): the warm-up sets go in front of the working sets, tagged W
        const firstOpen = rows.findIndex(x => !x.setId); const at = firstOpen < 0 ? rows.length : firstOpen;
        rows.splice(at, 0, ...sets.map(s => ({ w: s.weight, r: s.reps, kind: 'warmup', setId: null, u: U(), ramp: s.label })));
        save(); renderWorkout(); toast(`Added ${sets.length} warm-up set${sets.length === 1 ? '' : 's'} (W) before your work sets`, null, null, 2000);
      } }); };
    el.querySelectorAll('[data-kind-row]').forEach(b => b.onclick = () => { // UPGRADE 4: Normal → W → F → Normal
      const r = rows[+b.dataset.kindRow], order = ['', 'warmup', 'failure', 'drop']; // v2.0.0: + D drop set
      r.kind = order[(order.indexOf(C.normKind(r.kind) || '') + 1) % order.length];
      if (r.setId) { const s = db.sets.find(x => x.id === r.setId); if (s) { if (r.kind) s.kind = r.kind; else delete s.kind; } }
      save(); buzz(6); renderWorkout();
    });
    el.querySelector('#wo-rest-btn').onclick = () => { const e = ensureExercise(slot); startRest(restSecsFor(e.id), '', slot.name, e.id); renderWorkout(); };
    el.querySelectorAll('.set-row2').forEach(rowEl => {
      const k = +rowEl.dataset.row, r = rows[k];
      rowEl.querySelectorAll('[data-adj]').forEach(b => b.onclick = () => {
        const f = b.dataset.adj === 'w' ? 'w' : 'r';
        r[f] = Math.max(0, Math.round(((+r[f] || 0) + (f === 'w' ? stepFor('weight') : isTimedEx(slot.id) ? 5 : 1) * +b.dataset.d) * 100) / 100);
        rowEl.querySelector(`[data-in="${f}"]`).value = fmtNum(r[f]); buzz(6);
        if (r.setId) { const s = db.sets.find(x => x.id === r.setId); if (s) { s.weight = +r.w; s.unit = U(); s.reps = +r.r; carryEditedSet(s.id); } }
        save(); if (r.setId) { refreshWoLive(); renderWorkout(); return; } refreshWoLive(); refreshWoAll(); paintWoNowLive(slot, rows, k);
      });
      rowEl.querySelectorAll('[data-in]').forEach(inp => {
        inp.addEventListener('focus', () => inp.select());
        inp.addEventListener('input', () => { const live = {}; rowEl.querySelectorAll('[data-in]').forEach(x => (live[x.dataset.in] = x.value)); paintWoNowLive(slot, rows, k, live); }); // v3.6.0 item 11
        inp.addEventListener('change', () => { r[inp.dataset.in] = Math.max(0, parseFloat(inp.value) || 0); if (r.setId) { const s = db.sets.find(x => x.id === r.setId); if (s) { s.weight = +r.w; s.unit = U(); s.reps = +r.r; carryEditedSet(s.id); save(); renderWorkout(); return; } } save(); if (r.setId) refreshWoLive(); refreshWoAll(); paintWoNowLive(slot, rows, k); });
      });
      const hb = rowEl.querySelector('[data-hold]'); if (hb) hb.onclick = () => openHoldTimer(sec => { r.r = sec; if (r.setId) { const s = db.sets.find(x => x.id === r.setId); if (s) s.reps = sec; } save(); renderWorkout(); }, r.r);
      rowEl.querySelector('[data-done]').onclick = () => toggleWorkoutSet(slot, rows, k);
    });
    const we = el.querySelector('#effort-wo');
    if (we) we.addEventListener('click', e => { const b = e.target.closest('[data-ef]'); if (!b) return; // PILLAR 3
      const r = rows.reduce((a, x) => (x.setId && C.normKind(x.kind) !== 'warmup' ? x : a), null), s = r && db.sets.find(x => x.id === r.setId); if (!s) return;
      const mode = S().effort, v = +b.dataset.ef; const cur = s[mode]; delete s.rpe; delete s.rir; if (cur !== v) s[mode] = v; save(); buzz(6); renderWorkout();
      const again = $('#effort-wo [data-ef="' + v + '"]'); if (again) again.focus(); });
    const wr = el.querySelector('#wo-rest');
    if (wr) {
      wr.querySelector('#wr-skip').onclick = () => stopRest();
      wr.querySelector('#wr-plus30').onclick = () => addRest(30);
      wr.querySelector('#wr-open').onclick = () => openRestFull();
      wr.querySelector('#wr-minus').onclick = () => addRest(-15);
      wr.querySelector('#wr-pause').onclick = () => toggleRestPause(); // FIX 4
    }
  }
  // v3.6.2 item 5: after a logged set's weight (or reps) is edited, later sets that aren't logged yet take the new value
  function carryEditedSet(setId) {
    const wo = activeWorkout(); if (!wo || !wo.rows) return;
    const s = db.sets.find(x => x.id === setId); if (!s || C.normKind(s.kind) === 'warmup') return;
    for (const key of Object.keys(wo.rows)) {
      const rows = wo.rows[key] || [], k = rows.findIndex(r => r.setId === setId); if (k < 0) continue;
      rows[k].w = w(s); rows[k].r = s.reps;
      for (let j = k + 1; j < rows.length; j++) if (!rows[j].setId && rows[j].touched !== true && C.normKind(rows[j].kind) !== 'warmup') { rows[j].w = w(s); }
    }
  }
  function toggleWorkoutSet(slot, rows, k) {
    const r = rows[k];
    if (r.setId) {
      const s = db.sets.find(x => x.id === r.setId);
      if (s) { db.sets = db.sets.filter(x => x !== s); cleanupSession(s.session_id); }
      r.setId = null; save(); renderWorkout(); buzz(8); return;
    }
    if (!(+r.r > 0)) { toast(isTimedEx(slot.id) ? 'Seconds must be at least 1' : 'Reps must be at least 1'); return; }
    const e = ensureExercise(slot);
    curEx = e.id; db.meta.currentEx = e.id;
    if (isSkipped(slot)) delete activeWorkout().skip[slot.id];
    const made = logSet(e.id, +r.w, +r.r, U(), 1, C.normKind(r.kind) || undefined, { quiet: true, noRest: true });
    r.setId = made[0].id;
    // later rows default to this weight/reps if untouched (a warm-up never changes your work-set weight)
    if (C.normKind(r.kind) !== 'warmup') for (let j = k + 1; j < rows.length; j++) if (!rows[j].setId && rows[j].touched !== true && C.normKind(rows[j].kind) !== 'warmup') { rows[j].w = r.w; }
    save();
    const slots = woSlots(), wo = activeWorkout();
    const gs = C.supersetGroups(slots.map(x => x.superset)), g = gs[wo.idx];
    if (g && C.normKind(r.kind) !== 'warmup') { // PILLAR 1: superset / circuit flow
      const nx = C.supersetNext(g.members.map(m => { const sl = slots[m]; return { done: woDoneFor(sl), target: Math.max(+sl.sets || 3, ((wo.rows[sl.id] || []).length)) }; }), g.pos);
      const after = slots[g.members[g.size - 1] + 1];
      if (!nx.rest) { wo.idx = g.members[nx.nextPos]; save(); buzz([20, 40, 20]); toast(`${ssName(g)}: ${slots[wo.idx].name} next, no rest`, null, null, 1600); renderWorkout(); return; }
      if (nx.roundDone) { const nxs = slots[g.members[nx.nextPos]]; wo.idx = g.members[nx.nextPos]; save(); startRest(restSecsFor(e.id), `Round done · Next: ${nxs.name}`, slot.name, e.id); buzz([20, 40, 20]); renderWorkout(); return; }
      if (after) { wo.idx = g.members[g.size - 1] + 1; save(); startRest(restSecsFor(e.id), `${ssName(g)} done · Next up: ${after.name} · ${srText(after)}`, slot.name, e.id); }
      buzz([20, 40, 20]); renderWorkout(); return;
    }
    const moreHere = rows.some(x => !x.setId);
    const nextSlot = slots[wo.idx + 1];
    let label;
    if (moreHere) label = `Next: set ${rows.findIndex(x => !x.setId) + 1} of ${slot.name}`;
    else if (nextSlot) label = `Next up: ${nextSlot.name} · ${srText(nextSlot)}`;
    else label = 'Last set done — finish strong!';
    const wu = C.normKind(r.kind) === 'warmup';
    const secs = wu ? Math.min(60, restSecsFor(e.id)) : restSecsFor(e.id); // short rest after a warm-up
    if (moreHere || nextSlot) startRest(secs, label, slot.name, wu ? null : e.id);
    if (!moreHere && nextSlot) { wo.idx++; save(); }
    buzz([20, 40, 20]);
    renderWorkout();
  }
  function finishWorkoutMode() {
    const wo = activeWorkout(); if (!wo) return;
    const open = woSessionsFor(wo).find(x => !x.ended_at); // v3.7.1 · v3.8.2: finish this workout's own open session, never a kept unfinished session saved beside it
    const s = open || (wo.fresh || wo.resumed || (wo.custom && wo.custom.empty) ? null : todaySession()); // v3.7.1: never re-finish an earlier finished workout
    if (!s || !workingSets(sessionSets(s.id)).length) { // v3.7.0: never overwrite an already-finished session with an empty workout
      askConfirm('End empty workout?', 'No working sets are ticked yet, so nothing will be saved. Discard this empty workout? Earlier finished workouts stay safe.', 'End workout', true).then(ok => {
        if (!ok) return; delete db.meta.workout; save(); closeWorkout(); stopRest(); syncWakeLock(); renderLog();
      });
      return;
    }
    stopRest();
    s.ended_at = nowISO(); s.title = woDay().title;
    { const woS = db.meta.workout; if (woS && woS.started_at && !s.wo_started_at) s.wo_started_at = woS.started_at; }
    s.duration_ms = Math.max(0, new Date(s.ended_at) - new Date(sessionStartFor(s)));
    s.duration = fmtDuration(s.duration_ms);
    wo.showSummary = true; save(); hideRunningNote(); renderLog(); afterWorkoutBackup(); // v3.7.0: immediately update Home ring & streak · v3.8.1: drop the still-running note
    syncWakeLock(); // UPGRADE 2: workout over → release the wake lock
    renderWorkoutSummary();
    confetti();
  }
  function renderWorkoutSummary() {
    const el = $('#workout'); const d = summaryData(); if (!d) return;
    el.innerHTML = `<div class="wo-top"><button type="button" class="icon-btn" id="wo-back" aria-label="Back">${icon('back')}</button><div class="wo-title"><b>Summary</b></div><button type="button" class="icon-btn" data-home aria-label="Home">${icon('home')}</button></div>
      <div class="wo-scroll"><div class="wo-body">${summaryHTML(d)}</div></div>
      <div class="wo-bar" style="grid-template-columns:1fr"><button type="button" class="primary" id="wo-done">${icon('check')}Done</button></div>`;
    const done = () => { const wo = db.meta.workout; if (wo) wo.finished = true; save(); closeWorkout(); syncWakeLock(); };
    el.querySelector('#wo-done').onclick = done;
    el.querySelector('#wo-back').onclick = done;
  }
  $('#workout').addEventListener('click', e => {
    const z = e.target.closest('[data-zoom]'); if (z) { const s = woSlots().find(x => x.id === z.dataset.zoom); openViewer(z.dataset.zoom, s); return; }
    const f = e.target.closest('[data-form]'); if (f) { const s = woSlots().find(x => x.id === f.dataset.form); openFormSheet(f.dataset.form, s); }
  });

  // =====================================================================================
  // v2.0.0: home dashboard, coach (smart progression), workout editing (skip / replace / move / add / drop sets),
  // progress overview + records, library filters / favourites / alternatives, programs + generator,
  // muscle balance, smarter recap. Everything is local maths (core.js / plan.js); no account, no cloud.
  // =====================================================================================
  Object.assign(P, {
    more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
    arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>', arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>', skipf: '<path d="M5 5l9 7-9 7z"/><path d="M18.5 5v14"/>',
    ruler: '<rect x="2.5" y="8" width="19" height="8" rx="2"/><path d="M7 8v3M11 8v4M15 8v3M19 8v4"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    wand: '<path d="M4 20 15 9M14 4v3M19.5 9.5h-3M17.5 5.5l-2 2M9 4.5v2M4.5 9h2"/>',
  });
  const fmtVol = v => (v >= 10000 ? fmtN(Math.round(v / 100) / 10) + 'k' : fmtN(Math.round(v)));
  const signed = (n, unit = '') => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmtN(Math.abs(n))}${unit ? ' ' + unit : ''}`;
  // a past workout's name: what you called it at Finish (v2), else its main muscle groups
  function sessionTitle(sid) {
    const s = db.sessions.find(x => x.id === sid); if (s && s.title) return s.title;
    const g = {}; for (const x of workingSets(sessionSets(sid))) { const i = exGroupInfo(x.exercise_id); if (i.group !== 'other') g[i.label] = (g[i.label] || 0) + 1; }
    const top = Object.entries(g).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
    return top.length ? top.join(' + ') : (mainLifts(sid, 2).join(', ') || 'Workout');
  }
  let prMemo = { key: '', list: [] };
  function prCache() { const k = `${db.meta.rev}|${U()}|${db.sets.length}`; if (prMemo.key !== k) prMemo = { key: k, list: C.prEvents(db.sets, db.sessions, w) }; return prMemo.list; }
  const bwList = () => (db.bodyweight || []).map(b => ({ date: b.date, weight: C.convert(b.weight, b.unit || 'lb', U()) }));

  // ---------------- HOME DASHBOARD ----------------
  function quickActionsHTML() {
    // the big Start / Resume button lives on the card above, so these are the other everyday jobs
    const acts = [['log', 'Quick log'], ['routine', 'New routine'], ['bw', 'Body weight'], ['progress', 'Progress']];
    const ic = { start: iconFill('play'), log: icon('plus'), routine: icon('layers'), add: icon('search'), bw: icon('scale'), progress: icon('chart') };
    return `<div class="qa-row" role="group" aria-label="Quick actions">${acts.map(([k, t]) => `<button type="button" class="qa" data-qa="${k}">${ic[k]}<span>${t}</span></button>`).join('')}</div>`;
  }
  function lastWorkoutCard() {
    const s = completedSessions()[0];
    if (!s) return `<div class="dcard d-last empty" id="d-last"><div class="dc-h"><span class="dc-ic">${icon('dumbbell')}</span><b>Last workout</b></div><p class="fine">Finish your first workout and its highlights show up here.</p></div>`;
    const sets = workingSets(sessionSets(s.id)), vol = C.volumeOf(sets, w);
    const durMs = sessionDurationMs(s);
    const dur = durMs > 0 && durMs < 36000000 ? fmtDuration(durMs) : '';
    const prs = new Set(prCache().filter(p => p.session_id === s.id && (p.type === 'e1rm' || p.type === 'weight')).map(p => p.exercise_id));
    const by = []; for (const x of sets) { let g = by.find(g => g.ex === x.exercise_id); if (!g) by.push(g = { ex: x.exercise_id, sets: [] }); g.sets.push(x); }
    const best = list => list.reduce((a, x) => (C.e1rm(w(x), x.reps) > C.e1rm(w(a), a.reps) ? x : a));
    by.sort((a, b) => C.volumeOf(b.sets, w) - C.volumeOf(a.sets, w)); // v2.1.0: top 3 lifts by volume
    const hl = by.slice(0, 3).map(g => `<li><span>${esc(exById(g.ex)?.name || '')}</span><b>${esc(setLabel(best(g.sets)))}${prs.has(g.ex) ? `<i class="d-pr" title="New record">${icon('trophy')}</i>` : ''}</b></li>`).join('');
    const title = sessionTitle(s.id);
    return `<div class="dcard d-last" id="d-last" role="button" tabindex="0" data-session="${esc(s.id)}" aria-label="Last workout: ${esc(title)}, ${esc(relDays(s.started_at))}. Open it">
      <div class="dc-h"><span class="dc-ic">${icon('dumbbell')}</span><b>Previous workout</b><small>${esc(relDays(s.started_at) === 'today' ? 'Today' : fmtDate(s.started_at, { weekday: 'short', month: 'short', day: 'numeric' }))}</small></div>
      <div class="dc-title">${esc(title)}</div>
      <div class="dc-stats"><span><b>${sets.length}</b>set${sets.length === 1 ? '' : 's'}</span><span><b>${fmtVol(vol)}</b>${U()}</span>${dur ? `<span><b>${esc(dur)}</b>time</span>` : `<span><b>${by.length}</b>move${by.length === 1 ? '' : 's'}</span>`}</div>
      <ul class="dc-hl">${hl}</ul>${by.length > 3 ? `<small class="fine dc-more">+${by.length - 3} more exercise${by.length - 3 > 1 ? 's' : ''}</small>` : ''}</div>`;
  }
  function progressCard() {
    const now = nowDate(), d30 = C.rangeStart('30d', now), d60 = C.rangeStart('30d', new Date(d30 - 864e5));
    const done = completedSessions();
    if (!done.length) return `<div class="dcard d-prog empty" id="d-prog"><div class="dc-h"><span class="dc-ic gold">${icon('chart')}</span><b>Progress</b></div><p class="fine">Records, strength trends and body weight appear after your first finished workout.</p></div>`;
    const cur = C.periodStats(done, db.sets, d30, Infinity, w), before = C.periodStats(done, db.sets, d60, d30, w);
    const prs = prCache().filter(p => p.t >= d30 && p.type === 'e1rm');
    const cnt = {}; const since90 = C.rangeStart('90d', now);
    for (const s of workingSets(db.sets)) if (new Date(s.logged_at).getTime() >= since90) cnt[s.exercise_id] = (cnt[s.exercise_id] || 0) + 1;
    const lifts = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).map(id => ({ id, tr: C.trendSince(liftSeries(id), d30) })).filter(x => x.tr).slice(0, 2);
    const bt = C.bodyTrend(bwList(), now), dW = cur.workouts - before.workouts;
    const row = (label, val, sub, cls = '') => `<li><span>${label}</span><b class="${cls}">${val}${sub ? `<small>${sub}</small>` : ''}</b></li>`;
    const rows = [row('Workouts · 30 days', cur.workouts, before.workouts || cur.workouts ? `${dW > 0 ? '+' : ''}${dW} vs the 30 before` : ''),
      row('New records · 30 days', prs.length, prs.length ? `${new Set(prs.map(p => p.exercise_id)).size} lift${new Set(prs.map(p => p.exercise_id)).size === 1 ? '' : 's'}` : '', prs.length ? 'gold' : '')]
      .concat(lifts.map(l => row(`${esc(exById(l.id)?.name || '')} <small>est. 1RM</small>`, fmtN(l.tr.to), signed(l.tr.delta, U()), l.tr.delta > 0 ? 'up' : l.tr.delta < 0 ? 'down' : '')))
      .concat(bt ? [row('Body weight', `${fmtN(bt.last)} ${U()}`, bt.delta != null ? `${signed(bt.delta)} since ${fmtDate(bt.since + 'T12:00:00', { month: 'short', day: 'numeric' })}` : 'first entry')] : []);
    return `<div class="dcard d-prog" id="d-prog" role="button" tabindex="0" data-qa="progress" aria-label="Progress summary. Open Progress">
      <div class="dc-h"><span class="dc-ic gold">${icon('chart')}</span><b>Progress</b><small>last 30 days</small></div>
      <ul class="dc-rows">${rows.join('')}</ul>${bt ? '' : `<button type="button" class="linkish dc-bw" data-qa="bw">${icon('scale')}Log your body weight</button>`}</div>`;
  }
  // ---------------- v3.6.0 item 8: Home progress strip (finished workouts only, data on this phone, no made-up numbers) ----------------
  function progressData() {
    const done = completedSessions(); if (!done.length) return null;
    const ids = new Set(done.map(s => s.id)), when = new Map(done.map(s => [s.id, s.started_at]));
    const per = new Map(); // exercise → session → top set (heaviest working set; more reps breaks a tie)
    for (const s of db.sets) {
      if (!ids.has(s.session_id) || !C.isWorkingSet(s) || !(+s.weight > 0) || !(+s.reps > 0) || isTimedEx(s.exercise_id)) continue;
      const m = per.get(s.exercise_id) || new Map(); per.set(s.exercise_id, m);
      const cur = m.get(s.session_id), v = w(s);
      if (!cur || v > cur.w || (v === cur.w && +s.reps > cur.r)) m.set(s.session_id, { w: v, r: +s.reps, t: when.get(s.session_id) });
    }
    const lifts = [...per].filter(([id]) => exById(id)).map(([id, m]) => ({ id, name: exById(id).name, pts: [...m.values()].sort((a, b) => a.t.localeCompare(b.t)) }))
      .sort((a, b) => b.pts.length - a.pts.length || b.pts[b.pts.length - 1].t.localeCompare(a.pts[a.pts.length - 1].t)).slice(0, 3);
    const wk0 = C.weekStart(nowDate()), weeks = [];
    for (let i = 5; i >= 0; i--) { const d = new Date(wk0); d.setDate(d.getDate() - 7 * i); weeks.push({ k: d.getTime(), v: 0 }); }
    for (const s of db.sets) {
      if (!ids.has(s.session_id) || !C.isWorkingSet(s)) continue;
      const k = C.weekStart(new Date(when.get(s.session_id))).getTime(), wk = weeks.find(x => x.k === k);
      if (wk) wk.v += w(s) * (+s.reps || 0);
    }
    return { lifts, weeks, workouts: done.length };
  }
  const volShort = v => (v >= 10000 ? fmtN(Math.round(v / 100) / 10) + 'k' : fmtN(Math.round(v)));
  function psSpark(vals, cls) {
    if (vals.length < 2) return '';
    const W = 64, H = 20, lo = Math.min(...vals), hi = Math.max(...vals), n = vals.length - 1;
    const xy = vals.map((v, i) => `${(i / n * (W - 4) + 2).toFixed(1)},${(hi === lo ? H / 2 : H - 2 - (v - lo) / (hi - lo) * (H - 4)).toFixed(1)}`).join(' ');
    return `<svg class="ps-spark ${cls || ''}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><polyline points="${xy}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  function renderProgressStrip() {
    const box = $('#progress-strip'); if (!box) return;
    const d = progressData();
    if (!d) { box.innerHTML = `<div class="ps-empty" id="ps-empty">${icon('chart')}<span><b>Your progress</b><small>Log your first workout to see progress here</small></span></div>`; box.dataset.state = 'empty'; return; }
    box.dataset.state = 'data';
    const lifts = d.lifts.map(l => {
      const last = l.pts[l.pts.length - 1], prev = l.pts[l.pts.length - 2], dl = prev ? Math.round((last.w - prev.w) * 10) / 10 : null;
      const tr = dl == null ? `<small class="ps-d">first time</small>` : dl > 0 ? `<small class="ps-d up">▲ ${fmtN(dl)} ${U()}</small>` : dl < 0 ? `<small class="ps-d dn">▼ ${fmtN(-dl)} ${U()}</small>` : `<small class="ps-d">same as last</small>`;
      const said = dl == null ? 'first time' : dl > 0 ? `up ${fmtN(dl)} ${U()} from last time` : dl < 0 ? `down ${fmtN(-dl)} ${U()} from last time` : 'same as last time';
      return `<button type="button" class="ps-lift" data-ps-lift="${esc(l.id)}" aria-label="${esc(l.name)}: top set ${fmtN(last.w)} ${U()} × ${last.r}, ${said}. Open its chart"><b class="ps-n">${esc(l.name)}</b><span class="ps-top">${fmtN(last.w)}<i>${U()}</i> × ${last.r}</span>${tr}${psSpark(l.pts.slice(-8).map(p => p.w))}</button>`;
    }).join('');
    const vs = d.weeks.map(x => x.v), cur = vs[5], last = vs[4];
    const volTxt = `This week ${volShort(cur)} ${U()}${last ? ` · last week ${volShort(last)} ${U()}` : ''}`;
    box.innerHTML = `<div class="ps-h"><b>Your progress</b><small>${pluralize(d.workouts, 'finished workout')} · on this phone</small></div>
      ${lifts ? `<div class="ps-lifts">${lifts}</div>` : ''}
      <button type="button" class="ps-vol" id="ps-vol" aria-label="Weekly volume, working sets. ${esc(volTxt)}. Open Progress"><span><b>Weekly volume</b><small>${esc(volTxt)}</small></span>${psSpark(vs.slice(vs.findIndex(v => v > 0)), 'vol')}</button>`;
  }
  document.addEventListener('click', e => {
    const l = e.target.closest('[data-ps-lift]'); if (l && exById(l.dataset.psLift)) { go('lift', l.dataset.psLift); return; }
    if (e.target.closest('#ps-vol')) goTab('history');
  });
  function renderDash() {
    const box = $('#dash'); if (!box) return;
    box.innerHTML = lastWorkoutCard(); // v2.1.0: Home keeps one snapshot of the previous workout
  }
  function openBodyWeightSheet() {
    const bt = C.bodyTrend(bwList(), nowDate());
    openSheet('Body weight', `<div class="bw-sheet"><p class="fine" style="margin-top:0">${bt ? `Last: <b>${fmtN(bt.last)} ${U()}</b> · ${esc(fmtDate(bt.date + 'T12:00:00'))}${bt.delta != null ? ` · ${esc(signed(bt.delta, U()))} since ${esc(fmtDate(bt.since + 'T12:00:00', { month: 'short', day: 'numeric' }))}` : ''}` : 'Weigh in at the same time of day for a fair trend.'}</p>
      <div class="bw-big"><input id="bws-in" type="number" inputmode="decimal" step="any" min="0" value="${bt ? fmtNum(bt.last) : ''}" aria-label="Body weight in ${U()}"><span>${U()}</span></div>
      <div class="btn-row"><button type="button" class="secondary" id="bws-cancel">Cancel</button><button type="button" class="primary" id="bws-save">${icon('check')}Save for today</button></div>
      <p class="fine">Stays on this phone. Trends only, no body-fat guesses.</p></div>`, el => {
      const inp = el.querySelector('#bws-in'); setTimeout(() => { try { inp.focus(); inp.select(); } catch (e) { /* ignore */ } }, 60);
      el.querySelector('#bws-cancel').onclick = closeSheet;
      el.querySelector('#bws-save').onclick = () => {
        const v = parseFloat(inp.value); if (!(v > 0 && v < 1500)) { toast('Enter your body weight'); return; }
        const day = C.dayKey(nowDate()); db.bodyweight = db.bodyweight.filter(x => x.date !== day); db.bodyweight.push({ date: day, weight: v, unit: U() });
        save(); ensurePersist(); closeSheet(); renderBodyweight(); rerender(); toast('Body weight saved');
      };
    });
  }
  function dashAction(k) {
    buzz(6);
    if (k === 'start') { startPlannedFromPlan(); return; } // v3.8.2: ask first if an unfinished session exists
    if (k === 'progress') { goTab('history'); return; }
    if (k === 'bw') { openBodyWeightSheet(); return; }
    if (k === 'routine') { goTab('plan'); setTimeout(() => { const b = $('#rt-new'); if (b) b.click(); }, 80); return; }
    if (k === 'add' || k === 'log') { openQuickLog(); const i = $('#new-ex'); setTimeout(() => { try { i.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 320); return; }
  }
  $('#dash').addEventListener('click', e => {
    const q = e.target.closest('[data-qa]'); if (q) { dashAction(q.dataset.qa); return; }
    const s = e.target.closest('[data-session]'); if (s) go('session', s.dataset.session);
  });
  $('#dash').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const c = e.target.closest('.dcard[role="button"]'); if (!c) return; e.preventDefault(); c.click(); });

  // v3.4.2: level, equipment and session history for the shared progressStep helper (no new storage)
  function progressOptsFor(exId) {
    if (!exId) return { unit: U(), level: S().level };
    const lid = libIdFor(exId), meta = lid && C.libMeta ? C.libMeta(lid) : null;
    const eq = (lid && C.EXERCISES[lid] && C.EXERCISES[lid].equipment) || (meta && meta.equipment) || '';
    const today = todaySession(), list = workingSets(setsOf(exId)).filter(s => !today || s.session_id !== today.id);
    const sids = [...new Set(list.map(s => s.session_id))];
    const tops = sids.map(sid => Math.max(0, ...list.filter(s => s.session_id === sid).map(s => +w(s) || 0)));
    const quantum = eq === 'barbell' ? C.loadStep(plateSet(), U()) : undefined;
    return { unit: U(), level: S().level, equipment: eq, liftId: lid || exId, sessions: sids.length, tops, quantum };
  }
  // ---------------- COACH: smart, optional progression ----------------
  function coachFor(exId, target) {
    const e = exById(exId); if (!e || isTimedEx(exId)) return null; // v3.3.0: holds have no weight/rep coaching
    const today = todaySession(), list = workingSets(setsOf(exId)).filter(s => !today || s.session_id !== today.id);
    if (!list.length) return null;
    const sids = [...new Set(list.map(s => s.session_id))], lastSid = sids[sids.length - 1], prevSid = sids[sids.length - 2];
    const pack = sid => list.filter(s => s.session_id === sid).map(s => ({ weight: w(s), reps: s.reps, rpe: s.rpe, rir: s.rir }));
    const sess = db.sessions.find(s => s.id === lastSid), lid = libIdFor(exId);
    const range = e.rep_range || target || (lid ? C.libMeta(lid).reps : null);
    const r = C.smartProgression(Object.assign({ last: pack(lastSid), prev: prevSid ? pack(prevSid) : null, target: range, unit: U(), style: S().prog_style,
      daysSince: sess ? C.daysBetween(sessionDate(sess), nowDate()) : null }, progressOptsFor(exId)));
    return r ? Object.assign(r, { range: C.parseRepTarget(range).max != null ? String(range) : C.DEFAULT_REP_RANGE }) : null;
  }
  const rangeLabel = r => String(r || '').replace('-', '–');
  function coachHTML(slot, sugg) {
    const wo = activeWorkout(), st = (wo.coach || {})[slot.id];
    if (!sugg || st === 'hide') return sugg ? `<button type="button" class="linkish coach-show" id="coach-show">${icon('sparkle')}Show suggestion</button>` : '';
    const lbl = sugg.weight > 0 ? `${fmtN(sugg.weight)} ${U()} × ${sugg.reps}` : `${sugg.reps} reps`;
    const chg = sugg.kind === 'weight' ? 'up' : sugg.kind === 'lighter' ? 'down' : '';
    const kindL = sugg.kind === 'weight' ? 'Add weight' : sugg.kind === 'reps' ? 'Add reps' : sugg.kind === 'lighter' ? 'Reset lighter' : 'Match last time';
    const styleL = { off: 'Off', conservative: 'Careful', normal: 'Normal', aggressive: 'Faster' }[S().prog_style] || 'Normal';
    const ed = st === 'edit' && wo.coachEdit && wo.coachEdit[slot.id], edL = ed ? (ed.w > 0 ? `${fmtN(ed.w)} ${U()} × ${ed.r}` : `${ed.r} reps`) : '';
    return `<div class="coach ${chg}" id="wo-coach" role="status"><div class="coach-top"><span class="pg-ic">${icon(sugg.kind === 'weight' ? 'chart' : 'target')}</span><span class="coach-h"><small>Coach · ${esc(kindL)}</small><b>Today: ${esc(lbl)}</b></span><button type="button" class="icon-btn coach-x" id="coach-hide" aria-label="Dismiss the suggestion">${icon('x')}</button></div>
      ${sugg.why ? `<p class="coach-why" id="coach-why"><b>Why:</b> ${esc(sugg.why)}.</p>` : ''}
      <div class="coach-btns three"><button type="button" class="${st === 'last' || st === 'edit' ? 'secondary' : 'primary'}" id="coach-use" aria-pressed="${st !== 'last' && st !== 'edit'}">${icon('check')}Use ${esc(lbl)}</button><button type="button" class="${st === 'edit' ? 'primary' : 'secondary'}" id="coach-edit" aria-pressed="${st === 'edit'}" aria-label="Edit today’s target">${icon('sliders')}${ed ? esc(edL) : 'Edit'}</button><button type="button" class="${st === 'last' ? 'primary' : 'secondary'}" id="coach-last" aria-pressed="${st === 'last'}">${icon('copy')}Same as last time</button></div>
      <p class="coach-t" id="coach-t">${esc(sugg.text)}</p>
      <small class="fine coach-f">Optional suggestion, not medical advice. Rep range ${esc(rangeLabel(sugg.range))} · <button type="button" class="linkish" id="coach-range">change</button> · style: ${esc(styleL)}</small></div>`;
  }
  // v2.5.0: Edit the coach's target (weight × reps) for today's remaining working sets
  function openCoachEdit(slot) {
    const r0 = woRowsFor(slot), sugg = r0.sugg; if (!sugg) return;
    const wo = activeWorkout(), cur = (wo.coachEdit || {})[slot.id] || { w: sugg.weight, r: sugg.reps };
    const step = U() === 'kg' ? 2.5 : 5;
    openSheet(`Today’s target · ${slot.name}`, `<div class="ce-sheet"><p class="fine" style="margin-top:0">Coach suggests <b>${esc(sugg.weight > 0 ? `${fmtN(sugg.weight)} ${U()} × ${sugg.reps}` : `${sugg.reps} reps`)}</b>. Set your own for the sets you haven’t done yet.</p>
      <div class="ce-grid"><div class="ce-f"><small>Weight (${U()})</small><div class="ce-step"><button type="button" data-ce="w" data-d="-1" aria-label="Less weight">−</button><input id="ce-w" type="number" inputmode="decimal" step="any" min="0" value="${fmtNum(cur.w)}" aria-label="Target weight in ${U()}"><button type="button" data-ce="w" data-d="1" aria-label="More weight">+</button></div></div>
      <div class="ce-f"><small>Reps</small><div class="ce-step"><button type="button" data-ce="r" data-d="-1" aria-label="Fewer reps">−</button><input id="ce-r" type="number" inputmode="numeric" min="1" value="${cur.r}" aria-label="Target reps"><button type="button" data-ce="r" data-d="1" aria-label="More reps">+</button></div></div></div>
      <div class="btn-row"><button type="button" class="secondary" id="ce-cancel">Cancel</button><button type="button" class="primary" id="ce-save">${icon('check')}Use this target</button></div></div>`, el => {
      const wi = el.querySelector('#ce-w'), ri = el.querySelector('#ce-r');
      el.querySelectorAll('[data-ce]').forEach(b => b.onclick = () => { const inp = b.dataset.ce === 'w' ? wi : ri, d = +b.dataset.d, v = parseFloat(inp.value) || 0; inp.value = b.dataset.ce === 'w' ? fmtNum(Math.max(0, Math.round((v + d * step) * 100) / 100)) : Math.max(1, Math.round(v + d)); buzz(5); });
      el.querySelector('#ce-cancel').onclick = closeSheet;
      el.querySelector('#ce-save').onclick = () => {
        const wv = Math.max(0, parseFloat(wi.value) || 0), rv = Math.max(1, Math.round(parseFloat(ri.value) || 0));
        if (!(rv > 0) || wv > 5000) { toast('Enter a weight and reps'); return; }
        const w2 = activeWorkout(); w2.coachEdit = Object.assign({}, w2.coachEdit || {}, { [slot.id]: { w: wv, r: rv } });
        const rows = woRowsFor(slot).rows; rows.forEach(r => { if (r.setId || C.normKind(r.kind) === 'warmup') return; r.w = wv; r.r = rv; r.u = U(); });
        w2.rows = w2.rows || {}; w2.rows[slot.id] = rows;
        w2.coach = w2.coach || {}; w2.coach[slot.id] = 'edit'; save(); closeSheet(); buzz(8); renderWorkout();
        toast(`Target set: ${wv > 0 ? `${fmtN(wv)} ${U()} × ` : ''}${rv}${wv > 0 ? '' : ' reps'}`, null, null, 1800);
      };
    });
  }
  function openRepRange(exId, after) {
    const ex = exById(exId); if (!ex) return;
    const lid = libIdFor(exId), sug = lid ? C.libMeta(lid).reps : '8-12', cur = ex.rep_range || '';
    const opts = ['3-5', '4-6', '5-8', '6-8', '6-10', '8-10', '8-12', '10-12', '10-15', '12-15', '15-20'];
    openSheet(`Rep range · ${ex.name}`, `<div class="rr-sheet"><p class="fine" style="margin-top:0">The coach adds weight once every working set reaches the top of this range. Suggested for this exercise: <b>${esc(rangeLabel(sug))}</b>.</p>
      <div class="rest-grid">${opts.map(o => `<button type="button" class="rg${o === cur ? ' on' : ''}" data-rr="${o}" aria-pressed="${o === cur}">${rangeLabel(o)}</button>`).join('')}</div>
      <div class="btn-row"><button type="button" class="secondary" id="rr-plan"${cur ? '' : ' disabled'}>Use the plan’s range</button><button type="button" class="primary" id="ok">Done</button></div></div>`, el => {
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-rr],#rr-plan,#ok'); if (!b) return;
        if (b.id === 'ok') { closeSheet(); after && after(); return; }
        if (b.id === 'rr-plan') delete ex.rep_range; else ex.rep_range = C.normRepRange(b.dataset.rr) || undefined;
        if (!ex.rep_range) delete ex.rep_range;
        save(); buzz(6); closeSheet(); after && after(); toast(ex.rep_range ? `${ex.name}: ${rangeLabel(ex.rep_range)} reps` : `${ex.name} follows the plan’s range`, null, null, 1600);
      });
    });
  }
  // fill the open (un-ticked) work rows from the suggestion or from last time
  function coachApply(slot, rows, prev, how) {
    const wo = activeWorkout(); wo.coach = wo.coach || {};
    const sugg = how === 'use' ? woRowsFor(slot).sugg : null; let k = 0;
    rows.forEach(r => {
      if (r.setId || C.normKind(r.kind) === 'warmup') return;
      if (how === 'use' && sugg) { r.w = sugg.weight; r.r = sugg.reps; }
      else if (how === 'last' && prev.length) { const p = prev[k] || prev[prev.length - 1]; r.w = w(p); r.r = p.reps; }
      r.u = U(); k++;
    });
    wo.coach[slot.id] = how; save(); buzz(8); renderWorkout();
  }

  // ---------------- WORKOUT EDITING (today only; plan + history untouched) ----------------
  function woEnsureCustom() {
    const wo = activeWorkout(); if (!wo) return null;
    if (!wo.custom) { const day = woDay(); wo.custom = { title: day.title, edited: true, exercises: (day.exercises || []).map(e => ({ id: e.id, name: e.name, sets: e.sets, reps: e.reps, superset: e.superset || null })) }; }
    return wo.custom;
  }
  const isSkipped = slot => { const wo = activeWorkout(); return !!(wo && wo.skip && wo.skip[slot.id]); };
  function openWoMenu(i) {
    const slots = woSlots(), slot = slots[i]; if (!slot) return;
    const e = dbExFor(slot), logged = woDoneFor(slot), ex = e || null;
    const rr = (ex && ex.rep_range) || slot.reps;
    const item = (k, ic, t, sub, dis) => `<button type="button" class="wm-item" data-wm="${k}"${dis ? ' disabled' : ''}><span class="wm-ic">${icon(ic)}</span><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
    openSheet(slot.name, `<div class="wo-menu" id="wo-menu-sheet">
      ${item('replace', 'swap', 'Smart swap', 'Same muscle and movement · today only or for good')}
      ${heavyBarbell(slot) ? item('warmup', 'flame', '+ Warm-up sets', 'Ramp sets that scale with your weight') : ''}
      ${item('skip', 'skipf', isSkipped(slot) ? 'Un-skip' : 'Skip for today', isSkipped(slot) ? 'Bring it back into today’s workout' : 'Move on; it won’t count as missed')}
      ${item('up', 'arrowUp', 'Move earlier', '', i === 0)}${item('down', 'arrowDown', 'Move later', '', i === slots.length - 1)}
      ${item('add', 'plus', 'Add an exercise after this', '')}
      ${item('remove', 'trash', 'Remove from today', logged ? 'Has logged sets, so it stays' : 'Only today’s list changes', !!logged)}
      ${item('range', 'ruler', `Rep range: ${esc(rangeLabel(rr))}`, 'What the coach aims for')}
      ${item('ql', 'dumbbell', 'Open in Quick log', 'One set at a time, any exercise')}
      <p class="fine">Changes apply to today’s workout only. Your plan, routines and history stay the same.</p></div>`, el => {
      el.addEventListener('click', ev => {
        const b = ev.target.closest('[data-wm]'); if (!b || b.disabled) return;
        const k = b.dataset.wm, wo = activeWorkout();
        if (k === 'replace') { openExPicker(`Swap ${slot.name}`, libIdFor((e || {}).id) || (C.EXERCISES[slot.id] ? slot.id : null), id => setTimeout(() => whenIdle(() => askSwapScope(i, id)), 30)); return; }
        if (k === 'warmup') { closeSheet(); const r2 = woRowsFor(slot).rows; woAddWarmups(slot, r2); return; }
        if (k === 'ql') { closeSheet(); const ex = ensureExercise(slot); save(); closeWorkout('silent'); setTimeout(() => openQuickLog(ex.id), 60); return; }
        if (k === 'add') { openExPicker('Add an exercise', null, id => woInsert(i + 1, id)); return; }
        if (k === 'range') { const mine = ensureExercise(slot); save(); openRepRange(mine.id, () => renderWorkout()); return; }
        closeSheet();
        if (k === 'skip') {
          wo.skip = wo.skip || {}; if (wo.skip[slot.id]) delete wo.skip[slot.id]; else { wo.skip[slot.id] = true; const j = slots.findIndex((s, n) => n > i && !isSkipped(s) && woDoneFor(s) < (+s.sets || 0)); if (j >= 0) wo.idx = j; else if (i + 1 < slots.length) wo.idx = i + 1; }
          save(); renderWorkout(); toast(wo.skip[slot.id] ? `Skipped ${slot.name} for today` : `${slot.name} is back`, null, null, 1600); return;
        }
        const cu = woEnsureCustom();
        if (k === 'up' || k === 'down') { const j = k === 'up' ? i - 1 : i + 1; const t = cu.exercises[i]; cu.exercises[i] = cu.exercises[j]; cu.exercises[j] = t; wo.idx = j; save(); renderWorkout(); renderLog(); buzz(8); return; }
        if (k === 'remove') { cu.exercises.splice(i, 1); if (!cu.exercises.length) { delete wo.custom; } wo.idx = Math.max(0, Math.min(i, woSlots().length - 1)); save(); renderWorkout(); renderLog(); toast(`Removed ${slot.name} from today`, null, null, 1600); }
      });
    });
  }
  function exPickRow(id, sub) {
    const lib = C.EXERCISES[id], mine = exById(id), it = lib ? C.hydrateItem({ id, sets: 3, reps: C.libMeta(id).reps }) : null;
    const name = (mine && mine.name) || (lib && lib.name) || 'Exercise';
    return `<button type="button" class="lib-item" data-pick="${esc(id)}">${it ? formAnim(it, 'sm', false) : `<span class="anim sm ph">${icon('dumbbell')}</span>`}<span><b>${esc(name)}</b><small>${esc(sub || (lib ? (lib.muscles || []).join(' · ') : 'Your exercise'))}</small></span></button>`;
  }
  function openExPicker(title, libId, onPick) {
    const alts = libId ? C.smartSwaps(libId, 8) : []; // v2.1.0: same primary muscle + movement first
    openSheet(title, `<div class="ex-picker">${alts.length ? `<div class="sec-head" style="margin-top:0"><h3>Smart swaps</h3><small>${esc(C.PATTERN_LABEL[C.patternOf(libId)] || 'similar muscles')}</small></div><div class="lib-list" id="xp-alts">${alts.map(a => exPickRow(a.id, `${a.why === 'best' ? '★ Same muscle & movement' : a.why === 'pattern' ? 'Same movement' : 'Similar muscles'} · ${C.libMeta(a.id).equipLabel}`)).join('')}</div>` : ''}
      <div class="add-row"><i data-icon="search" class="add-ico"></i><input id="xp-q" type="search" placeholder="Search all exercises…" autocomplete="off" aria-label="Search exercises"></div><div class="lib-list" id="xp-list"></div></div>`, el => {
      const draw = () => {
        const q = el.querySelector('#xp-q').value.trim();
        const hits = C.searchExercises(q, db.exercises, C.libraryList(), 30);
        const ids = []; (hits.mine || []).forEach(h => ids.push(h.e.id)); (hits.lib || []).forEach(h => { if (!ids.includes(h.e.id)) ids.push(h.e.id); });
        const list = q ? ids : C.libraryList().filter(e => !C.libMeta(e.id).stretch && e.muscle !== 'cardio').map(e => e.id);
        el.querySelector('#xp-list').innerHTML = list.slice(0, 60).map(id => exPickRow(id)).join('') || `<p class="fine">No matches. Add your own exercise from Quick log.</p>`;
      };
      el.querySelector('#xp-q').addEventListener('input', draw); draw();
      el.addEventListener('click', ev => { const b = ev.target.closest('[data-pick]'); if (!b) return; closeSheet(); onPick(b.dataset.pick); });
    });
  }
  function slotFromId(id, like) {
    const lib = C.EXERCISES[id], mine = exById(id);
    if (lib) ensureExercise({ id, name: lib.name });
    return { id, name: (mine && mine.name) || (lib && lib.name) || 'Exercise', sets: like ? like.sets : 3, reps: like && like.reps ? like.reps : lib ? C.libMeta(id).reps : '8-12', superset: like ? like.superset || null : null };
  }
  function woReplace(i, id) {
    const cu = woEnsureCustom(), old = cu.exercises[i]; if (!old) return;
    if (cu.exercises.some((x, n) => n !== i && x.id === id)) { toast('That exercise is already in today’s workout'); return; }
    const oldSlot = woSlots()[i];
    cu.exercises[i] = slotFromId(id, old); activeWorkout().idx = i; save(); renderWorkout(); renderLog();
    toast(`Swapped ${oldSlot ? oldSlot.name : 'it'} for ${cu.exercises[i].name} today. History for both is kept.`, null, null, 2600);
  }
  function woInsert(at, id) {
    const cu = woEnsureCustom();
    if (cu.exercises.some(x => x.id === id)) { toast('That exercise is already in today’s workout'); return; }
    cu.exercises.splice(at, 0, slotFromId(id, null)); activeWorkout().idx = at; save(); renderWorkout(); renderLog();
    toast(`Added ${cu.exercises[at].name}`, null, null, 1600);
  }

  // ---------------- PROGRESS (History tab) ----------------
  let progRange = '30d';
  const RANGE_LBL = { '7d': '7 days', '30d': '30 days', '90d': '90 days', '6m': '6 months', '1y': '1 year', all: 'all time' };
  function barsSVG(vals, labels, o = {}) {
    const W = 340, H = o.H || 120, B = 20, T = 14, n = vals.length, mx = Math.max(1, ...vals), bw = (W - 8) / n;
    const bars = vals.map((v, i) => { const h = Math.round((H - B - T) * v / mx), x = 4 + i * bw + bw * 0.18, y = H - B - h;
      return `<rect x="${x.toFixed(1)}" y="${y}" width="${(bw * 0.64).toFixed(1)}" height="${Math.max(h, v ? 2 : 0)}" rx="3" class="${i === n - 1 ? 'cur' : ''}"><title>${esc(labels[i])}: ${esc(o.fmt ? o.fmt(v) : v)}</title></rect>${v && (n <= 12 || i === n - 1) ? `<text x="${(x + bw * 0.32).toFixed(1)}" y="${y - 3}" text-anchor="middle" class="bv">${esc(o.short ? o.short(v) : v)}</text>` : ''}`; }).join('');
    const ticks = labels.map((l, i) => (n <= 8 || i % Math.ceil(n / 6) === 0 || i === n - 1) ? `<text x="${(4 + i * bw + bw / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" class="bl">${esc(l)}</text>` : '').join('');
    return `<svg viewBox="0 0 ${W} ${H}" class="bars-svg" role="img" aria-label="${esc(o.label || '')}">${bars}${ticks}</svg>`;
  }
  function lineSVG(pts, o = {}) { // [{t, v}] small trend line (body weight, measurements)
    const W = 340, H = o.H || 110, L = 6, R = 6, T = 14, Bm = 18; if (pts.length < 2) return '';
    const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1, vs = pts.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), pad = Math.max(0.5, (hi - lo) * 0.15);
    const X = t => L + (W - L - R) * (t - t0) / Math.max(1, t1 - t0), Y = v => T + (H - T - Bm) * (1 - (v - lo + pad) / (hi - lo + 2 * pad));
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' ');
    const last = pts[pts.length - 1];
    return `<svg viewBox="0 0 ${W} ${H}" class="line-svg" role="img" aria-label="${esc(o.label || '')}"><path d="${d}" class="ln"/>${pts.map(p => `<circle cx="${X(p.t).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="2.6" class="pt"/>`).join('')}
      <text x="${L}" y="${H - 4}" class="bl">${esc(fmtDate(t0, { month: 'short', day: 'numeric' }))}</text><text x="${W - R}" y="${H - 4}" text-anchor="end" class="bl">${esc(fmtDate(last.t, { month: 'short', day: 'numeric' }))}</text>
      <text x="${(X(last.t) - 4).toFixed(1)}" y="${(Y(last.v) - 7).toFixed(1)}" text-anchor="end" class="bv">${esc(fmtN(last.v))}${o.unit ? ' ' + esc(o.unit) : ''}</text></svg>`;
  }
  const PR_LBL = { e1rm: 'Est. 1RM', weight: 'Heaviest', volume: 'Volume', reps: 'Rep record' };
  function renderProgress() {
    const now = nowDate(), from = C.rangeStart(progRange, now), done = completedSessions();
    $$('#prog-range button').forEach(b => { const on = b.dataset.r === progRange; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    const st = C.periodStats(done, db.sets, from, Infinity, w);
    const firstT = done.length ? new Date(done[done.length - 1].started_at).getTime() : now.getTime();
    const weeksIn = Math.max(1, Math.min((now - Math.max(from, firstT)) / 6048e5, progRange === 'all' ? 1e9 : C.RANGES[progRange] / 7));
    // v3.0.0: say exactly which days the numbers cover, and when your data starts later than the range
    const dShort = t => fmtDate(t, { month: 'short', day: 'numeric' }), span = $('#prog-span');
    const startT = Math.max(from, done.length ? firstT : now.getTime()), spanDays = Math.max(1, Math.round((now - startT) / 864e5) + 1);
    if (span) span.textContent = !done.length ? `${RANGE_LBL[progRange]} · no finished workouts yet`
      : (from && from >= firstT) ? `${dShort(from)} – ${dShort(now)} · ${RANGE_LBL[progRange]}`
      : progRange === 'all' ? `${dShort(firstT)} – ${dShort(now)} · all time` : `${dShort(firstT)} – ${dShort(now)} · your data starts ${dShort(firstT)}, so this is less than ${RANGE_LBL[progRange]}`;
    const days = new Set(); for (const x of done) { const t = new Date(x.started_at).getTime(); if (t >= from && db.sets.some(y => y.session_id === x.id)) days.add(C.dayKey(x.started_at)); }
    const perWk = progRange === '7d' ? `<div class="stat"><b>${days.size}</b><small>day${days.size === 1 ? '' : 's'} trained</small></div>`
      : spanDays < 14 ? `<div class="stat"><b>${days.size}</b><small>day${days.size === 1 ? '' : 's'} trained</small></div>`
      : `<div class="stat"><b>${st.workouts ? fmtN(Math.round(st.workouts / weeksIn * 10) / 10) : 0}</b><small>per week</small></div>`;
    $('#hist-stats').innerHTML = `<div class="stat"><b>${st.workouts}</b><small>workout${st.workouts === 1 ? '' : 's'}</small></div><div class="stat"><b>${st.sets}</b><small>working set${st.sets === 1 ? '' : 's'}</small></div><div class="stat"><b>${fmtVol(st.volume)}</b><small>${U()} lifted</small></div>` + perWk;
    const box = $('#prog-over'); if (!box) return;
    if (!done.length) { box.innerHTML = `<div class="empty-msg"><span class="em-ic">${icon('chart')}</span><b>Your progress lives here</b>Finish a workout to see weekly charts, records and trends.</div>`; return; }
    const weeks = progRange === '7d' ? 4 : progRange === '30d' ? 8 : progRange === '90d' ? 13 : progRange === '6m' ? 26 : progRange === '1y' ? 52 : Math.max(8, Math.min(104, Math.ceil((now - firstT) / 6048e5) + 1));
    const wc = C.weeklyCounts(done.map(s => s.started_at), weeks, now), doneIds = new Set(done.map(s => s.id));
    if (wc.length && (S().week_start == null || +S().week_start === 1)) wc[wc.length - 1].count = C.getWorkoutsThisWeek(done, S().week_start, now); // v3.7.1: this week = same helper as Home
    const wv = C.weeklyVolume(db.sets.filter(s => doneIds.has(s.session_id)), done, weeks, now, w);
    const wl = wc.map(x => fmtDate(x.start, { month: 'numeric', day: 'numeric' }));
    const goal = S().weekly_target || 3, hit = wc.filter(x => x.count >= goal).length;
    const prs = prCache().filter(p => p.t >= from && doneIds.has(p.session_id)).slice().reverse();
    const prRows = prs.filter(p => p.type !== 'volume').slice(0, 8).map(p => `<button type="button" class="pr-row" data-lift="${esc(p.exercise_id)}"><span class="pr-ic">${icon('trophy')}</span><span><b>${esc(exById(p.exercise_id)?.name || '')}</b><small>${PR_LBL[p.type]} · ${esc(fmtDate(p.t, { month: 'short', day: 'numeric' }))}</small></span><span class="r">${p.type === 'reps' ? `${fmtN(p.weight)}×${p.reps}` : p.type === 'e1rm' ? `${fmtN(p.value)} ${U()}` : `${fmtN(p.weight)}×${p.reps}`}<small>${p.type === 'reps' ? `was ×${p.prev}` : p.prev ? `was ${fmtN(p.prev)}` : ''}</small></span></button>`).join('');
    const bw = bwList().map(b => ({ t: new Date(b.date + 'T12:00:00').getTime(), v: b.weight })).filter(p => p.t >= from).sort((a, b) => a.t - b.t);
    const bt = C.bodyTrend(bwList(), now);
    const meas = (db.measurements || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    const mu = S().meas_unit === 'cm' ? 'cm' : 'in';
    const mRows = C.MEAS_KEYS.map(k => { const tr = C.measureTrend(meas, k, mu); return tr ? `<li><span>${cap(k)}</span><b>${fmtN(tr.last)} ${mu}${tr.firstDelta != null ? `<small>${signed(tr.firstDelta)} since ${esc(fmtDate(tr.points[0].date + 'T12:00:00', { month: 'short', day: 'numeric' }))}</small>` : ''}</b></li>` : ''; }).join('');
    box.innerHTML = `<div class="card pg-card"><div class="pg-h"><b>Workouts per week</b><small>last ${weeks} weeks · goal ${goal} · hit ${hit}</small></div>${barsSVG(wc.map(x => x.count), wl, { label: 'Workouts per week', fmt: v => pluralize(v, 'workout') })}</div>
      <div class="card pg-card"><div class="pg-h"><b>Volume per week</b><small>last ${weeks} weeks · ${U()} · working sets</small></div>${barsSVG(wv.map(x => x.volume), wl, { label: 'Training volume per week', fmt: v => fmtN(v) + ' ' + U(), short: v => fmtVol(v) })}</div>
      <div class="card pg-card" id="pg-records"><div class="pg-h"><b>Records</b><small>${prs.length ? `${prs.filter(p => p.type === 'e1rm').length} est. 1RM records · ${RANGE_LBL[progRange]}` : RANGE_LBL[progRange]}</small></div>${prRows || `<p class="fine">No new records in ${RANGE_LBL[progRange]}. Your first workout of each lift is its baseline; beat it to set a record.</p>`}</div>
      <div class="card pg-card" id="pg-body"><div class="pg-h"><b>Body</b><small>${bt ? `${fmtN(bt.last)} ${U()}${bt.perWeek != null ? ` · ${signed(bt.perWeek)} per week` : ''}` : 'no entries yet'}</small></div>${bw.length >= 2 ? lineSVG(bw, { label: `Body weight trend in ${U()}`, unit: U() }) : `<p class="fine">${bt ? 'Log a few more weigh-ins to see a trend line.' : 'Log your weight to see a trend.'}</p>`}
        ${mRows ? `<ul class="dc-rows">${mRows}</ul>` : ''}<button type="button" class="pill-btn" data-qa="bw">${icon('scale')}Log body weight</button></div>`;
  }
  $('#prog-range').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; progRange = b.dataset.r; buzz(6); renderProgress(); });
  $('#prog-over').addEventListener('click', e => { const l = e.target.closest('[data-lift]'); if (l) { go('lift', l.dataset.lift); return; } const q = e.target.closest('[data-qa]'); if (q) dashAction(q.dataset.qa); });
  function renderLiftRecords() {
    const box = $('#lift-records'); if (!box) return;
    const r = liftId ? C.liftRecords(setsOf(liftId), db.sessions, w) : null;
    if (!r) { box.innerHTML = ''; return; }
    const d = x => (x && x.at ? fmtDate(x.at, { month: 'short', day: 'numeric' }) : '');
    box.innerHTML = `<div class="rec-grid" aria-label="All-time records">
      <div class="rec"><small>Heaviest</small><b>${fmtN(r.heaviest.weight)}<i>× ${r.heaviest.reps}</i></b><span>${esc(d(r.heaviest))}</span></div>
      <div class="rec"><small>Best est. 1RM</small><b>${fmtN(r.e1rm.value)}</b><span>${fmtN(r.e1rm.weight)}×${r.e1rm.reps} · ${esc(d(r.e1rm))}</span></div>
      <div class="rec"><small>Most reps</small><b>${r.mostReps.reps}<i>@ ${fmtN(r.mostReps.weight)}</i></b><span>${esc(d(r.mostReps))}</span></div>
      <div class="rec"><small>Best session</small><b>${fmtVol(r.volume.value)}</b><span>${U()} · ${esc(d(r.volume))}</span></div></div>`;
  }

  // ---------------- LIBRARY: filters, favourites, alternatives ----------------
  const LF = { equipment: '', type: '', level: '', favs: false, move: '' }; // v3.1.0: + movement category
  const favs = () => (Array.isArray(S().favs) ? S().favs : []);
  const isFav = id => favs().includes(id);
  function toggleFav(id) { const f = favs().slice(), i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else f.push(id); S().favs = f; save(); buzz(6); return i < 0; }
  function renderLibFilters() {
    const box = $('#lib-filters'); if (!box) return;
    const sel = (k, label, opts) => `<label class="lf"><span class="sr-only">${label}</span><select data-lf="${k}" aria-label="${label}">${opts.map(([v, t]) => `<option value="${v}"${LF[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    box.innerHTML = sel('equipment', 'Equipment', [['', 'Any equipment'], ['barbell', 'Barbell'], ['dumbbell', 'Dumbbell'], ['machine', 'Machine'], ['cable', 'Cable'], ['bodyweight', 'Body weight'], ['kettlebell', 'Kettlebell'], ['band', 'Band'], ['ez-bar', 'EZ bar'], ['home', 'Home friendly']])
      + sel('type', 'Type', [['', 'Any type'], ['compound', 'Compound'], ['isolation', 'Isolation'], ['posture', 'Posture & Stretch'], ['stretch', 'Stretch & mobility'], ['plyo', 'Jumps & plyometrics'], ['olympic', 'Olympic lifts']])
      + sel('level', 'Level', [['', 'Any level'], ['1', 'Beginner'], ['2', 'Up to intermediate']])
      + sel('move', 'Movement', [['', 'Any movement']].concat(Object.entries(C.MOVE_LABEL)))
      + `<button type="button" class="chip fav-chip${LF.favs ? ' on' : ''}" id="lf-favs" aria-pressed="${LF.favs}">${icon('star')}Favourites${favs().length ? ` · ${favs().length}` : ''}</button>`
      + (libFiltersOn() ? `<button type="button" class="chip lf-clear" id="lf-clear">${icon('x')}Clear all</button>` : '');
    box.querySelectorAll('select').forEach(x => x.classList.toggle('on', !!x.value));
  }
  $('#lib-filters') && $('#lib-filters').addEventListener('change', e => { const s = e.target.closest('[data-lf]'); if (!s) return; LF[s.dataset.lf] = s.value; renderLibrary($('#lib-search').value); });
  const libFiltersOn = () => !!(LF.equipment || LF.type || LF.level || LF.move || LF.favs || libMuscle || ($('#lib-search') && $('#lib-search').value.trim()));
  function clearLibFilters() { Object.assign(LF, { equipment: '', type: '', level: '', move: '', favs: false }); libMuscle = ''; if ($('#lib-search')) $('#lib-search').value = ''; renderLibChips(); renderLibrary(''); if (typeof renderLibAi === 'function') renderLibAi(''); }
  $('#lib-filters') && $('#lib-filters').addEventListener('click', e => { if (e.target.closest('#lf-clear')) { clearLibFilters(); buzz(6); const q = $('#lib-search'); if (q) q.focus({ preventScroll: true }); return; } if (!e.target.closest('#lf-favs')) return; LF.favs = !LF.favs; renderLibFilters(); renderLibrary($('#lib-search').value); });
  function favButtonHTML(id) { const on = isFav(id); return `<button type="button" class="pill-btn fav-btn${on ? ' on' : ''}" id="exd-fav" data-fav="${esc(id)}" aria-pressed="${on}">${icon('star')}${on ? 'Favourite' : 'Add to favourites'}</button>`; }
  // v3.3.0: Posture & Stretch: "good for" tags + a gentle safety note on every one
  function postureSafetyHTML(libId) {
    const e = C.EXERCISES[libId] || {};
    return `${(e.tags || []).length ? `<h4>Good for</h4><div class="alt-chips post-tags" id="exd-tags">${e.tags.slice(0, 8).map(t => `<span class="chip tag">${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="post-safe" id="exd-post-safe" role="note"><b>${icon('info')}Go gently</b><p>${esc(e.safety || '')}</p><p>${esc(C.POSTURE_SAFETY)}</p></div>`;
  }
  function postureGuideHTML(libId) {
    const e = C.EXERCISES[libId] || {};
    return `<div class="tg-kind full" id="tg-kind">${icon('check')}Posture &amp; stretch guide</div>
      <details class="exd-more exd-steps" open><summary>How to do it, step by step</summary><ol class="cues steps" id="exd-steps">${(e.cues || []).map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>
      <p class="fine" id="tg-hold">${e.timed ? `Hold for about ${esc(C.libMeta(libId).reps.replace('s', ' seconds'))}, breathing slowly. Log it as seconds held x sets.` : `Aim for ${esc(C.libMeta(libId).reps)} slow reps.`}</p>`;
  }
  function exDetailExtraHTML(libId) {
    const m = C.libMeta(libId); if (!m) return '';
    const alts = C.alternativesFor(libId, 5);
    return `<dl class="exd-facts exd-meta"><div><dt>Level</dt><dd id="exd-level">${esc(m.levelName)}</dd></div><div><dt>Type</dt><dd id="exd-type">${esc(cap(m.type))}</dd></div><div><dt>${m.timed ? 'Hold' : 'Rep range'}</dt><dd id="exd-reps">${esc(/s$|min/.test(m.reps) ? m.reps : rangeLabel(m.reps) + ' reps')}</dd></div></dl>
      <div class="exd-favrow">${favButtonHTML(libId)}</div>
      ${alts.length ? `<h4>Alternatives</h4><div class="alt-chips" id="exd-alts">${alts.map(a => `<button type="button" class="chip" data-alt="${esc(a.id)}">${esc(a.name)}<small>${esc(C.libMeta(a.id).equipLabel)}</small></button>`).join('')}</div>` : ''}
      ${(C.EXERCISES[libId] || {}).post ? postureSafetyHTML(libId) : '<p class="fine exd-safe">Warm up first, use a weight you can control for every rep, and stop if you feel sharp pain. These are general training tips, not medical advice.</p>'}`;
  }
  document.addEventListener('click', e => {
    const f = e.target.closest('#exd-fav'); if (f) { const on = toggleFav(f.dataset.fav); f.outerHTML = favButtonHTML(f.dataset.fav); toast(on ? 'Added to favourites' : 'Removed from favourites', null, null, 1400); renderLibFilters(); if (NAV.view === 'plan') renderLibrary($('#lib-search').value); return; }
    const a = e.target.closest('#exd-alts [data-alt]'); if (a) { const id = a.dataset.alt; closeSheet(); setTimeout(() => openFormSheet(id), 60); }
  });

  // ---------------- PROGRAMS (Plan tab): ready programs + a local generator ----------------
  let progFilter = 'all'; // v2.2.0: 14 programs → filter by level / home
  const PROG_FILTERS = [['all', 'All'], ['1', 'Beginner'], ['2', 'Intermediate'], ['3', 'Advanced'], ['home', 'Home']];
  const progEquip = p => p.equip === 'home' ? 'Home' : p.equip === 'bodyweight' ? 'No equipment' : 'Gym';
  function renderPrograms() {
    const box = $('#programs'); if (!box) return;
    const list = C.PROGRAMS.filter(p => progFilter === 'all' || (progFilter === 'home' ? p.equip !== 'gym' : String(p.level) === progFilter));
    box.innerHTML = `<div class="seg wrap pg-filter" id="pg-filter" role="radiogroup" aria-label="Show programs">${PROG_FILTERS.map(([k, t]) => `<button type="button" data-pf="${k}" role="radio" aria-checked="${k === progFilter}" class="${k === progFilter ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="pg-list">${list.map(p => `<button type="button" class="prog-card" data-prog="${p.key}"><span class="pc-days">${p.days}<small>days</small></span><span class="t"><b>${esc(p.name)}</b><small>${esc(p.blurb)}</small><span class="pc-tags"><i>${esc(C.LEVELS[p.level])}</i><i>${progEquip(p)}</i>${p.block ? `<i class="pc-blk">${icon('layers')}${esc(C.BLOCK_TEMPLATES[p.block].short || C.BLOCK_TEMPLATES[p.block].name.split(' (')[0])} block</i>` : ''}</span></span><span class="chev">${icon('right')}</span></button>`).join('')}</div>
      <button type="button" class="secondary wide" id="pg-gen">${icon('wand')}Build my own program</button>`;
  }
  const progName = (p, d) => `${p.name.split(' · ')[0]} · ${d.title}`;
  function programPreviewHTML(p) {
    return `<p class="fine" style="margin-top:0">${esc(p.blurb)}</p>${p.list.map(d => `<div class="pp-day"><b>${esc(d.title)}</b><small>${pluralize(d.exercises.length, 'exercise')} · ${pluralize(d.exercises.reduce((a, e) => a + e.sets, 0), 'set')}</small><div class="rt-names">${esc(d.exercises.map(e => `${C.EXERCISES[e.id].name} ${e.sets}×${e.reps}`).join(' · '))}</div></div>`).join('')}`;
  }
  function openProgram(p) {
    const pd = p.list.length, can = C.PLAN_LENGTHS.includes(pd) || pd === 2;
    openSheet(p.name, `<div class="prog-sheet">${programPreviewHTML(p)}
      <div class="btn-col"><button type="button" class="primary" id="pg-week"${can && pd >= 3 ? '' : ' disabled'}>${icon('calendar')}Use as my weekly plan (${pd} days)</button>
      <button type="button" class="secondary" id="pg-rt">${icon('layers')}Add as ${pd} routines</button></div>
      ${p.block && C.BLOCK_TEMPLATES[p.block] ? `<div class="pg-blk"><p class="fine"><b>Pairs with a ${esc(C.BLOCK_TEMPLATES[p.block].name)} block.</b> The block sets the weights week by week (with deloads) for its main lifts.</p><button type="button" class="secondary" id="pg-block">${icon('layers')}Also start a training block</button></div>` : ''}
      <p class="fine">“Weekly plan” sets Today’s workout for each day (${esc(C.programWeekdays(pd).map(d => C.DOW_SHORT[d]).join(', '))}); a snapshot of your data is saved first and you can reset any day in the plan. Routines are kept separately and can be edited or copied.</p></div>`, el => {
      el.querySelector('#pg-rt').onclick = () => {
        db.routines = db.routines || []; let n = 0;
        for (const d of p.list) { const name = progName(p, d); if (db.routines.some(r => C.normName(r.name) === C.normName(name))) continue; db.routines.push(C.normRoutine({ id: uid(), name, program: p.key, exercises: d.exercises.map(e => ({ id: e.id, name: C.EXERCISES[e.id].name, sets: e.sets, reps: e.reps })) })); n++; }
        save(); closeSheet(); renderRoutines(); toast(n ? `Added ${n} routine${n > 1 ? 's' : ''} to My routines` : 'Those routines are already in My routines', null, null, 2200);
      };
      const wk = el.querySelector('#pg-week'); if (wk) wk.onclick = () => applyProgramWeek(p);
      const pb = el.querySelector('#pg-block'); if (pb) pb.onclick = () => openBlockSheet({ tpl: p.block });
    });
  }
  async function applyProgramWeek(p) {
    const pd = p.list.length; if (pd < 3 || !C.PLAN_LENGTHS.includes(pd)) return;
    const ok = await askConfirm('Use as your weekly plan?', `Today’s workout will follow “${p.name}” on ${C.programWeekdays(pd).map(d => C.DOW_NAMES[d]).join(', ')}. Your logged workouts are not changed. A snapshot is saved first.`, 'Use this plan');
    if (!ok) return;
    try { await snapshotNow('before a program'); } catch (e) { /* the plan change is still safe: nothing is deleted */ }
    const days = C.programWeekdays(pd), key = String(pd);
    db.planCustom[key] = {};
    for (let dow = 0; dow < 7; dow++) {
      const i = days.indexOf(dow);
      if (i >= 0) { const d = p.list[i]; db.planCustom[key][String(dow)] = { title: d.title, rest: false, recovery: false, note: '', focus: [], warmup: C.rawSlotsFromDay(C.templateDay(pd, dow)).warmup || [], exercises: d.exercises.map(e => ({ id: e.id, sets: e.sets, reps: e.reps, videos: [] })) }; }
      else db.planCustom[key][String(dow)] = { title: 'Rest', rest: true, recovery: false, note: 'Rest day. Recover and come back strong.', focus: [], warmup: [], exercises: [] };
    }
    S().plan_days = pd; S().plan_chosen = true; S().program = { key: p.key, name: p.name, at: nowISO() };
    save(); renderPlan(); rerender(); toast(`“${p.name}” is now your weekly plan`, null, null, 2600);
  }
  function openGenerator() {
    const G = Object.assign({ goal: S().goal === 'strength' ? 'strength' : S().goal === 'muscle' ? 'muscle' : 'general', level: S().level === 'advanced' ? 3 : S().level === 'intermediate' ? 2 : 1, days: Math.min(6, Math.max(2, S().weekly_target || 3)), minutes: 60, equipment: 'gym', focus: '' }, S().gen || {});
    const seg = (k, opts) => `<div class="seg wrap gen-seg" data-g="${k}" role="group">${opts.map(([v, t]) => `<button type="button" data-v="${v}" class="${String(G[k]) === String(v) ? 'on' : ''}" aria-pressed="${String(G[k]) === String(v)}">${t}</button>`).join('')}</div>`;
    const body = () => `<div class="gen"><p class="fine" style="margin-top:0">Simple rules on your phone, no AI service: your answers pick a split, exercises that fit your gear, and sets and reps for your goal.</p>
      <h4>Goal</h4>${seg('goal', [['strength', 'Strength'], ['muscle', 'Muscle'], ['general', 'General fitness']])}
      <h4>Experience</h4>${seg('level', [[1, 'Beginner'], [2, 'Intermediate'], [3, 'Advanced']])}
      <h4>Days per week</h4>${seg('days', [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']])}
      <h4>Time per workout</h4>${seg('minutes', [[30, '30 min'], [45, '45'], [60, '60'], [75, '75'], [90, '90']])}
      <h4>Equipment</h4>${seg('equipment', [['gym', 'Full gym'], ['dumbbells', 'Dumbbells'], ['bodyweight', 'Body weight']])}
      <h4>Extra focus (optional)</h4>${seg('focus', [['', 'None'], ['chest', 'Chest'], ['back', 'Back'], ['shoulders', 'Shoulders'], ['biceps', 'Arms'], ['glutes', 'Glutes'], ['quads', 'Legs']])}
      <div id="gen-out" class="gen-out">${programPreviewHTML(C.generateProgram(G))}</div>
      <div class="btn-col"><button type="button" class="primary" id="gen-go">${icon('check')}Use this program…</button></div></div>`;
    openSheet('Build my program', body(), el => {
      el.addEventListener('click', e => {
        const b = e.target.closest('.gen-seg [data-v]');
        if (b) { const k = b.closest('[data-g]').dataset.g; G[k] = /^\d+$/.test(b.dataset.v) ? +b.dataset.v : b.dataset.v; S().gen = Object.assign({}, G); save(); const st = el.scrollTop; el.innerHTML = body(); el.scrollTop = st; return; }
        if (e.target.closest('#gen-go')) { const p = C.generateProgram(G); p.key = 'gen-' + Date.now().toString(36); openProgram(p); }
      });
    });
  }
  $('#programs') && $('#programs').addEventListener('click', e => {
    if (e.target.closest('#pg-gen')) { openGenerator(); return; }
    const f = e.target.closest('[data-pf]'); if (f) { progFilter = f.dataset.pf; renderPrograms(); return; }
    const b = e.target.closest('[data-prog]'); if (b) openProgram(C.PROGRAMS.find(p => p.key === b.dataset.prog));
  });

  // ---------------- MUSCLE BALANCE (under the heatmap): weekly sets, what got less, 4-week trend ----------------
  function muscleWeeks(nWeeks) {
    const now = nowDate(), out = [];
    for (let k = nWeeks - 1; k >= 0; k--) {
      const s = C.weekStart(now); s.setDate(s.getDate() - 7 * k); const e = new Date(s); e.setDate(s.getDate() + 7);
      const by = {}; for (const x of workingSets(db.sets)) { const t = new Date(x.logged_at); if (t >= s && t < e) by[x.exercise_id] = (by[x.exercise_id] || 0) + 1; }
      const entries = Object.entries(by).map(([id, count]) => { const lid = libIdFor(id), lib = lid ? C.EXERCISES[lid] : null, mine = exById(id);
        return { muscles: lib ? lib.muscles : mine && mine.muscle ? [mine.muscle] : [], muscle: lib ? lib.muscle : (mine && mine.muscle) || '', count }; });
      out.push(C.weeklyMuscleVolume(entries));
    }
    return out;
  }
  function renderBalance() {
    const box = $('#muscle-balance'); if (!box) return;
    const wks = muscleWeeks(4), cur = wks[3], ids = cur.map(r => r.id);
    const anyPast = wks.slice(0, 3).some(wk => wk.some(r => r.sets > 0)), anyNow = cur.some(r => r.sets > 0);
    if (!anyPast && !anyNow) { box.innerHTML = ''; return; }
    const avg = id => Math.round(wks.slice(0, 3).reduce((a, wk) => a + wk.find(r => r.id === id).sets, 0) / 3 * 10) / 10;
    const low = cur.filter(r => r.id !== 'forearms' && r.id !== 'calves' && r.sets < Math.max(1, avg(r.id) * 0.5)).map(r => r.label);
    const spark = id => { const v = wks.map(wk => wk.find(r => r.id === id).sets), mx = Math.max(1, ...v); return `<span class="mb-spark" aria-hidden="true">${v.map((x, i) => `<i style="height:${Math.round(4 + 18 * x / mx)}px"${i === 3 ? ' class="cur"' : ''}></i>`).join('')}</span>`; };
    box.innerHTML = `<div class="mb-low" id="mb-low">${low.length ? `${icon('info')}<span><b>Less this week:</b> ${esc(low.join(', '))}. ${anyNow ? 'Plenty of week left to fit some in.' : 'Nothing logged yet this week.'}</span>` : `${icon('check')}<span>Every main muscle got work this week. Nice balance.</span>`}</div>
      <div class="mb-table" role="table" aria-label="Working sets per muscle, last 4 weeks"><div class="mb-h" role="row"><span role="columnheader">Muscle</span><span role="columnheader">4 weeks</span><span role="columnheader">This week</span><span role="columnheader">Avg</span></div>
      ${ids.map(id => { const r = cur.find(x => x.id === id); return `<div class="mb-r" role="row"><span role="cell">${esc(r.label)}</span><span role="cell">${spark(id)}</span><b role="cell">${r.sets || '·'}</b><small role="cell">${avg(id) || '·'}</small></div>`; }).join('')}</div>
      <p class="fine">Working sets (a muscle’s main lift counts 1, helpers ½). A training-volume guide only; it doesn’t measure recovery or readiness.</p>`;
  }

  // ---------------- SMART RECAP: compare with your last similar workout (only real data) ----------------
  // v3.8.3: the recap's comparison reference = ONE previous comparable session (the most recent earlier finished session
  // that shares at least half of this session's exercises). Only finished sessions count; the compared session itself never does; the reference volume is that one session's own sets (never a same-day total).
  function recapPrevSession(s) {
    if (!s) return null;
    const list = completedSessions().concat(s.ended_at ? [] : [s]).filter((x, i, a) => a.findIndex(y => y.id === x.id) === i);
    const prev = C.similarSession(s.id, list, db.sets);
    return prev && prev.id !== s.id ? prev : null;
  }
  function recapCompareHTML(d) {
    const s = d.s, prev = recapPrevSession(s);
    const st = C.weeklyStreak(finishedDates(), S().weekly_target, nowDate()); st.thisWeek = C.getWorkoutsThisWeek(completedSessions(), S().week_start, nowDate()); // v3.7.1
    const cons = `<li id="sum-week"><span>This week</span><b>${st.thisWeek} of ${pluralize(st.target, 'workout')}${st.thisWeek >= st.target ? ' · goal hit' : ''}</b></li>`;
    if (!prev) return `<div class="sum-cmp" id="sum-cmp"><small>Compared with last time</small><ul class="dc-rows">${cons}<li><span>Comparison</span><b class="fine">First workout like this one. Next time you’ll see the change.</b></li></ul></div>`;
    const pSets = workingSets(sessionSets(prev.id)), pVol = C.volumeOf(pSets, w), dVol = d.vol - pVol, pct = pVol ? Math.round(dVol / pVol * 100) : 0;
    const exIds = [...new Set(d.sets.map(x => x.exercise_id))].filter(id => pSets.some(x => x.exercise_id === id));
    const better = exIds.map(id => { const a = C.bestE1rm(d.sets.filter(x => x.exercise_id === id), w), b = C.bestE1rm(pSets.filter(x => x.exercise_id === id), w); return { id, d: Math.round((a - b) * 10) / 10 }; }).filter(x => x.d !== 0).sort((a, b) => b.d - a.d);
    const hl = better.slice(0, 3).map(x => `<li><span>${esc(exById(x.id)?.name || '')}</span><b class="${x.d > 0 ? 'up' : 'down'}">${signed(x.d, U())}<small>est. 1RM</small></b></li>`).join('');
    return `<div class="sum-cmp" id="sum-cmp"><small>Compared with ${esc(fmtDate(prev.started_at))} (${esc(sessionTitle(prev.id))})</small><ul class="dc-rows">
      <li id="sum-vol-cmp"><span>Volume</span><b class="${dVol > 0 ? 'up' : dVol < 0 ? 'down' : ''}">${pVol ? `${pct > 0 ? '+' : ''}${pct}%` : '—'}<small>${fmtVol(d.vol)} vs ${fmtVol(pVol)} ${U()}</small></b></li>
      <li><span>Working sets</span><b>${d.sets.length}<small>vs ${pSets.length}</small></b></li>${hl}${cons}</ul></div>`;
  }
  function similarPrevFor(d) {
    return recapPrevSession(d.s); // v3.8.3: same reference as the comparison line
  }
  function sumStatsHTML(d) { // v2.1.0: the 4 numbers that matter
    const prev = similarPrevFor(d), pVol = prev ? C.volumeOf(workingSets(sessionSets(prev.id)), w) : 0, pct = pVol ? Math.round((d.vol - pVol) / pVol * 100) : null;
    return `<div class="stat-row four sum-stats"><div class="stat"><b id="sum-dur">${esc(d.dur)}</b><small>duration</small></div>
      <div class="stat"><b id="sum-work">${d.sets.length}</b><small>working set${d.sets.length === 1 ? '' : 's'}<br><span class="sum-wu"><span id="sum-warm">${d.warm || 0}</span> warm-up${(d.warm || 0) === 1 ? '' : 's'}</span></small></div>
      <div class="stat"><b id="sum-vol">${fmtVol(d.vol)}</b><small>${U()} lifted${pct != null ? ` <i class="sum-pct ${pct > 0 ? 'up' : pct < 0 ? 'down' : ''}" id="sum-pct">${pct > 0 ? '+' : ''}${pct}%</i>` : ''}</small></div>
      <div class="stat${d.prs.length ? ' gold' : ''}"><b id="sum-prs">${d.prs.length ? '★ ' : ''}${d.prs.length}</b><small>PR${d.prs.length === 1 ? '' : 's'} achieved</small></div></div>`;
  }
  function recapHeadline(d) {
    const ex = new Set(d.sets.map(x => x.exercise_id)).size;
    return `You completed ${d.sets.length} working set${d.sets.length === 1 ? '' : 's'} across ${ex} exercise${ex === 1 ? '' : 's'}${d.prs.length ? ` and set ${d.prs.length} personal record${d.prs.length > 1 ? 's' : ''}` : ''}.`;
  }

  // =====================================================================================
  // v2.1.0: Home launchpad + Quick log screen, Empty workout, set-row cards (Set | Previous | Weight | Reps | ✓),
  // inline ★ PR, rest dock, Smart Swap (today only vs. permanently), scaled warm-up ramp, Progress → Body / Muscles.
  // =====================================================================================
  function isHomeV() { return NAV.view === 'home' || NAV.view === 'log'; }
  function openQuickLog(exId) {
    if (exId && exById(exId)) selectExercise(exId, true);
    if (NAV.view !== 'log') go('log'); else renderLog();
    const dr = $('#ql-drawer'); if (dr) dr.scrollTop = 0;
  }
  // v3.5.3: Home mic → open the Quick log drawer, then run the SAME voice flow as tapping #mic-btn
  // (same SpeechRecognition, same live hint, same confirm pill). Called inside the tap, so the mic permission prompt is allowed.
  function openQuickLogByVoice() {
    openQuickLog();
    if (!SR) { // unsupported: same disabled look + hint as #mic-btn
      const hint = $('#mic-hint'); if (hint) hint.textContent = VOICE_UNSUPPORTED + '. Try Chrome on Android, or type it in.';
      buzz(6); return;
    }
    if (listening) return; // already listening from a previous tap: leave it running
    if (typeof voiceStart === 'function') voiceStart();
  }
  function startEmptyWorkout() {
    if (!staleAsked && staleWorkout()) { askStaleWorkout(() => startEmptyWorkout()); return; } // v3.7.1 bug 2
    const cur = activeWorkout();
    if (cur && !cur.showSummary) { startWorkout(); return; }
    const today = nowDate();
    db.meta.workout = { day: C.dayKey(today), dow: today.getDay(), started_at: nowISO(), idx: 0, rows: {}, custom: { title: 'Workout', empty: true, exercises: [] }, newSession: true };
    markFreshWorkout(db.meta.workout); // v3.8.2: an empty workout never inherits sets from a workout finished earlier today
    save(); buzz(15); startWorkout();
  }
  // a set that beats every earlier working set of the exercise on est. 1RM or on weight (needs an earlier workout)
  function isPRany(set) {
    if (isPR(set)) return true;
    if (!set || !C.isWorkingSet(set)) return false;
    const v = w(set); if (!(v > 0)) return false;
    const earlier = workingSets(db.sets).filter(s => s.exercise_id === set.exercise_id && s.logged_at < set.logged_at);
    return earlier.some(s => s.session_id !== set.session_id) && earlier.every(s => w(s) < v);
  }
  function heavyBarbell(slot) {
    const lid = libIdFor((dbExFor(slot) || {}).id) || (C.EXERCISES[slot.id] ? slot.id : null);
    return !!(lid && C.EXERCISES[lid].equipment === 'barbell' && C.libMeta(lid).type === 'compound');
  }
  // + Warm-up sets: a ramp that scales with the weight (core warmupRamp), inserted as W rows before the first work set
  function woAddWarmups(slot, rows) {
    const firstWork = rows.find(r => C.normKind(r.kind) !== 'warmup');
    const work = firstWork ? +firstWork.w : 0;
    if (!(work > 0)) { toast('Set the weight of your first work set first'); return; }
    const ramp = C.warmupRamp(work, U(), barW(), plateSet());
    if (!ramp.length) { toast(`${fmtN(work)} ${U()} is close to the empty bar: your first set is the warm-up`, null, null, 2600); return; }
    const have = rows.filter(r => C.normKind(r.kind) === 'warmup' && !r.setId).length;
    if (have) { toast('Warm-up sets are already in place'); return; }
    const at = Math.max(0, rows.findIndex(r => !r.setId && C.normKind(r.kind) !== 'warmup'));
    rows.splice(at < 0 ? 0 : at, 0, ...ramp.map(s => ({ w: s.weight, r: s.reps, kind: 'warmup', setId: null, u: U(), ramp: s.label })));
    save(); buzz(10); renderWorkout();
    toast(`Added ${ramp.length} warm-up set${ramp.length > 1 ? 's' : ''}: ${ramp.map(s => `${s.label === 'Bar' ? 'bar' : fmtN(s.weight)}×${s.reps}`).join(', ')}`, null, null, 2600);
  }
  // Smart Swap → "this workout only" or "replace in my plan / routine permanently". Logged sets keep their exercise id.
  function swapTargetFor(slot) {
    const wo = activeWorkout(); if (!wo || (wo.custom && wo.custom.empty)) return null;
    if (wo.custom && wo.custom.routine) { const r = (db.routines || []).find(x => x.id === wo.custom.routine); return r && r.exercises.some(e => e.id === slot.id) ? { kind: 'routine', name: r.name, r } : null; }
    const raw = dayRaw(wo.dow), j = (raw.exercises || []).findIndex(e => e.id === slot.id);
    return j >= 0 ? { kind: 'plan', name: `your ${C.DOW_NAMES[wo.dow]} plan`, raw, j } : null;
  }
  function askSwapScope(i, newId) {
    const slot = woSlots()[i]; if (!slot) return;
    const lib = C.EXERCISES[newId], name = (exById(newId) || lib || {}).name || 'that exercise';
    const tg = swapTargetFor(slot);
    if (!tg) { woReplace(i, newId); return; }
    openSheet('Swap exercise', `<div class="swap-scope" id="swap-scope"><p class="fine" style="margin-top:0"><b>${esc(slot.name)}</b> → <b>${esc(name)}</b></p>
      <button type="button" class="primary wide" id="swap-today">${icon('swap')}Swap for this workout only</button>
      <button type="button" class="secondary wide" id="swap-forever">${icon('calendar')}Replace in ${esc(tg.kind === 'routine' ? `routine “${tg.name}”` : tg.name)} permanently</button>
      <p class="fine">Your history stays with ${esc(slot.name)}; ${esc(name)} starts its own history. Nothing logged is moved.</p></div>`, el => {
      el.querySelector('#swap-today').onclick = () => { closeSheet(); woReplace(i, newId); };
      el.querySelector('#swap-forever').onclick = () => {
        closeSheet();
        if (tg.kind === 'routine') { const e = tg.r.exercises.find(x => x.id === slot.id); if (e) { e.id = newId; e.name = name; } }
        else saveDayRaw(activeWorkout().dow, C.replaceExercise(tg.raw, tg.j, newId));
        woReplace(i, newId);
        toast(`${name} replaces ${slot.name} from now on. History for both is kept.`, null, null, 2800);
      };
    });
  }
  function renderEmptyWorkout() {
    const el = $('#workout'), wo = activeWorkout();
    const recent = []; for (const x of db.sets.slice().reverse()) { if (!recent.includes(x.exercise_id) && exById(x.exercise_id)) recent.push(x.exercise_id); if (recent.length >= 6) break; }
    el.innerHTML = `<div class="wo-top"><button type="button" class="icon-btn" id="wo-back" aria-label="Back (workout keeps running)">${icon('back')}</button>
        <div class="wo-title"><b>${esc(woDay().title)}</b><span class="wo-live"><small id="wo-clock">${fmtDuration(Date.now() - new Date(wo.started_at).getTime())}</small></span></div>
        <div style="display:flex;gap:6px"><button type="button" class="icon-btn" data-home aria-label="Home">${icon('home')}</button><button type="button" class="wo-finish" id="wo-finish">Finish</button></div></div>
      <div class="wo-scroll"><div class="wo-body"><div class="wo-empty" id="wo-empty">
        <div class="em-ic">${icon('dumbbell')}</div><h2>Empty workout</h2><p class="fine">Add exercises as you go. Each one gets its own card with your sets, last time’s numbers and the rest timer.</p>
        <button type="button" class="primary wide" id="wo-add-first">${icon('plus')}Add an exercise</button>
        ${recent.length ? `<div class="sec-head"><h3>Recent</h3><small>tap to add</small></div><div class="lib-list" id="wo-recent">${recent.map(id => exPickRow(id)).join('')}</div>` : ''}
        <button type="button" class="secondary wide" id="wo-ql">${icon('dumbbell')}Use Quick log instead</button></div></div></div>`;
    el.querySelector('#wo-back').onclick = () => closeWorkout('back');
    el.querySelector('#wo-finish').onclick = finishWorkoutMode;
    el.querySelector('#wo-add-first').onclick = () => openExPicker('Add an exercise', null, id => woInsert(0, id));
    const rc = el.querySelector('#wo-recent'); if (rc) rc.onclick = e => { const b = e.target.closest('[data-pick]'); if (b) woInsert(0, b.dataset.pick); };
    el.querySelector('#wo-ql').onclick = () => { delete db.meta.workout; save(); closeWorkout('silent'); syncWakeLock(); setTimeout(() => openQuickLog(), 60); };
  }
  // ---- Progress sub-tabs: Overview · Body · Muscles ----
  var progTab = 'overview';
  function setProgTab(t) {
    progTab = ['overview', 'body', 'muscles'].includes(t) ? t : 'overview';
    $$('#prog-tabs [data-pt]').forEach(b => { const on = b.dataset.pt === progTab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    ['overview', 'body', 'muscles'].forEach(k => $('#pt-' + k).classList.toggle('hidden', k !== progTab));
    if (progTab === 'body') { renderBodyTrend(); renderBody(); renderBwHist(); }
    if (progTab === 'muscles') { renderHeatmap(); renderBalance(); }
  }
  $('#prog-tabs').addEventListener('click', e => { const b = e.target.closest('[data-pt]'); if (!b) return; buzz(6); setProgTab(b.dataset.pt); pageScrollTo(0); });
  function renderBwHist() { renderBodyweight(); }
  function renderBodyTrend() {
    const box = $('#body-trend'); if (!box) return;
    const list = bwList().slice().sort((a, b) => a.date.localeCompare(b.date));
    const bt = C.bodyTrend(bwList(), nowDate());
    const pts = list.map(b => ({ t: new Date(b.date + 'T12:00:00').getTime(), v: b.weight }));
    box.innerHTML = `<div class="card pg-card" id="pg-bodyw"><div class="pg-h"><b>Weight trend</b><small>${bt ? `${fmtN(bt.last)} ${U()}${bt.perWeek != null ? ` · ${signed(bt.perWeek)} per week` : ''}` : 'no entries yet'}</small></div>
      ${pts.length >= 2 ? lineSVG(pts, { label: `Body weight trend in ${U()}`, unit: U() }) : `<p class="fine">${pts.length ? 'One more weigh-in draws your trend line.' : 'Log your weight below; the trend line starts after two entries.'}</p>`}
      ${bt && bt.delta != null ? `<p class="fine bt-note">${esc(signed(bt.delta, U()))} since ${esc(fmtDate(bt.since + 'T12:00:00', { month: 'short', day: 'numeric' }))}. Weigh in at the same time of day for a fair trend.</p>` : ''}</div>`;
  }


  // =====================================================================================
  // v2.2.0 FEATURE 1: automatic backups. (a) Rolling snapshots on this phone: the newest 3 plus one per day for 14 days
  // (Core.retainSnapshots), plus one after every finished workout. (b) Auto-save a backup FILE after each workout where the
  // browser allows it (File System Access: Chrome/Edge desktop + some Android); elsewhere a one-tap Share / Download
  // (share sheet → Drive / Files). (c) A clear status card and a reminder cadence (after every workout / weekly / monthly).
  // =====================================================================================
  const fsaOK = () => typeof window.showSaveFilePicker === 'function';
  let bkHandle = null, bkHandleLoaded = false;
  async function loadBkHandle() { if (!bkHandleLoaded) { bkHandleLoaded = true; try { bkHandle = await Store.kvGet('backupFile'); } catch (e) { bkHandle = null; } } return bkHandle; }
  async function chooseBackupFile() {
    if (!fsaOK()) { toast('This browser can’t auto-save files. Use Back up now: it opens the share sheet (Drive, Files) or downloads.'); return false; }
    try {
      const h = await window.showSaveFilePicker({ suggestedName: 'fitset-backup.json', types: [{ description: 'FitSet backup', accept: { 'application/json': ['.json'] } }] });
      bkHandle = h; bkHandleLoaded = true; await Store.kvSet('backupFile', h);
      db.meta.backup = Object.assign(blankBackup(), db.meta.backup || {}, { autoFile: h.name || 'fitset-backup.json' }); save();
      const ok = await writeBackupFile(true);
      renderBackupCard();
      return ok;
    } catch (e) { if (!(e && e.name === 'AbortError')) toast('Could not set up the backup file'); return false; }
  }
  async function writeBackupFile(interactive) {
    const h = await loadBkHandle(); if (!h || typeof h.createWritable !== 'function') return false;
    try {
      let perm = typeof h.queryPermission === 'function' ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
      if (perm !== 'granted' && interactive && typeof h.requestPermission === 'function') perm = await h.requestPermission({ mode: 'readwrite' });
      if (perm !== 'granted') { db.meta.backup = Object.assign(blankBackup(), db.meta.backup || {}, { autoNeedsOk: true }); save(); return false; }
      const b = db.meta.backup = Object.assign(blankBackup(), db.meta.backup || {});
      const prev = { lastExportAt: b.lastExportAt, workoutsAtExport: b.workoutsAtExport };
      b.lastExportAt = nowISO(); b.workoutsAtExport = workoutCount(); b.snoozeUntil = null; b.lastHow = 'auto-file'; b.autoNeedsOk = false;
      await refreshSnapCache();
      const w = await h.createWritable(); await w.write(JSON.stringify(backupObject(), null, 2)); await w.close();
      save(); renderBackupBanner(); renderBackupCard();
      window.__llAutoFile = (window.__llAutoFile || 0) + 1; // test hook
      return true;
    } catch (e) { if (db.meta.backup) Object.assign(db.meta.backup, { autoNeedsOk: true }); save(); return false; }
  }
  // after Finish: snapshot + silent file save (if set up) — never blocks the summary
  function afterWorkoutBackup() {
    setTimeout(async () => {
      try { await snapshotNow('After workout'); } catch (e) { /* best effort */ }
      if (await loadBkHandle()) { const ok = await writeBackupFile(false); if (ok) toast('Backup file updated', null, null, 1600); }
      renderBackupCard();
    }, 400);
  }
  function bkStatusText() {
    const b = db.meta.backup || {}, h = C.backupHealth(b.lastExportAt);
    const how = b.lastHow === 'auto-file' ? 'auto-saved to your file' : b.lastHow === 'share' ? 'shared' : b.lastHow === 'download' ? 'downloaded' : 'saved';
    return { tone: h.tone, title: h.tone === 'none' ? 'No backup file yet' : `Last backup: ${h.days === 0 ? 'today' : h.days === 1 ? 'yesterday' : h.days + ' days ago'}`,
      sub: h.tone === 'none' ? 'Your workouts live only on this phone. One tap saves a copy to Drive, Files or your computer.' : `${how} · ${fmtDate(b.lastExportAt, { month: 'short', day: 'numeric' })}${h.tone === 'warn' ? ' · time for a fresh copy' : ''}` };
  }
  let bkSeq = 0;
  async function renderBackupCard() {
    const box = $('#bk-card'); if (!box) return;
    const seq = ++bkSeq, st = bkStatusText(), b = db.meta.backup || {};
    let snaps = []; try { snaps = await Store.listSnapshots(); } catch (e) { snaps = []; }
    const h = fsaOK() ? await loadBkHandle() : null;
    if (seq !== bkSeq) return;
    const newest = snaps[0];
    box.className = 'bk-card tone-' + st.tone;
    box.innerHTML = `<div class="bk-head"><span class="bk-ic" aria-hidden="true">${icon(st.tone === 'ok' ? 'check' : 'shield')}</span><div><b id="bk-title">${esc(st.title)}</b><small id="bk-sub">${esc(st.sub)}</small></div></div>
      <ul class="bk-facts"><li id="bk-snaps">${icon('clock')}<span>Automatic backups on this phone: <b>${snaps.length}</b>${newest ? ` · newest ${esc(snapWhen(newest.at))}` : ''}. Kept for ${C.SNAP_DAYS} days, restore below.</span></li>
        <li id="bk-auto-status">${icon('download')}<span>${h ? `Auto-saving to <b>${esc(b.autoFile || h.name || 'your file')}</b> after every workout${b.autoNeedsOk ? ' · <b class="warn">tap Back up now to allow it again</b>' : ''}` : fsaOK() ? 'Tip: pick a file once and FitSet updates it after every workout.' : 'Back up now opens your phone’s share sheet: pick Google Drive or Files.'}</span></li></ul>
      <div class="bk-btns"><button type="button" class="primary" id="bk-now">${icon('download')}Back up now</button>${fsaOK() ? `<button type="button" class="secondary" id="bk-auto">${icon('calendar')}${h ? 'Change file' : 'Auto-save to a file'}</button>` : ''}</div>
      <div class="bk-remind"><span>Remind me</span><div class="seg" id="bk-remind" role="group" aria-label="Backup reminder">${[['workout', 'Every workout'], ['week', 'Weekly'], ['month', 'Monthly']].map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${S().backup_remind === v}" class="${S().backup_remind === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
    box.querySelector('#bk-now').onclick = async () => { if (await loadBkHandle()) { if (await writeBackupFile(true)) { toast('Backup file updated'); return; } } downloadBackup(); };
    const ba = box.querySelector('#bk-auto'); if (ba) ba.onclick = chooseBackupFile;
    box.querySelector('#bk-remind').onclick = e => { const x = e.target.closest('[data-v]'); if (!x) return; S().backup_remind = C.normBackupRemind(x.dataset.v); save(); renderBackupCard(); renderBackupBanner(); buzz(6); };
  }
  function sumBackupHTML() { // a quiet nudge on the Finish summary when a copy is due
    const b = db.meta.backup || {}, h = C.backupHealth(b.lastExportAt);
    if (h.tone === 'ok' || bkHandle) return '';
    return `<div class="sum-backup" id="sum-backup">${icon('shield')}<span><b>${h.tone === 'none' ? 'No backup yet' : `Last backup ${pluralize(h.days, 'day')} ago`}</b><small>Save a copy off this phone in one tap.</small></span><button type="button" class="pill-btn" id="sum-backup-btn">Back up</button></div>`;
  }

  // ---------------- v2.2.0 FEATURE 2: import from Strong / Hevy (CSV) — preview, map names, dedupe, merge only ----------------
  async function importCsvFile(f) {
    let text; try { text = await f.text(); } catch (e) { toast('Could not read that file.'); return; }
    if (/^\s*[{[]/.test(text)) { importFile(f); return; } // a .json backup picked here → the backup importer
    const unitPick = { v: U() };
    let p = C.parseWorkoutCSV(text, { unit: unitPick.v });
    if (!p.ok) { toast(p.error); return; }
    const lib = C.libraryList(), fmtName = C.IMPORT_FORMATS[p.format] || 'CSV';
    const rows = p.names.map(n => ({ src: n.src, sets: n.sets, m: C.matchImportName(n.src, db.exercises, lib) }));
    rows.sort((a, b) => (a.m.kind === 'new') - (b.m.kind === 'new') ? (b.m.kind === 'new') - (a.m.kind === 'new') : b.sets - a.sets);
    const map = {}; rows.forEach(r => { map[r.src] = r.m.kind === 'new' ? 'new' : r.m.id; });
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, dOpt = { month: 'short', day: 'numeric', year: 'numeric' };
    const optLabel = c => `${c.name}${c.kind === 'mine' ? ' (yours)' : ' (library)'}`;
    const rowHTML = (r, i) => {
      const cands = [r.m.kind !== 'new' ? r.m : null, ...C.importCandidates(r.src, db.exercises, lib, 6)].filter(Boolean);
      const seen = new Set(), opts = cands.filter(c => !seen.has(c.id) && seen.add(c.id)).map(c => `<option value="${esc(c.id)}"${map[r.src] === c.id ? ' selected' : ''}>${esc(optLabel(c))}</option>`).join('');
      return `<li class="csv-row${r.m.kind === 'new' ? ' is-new' : ''}"><div class="csv-src"><b>${esc(r.src)}</b><small>${plural(r.sets, 'set')}${r.m.kind === 'new' ? ' · not in the library' : ''}</small></div>
        <label class="csv-to"><span class="sr-only">Log “${esc(r.src)}” as</span><select data-csv-map="${i}">${opts}<option value="new"${map[r.src] === 'new' ? ' selected' : ''}>Add as new: ${esc(r.src)}</option></select></label></li>`;
    };
    const build = () => C.buildCsvImport(p, db, { map, lib });
    const facts = () => { const sk = p.skipped, out = [];
      if (sk.rest) out.push(`${plural(sk.rest, 'rest-timer row')} skipped`);
      if (sk.timed) out.push(`${plural(sk.timed, 'timed or cardio set')} skipped (FitSet tracks weight × reps)`);
      if (sk.bad) out.push(`${plural(sk.bad, 'unreadable row')} skipped`);
      return out.map(x => `<li class="warn">${esc(x)}</li>`).join(''); };
    openSheet(`Import from ${fmtName}`, `<div class="imp csvimp" id="csvimp">
      <p class="imp-found" id="csv-found" role="status"></p>
      <ul class="imp-facts"><li>${esc(f.name || 'workouts.csv')} · ${esc(fmtDate(p.range.from, dOpt))} – ${esc(fmtDate(p.range.to, dOpt))}</li>${facts()}</ul>
      ${p.unit ? `<p class="csv-unit-fixed">Weights in this file are in <b>${p.unit}</b>.</p>` : `<div class="csv-unit"><span>Weights in this file are in</span><div class="seg" id="csv-unit" role="radiogroup" aria-label="Weight unit in the file">${['lb', 'kg'].map(u => `<button type="button" data-u="${u}" role="radio" aria-checked="${u === unitPick.v}" class="${u === unitPick.v ? 'on' : ''}">${u}</button>`).join('')}</div><small>${fmtName}’s file doesn’t say. Pick the unit you used there.</small></div>`}
      <h4 class="csv-h">Exercises <small>${rows.filter(r => r.m.kind !== 'new').length} of ${rows.length} matched · tap to change</small></h4>
      <ul class="csv-list" id="csv-list">${rows.map(rowHTML).join('')}</ul>
      <div class="imp-opts"><button type="button" class="primary" id="csv-go"></button><button type="button" class="secondary" id="csv-cancel">Cancel</button></div>
      <p class="fine">Nothing you already have is changed or removed. Sets you already logged (same day, exercise, weight and reps) are skipped, so importing the same file twice is safe. A snapshot is saved first: undo from Settings → Backups.</p></div>`, el => {
      const refresh = () => {
        const b = build();
        el.querySelector('#csv-found').innerHTML = `Found <b>${plural(p.workouts.length, 'workout')}, ${plural(p.workouts.reduce((a, w) => a + w.sets.length, 0), 'set')}</b> from ${esc(fmtName)}`;
        const go = el.querySelector('#csv-go');
        go.innerHTML = b.counts.sets ? `Import ${plural(b.counts.sets, 'set')}<small>${plural(b.counts.workouts, 'workout')}${b.duplicates ? ` · ${b.duplicates} already here, skipped` : ''}${b.counts.newExercises ? ` · ${plural(b.counts.newExercises, 'new exercise')}` : ''}</small>` : `Nothing new to import<small>${plural(b.duplicates, 'set')} already here</small>`;
        go.disabled = !b.counts.sets;
        return b;
      };
      refresh();
      el.querySelector('#csv-list').addEventListener('change', e => { const s = e.target.closest('[data-csv-map]'); if (!s) return; const r = rows[+s.dataset.csvMap]; map[r.src] = s.value; s.closest('.csv-row').classList.toggle('is-new', s.value === 'new'); refresh(); });
      const seg = el.querySelector('#csv-unit');
      if (seg) seg.addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (!b) return; unitPick.v = b.dataset.u; p = C.parseWorkoutCSV(text, { unit: unitPick.v });
        seg.querySelectorAll('[data-u]').forEach(x => { const on = x.dataset.u === unitPick.v; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); refresh(); });
      el.querySelector('#csv-cancel').onclick = () => { closeSheet(); toast('Import cancelled. Nothing changed.'); };
      el.querySelector('#csv-go').onclick = async () => {
        const b = refresh(); if (!b.counts.sets) return;
        await snapshotNow(`Before ${fmtName} import`);
        const m = C.mergeData(db, b.data);
        closeSheet(); applyData(m.data);
        window.__llCsvImport = { sets: b.counts.sets, workouts: b.counts.workouts, duplicates: b.duplicates, format: p.format }; // test hook
        toast(`Imported ${plural(b.counts.sets, 'set')} from ${fmtName}${b.duplicates ? ` · ${b.duplicates} already here` : ''}`);
      };
    });
  }

  // ---------------- v2.2.0 FEATURE 4: training blocks (periodization) ----------------
  function libOf(id) { return C.EXERCISES[id] ? id : libIdFor(id); }
  function activeBlock() { return (db && db.block && C.normBlock(db.block)) || null; }
  function liftSets(libId) { // every set of a lift: your exercise with that library id or the same name
    const ids = new Set(db.exercises.filter(e => e.id === libId || libIdFor(e.id) === libId).map(e => e.id)); ids.add(libId);
    return db.sets.filter(s => ids.has(s.exercise_id));
  }
  function blockFor(slot, when) {
    const b = activeBlock(); if (!b || !slot) return null;
    const lid = C.EXERCISES[slot.id] ? slot.id : libIdFor(slot.id); if (!lid) return null;
    const lift = b.lifts.find(l => l.id === lid); if (!lift) return null;
    const bw = C.blockWeek(b, when); if (bw.before || bw.done) return null;
    const hist = b.tpl === 'linear' ? liftSets(lid).map(s => ({ day: C.dayKey(s.logged_at), w: C.convert(+s.weight, s.unit || 'lb', lift.u), r: +s.reps, kind: s.kind })) : null;
    const p = C.blockPrescription(b, lid, when, hist); if (!p) return null;
    return Object.assign(p, { u: lift.u, weeks: bw.weeks, name: bw.tpl.short });
  }
  function applyBlock(day) { // today's plan with the block's sets × reps × weights (prefill = targets you can still change)
    if (!day || day.rest || !(day.exercises || []).length || !activeBlock()) return day;
    const when = nowDate();
    return Object.assign({}, day, { exercises: day.exercises.map(e => {
      const p = blockFor(e, when); if (!p) return e;
      const each = p.sets.map(s => s.r + (s.amrap ? '+' : '')), reps = new Set(each).size === 1 ? each[0] : each.join('/');
      return Object.assign({}, e, { sets: p.sets.length, reps, prefill: p.sets.map(s => ({ w: s.w, unit: p.u, r: s.r })),
        block: { label: p.label, note: p.note, week: p.week, weeks: p.weeks, name: p.name, deload: p.deload, amrap: p.sets.map((s, k) => (s.amrap ? k : -1)).filter(k => k >= 0) } });
    }) });
  }
  function blockChipHTML(bk) {
    return `<div class="blk-chip${bk.deload ? ' deload' : ''}" id="wo-block">${icon('layers')}<span><b>${esc(bk.name)} · Week ${bk.week} of ${bk.weeks}${bk.deload ? ' · Deload' : ''}</b><small>${esc(bk.label)}. ${esc(bk.note)}</small></span></div>`;
  }
  const fmtLoad = (w, u) => `${fmtNum(C.convert(w, u, U()))}`;
  function renderBlockCard() {
    const host = $('#block-card'); if (!host) return;
    const b = activeBlock();
    if (!b) {
      host.className = 'block-card empty';
      host.innerHTML = `<div class="blk-head"><span class="blk-ic">${icon('layers')}</span><div><b>Train in blocks</b><small>4–8 week plans with built-in progression and deload weeks: Beginner Linear, 5/3/1, Hypertrophy, Strength Peak. Weights come from your maxes.</small></div></div>
        <button type="button" class="primary" id="blk-new">${icon('plus')}Start a training block</button>`;
      return;
    }
    const now = nowDate(), bw = C.blockWeek(b, now), t = bw.tpl;
    const weeks = Array.from({ length: t.weeks }, (_, k) => { const n = k + 1; return `<span class="bw${n < bw.week ? ' past' : ''}${n === bw.week && !bw.done ? ' cur' : ''}${t.deload.includes(n) ? ' dl' : ''}" title="Week ${n}${t.deload.includes(n) ? ' (deload)' : ''}">${t.deload.includes(n) ? 'D' : n}</span>`; }).join('');
    const lifts = b.lifts.map(l => { const nm = (C.EXERCISES[l.id] || {}).name || l.name || 'Lift', p = bw.done || bw.before ? null : blockFor({ id: l.id }, now);
      return `<li><b>${esc(nm)}</b><span>${p ? esc(p.sets.map(s => `${fmtLoad(s.w, l.u)}×${s.r}${s.amrap ? '+' : ''}`).join(' · ')) + ` <small>${U()}</small>` : `1RM ${fmtLoad(l.orm, l.u)} ${U()}`}</span></li>`; }).join('');
    const p0 = bw.done || bw.before ? null : blockFor({ id: b.lifts[0].id }, now);
    host.className = 'block-card on' + (bw.deload ? ' deload' : '');
    host.innerHTML = `<div class="blk-head"><span class="blk-ic">${icon('layers')}</span><div><b id="blk-title">${esc(t.name)} · ${bw.done ? 'Done!' : bw.before ? 'Starts ' + esc(fmtDate(b.start + 'T12:00:00')) : `Week ${bw.week} of ${t.weeks}`}${bw.deload && !bw.done ? ' · Deload' : ''}</b>
        <small>${bw.done ? 'Block complete. Start the next one with your new maxes.' : p0 ? esc(p0.label) + (bw.nextDeload && bw.nextDeload !== bw.week ? ` · deload in week ${bw.nextDeload}` : '') : ''}</small></div></div>
      <div class="blk-weeks" aria-label="Weeks in this block">${weeks}</div>
      <ul class="blk-lifts" id="blk-lifts">${lifts}</ul>
      ${p0 && !bw.done ? `<p class="fine blk-note">${esc(p0.note)} These numbers fill in your sets automatically when the lift is in today’s workout.</p>` : ''}
      <div class="blk-btns">${bw.done ? `<button type="button" class="primary" id="blk-next-block">${icon('play')}Start the next block</button>` : `<button type="button" class="secondary" id="blk-back"${bw.week <= 1 ? ' disabled' : ''}>Repeat a week</button><button type="button" class="secondary" id="blk-fwd">Next week</button>`}
        <button type="button" class="secondary" id="blk-edit">Edit maxes</button><button type="button" class="secondary" id="blk-end">End block</button></div>`;
  }
  function liftChoices(tplKey) {
    const t = C.BLOCK_TEMPLATES[tplKey], ids = [...t.lifts];
    for (let d = 0; d < 7; d++) for (const e of (dayPlan(d).exercises || [])) { const lid = C.EXERCISES[e.id] ? e.id : libIdFor(e.id); const m = lid && C.libMeta(lid); if (m && m.type === 'compound' && !m.stretch && ['barbell', 'dumbbell', 'machine'].includes(m.equipment) && !ids.includes(lid)) ids.push(lid); }
    return ids.slice(0, 10);
  }
  function openBlockSheet(opts) {
    const o = opts || {}, prevB = o.from || null;
    let tpl = o.tpl || (prevB && prevB.tpl) || (db.sets.length < 30 ? 'linear' : 'w531');
    const since = nowDate().getTime() - 180 * 86400000;
    const est = id => { const kept = o.kept && o.kept[id]; if (kept) return { orm: kept.orm, from: null, est: kept.est, carried: false }; const pre = prevB && (o.lifts || []).find(l => l.id === id); if (pre) return { orm: C.convert(pre.orm, pre.u, U()), from: null, carried: true }; const r = C.liftE1rm(liftSets(id), U(), since); return { orm: r.orm ? C.roundLoad(r.orm, U()) : 0, from: r.from }; };
    const lvl = n => ['', 'Beginner', 'Intermediate', 'Advanced'][n];
    const tplHTML = () => Object.values(C.BLOCK_TEMPLATES).map(t => `<button type="button" class="blk-tpl${t.key === tpl ? ' on' : ''}" data-tpl="${t.key}" role="radio" aria-checked="${t.key === tpl}"><b>${esc(t.name)}</b><small class="lvl l${t.level}">${lvl(t.level)} · ${t.weeks} weeks · deload wk ${t.deload.join(' & ')}</small><small>${esc(t.blurb)}</small></button>`).join('');
    const liftsHTML = () => liftChoices(tpl).map((id, k) => { const e = est(id), on = (o.kept && o.kept[id]) ? o.kept[id].on : (C.BLOCK_TEMPLATES[tpl].lifts.includes(id) && e.orm > 0) || (prevB && (o.lifts || []).some(l => l.id === id)); // no max yet → unticked until estimated
      return `<li class="blk-lift"><label class="blk-on"><input type="checkbox" data-bl-on="${k}" data-id="${esc(id)}"${on ? ' checked' : ''}><span>${esc(C.EXERCISES[id].name)}</span></label>
        <label class="blk-orm"><span>1RM</span><input type="number" inputmode="decimal" step="any" min="0" data-bl-orm="${k}" value="${e.orm || ''}" placeholder="?" aria-label="${esc(C.EXERCISES[id].name)} one-rep max in ${U()}"><small>${U()}</small></label>
        <small class="blk-src">${e.est ? 'Starting-weight estimate' : e.carried ? 'From your last block' : e.from ? `Estimated from ${fmtNum(e.from.w)} × ${e.from.r} (${esc(fmtDate(e.from.at, { month: 'short', day: 'numeric' }))})` : `No sets yet. <button type="button" class="linkish" data-bl-est="${k}" data-id="${esc(id)}">Estimate a start</button>`}</small></li>`; }).join('');
    openSheet(prevB ? 'Next training block' : 'Start a training block', `<div class="blk-new" id="blk-new-sheet">
      <div class="blk-tpls" role="radiogroup" aria-label="Block type" id="blk-tpls">${tplHTML()}</div>
      <h4 class="csv-h">Lifts and maxes <small>1RM = the most you could lift once. An estimate is fine; it adjusts next block.</small></h4>
      <ul class="blk-lift-list" id="blk-lift-list">${liftsHTML()}</ul>
      <div class="seg" id="blk-start" role="radiogroup" aria-label="Start"><button type="button" data-st="today" class="${o.st !== 'mon' ? 'on' : ''}" role="radio" aria-checked="${o.st !== 'mon'}">Start today</button><button type="button" data-st="mon" class="${o.st === 'mon' ? 'on' : ''}" role="radio" aria-checked="${o.st === 'mon'}">Next Monday</button></div>
      <p class="fine" id="blk-err" role="alert"></p>
      <button type="button" class="primary" id="blk-go">${icon('play')}Start block</button></div>`, el => {
      let start = o.st === 'mon' ? 'mon' : 'today';
      el.querySelector('#blk-tpls').addEventListener('click', e => { const b = e.target.closest('[data-tpl]'); if (!b) return; tpl = b.dataset.tpl; el.querySelector('#blk-tpls').innerHTML = tplHTML(); el.querySelector('#blk-lift-list').innerHTML = liftsHTML(); });
      el.querySelector('#blk-start').addEventListener('click', e => { const b = e.target.closest('[data-st]'); if (!b) return; start = b.dataset.st; el.querySelectorAll('#blk-start [data-st]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); });
      el.querySelector('#blk-lift-list').addEventListener('click', e => { const b = e.target.closest('[data-bl-est]'); if (!b) return; e.preventDefault(); // the helper is its own sheet: remember this sheet's state and reopen it with the estimate filled in
        const kept = Object.assign({}, o.kept || {});
        el.querySelectorAll('[data-bl-on]').forEach(c => { const v = +el.querySelector(`[data-bl-orm="${c.dataset.blOn}"]`).value; if (v > 0 || c.checked || kept[c.dataset.id]) kept[c.dataset.id] = { orm: v || 0, on: c.checked, est: kept[c.dataset.id] && kept[c.dataset.id].est }; });
        const back = extra => openBlockSheet(Object.assign({}, o, { tpl, st: start, kept: Object.assign(kept, extra || {}) }));
        openStartHelper(b.dataset.id, v => back(v && v.orm > 0 ? { [b.dataset.id]: { orm: v.orm, on: true, est: true } } : null), back); });
      el.querySelector('#blk-go').onclick = () => {
        const lifts = [...el.querySelectorAll('[data-bl-on]')].filter(c => c.checked).map(c => { const v = +el.querySelector(`[data-bl-orm="${c.dataset.blOn}"]`).value; return { id: c.dataset.id, name: C.EXERCISES[c.dataset.id].name, orm: v, u: U() }; });
        const bad = lifts.filter(l => !(l.orm > 0));
        if (!lifts.length) { el.querySelector('#blk-err').textContent = 'Pick at least one lift.'; return; }
        if (bad.length) { el.querySelector('#blk-err').textContent = `Enter a 1RM for ${bad.map(l => l.name).join(', ')} (or untick it). Not sure? Tap “Estimate a start”.`; return; }
        const d = nowDate(); if (start === 'mon') d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
        if (db.block) archiveBlock(db.block);
        db.block = { id: uid(), tpl, start: C.dayKey(d), shift: 0, lifts, created_at: nowISO() };
        save(); closeSheet(); renderPlan(); if (isHomeV()) renderLog();
        toast(`${C.BLOCK_TEMPLATES[tpl].name} started · ${C.BLOCK_TEMPLATES[tpl].weeks} weeks`);
      };
    });
  }
  function archiveBlock(b) { db.blocks_done = (Array.isArray(db.blocks_done) ? db.blocks_done : []).concat([{ id: b.id, tpl: b.tpl, start: b.start, ended: C.dayKey(nowDate()), lifts: b.lifts }]).slice(-20); }
  function openEditMaxes() {
    const b = activeBlock(); if (!b) return;
    openSheet('Edit maxes', `<div class="blk-new"><ul class="blk-lift-list">${b.lifts.map((l, k) => `<li class="blk-lift"><span class="blk-on"><span>${esc((C.EXERCISES[l.id] || {}).name || l.name)}</span></span><label class="blk-orm"><span>1RM</span><input type="number" inputmode="decimal" step="any" data-em="${k}" value="${fmtNum(C.convert(l.orm, l.u, U()))}" aria-label="${esc(l.name)} one-rep max"><small>${U()}</small></label></li>`).join('')}</ul>
      <button type="button" class="primary" id="em-save">Save maxes</button></div>`, el => {
      el.querySelector('#em-save').onclick = () => { db.block.lifts = b.lifts.map((l, k) => { const v = +el.querySelector(`[data-em="${k}"]`).value; return v > 0 ? Object.assign({}, l, { orm: v, u: U() }) : l; }); save(); closeSheet(); renderPlan(); toast('Maxes saved. This week’s weights are updated.'); };
    });
  }
  document.addEventListener('click', async e => {
    const t = e.target.closest('#blk-new, #blk-fwd, #blk-back, #blk-end, #blk-edit, #blk-next-block'); if (!t) return;
    if (t.id === 'blk-new') openBlockSheet();
    else if (t.id === 'blk-edit') openEditMaxes();
    else if (t.id === 'blk-fwd' || t.id === 'blk-back') { db.block.shift = (+db.block.shift || 0) + (t.id === 'blk-fwd' ? 1 : -1); save(); renderPlan(); toast(t.id === 'blk-fwd' ? 'Moved to the next week' : 'Back one week: repeat it'); }
    else if (t.id === 'blk-next-block') { const b = activeBlock(); openBlockSheet({ from: b, tpl: b.tpl, lifts: C.nextBlockLifts(b, Object.fromEntries(b.lifts.map(l => [l.id, liftSets(l.id)]))) }); }
    else if (t.id === 'blk-end') { if (!(await askConfirm('End this block?', 'Your logged sets stay. Workouts go back to your normal plan targets.', 'End block'))) return; archiveBlock(db.block); delete db.block; save(); renderPlan(); toast('Block ended'); }
  });

  // ---------------- v2.2.0 FEATURE 6: starting-weight helper (clearly an estimate) ----------------
  function latestBodyweight() {
    const b = (db.bodyweight || []).slice().sort((x, y) => String(y.date).localeCompare(String(x.date)))[0];
    if (b && +b.weight > 0) return C.convert(+b.weight, b.unit || 'lb', U());
    const h = S().start_help; return h && +h.bw > 0 ? C.convert(+h.bw, h.u || 'lb', U()) : '';
  }
  function openStartHelper(libId, cb, onBack) {
    const ex = C.EXERCISES[libId]; if (!ex) return;
    const h = S().start_help || {}; let exp = h.exp && C.START_EXP[h.exp] ? h.exp : 'new';
    const calc = el => C.startingWeight({ id: libId, bw: +el.querySelector('#sh-bw').value, u: U(), exp, bar: U() === 'kg' ? S().bar_kg : S().bar_lb });
    const resHTML = r => r.bodyweight ? `<div class="sh-res"><span class="est-badge">Estimate</span><b>Reps only</b><small>${esc(r.note)}</small></div>`
      : `<div class="sh-res"><span class="est-badge">Estimate</span><b id="sh-out">${fmtNum(r.w)} ${U()} × ${r.r}</b>${r.perHand ? '<small class="sh-ph">per hand (each dumbbell)</small>' : ''}<small>${esc(r.note)}</small></div>`;
    openSheet(`Starting weight · ${ex.name}`, `<div class="start-help" id="start-help">
      <p class="fine">Never done this lift? A safe place to start, from your body weight and experience. It’s a rough guide: your first set tells you more.</p>
      <label class="sh-row"><span>Your body weight</span><span class="sh-in"><input id="sh-bw" type="number" inputmode="decimal" step="any" min="0" value="${latestBodyweight() || ''}" placeholder="${U() === 'kg' ? '70' : '155'}" aria-label="Body weight in ${U()}"><small>${U()}</small></span></label>
      <div class="sh-row col"><span>Lifting experience</span><div class="seg" id="sh-exp" role="radiogroup" aria-label="Lifting experience">${[['new', 'New to it'], ['some', 'A few months'], ['year', 'A year +']].map(([k, t]) => `<button type="button" data-exp="${k}" role="radio" aria-checked="${k === exp}" class="${k === exp ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div id="sh-result" aria-live="polite"></div>
      <button type="button" class="primary" id="sh-use">Use this weight</button>${onBack ? '<button type="button" class="secondary" id="sh-back">Back to the block</button>' : ''}</div>`, el => {
      const draw = () => { el.querySelector('#sh-result').innerHTML = resHTML(calc(el)); };
      el.querySelector('#sh-bw').addEventListener('input', draw);
      el.querySelector('#sh-exp').addEventListener('click', e => { const b = e.target.closest('[data-exp]'); if (!b) return; exp = b.dataset.exp; el.querySelectorAll('#sh-exp [data-exp]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); draw(); });
      el.querySelector('#sh-use').onclick = () => { const r = calc(el), bw = +el.querySelector('#sh-bw').value;
        db.settings.start_help = { bw: bw > 0 ? bw : null, u: U(), exp }; save(); closeSheet(); cb && cb(r); };
      const bk = el.querySelector('#sh-back'); if (bk) bk.onclick = () => onBack();
      draw();
    });
  }

  // ---------------- PLAN ----------------


  // ---------------- v3.4.0: Home start paths (Bodyweight, Dumbbell, Stretching, Pain relief) ----------------
  const START_PATHS = {
    bodyweight: {
      id: 'bodyweight', name: 'Bodyweight', blurb: 'No weights needed. A short beginner session you can do on the floor.', mins: 10, icon: 'sparkle',
      browse: 'bodyweight', browseLabel: 'Browse more bodyweight exercises',
      moves: [
        { id: 'bodyweight-squat', sets: 2, reps: '8-12' },
        { id: 'incline-push-up', sets: 2, reps: '8-12' },
        { id: 'glute-bridge', sets: 2, reps: '10-12' },
        { id: 'dead-bug', sets: 2, reps: '8-10' },
        { id: 'plank', sets: 2, reps: '20s' }
      ]
    },
    dumbbell: {
      id: 'dumbbell', name: 'Dumbbell', blurb: 'A short session if you have a pair of dumbbells.', mins: 12, icon: 'dumbbell',
      browse: 'dumbbell', browseLabel: 'Browse more dumbbell exercises',
      moves: [
        { id: 'goblet-squat', sets: 2, reps: '10-12' },
        { id: 'dumbbell-floor-press', sets: 2, reps: '8-10' },
        { id: 'two-dumbbell-row', sets: 2, reps: '10-12' },
        { id: 'dumbbell-shoulder-press', sets: 2, reps: '8-10' },
        { id: 'plank', sets: 2, reps: '30s' }
      ]
    }
  };
  function helpRoutineId(q) {
    const s = String(q || '').toLowerCase();
    if (/frozen|adhesive|shoulder pain|stiff shoulder/.test(s)) return 'frozen-shoulder';
    if (/tech neck|neck/.test(s)) return 'neck-tech-neck';
    if (/rounded/.test(s)) return 'rounded-shoulders';
    if (/lower back|back pain/.test(s)) return 'lower-back';
    if (/hip/.test(s)) return 'hips';
    if (/sciatica/.test(s)) return 'sciatica';
    if (/desk/.test(s)) return 'desk-posture';
    return null;
  }
  function helpChipHTML() {
    return (C.POSTURE_HELP || []).map(([label, q]) => {
      const id = helpRoutineId(q);
      return id ? `<button type="button" class="chip" data-mob-open="${esc(id)}">${esc(label)}</button>` : '';
    }).join('');
  }
  function renderStartPaths() {
    const box = $('#start-paths'); if (!box) return;
    box.innerHTML = `<div class="sp-h"><b>What do you want to do?</b><small>Pick one anytime.</small></div>
      <div class="sp-grid">
        <button type="button" class="start-path" data-start-path="bodyweight"><span class="sp-ic">${icon('sparkle')}</span><span class="sp-copy"><b>Bodyweight</b><small>No weights, just you</small></span></button>
        <button type="button" class="start-path" data-start-path="dumbbell"><span class="sp-ic">${icon('dumbbell')}</span><span class="sp-copy"><b>Dumbbell</b><small>If you have a pair</small></span></button>
        <button type="button" class="start-path" data-start-path="stretch"><span class="sp-ic">${icon('stretch')}</span><span class="sp-copy"><b>Stretching</b><small>About 5 minutes</small></span></button>
        <button type="button" class="start-path" data-start-path="pain"><span class="sp-ic">${icon('heart')}</span><span class="sp-copy"><b>Pain relief</b><small>Stiff or sore</small></span></button>
      </div>`;
    paintIcons(box);
  }
  function openStartPath(id) {
    if (id === 'stretch') { openMobility(); return; }
    if (id === 'pain') { openMobility('pain'); return; }
    if (START_PATHS[id]) { go('path', id); return; }
  }
  function renderPath(arg) {
    const title = $('#path-title'), body = $('#path-body'); if (!body) return;
    const r = START_PATHS[arg];
    if (!r) { goHome(); return; }
    title.textContent = r.name;
    const moves = r.moves.map(m => {
      const it = C.hydrateItem({ id: m.id, sets: m.sets, reps: m.reps }); if (!it) return '';
      return `<button type="button" class="mob-move" data-path-ex="${esc(m.id)}">${formAnim(it, 'md')}<span class="t"><b>${esc(it.name)}</b><small>${esc(moveHoldLabel(m))}</small></span></button>`;
    }).join('');
    body.innerHTML = `<p class="mob-lead">${esc(r.blurb)} About ${r.mins} minutes · ${r.moves.length} moves. Go gently, and stop if anything hurts.</p>
      <h3 class="mob-h">The moves</h3>
      <div class="mob-moves">${moves}</div>
      <button type="button" class="primary wide" id="path-start" data-path-start="${esc(r.id)}">${iconFill('play')}Start this workout</button>
      <button type="button" class="text-btn" id="path-browse" data-path-browse="${esc(r.browse)}">${esc(r.browseLabel)}</button>`;
    paintIcons(body);
  }
  async function startPathWorkout(id) {
    if (!staleAsked && staleWorkout()) { askStaleWorkout(() => startPathWorkout(id)); return; } // v3.7.1 bug 2
    const r = START_PATHS[id]; if (!r) return;
    const cur = activeWorkout();
    if (cur && !cur.showSummary && !liveAsked) { askLiveUnfinished(() => startPathWorkout(id)); return; }
    liveAsked = false;
    const exercises = r.moves.map(m => {
      const e = C.EXERCISES[m.id];
      return { id: m.id, name: (e && e.name) || m.id, sets: m.sets, reps: m.reps };
    });
    exercises.forEach(ex => ensureExercise(ex));
    const t = nowDate();
    db.meta.workout = { day: C.dayKey(t), dow: t.getDay(), started_at: nowISO(), idx: 0, rows: {}, custom: { title: r.name, empty: true, exercises, path: r.id } };
    markFreshWorkout(db.meta.workout); // v3.8.2
    save(); buzz(15); startWorkout();
  }
  function browsePathEquipment(equip) {
    LF.equipment = equip || '';
    LF.type = ''; LF.level = ''; LF.move = ''; LF.favs = false;
    libMuscle = '';
    goTab('plan');
    setTimeout(() => {
      if ($('#lib-search')) $('#lib-search').value = '';
      renderLibChips(); renderLibrary('');
      const el = $('#lib-search') || $('#lib-count');
      if (el) el.scrollIntoView({ block: 'start' });
    }, 80);
  }

  // ---------------- v3.3.2: Mobility & Recovery (dedicated screen, ready-made ~5 min routines) ----------------
  function openMobility(arg) { go('mobility', arg || null); }
  function mobilityRoutine(id) { return (C.MOBILITY_ROUTINES || []).find(r => r.id === id) || null; }
  function moveHoldLabel(m) {
    const timed = !!(C.EXERCISES[m.id] && C.EXERCISES[m.id].timed) || /s$/.test(String(m.reps));
    return `${m.sets} set${+m.sets === 1 ? '' : 's'} × ${m.reps}${timed || !/^\d+(-\d+)?$/.test(String(m.reps)) ? '' : ' reps'}`;
  }
  function renderMobility(arg) {
    const title = $('#mob-title'), body = $('#mob-body'); if (!body) return;
    const routines = C.MOBILITY_ROUTINES || [];
    if (arg && arg !== 'browse' && arg !== 'pain') {
      const r = mobilityRoutine(arg);
      if (!r) { renderMobility(null); return; }
      title.textContent = r.name;
      const moves = r.moves.map(m => {
        const it = C.hydrateItem({ id: m.id, sets: m.sets, reps: m.reps }); if (!it) return '';
        return `<button type="button" class="mob-move" data-mob-ex="${esc(m.id)}">${formAnim(it, 'md')}<span class="t"><b>${esc(it.name)}</b><small>${esc(moveHoldLabel(m))}</small></span></button>`;
      }).join('');
      body.innerHTML = `<p class="mob-lead">${esc(r.blurb)} About ${r.mins} minutes · ${r.moves.length} moves.</p>
        <div class="post-safe" id="mob-safe"><b>${icon('info')}Go gently</b><p>${esc(C.POSTURE_SAFETY)}</p><p class="fine" style="margin:6px 0 0">For general guidance only — not medical or nutrition advice.</p></div>
        <h3 class="mob-h">The moves</h3>
        <div class="mob-moves">${moves}</div>
        <button type="button" class="primary wide" id="mob-start" data-mob-start="${esc(r.id)}">${iconFill('play')}Start this routine</button>`;
      paintIcons(body);
      return;
    }
    if (arg === 'browse') {
      title.textContent = 'All 25 moves';
      const ids = C.postureIds();
      body.innerHTML = `<p class="mob-lead">The full Posture &amp; Stretch group. You can also search by a problem, like “frozen shoulder”, in the Exercise library.</p>
        <div class="lib-list" id="mob-browse">${ids.map(id => {
          const e = C.EXERCISES[id]; if (!e) return '';
          const m = C.libMeta(id), hyd = C.hydrateItem({ id, sets: 3, reps: (m && m.reps) || '8-10' });
          return `<button type="button" class="lib-item" data-mob-ex="${esc(id)}">${formAnim(hyd, 'md')}<span><b>${esc(e.name)}</b><small>${esc((e.muscles || []).join(' · '))}</small><small class="lib-meta">${m && m.timed ? 'hold ' + esc(m.reps) : esc((m && m.reps) || '')}</small></span></button>`;
        }).join('')}</div>`;
      paintIcons(body);
      return;
    }
    const pain = arg === 'pain';
    title.textContent = pain ? 'Pain relief' : 'Mobility & Recovery';
    const lead = pain
      ? 'Pick what feels stiff or sore. Frozen shoulder is first. Each routine is about five minutes. This is gentle movement, not a medical diagnosis.'
      : 'Pick what feels tight, or start with stretching. Each routine is about five minutes. Tap one to see the moves, then start it as a workout.';
    body.innerHTML = `${pain ? aiPainSlotHTML() : ''}<p class="mob-lead">${lead}</p>
      <h3 class="mob-h">${pain ? 'What feels off?' : 'Or jump to a problem'}</h3>
      <div id="mob-help" class="fb-chips" role="list">${helpChipHTML()}</div>
      <h3 class="mob-h">Choose a routine</h3>
      <div class="mob-tiles">${routines.map(r => `<button type="button" class="mob-tile" data-mob-open="${esc(r.id)}"><span class="mob-tile-ic">${icon(r.icon || 'stretch')}</span><span class="t"><b>${esc(r.name)}</b><small>${esc(r.blurb)}</small><small class="mob-meta">${r.mins} min · ${r.moves.length} moves</small></span></button>`).join('')}</div>
      <button type="button" class="text-btn mob-browse-btn" id="mob-browse-btn" data-mob-open="browse">Browse all 25 moves</button>
      <p class="fine" style="margin-top:10px;text-align:center">For general guidance only — not medical or nutrition advice.</p>`;
    paintIcons(body);
    if (pain) renderAiPain(); // v3.5.0
  }
  async function startMobilityRoutine(id) {
    if (!staleAsked && staleWorkout()) { askStaleWorkout(() => startMobilityRoutine(id)); return; } // v3.7.1 bug 2
    const r = mobilityRoutine(id); if (!r) return;
    const cur = activeWorkout();
    if (cur && !cur.showSummary && !liveAsked) { askLiveUnfinished(() => startMobilityRoutine(id)); return; }
    liveAsked = false;
    const exercises = r.moves.map(m => {
      const e = C.EXERCISES[m.id];
      return { id: m.id, name: (e && e.name) || m.id, sets: m.sets, reps: m.reps };
    });
    exercises.forEach(ex => ensureExercise(ex));
    const t = nowDate();
    db.meta.workout = { day: C.dayKey(t), dow: t.getDay(), started_at: nowISO(), idx: 0, rows: {}, custom: { title: r.name, empty: true, exercises, mobility: r.id } };
    markFreshWorkout(db.meta.workout); // v3.8.2
    save(); buzz(15); startWorkout();
  }

  // ================= v3.5.0: FitSet AI (Gemini via Firebase AI Logic) — UI insertion points =================
  // Each feature has ONE insertion function so placement is easy to move:
  //   aiPainSlotHTML()/renderAiPain()  → top of the Pain relief screen
  //   renderDietLaunch()               → slim bar under the four Home tiles (#diet-launch)
  //   renderDietPlanCard()             → Plan, under the week (#diet-plan-card)
  //   renderLibAi(q)                   → "Ask FitSet AI" row above the library results (#lib-ai)
  //   #home-search                     → search icon in the Home header (opens the library search)
  // When AI isn't configured (live until the Firebase console steps are done), the diet bar, Plan card and
  // search row stay hidden and the pain card shows a quiet "coming soon" line. Nothing else changes.
  const AI = window.FitSetAI || null;
  const aiOn = () => !!(AI && AI.configured());
  const aiBadge = () => '<span class="ai-badge" aria-label="AI feature">AI</span>';
  function aiFine(extra) {
    const left = AI ? AI.quotaLeft() : 0, lim = AI ? AI.cfg().dailyLimit : 0;
    return `<p class="ai-fine">${extra ? esc(extra) + ' ' : ''}Uses Google Gemini · ${left} of ${lim} AI requests left today.</p>`;
  }
  const aiMsg = (msg, cls = '') => `<div class="ai-msg ${cls}" role="status">${icon('info')}<span>${esc(msg)}</span></div>`;
  const aiBusy = label => `<div class="ai-msg ai-busy" role="status"><span class="ai-spin" aria-hidden="true"></span><span>${esc(label)}</span></div>`;
  function aiMoveList(moves) {
    return moves.map(m => {
      const it = C.hydrateItem({ id: m.id, sets: m.sets, reps: m.reps }); if (!it) return '';
      return `<button type="button" class="mob-move" data-mob-ex="${esc(m.id)}">${formAnim(it, 'md')}<span class="t"><b>${esc(it.name)}</b><small>${esc(moveHoldLabel(m))}</small>${m.note ? `<small class="ai-note" dir="auto">${esc(m.note)}</small>` : ''}</span></button>`;
    }).join('');
  }
  // ---- Feature 1: Tell me what hurts ----
  let aiPainLast = null;
  function aiPainAllowed() {
    const ids = new Set(C.postureIds());
    (C.MOBILITY_ROUTINES || []).forEach(r => r.moves.forEach(m => ids.add(m.id)));
    return [...ids].filter(id => C.EXERCISES[id]).map(id => ({ id, name: C.EXERCISES[id].name }));
  }
  function aiPainSlotHTML() { return '<div id="ai-pain" class="ai-card" role="region" aria-label="Tell me what hurts"></div>'; }
  function renderAiPain() {
    const box = $('#ai-pain'); if (!box) return;
    if (!aiOn()) {
      box.classList.add('ai-soon');
      box.innerHTML = `<div class="ai-head">${aiBadge()}<b>Tell me what hurts</b><span class="ai-soon-tag">Coming soon</span></div><p class="ai-fine">Soon you can describe it in your own words. For now, pick a routine below.</p>`;
      return;
    }
    box.classList.remove('ai-soon');
    box.innerHTML = `<div class="ai-head">${aiBadge()}<b>Tell me what hurts</b></div>
      <p class="ai-sub">Say it in your own words and any language, like “frozen shoulder”, “back stiff from driving” or “कमर में दर्द”.</p>
      <div class="ai-ask"><div class="ai-speak-wrap"><input id="aip-q" type="text" dir="auto" lang="" maxlength="160" autocomplete="off" enterkeyhint="send" placeholder="What feels stiff or sore?" aria-label="What hurts"><button type="button" class="ai-mic hidden" id="aip-mic" aria-label="Speak what hurts" aria-pressed="false">${icon('mic')}</button></div><button type="button" class="ai-go" id="aip-go">Ask</button></div>
      <p class="ai-mic-hint" id="aip-mic-hint" aria-live="polite"></p>
      <div id="aip-out" aria-live="polite">${aiPainLast ? aiPainResultHTML(aiPainLast) : ''}</div>
      ${aiFine('General guidance, not a diagnosis.')}`;
    paintIcons(box);
    wireAiVoiceUi();
  }
  function aiPainResultHTML(r) {
    if (r.red) return `<div class="ai-red" role="alert"><b>${icon('info')}Please get medical help</b><p dir="auto">${esc(r.msg || AI.RED_MSG(r.red, r.lang))}</p>${r.lang && r.lang !== 'en' && !r.msg ? '' : ''}</div>`;
    if (r.err) {
      const id = helpRoutineId(r.q), rt = id && mobilityRoutine(id);
      return aiMsg(r.err) + (rt ? `<button type="button" class="secondary wide ai-fallback" data-mob-open="${esc(rt.id)}">Try the ready-made ${esc(rt.name)} routine</button>` : '');
    }
    const p = r.plan;
    const local = AI.physioFor(r.lang);
    return `<div class="ai-result" dir="auto"><div class="ai-result-h"><h3 class="mob-h" dir="auto">${esc(p.title)}</h3><button type="button" class="ai-listen hidden" id="aip-listen" aria-label="Listen to this routine" aria-pressed="false">${icon('speaker')}Listen</button></div>${p.why ? `<p class="mob-lead" dir="auto">${esc(p.why)}</p>` : ''}
      <div class="mob-moves" dir="ltr">${aiMoveList(p.moves)}</div>
      <div class="post-safe ai-physio"><b>${icon('info')}See a physio if…</b><p dir="auto">${esc(local || p.safety || AI.PHYSIO_NOTE)}</p>${r.lang !== 'en' && !local && p.safety ? `<p class="ai-fine">${esc(AI.PHYSIO_NOTE)}</p>` : ''}</div>
      <button type="button" class="primary wide" id="aip-start">${iconFill('play')}Start routine</button></div>`;
  }
  async function askAiPain() {
    const inp = $('#aip-q'), out = $('#aip-out'); if (!inp || !out) return;
    const q = inp.value.trim();
    if (q.length < 3) { out.innerHTML = aiMsg('Type a few words about what hurts, for example “stiff neck from my desk”.'); paintIcons(out); inp.focus(); return; }
    const red = AI.redFlag(q), lang = AI.detectLang(q);
    if (red) { aiPainLast = { q, red, lang }; out.innerHTML = aiPainResultHTML(aiPainLast); paintIcons(out); return; } // never sent, no request used
    const go = $('#aip-go'); if (go) go.disabled = true;
    out.innerHTML = aiBusy('Building a gentle routine…');
    const allowed = aiPainAllowed();
    const res = await AI.ask('pain', AI.painPrompt(q, allowed, lang), AI.MAX_TOKENS.pain);
    let r;
    if (!res.ok) r = { q, lang, err: res.msg };
    else {
      const p = AI.parsePain(res.text, allowed.map(a => a.id));
      if (p.ok) r = { q, lang, plan: p };
      else if (p.reason === 'red-flag') r = { q, lang, red: p.label, msg: p.message };
      else r = { q, lang, err: 'FitSet AI couldn’t build a safe routine from that. Try different words, or pick a ready-made routine below.' };
    }
    aiPainLast = r;
    if (NAV.view === 'mobility') renderAiPain();
  }
  async function startAiPainRoutine() {
    if (!staleAsked && staleWorkout()) { askStaleWorkout(() => startAiPainRoutine()); return; } // v3.7.1 bug 2
    const r = aiPainLast; if (!r || !r.plan) return;
    const cur = activeWorkout();
    if (cur && !cur.showSummary && !liveAsked) { askLiveUnfinished(() => startAiPainRoutine()); return; }
    liveAsked = false;
    const exercises = r.plan.moves.map(m => ({ id: m.id, name: (C.EXERCISES[m.id] && C.EXERCISES[m.id].name) || m.id, sets: m.sets, reps: m.reps }));
    exercises.forEach(ex => ensureExercise(ex));
    const t = nowDate();
    db.meta.workout = { day: C.dayKey(t), dow: t.getDay(), started_at: nowISO(), idx: 0, rows: {}, custom: { title: r.plan.title, empty: true, exercises, mobility: 'ai-pain' } };
    markFreshWorkout(db.meta.workout); // v3.8.2
    save(); buzz(15); startWorkout();
  }
  // ---- Feature 2: Diet chart ----
  let dietDraft = null, dietPrefsUI = { goal: 'maintain', diet: 'veg', cuisine: 'Indian', kcal: '', allergies: '', days: 1, lang: '' }, dietState = null;
  const DIET_LANGS = [['en', 'English'], ['hi', 'हिन्दी (Hindi)'], ['hinglish', 'Hinglish'], ['pa', 'ਪੰਜਾਬੀ (Punjabi)'], ['pa-latn', 'Punjabi (Roman)'], ['gu', 'ગુજરાતી (Gujarati)'], ['bn', 'বাংলা (Bengali)'], ['ta', 'தமிழ் (Tamil)'], ['ur', 'اردو (Urdu)'], ['es', 'Español'], ['fr', 'Français'], ['ar', 'العربية (Arabic)'], ['zh', '中文 (Chinese)']];
  function phoneLang() { const l = String((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase(); const b = l.split('-')[0]; return DIET_LANGS.some(([c]) => c === b) ? b : 'en'; }
  function renderDietLaunch() {
    const box = $('#diet-launch'); if (!box) return;
    if (!aiOn()) { box.innerHTML = ''; return; }
    const saved = AI.loadDiet();
    box.innerHTML = `<button type="button" class="ql-open-btn diet-open-btn" id="diet-open" data-ai-diet><span class="qo-ic">${icon('leaf')}</span><span class="qo-t"><b>Diet chart ${aiBadge()}</b><small>${saved ? 'Your saved chart · tap to view' : 'Build a meal plan for your goal'}</small></span><span class="qo-chev">${icon('right')}</span></button>`;
  }
  function renderDietPlanCard() {
    const box = $('#diet-plan-card'); if (!box) return;
    const saved = aiOn() && AI.loadDiet();
    if (!saved) { box.innerHTML = ''; return; }
    const d0 = saved.chart.days[0];
    box.innerHTML = `<button type="button" class="mob-entry diet-entry" data-ai-diet aria-label="Your diet chart"><span class="mob-entry-ic" aria-hidden="true">${icon('leaf')}</span><span class="mob-entry-t"><b>Your diet chart ${aiBadge()}</b><small>${esc(saved.chart.title)} · ${esc(d0.meals.map(m => m.meal).join(', '))}</small></span><span class="mob-entry-chev" aria-hidden="true">${icon('right')}</span></button>`;
  }
  const DIET_SEGS = {
    goal: [['lose', 'Lose fat'], ['maintain', 'Maintain'], ['gain', 'Gain'], ['muscle', 'Muscle']],
    diet: [['veg', 'Veg'], ['eggetarian', 'Egg'], ['non-veg', 'Non-veg'], ['vegan', 'Vegan']],
    days: [[1, 'One day'], [7, 'Seven days']],
  };
  const CUISINES = ['Indian', 'North Indian', 'South Indian', 'Gujarati', 'Bengali', 'Mediterranean', 'Western', 'East Asian', 'Mexican', 'Middle Eastern', 'Mixed'];
  function dietChartHTML(chart, saved) {
    const rtl = AI.isRtl(chart.lang);
    return `<div class="diet-chart" id="diet-chart" dir="${rtl ? 'rtl' : 'auto'}" lang="${esc(chart.lang || 'en')}"><div class="ai-result-h"><h3 class="mob-h" dir="auto">${esc(chart.title)}</h3><button type="button" class="ai-listen hidden" id="diet-listen" aria-label="Listen to this chart" aria-pressed="false">${icon('speaker')}Listen</button></div>
      ${chart.removed ? aiMsg(`${chart.removed} item${chart.removed === 1 ? '' : 's'} didn’t match your diet or allergies, so FitSet flagged ${chart.removed === 1 ? 'it' : 'them'} for a swap.`, 'warn') : ''}
      ${chart.days.map(d => `<div class="diet-day"><div class="diet-day-h"><b>${esc(d.day)}</b>${d.kcal ? `<small>≈ ${d.kcal} kcal</small>` : ''}</div>
        ${d.meals.map(m => `<div class="diet-meal${m.flagged ? ' flagged' : ''}"><span class="dm-n" dir="auto">${esc(m.meal)}</span><span class="dm-f" dir="auto">${esc(m.food)}</span>${m.kcal ? `<span class="dm-k">${m.kcal}</span>` : ''}</div>`).join('')}
        ${d.kcalNote ? `<p class="diet-kcal-note">${esc(d.kcalNote)}</p>` : ''}</div>`).join('')}
      ${chart.tips && chart.tips.length ? `<ul class="diet-tips">${chart.tips.map(t => `<li dir="auto">${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="post-safe" dir="ltr"><b>${icon('info')}General guidance</b><p dir="auto">${esc(chart.lang && chart.lang !== 'en' && !['hi','hinglish','pa','pa-latn','es','fr','ar','zh'].includes(chart.lang) ? (chart.note || AI.DIET_NOTE) : AI.dietNoteFor(chart.lang || 'en'))}</p><p class="ai-fine" dir="ltr">For general guidance only — not medical or nutrition advice.</p>${chart.lang && chart.lang !== 'en' ? `<p class="ai-fine" dir="ltr">${esc(AI.DIET_NOTE)}</p>` : ''}</div>
      ${saved ? `<p class="ai-fine">Saved on this phone ${esc(relDays(saved))}. Only you can see it.</p>` : ''}
    </div>`;
  }
  function renderDiet() {
    const body = $('#diet-body'); if (!body) return;
    if (!aiOn()) { body.innerHTML = `<div class="ai-card ai-soon"><div class="ai-head">${aiBadge()}<b>Diet chart</b><span class="ai-soon-tag">Coming soon</span></div><p class="ai-fine">FitSet AI isn’t switched on yet.</p></div>`; paintIcons(body); return; }
    const saved = AI.loadDiet(), p = dietPrefsUI;
    const seg = (k) => `<div class="seg wrap diet-seg" role="group" data-dseg="${k}">${DIET_SEGS[k].map(([v, l]) => `<button type="button" data-v="${v}" class="${String(p[k]) === String(v) ? 'on' : ''}" aria-pressed="${String(p[k]) === String(v)}">${l}</button>`).join('')}</div>`;
    let out = '';
    if (dietState && dietState.busy) out = aiBusy(p.days === 7 ? 'Making your 7-day chart…' : 'Making your meal chart…');
    else if (dietState && dietState.err) out = aiMsg(dietState.err);
    else if (dietDraft) out = dietChartHTML(dietDraft.chart) + `<div class="diet-acts"><button type="button" class="primary wide" id="diet-save">${icon('check')}Save chart</button></div>`;
    else if (saved) out = dietChartHTML(saved.chart, saved.saved_at) + `<div class="diet-acts"><button type="button" class="text-btn" id="diet-del">Remove saved chart</button></div>`;
    body.innerHTML = `<div class="ai-card"><div class="ai-head">${aiBadge()}<b>Build a meal plan</b></div>
      <label class="diet-l">Goal</label>${seg('goal')}
      <label class="diet-l">Food</label>${seg('diet')}
      <label class="diet-l" for="diet-cuisine">Cuisine</label>
      <select id="diet-cuisine" class="diet-in">${CUISINES.map(c => `<option${c === p.cuisine ? ' selected' : ''}>${c}</option>`).join('')}</select>
      <div class="diet-row"><div><label class="diet-l" for="diet-kcal">Calories a day <small>(optional)</small></label><input id="diet-kcal" class="diet-in" type="number" inputmode="numeric" min="1000" max="4500" step="50" placeholder="e.g. 2000" value="${esc(p.kcal)}"><p class="diet-kcal-hint" id="diet-kcal-hint">${esc(dietKcalHint(p))}</p></div></div>
      <label class="diet-l" for="diet-allergy">Allergies or foods to avoid <small>(optional)</small></label>
      <div class="ai-speak-wrap diet-speak"><input id="diet-allergy" class="diet-in" type="text" dir="auto" maxlength="80" placeholder="e.g. peanuts, lactose" value="${esc(p.allergies)}" aria-label="Allergies or foods to avoid"><button type="button" class="ai-mic hidden" id="diet-mic" aria-label="Speak allergies or notes" aria-pressed="false">${icon('mic')}</button></div>
      <p class="ai-mic-hint" id="diet-mic-hint" aria-live="polite"></p>
      <label class="diet-l">Length</label>${seg('days')}
      <label class="diet-l" for="diet-lang">Chart language</label>
      <select id="diet-lang" class="diet-in">${DIET_LANGS.map(([c, l]) => `<option value="${c}"${c === (p.lang || phoneLang()) ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <button type="button" class="primary wide" id="diet-go"${dietState && dietState.busy ? ' disabled' : ''}>${icon('sparkle')}${saved || dietDraft ? 'Make a new chart' : 'Make my chart'}</button>
      ${aiFine('For general guidance only — not medical or nutrition advice.')}
    </div><div id="diet-out" aria-live="polite">${out}</div>`;
    paintIcons(body);
    const kcalIn = $('#diet-kcal'), hint = $('#diet-kcal-hint');
    if (kcalIn && hint) kcalIn.addEventListener('input', () => {
      dietPrefsUI.kcal = kcalIn.value;
      hint.textContent = dietKcalHint(dietPrefsUI);
    });
    wireAiVoiceUi();
  }
  function readDietForm() {
    const v = id => ($(id) ? $(id).value : '');
    dietPrefsUI.cuisine = v('#diet-cuisine') || dietPrefsUI.cuisine;
    dietPrefsUI.kcal = v('#diet-kcal'); dietPrefsUI.allergies = v('#diet-allergy'); dietPrefsUI.lang = v('#diet-lang') || dietPrefsUI.lang || phoneLang();
    return AI.dietPrefs(dietPrefsUI);
  }
  function dietBodyProfile() {
    // Read-only: latest logged body weight, or the starting-weight helper's last figure. Never writes liftlog.v1.
    const last = (db.bodyweight || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    const help = S().start_help;
    let kg = 0;
    if (last && +last.weight > 0) kg = C.convert(+last.weight, last.unit || 'lb', 'kg');
    else if (help && +help.bw > 0) kg = C.convert(+help.bw, help.u || 'lb', 'kg');
    const age = S().age;
    return { kg: +kg || 0, sex: S().gender || null, age: +age > 0 ? +age : null };
  }
  function dietKcalHint(p) {
    if (String((p && p.kcal) || '').trim()) return '';
    const t = AI.dietCalorieTarget({ goal: (p && p.goal) || 'maintain', kcal: '' }, dietBodyProfile());
    return 'We\'ll aim for about ' + t + ' kcal';
  }
  async function askDiet() {
    const prefs = readDietForm();
    prefs.kcal = AI.dietCalorieTarget(dietPrefsUI, dietBodyProfile());
    dietState = { busy: true }; dietDraft = null; renderDiet();
    const res = await AI.ask('diet', AI.dietPrompt(prefs), prefs.days === 7 ? AI.MAX_TOKENS.diet7 : AI.MAX_TOKENS.diet1);
    if (!res.ok) dietState = { err: res.msg };
    else {
      const d = AI.parseDiet(res.text, prefs);
      if (d.ok) { dietDraft = d; dietState = null; } else dietState = { err: 'FitSet AI couldn’t make a clear chart this time. Please try again.' };
    }
    if (NAV.view === 'diet') { renderDiet(); const o = $('#diet-out'); if (o && o.firstElementChild) o.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }
  // ---- Feature 3: natural-language library search ----
  let libAiState = null, aiCatalog = null;
  function catalog() { return aiCatalog || (aiCatalog = AI.buildCatalog(C.libraryList().map(e => Object.assign({ post: (C.postureIds() || []).includes(e.id) }, e)), C.PROGRAMS, C.MOBILITY_ROUTINES)); }
  function renderLibAi(q) {
    const box = $('#lib-ai'); if (!box) return;
    q = String(q || '').trim();
    if (!aiOn() || !AI.isSentenceQuery(q)) { if (!libAiState || libAiState.q !== q) { box.innerHTML = ''; libAiState = null; } return; }
    if (libAiState && libAiState.q === q && !libAiState.idle) return; // keep the answer while it's for this query
    libAiState = { q, idle: true };
    box.innerHTML = `<button type="button" class="ai-row" id="lib-ai-go">${aiBadge()}<span class="ai-row-t"><b>Ask FitSet AI</b><small dir="auto">“${esc(q.slice(0, 60))}${q.length > 60 ? '…' : ''}”</small></span><span class="qo-chev">${icon('right')}</span></button>`;
  }
  function libAiResultHTML(st) {
    if (st.busy) return aiBusy('Finding the best matches…');
    if (st.err) return aiMsg(st.err) + `<p class="ai-fine">Normal results are below.</p>`;
    const r = st.res;
    const ex = r.exercises.map(id => { const e = C.EXERCISES[id]; if (!e) return ''; const hyd = libItem(id); return `<button type="button" class="lib-item" data-lib="${esc(id)}">${formAnim(hyd, 'md')}<span><b>${esc(e.name)}</b><small>${esc((e.muscles || []).join(' · '))}</small></span></button>`; }).join('');
    const pr = r.programs.map(k => { const p = C.PROGRAMS.find(x => x.key === k); return p ? `<button type="button" class="ai-chipbtn" data-prog="${esc(k)}">${icon('calendar')}<span>${esc(p.name)}</span></button>` : ''; }).join('');
    const rt = r.routines.map(id => { const m = mobilityRoutine(id); return m ? `<button type="button" class="ai-chipbtn" data-mob-route="${esc(id)}">${icon('stretch')}<span>${esc(m.name)}</span></button>` : ''; }).join('');
    return `<div class="ai-card ai-search"><div class="ai-head">${aiBadge()}<b>FitSet AI picks</b><button type="button" class="ai-x" id="lib-ai-x" aria-label="Close AI picks">${icon('x')}</button></div>
      ${r.note ? `<p class="ai-sub" dir="auto">${esc(r.note)}</p>` : ''}${pr || rt ? `<div class="ai-chips">${rt}${pr}</div>` : ''}<div class="lib-list">${ex}</div>${aiFine('Check the form guide before you start.')}</div>`;
  }
  async function askLibAi() {
    const box = $('#lib-ai'), q = ($('#lib-search') && $('#lib-search').value.trim()) || ''; if (!box || !q) return;
    libAiState = { q, busy: true }; box.innerHTML = libAiResultHTML(libAiState);
    const cat = catalog();
    const res = await AI.ask('search', AI.searchPrompt(q, cat), AI.MAX_TOKENS.search);
    if (!libAiState || libAiState.q !== q) return; // the query changed meanwhile
    if (!res.ok) libAiState = { q, err: res.msg };
    else { const r = AI.parseSearch(res.text, cat); libAiState = r.ok ? { q, res: r } : { q, err: 'FitSet AI didn’t find a good match. Try the normal results below.' }; }
    box.innerHTML = libAiResultHTML(libAiState); paintIcons(box);
  }
  function openLibSearch() {
    goTab('plan');
    setTimeout(() => { const q = $('#lib-search'); if (!q) return; q.scrollIntoView({ block: 'start' }); pageScrollBy(-70); try { q.focus({ preventScroll: true }); } catch (e) { q.focus(); } }, 120);
  }
  function initAiUI() {
    document.addEventListener('click', e => {
      if (e.target.closest('#home-search')) { buzz(6); openLibSearch(); return; }
      if (e.target.closest('[data-ai-diet]')) { buzz(6); go('diet'); return; }
      if (!AI) return;
      if (e.target.closest('#aip-go')) { askAiPain(); return; }
      if (e.target.closest('#aip-start')) { startAiPainRoutine(); return; }
      const seg = e.target.closest('[data-dseg] [data-v]');
      if (seg) { const k = seg.closest('[data-dseg]').dataset.dseg; readDietForm(); dietPrefsUI[k] = k === 'days' ? +seg.dataset.v : seg.dataset.v; renderDiet(); return; }
      if (e.target.closest('#diet-go')) { askDiet(); return; }
      if (e.target.closest('#diet-save')) { if (dietDraft && AI.saveDiet(dietDraft)) { dietDraft = null; toast('Diet chart saved on this phone'); renderDiet(); } else toast('Couldn’t save the chart on this phone'); return; }
      if (e.target.closest('#diet-del')) { askConfirm('Remove saved chart?', 'This only removes the diet chart. Your workouts are not touched.', 'Remove').then(ok => { if (ok) { AI.clearDiet(); renderDiet(); toast('Diet chart removed'); } }); return; }
      if (e.target.closest('#lib-ai-go')) { buzz(6); askLibAi(); return; }
      if (e.target.closest('#lib-ai-x')) { libAiState = { q: ($('#lib-search') || {}).value || '', idle: true, closed: true }; $('#lib-ai').innerHTML = ''; return; }
      const r = e.target.closest('#lib-ai [data-mob-route]'); if (r) { buzz(6); openMobility(r.dataset.mobRoute); return; }
      const pg = e.target.closest('#lib-ai [data-prog]'); if (pg) { const p = C.PROGRAMS.find(x => x.key === pg.dataset.prog); if (p) openProgram(p); return; }
      const li = e.target.closest('#lib-ai [data-lib]'); if (li) { openFormSheet(li.dataset.lib, libItem(li.dataset.lib)); return; }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'aip-q') { e.preventDefault(); askAiPain(); } });
    window.addEventListener('online', () => { if (NAV.view === 'mobility') renderAiPain(); });
  }

  function renderPlan() {
    renderBlockCard(); // v2.2.0 FEATURE 4
    const pd = planDays();
    $('#plan-len-label').textContent = pd + ' days a week';
    $('#plan-len-blurb').textContent = C.PLAN_META[pd].blurb;
    $('#plan-seg2').innerHTML = planSegHTML();
    const week = C.weekPlan(pd, db.planCustom), todayDow = nowDate().getDay();
    const fst = todayFinishedState(), finToday = fst.finished || fst.allDone; // v3.6.2 item 6: same logic as Home
    const wk0 = C.weekStart(nowDate()); const dateOf = dow => { const d = new Date(wk0); d.setDate(wk0.getDate() + ((dow + 6) % 7)); return d.getDate(); };
    $('#week-plan').innerHTML = week.map(day => {
      const thumbs = day.rest ? '' : (day.exercises || []).slice(0, 3).map(e => `<span data-ph="${esc(e.name || '')}"><img src="${esc(e.image1)}" alt="" loading="lazy"></span>`).join('');
      return `<button type="button" class="week-day${day.weekday === todayDow ? ' today' : ''}${day.rest ? ' rest' : ''}" data-dow="${day.weekday}" data-open="${day.weekday}">
        <span class="wd-pill">${esc(day.dayShort)}<small>${day.weekday === todayDow ? 'TODAY' : dateOf(day.weekday)}</small></span>
        <span class="wd-main"><b>${esc(day.title)}${day.weekday === todayDow && !day.rest && finToday ? `<span class="wd-fin">${icon('check')}Finished</span>` : ''}</b>${day.rest ? `<small class="mute">${esc(day.note || 'Rest')}</small>` : `<span class="mchips">${muscleChipsFor(day, 2)}</span>`}</span>
        <span class="wd-thumbs" aria-hidden="true">${thumbs}</span><span class="chev">${icon('right')}</span></button>`;
    }).join('');
    renderRoutines(); // FEATURE 5
    renderPrograms(); // v2.0.0 (muscle work moved to Progress → Muscles in v2.1.0)
    renderLibChips();
    renderLibrary($('#lib-search').value);
    renderDietPlanCard(); // v3.5.0
    renderSuppEntry(); // v3.8.0
  }
  function openDaySheet(dow) {
    const day = dayPlan(dow);
    const isToday = dow === nowDate().getDay();
    const body = () => {
      const d = dayPlan(dow);
      if (d.rest) return `<div class="empty-msg"><span class="em-ic">${icon('bed')}</span><b>Rest day</b>${esc(d.note || 'Recover. A walk or light stretch is perfect.')}</div>`;
      const mins = C.estimateMinutes(d, S().rest_secs);
      return `<div class="vw-sr" style="margin-top:0">${muscleChipsFor(d)}<span class="mchip">${icon('clock')}~${mins} min</span></div>
        ${(d.warmup || []).length ? `<h4 class="fine" style="font-weight:800;letter-spacing:.08em;text-transform:uppercase">Warm-up</h4>${d.warmup.map(e => `<div class="wd-row">${formAnim(e, 'md')}<div class="nm"><b>${esc(e.name)}</b><small>${esc(srText(e))}</small></div><div class="acts"><button type="button" class="form-btn" data-form="${esc(e.id)}" data-kind="wu">${icon('info')}Form</button></div></div>`).join('')}` : ''}
        <h4 class="fine" style="font-weight:800;letter-spacing:.08em;text-transform:uppercase">Workout</h4>
        ${(() => { const gs = ssGroups(d); return d.exercises.map((e, i) => { const g = gs[i], n = d.exercises[i + 1], linked = !!(g && gs[i + 1] && gs[i + 1].group === g.group);
          return `<div class="wd-row${g ? ` ss ss-${g.letter.toLowerCase()}` : ''}">${formAnim(e, 'md')}<div class="nm"><b>${esc(e.name)}</b><small>${esc(srText(e))}${g ? ` <span class="ss-badge ss-${g.letter.toLowerCase()}">${esc(ssName(g))}</span>` : ''}</small></div>
          <div class="acts"><button type="button" class="swap-btn" data-swap="${dow}" data-idx="${i}">${icon('swap')}Swap</button><button type="button" class="form-btn" data-form="${esc(e.id)}" data-idx="${i}">${icon('info')}Form</button></div></div>`
          + (n ? `<button type="button" class="link-btn${linked ? ' on' : ''}" data-link="${i}" aria-pressed="${linked}" aria-label="${linked ? 'Unlink' : 'Link'} ${esc(e.name)} and ${esc(n.name)} ${linked ? '' : 'as a superset'}">${icon('layers')}${linked ? 'Linked · tap to unlink' : 'Link as superset'}</button>` : ''); }).join(''); })()}
        <p class="fine">Link 2 exercises for a superset, 3 or more for a circuit. You rest only after the last one in each round.</p>
        <div class="btn-row"><button type="button" class="secondary" data-reset="${dow}">Reset day</button>${isToday ? `<button type="button" class="primary" id="day-start">${iconFill('play')}Start</button>` : ''}</div>`;
    };
    openSheet(`${day.dayName} · ${day.title}`, `<div id="day-body">${body()}</div>`, el => {
      el.addEventListener('click', e => {
        const z = e.target.closest('[data-zoom]'); if (z) { openViewer(z.dataset.zoom, findInDay(dow, z.dataset.zoom)); return; }
        const lk = e.target.closest('[data-link]'); // PILLAR 1: link / unlink neighbours
        if (lk) { const raw = dayRaw(dow), keys = C.toggleLink(raw.exercises.map(x => x.superset), +lk.dataset.link);
          raw.exercises.forEach((x, j) => { if (keys[j]) x.superset = keys[j]; else delete x.superset; }); saveDayRaw(dow, raw);
          el.querySelector('#day-body').innerHTML = body(); paintIcons(el); renderPlan(); if (dow === nowDate().getDay()) rerender(); buzz(8);
          const again = el.querySelector(`[data-link="${lk.dataset.link}"]`); if (again) again.focus(); return; }
        const sw = e.target.closest('[data-swap]'); if (sw) { openSwap(+sw.dataset.swap, +sw.dataset.idx, () => { el.querySelector('#day-body').innerHTML = body(); }); return; }
        const f = e.target.closest('[data-form]'); if (f) { openViewer(f.dataset.form, findInDay(dow, f.dataset.form)); return; }
        const rs = e.target.closest('[data-reset]');
        if (rs) { const pd = String(planDays()); if (db.planCustom[pd]) { delete db.planCustom[pd][String(dow)]; save(); } el.querySelector('#day-body').innerHTML = body(); renderPlan(); toast('Day reset'); return; }
        if (e.target.closest('#day-start')) { closeSheet(); startPlannedFromPlan(); }
      });
    });
  }
  const findInDay = (dow, id) => { const d = dayPlan(dow); return (d.exercises || []).concat(d.warmup || []).find(e => e.id === id); };
  function renderHeatmap() {
    const start = C.weekStart(nowDate()), byEx = {};
    Object.assign(byEx, C.workingSetCounts(db.sets, start)); // UPGRADE 4: weekly muscle volume counts working sets only
    const entries = Object.entries(byEx).map(([id, count]) => {
      const ex = exById(id);
      const lib = (ex && (C.EXERCISES[ex.id] || C.libraryList().find(x => C.normName(x.name) === C.normName(ex.name)))) || null;
      return { muscles: lib ? lib.muscles : ex && ex.muscle ? [ex.muscle] : [], muscle: lib ? lib.muscle : (ex && ex.muscle) || '', count };
    });
    const rows = C.weeklyMuscleVolume(entries), max = Math.max(1, ...rows.map(r => r.sets));
    $('#body-map').innerHTML = bodyMapSVG(rows);
    // v3.0.0: main-muscle sets (1 each) solid, helper sets (½ each) lighter, so the bar adds up to the number shown
    $('#heatmap').innerHTML = `<div class="hm-legend" aria-hidden="true"><span><i class="p"></i>main muscle · 1 per set</span><span><i class="h"></i>helper · ½ per set</span></div>`
      + rows.map(r => { const pw = (r.primary || 0) / max * 100, hw = (r.helper || 0) * 0.5 / max * 100;
        const detail = r.sets ? [r.primary ? `${r.primary} main` : '', r.helper ? `${r.helper} help` : ''].filter(Boolean).join(' + ') : '';
        return `<div class="hm-row" data-mg="${esc(r.id)}" aria-label="${esc(r.label)}: ${pluralize(r.sets || 0, 'set')}${detail ? ` (${esc(detail)})` : ''}"><span>${esc(r.label)}</span><div class="hm-bar"><i style="width:${pw.toFixed(1)}%"></i><i class="h" style="width:${hw.toFixed(1)}%"></i></div><b>${r.sets || '·'}${detail ? `<small>${esc(detail)}</small>` : ''}</b></div>`; }).join('');
  }
  // PILLAR 4: front/back body heatmap, shaded by this week's working sets per muscle (light → deep accent)
  const BODY = {
    front: [
      ['shoulders', 'M30 44c-7 1-11 7-11 14l12 3 5-13z M90 44c7 1 11 7 11 14l-12 3-5-13z'],
      ['chest', 'M38 46h21v19c-8 2-15 1-21-3z M61 46h21v16c-6 4-13 5-21 3z'],
      ['biceps', 'M20 62l11 2-2 22c-4 1-8 0-10-2z M100 62l-11 2 2 22c4 1 8 0 10-2z'],
      ['abs', 'M45 67c10 3 20 3 30 0l-2 36c-9 3-17 3-26 0z'],
      ['forearms', 'M18 88l10 1-2 18c-3 1-6 0-8-2z M102 88l-10 1 2 18c3 1 6 0 8-2z'], // v2.0.0
      ['quads', 'M42 112c6-2 12-1 17 1l-2 50c-5 2-10 2-14 0z M78 112c-6-2-12-1-17 1l2 50c5 2 10 2 14 0z'],
      ['calves', 'M44 172h11l-1 30h-9z M76 172h-11l1 30h9z'],
    ],
    back: [
      ['shoulders', 'M30 44c-7 1-11 7-11 14l12 3 5-13z M90 44c7 1 11 7 11 14l-12 3-5-13z'],
      ['back', 'M48 38h24l12 8-2 28-10 22H48L38 74l-2-28z'],
      ['triceps', 'M20 62l11 2-2 22c-4 1-8 0-10-2z M100 62l-11 2 2 22c4 1 8 0 10-2z'],
      ['glutes', 'M42 100c6-3 13-3 17 0v15c-6 3-12 3-17 0z M78 100c-6-3-13-3-17 0v15c6 3 12 3 17 0z'],
      ['hamstrings', 'M43 120c5-1 10-1 15 1l-2 44c-4 2-9 2-12 0z M77 120c-5-1-10-1-15 1l2 44c4 2 9 2 12 0z'],
      ['calves', 'M43 170c4-2 9-2 13 0l-2 32h-9z M77 170c-4-2-9-2-13 0l2 32h9z'],
    ],
  };
  const SILHOUETTE = 'M60 4a12 12 0 1 1 0 24a12 12 0 1 1 0-24z M52 29h16v8H52z M30 40h60c8 0 14 6 14 14l1 34-4 16-9 1-3-30-2 15c2 6 3 12 3 19l-4 18 1 50-3 20H71l-2-22-4-55h-10l-4 55-2 22H35l-3-20 1-50-4-18c0-7 1-13 3-19l-2-15-3 30-9-1-4-16 1-34c0-8 6-14 14-14z';
  function bodyMapSVG(rows) {
    const by = Object.fromEntries(rows.map(r => [r.id, r]));
    const fig = (side, dx) => `<g transform="translate(${dx} 0)"><path d="${SILHOUETTE}" class="hm-sil"/>${BODY[side].map(([m, d]) => {
      const r = by[m] || { label: cap(m), sets: 0 }, lv = C.heatLevel(r.sets);
      return `<path d="${d}" class="hm-m hm-l${lv}" data-m="${m}" data-level="${lv}" data-side="${side}"><title>${esc(r.label)}: ${r.sets} working set${r.sets === 1 ? '' : 's'} this week</title></path>`;
    }).join('')}<text x="60" y="222" class="hm-cap" text-anchor="middle">${side === 'front' ? 'Front' : 'Back'}</text></g>`;
    const desc = rows.map(r => `${r.label} ${r.sets}`).join(', ');
    const legend = C.HEAT_STEPS.map((h, i) => `<span class="hm-key"><i class="hm-sw hm-l${i}"></i>${h.label}</span>`).join('');
    return `<svg viewBox="0 0 260 228" role="img" aria-labelledby="bm-t bm-d" class="body-svg"><title id="bm-t">Muscles trained this week, front and back</title><desc id="bm-d">Working sets this week: ${esc(desc)}.</desc>${fig('front', 4)}${fig('back', 136)}</svg>
      <div class="hm-legend" aria-label="Legend: working sets per muscle this week">${legend}<span class="hm-key-t">sets / week</span></div>`;
  }
  let libMuscle = '';
  function renderLibChips() {
    const ms = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quads', 'hamstrings', 'glutes', 'abs', 'calves'];
    const hb = $('#lib-help'); if (hb) { hb.innerHTML = ''; hb.classList.add('hidden'); hb.hidden = true; } // v3.3.2: problem shortcuts moved to Mobility & Recovery
    if (LF.type === 'posture') LF.type = ''; // chip removed; search-by-problem still works
    $('#lib-chips').innerHTML = `<button type="button" class="chip ${!libMuscle ? 'on' : ''}" data-m="">All</button>` + ms.map(m => `<button type="button" class="chip ${libMuscle === m ? 'on' : ''}" data-m="${m}">${cap(m)}</button>`).join('');
  }
  function renderLibrary(q) {
    renderLibFilters();
    const list = C.filterLibrary({ q, muscle: libMuscle, equipment: LF.equipment, type: LF.type, level: LF.level, move: LF.move, ids: LF.favs ? favs() : null }); // v2.0.0 · v3.1.0 + movement
    const total = C.libraryList().length;
    $('#lib-count').textContent = list.length === total ? `${total} exercises` : `${list.length} of ${total} exercises`;
    const rc = $('#lib-result'); if (rc) rc.textContent = libFiltersOn() ? `${list.length} match${list.length === 1 ? '' : 'es'}` : '';
    $('#lib-list').innerHTML = list.map(e => {
      const hyd = C.hydrateItem({ id: e.id, sets: 3, reps: '8-10' });
      const m = C.libMeta(e.id), good = e.post ? C.matchedTags(e, q).slice(0, 3) : [];
      const meta = e.post ? `Posture &amp; Stretch · ${m.timed ? 'hold ' + esc(m.reps) : esc(m.reps) + ' reps'}${good.length ? ` · good for ${esc(good.join(', '))}` : ''}` : `${esc(m.equipLabel)} · ${esc(m.levelName)} · ${esc(cap(m.type))}`;
      return `<button type="button" class="lib-item" data-lib="${e.id}">${formAnim(hyd, 'md')}<span><b>${esc(e.name)}${isFav(e.id) ? `<i class="fav-dot" aria-label="favourite">${icon('star')}</i>` : ''}</b><small>${esc((e.muscles || []).join(' · '))}</small><small class="lib-meta">${meta}</small></span></button>`;
    }).join('') || `<div class="empty-msg"><span class="em-ic">${icon('search')}</span><b>No matches</b>${LF.favs && !favs().length ? 'No favourites yet. Open an exercise and tap ☆ Add to favourites.' : 'Try another word, like “row” or “legs”, or clear a filter.'}</div>`;
  }
  function openSwap(weekday, index, after) {
    const day = dayPlan(weekday), slot = day.exercises[index]; if (!slot) return;
    const host = $('#sheet-inner'); const prevHTML = host.innerHTML; const prevTitle = $('#sheet-title').textContent;
    const wasOpen = sheetLayer && !sheetLayer.closed;
    const html = `<div class="add-row"><i data-icon="search" class="add-ico"></i><input id="sw-q" type="search" placeholder="Search the library…" autocomplete="off" aria-label="Search the library" value="${esc(slot.muscle)}"></div><div id="sw-list" class="lib-list"></div>`;
    const bind = el => {
      const draw = () => {
        const hits = C.searchLibrary(el.querySelector('#sw-q').value);
        el.querySelector('#sw-list').innerHTML = hits.map(e => `<button type="button" class="lib-item" data-id="${e.id}">${formAnim(C.hydrateItem({ id: e.id, sets: slot.sets, reps: slot.reps }), 'sm', false)}<span><b>${esc(e.name)}</b><small>${esc((e.muscles || []).join(' · '))}</small></span></button>`).join('') || '<p class="fine">No matches.</p>';
      };
      el.querySelector('#sw-q').addEventListener('input', draw);
      el.querySelector('#sw-list').addEventListener('click', ev => {
        const b = ev.target.closest('[data-id]'); if (!b) return;
        ev.stopPropagation();
        saveDayRaw(weekday, C.replaceExercise(dayRaw(weekday), index, b.dataset.id));
        renderPlan(); toast('Exercise swapped');
        if (wasOpen && swapBackFn) { const f = swapBackFn; swapBackFn = null; f(); } // back to the day sheet
        else closeSheet();
      });
      draw();
    };
    if (wasOpen) { // swap is a sub-page of the day sheet: back returns to the day
      $('#sheet-title').textContent = 'Replace ' + slot.name;
      host.innerHTML = html; paintIcons(host); bind(host);
      const sub = openLayer('swap', () => { if (sheetLayer && !sheetLayer.closed) { $('#sheet-title').textContent = prevTitle; host.innerHTML = prevHTML; after && after(); } });
      swapBackFn = () => closeLayer(sub);
    } else openSheet('Replace ' + slot.name, html, bind);
  }
  let swapBackFn = null;
  $('#sheet-back').onclick = () => { const top = NAV.layers[NAV.layers.length - 1]; if (top && top.name === 'swap') { closeLayer(top); return; } closeSheet(); };

  function renderCalendar(anchor) {
    const base = anchor ? new Date(anchor) : nowDate();
    const year = base.getFullYear(), month = base.getMonth();
    const first = new Date(year, month, 1), startDow = (first.getDay() + 6) % 7, daysIn = new Date(year, month + 1, 0).getDate();
    const byDay = {};
    for (const s of db.sessions) { const k = s.day || C.dayKey(s.started_at); byDay[k] = (byDay[k] || 0) + sessionSets(s.id).length; }
    const title = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    let cells = C.DOW_SHORT.slice(1).concat(C.DOW_SHORT[0]).map(d => `<div class="dow">${d}</div>`).join('');
    for (let i = 0; i < startDow; i++) cells += `<div></div>`;
    const todayK = C.dayKey(nowDate());
    for (let d = 1; d <= daysIn; d++) {
      const k = C.dayKey(new Date(year, month, d)), n = byDay[k] || 0;
      const sess = db.sessions.find(s => (s.day || C.dayKey(s.started_at)) === k);
      cells += `<button type="button" class="cal-cell${n ? ' on' : ''}${k === todayK ? ' today' : ''}" ${sess ? `data-session="${sess.id}"` : ''}><div>${d}</div>${n ? '<div class="dot"></div>' : ''}</button>`;
    }
    $('#hist-cal').innerHTML = `<div class="card"><div class="cal-head"><button type="button" class="icon-btn" id="cal-prev" aria-label="Previous month">${icon('back')}</button><b>${esc(title)}</b><button type="button" class="icon-btn" id="cal-next" aria-label="Next month">${icon('right')}</button></div><div class="cal-grid">${cells}</div></div>`;
    $('#cal-prev').onclick = () => renderCalendar(new Date(year, month - 1, 1));
    $('#cal-next').onclick = () => renderCalendar(new Date(year, month + 1, 1));
    $('#hist-cal').onclick = e => { const b = e.target.closest('[data-session]'); if (b) go('session', b.dataset.session); };
  }
  function renderBodyweight() {
    if ($('#body-trend')) renderBodyTrend(); // v2.1.0
    const list = (db.bodyweight || []).slice().sort((a, b) => b.date.localeCompare(a.date)), last = list[0];
    $('#bw-input').placeholder = 'Weight in ' + U();
    $('#bw-hist').innerHTML = last ? `Last: <b style="color:var(--text)">${fmtN(C.convert(last.weight, last.unit || 'lb', U()))} ${U()}</b> · ${esc(fmtDate(last.date + 'T12:00:00'))}` + (list.length > 1 ? ` · ${list.length} entries` : '') : 'No body-weight entries yet.';
  }

  // ---------------- ONBOARDING ----------------
  const OB = { step: 0, data: {}, layers: [], redo: false };
  function startOnboarding(redo) {
    OB.step = 0; OB.redo = !!redo; OB.layers = [];
    OB.data = { goal: S().goal || 'muscle', days: planDays(), level: S().level || 'beginner', unit: U(), gender: S().gender || null };
    $('#onboard').classList.remove('hidden');
    if (redo) OB.root = openLayer('onboard', () => { $('#onboard').classList.add('hidden'); applyLook(); });
    renderOnboard();
  }
  function obGo(n) {
    if (n > OB.step) { const L = openLayer('ob-step', () => { if (!OB.finishing) { OB.step = Math.max(0, OB.step - 1); renderOnboard(); } }); OB.layers.push(L); }
    OB.step = n; renderOnboard();
  }
  function obBack() { const L = OB.layers.pop(); if (L) closeLayer(L); }
  function renderOnboard() {
    const box = $('#onboard'), s = OB.step, d = OB.data;
    const dots = [0, 1, 2, 3].map(i => `<i class="${i === s ? 'on' : i < s ? 'past' : ''}"></i>`).join('');
    const top = `<div class="ob-top">${s > 0 || OB.redo ? `<button type="button" class="icon-btn" id="ob-back" aria-label="Back">${icon('back')}</button>` : '<span></span>'}<div class="ob-dots" aria-label="Step ${s + 1} of 4">${dots}</div><span></span></div>`;
    let body = '';
    const choice = (attr, val, on, ic, t, sm, extra = '') => `<button type="button" class="onboard-choice${on ? ' on' : ''}" data-${attr}="${val}" aria-pressed="${on}"><span class="oc-ic">${ic}</span><span class="oc-t"><b>${t}${extra}</b><small>${sm}</small></span></button>`;
    if (s === 0) {
      body = `<div class="ob-logo">${icon('dumbbell')}</div><h2 id="onboard-title">What’s your goal?</h2><p class="lead">We’ll set your rest timer and plan around it. You can change everything later.</p>
        <div class="ob-opts">${Object.entries(GOALS).map(([k, g]) => choice('goal', k, d.goal === k, icon(g.ic), g.t, g.s)).join('')}</div>`;
    } else if (s === 1) {
      body = `<h2 id="onboard-title">How many days a week?</h2><p class="lead">Pick what you can really keep up. Today’s workout follows this plan.</p>
        <div class="ob-opts">${C.PLAN_LENGTHS.map(n => choice('days', n, d.days === n, n, n + ' days', C.PLAN_META[n].blurb, C.PLAN_META[n].recommended ? '<span class="rec">Popular</span>' : '')).join('')}</div>`;
    } else if (s === 2) {
      body = `<h2 id="onboard-title">Your experience?</h2><p class="lead">So the tips and starting weights make sense for you.</p>
        <div class="ob-opts">${Object.entries(LEVELS).map(([k, l], i) => choice('level', k, d.level === k, '●'.repeat(i + 1), l.t, l.s)).join('')}</div>`;
    } else {
      body = `<h2 id="onboard-title">Pounds or kilos?</h2><p class="lead">Used for every weight in the app.</p>
        <div class="ob-opts two">${choice('unit', 'lb', d.unit === 'lb', 'lb', 'lb', 'Pounds')}${choice('unit', 'kg', d.unit === 'kg', 'kg', 'kg', 'Kilograms')}</div>
        <h3 class="ob-sub" id="ob-look">Your look</h3><p class="lead">Sets the colours and who shows each exercise. Change it any time in Settings.</p>
        <div class="ob-opts three" role="group" aria-labelledby="ob-look">${choice('gender', 'f', d.gender === 'f', '♀', 'Female', 'Rose Violet · a woman demonstrates')}${choice('gender', 'm', d.gender === 'm', '♂', 'Male', 'Navy Gold · a man demonstrates')}${choice('gender', 'x', d.gender === 'x', '○', 'Prefer not to say', 'Classic emerald look')}</div>`;
    }
    const foot = `<div class="ob-foot"><button type="button" class="primary" id="ob-next">${s < 3 ? 'Continue' : `${iconFill('play')}Let’s go`}</button></div>`;
    box.innerHTML = `<div class="ob-wrap">${top}<div class="ob-step" key="${s}">${body}</div>${foot}</div>`;
    box.querySelectorAll('.oc-ic svg').forEach(x => x.style.width = '24px');
    const back = box.querySelector('#ob-back');
    if (back) back.onclick = () => { if (s > 0) obBack(); else if (OB.redo) closeLayer(OB.root); };
    box.onclick = e => {
      const b = e.target.closest('.onboard-choice'); if (!b) return;
      if (b.dataset.goal) d.goal = b.dataset.goal;
      if (b.dataset.days) d.days = +b.dataset.days;
      if (b.dataset.level) d.level = b.dataset.level;
      if (b.dataset.unit) d.unit = b.dataset.unit;
      if (b.dataset.gender) { d.gender = b.dataset.gender; applyLook(GENDER_ACCENT[d.gender]); } // live preview
      buzz(8); renderOnboard();
    };
    box.querySelector('#ob-next').onclick = () => { if (s < 3) obGo(s + 1); else finishOnboarding(); };
  }
  function finishOnboarding() {
    const d = OB.data;
    S().goal = d.goal; S().level = d.level;
    S().plan_days = C.normalizePlanDays(d.days); S().plan_chosen = true;
    // v2.0.0 (Ady): the weekly goal is its own setting (default 3, Settings → Weekly goal); onboarding no longer overwrites it
    if (GOALS[d.goal] && !S().rest_custom) S().rest_secs = GOALS[d.goal].rest; // v3.6.0 item 2: a rest you picked survives a redo
    setUnit(d.unit);
    if (d.gender !== S().gender || !S().gender) setGender(d.gender || 'x', OB.redo && d.gender === S().gender);
    S().look_asked = true; S().onboarded = true; save(); ensurePersist();
    OB.finishing = true;
    const ls = OB.layers.splice(0); if (OB.root) ls.unshift(OB.root);
    $('#onboard').classList.add('hidden');
    ls.reverse().forEach(L => closeLayer(L));
    OB.finishing = false; OB.root = null;
    showView('home'); renderSettings();
    toast(`You’re set: ${S().plan_days} days a week. Let’s go!`);
    if (window.LiftLogSignIn && window.LiftLogAuth && window.LiftLogAuth.configured() && !window.LiftLogAuth.current().signedIn) {
      window.LiftLogSignIn.maybeAsk(true);
    }
  }
  function maybeOnboard() { if (!S().onboarded) startOnboarding(false); else $('#onboard').classList.add('hidden'); }

  // ---------------- wiring ----------------
  function bindUi() {
    $('#supp-home-link') && ($('#supp-home-link').onclick = () => { buzz(6); go('supp'); }); // v3.8.1: small Home shortcut; Plan card stays
    $('#hero').addEventListener('click', e => {
      if (e.target.closest('#home-mobility')) { buzz(6); openMobility(); return; }
      if (e.target.closest('#start-workout')) { const day = homeDay(); const allDone = day.exercises && day.exercises.every(x => doneTodayFor(x) >= (+x.sets || 0)); if (allDone && !activeWorkout()) { const d = summaryData(); if (d) openSheet('Today’s workout', summaryHTML(d)); return; } startWorkout(); return; }
      if (e.target.closest('[data-peek-plan]')) { goTab('plan'); return; }
      if (e.target.closest('#quick-anyway')) { openQuickLog(); return; }
      if (e.target.closest('#empty-workout')) { startEmptyWorkout(); return; }
    });
    $('#peek').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) openDaySheet(+b.dataset.day); });
    $('#ql-launch').addEventListener('click', e => {
      if (e.target.closest('#ql-home-mic')) { openQuickLogByVoice(); return; } // v3.5.3
      if (e.target.closest('#quick-anyway')) { buzz(6); openQuickLog(); }
    });
    $('#ql-scrim').addEventListener('click', () => { if (NAV.view === 'log') goBack(); });
    $('#focus').addEventListener('click', e => {
      const b = e.target.closest('[data-focus]'); if (!b) return; buzz(6); const k = b.dataset.focus;
      if (k === 'lift' && exById(b.dataset.ex)) go('lift', b.dataset.ex);
      else if (k === 'muscles') { goTab('history'); setTimeout(() => setProgTab('muscles'), 80); }
      else if (k === 'progress') goTab('history');
      else if (k === 'done') goTab('plan'); // v3.7.1
      else if (k === 'start' && homeDay().rest) startEmptyWorkout(); // v3.3.3: rest days have no Start button
      else startPlannedFromPlan(); // v3.8.2: ask first if an unfinished session exists
    });
    $('#today-plan').addEventListener('click', e => {
      if (e.target.closest('[data-watch]')) return;
      if (e.target.closest('#wu-toggle')) { wuOpen = !wuOpen; renderTodayPlan(); return; }
      const z = e.target.closest('[data-zoom]'); if (z) { openViewer(z.dataset.zoom); return; }
      const form = e.target.closest('[data-form]'); if (form) { openFormSheet(form.dataset.form); return; }
      const card = e.target.closest('.ex-card[data-ex]');
      if (card) {
        if (card.dataset.kind === 'wu') { openViewer(card.dataset.ex); return; }
        startPlannedFromPlan(+card.dataset.idx); // v3.8.2: ask first if an unfinished session exists
      }
    });
    $('#today-plan').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-zoom],.ex-card')) { e.preventDefault(); e.target.click(); } });
    $('#week-plan').addEventListener('click', e => { const o = e.target.closest('[data-open]'); if (o) openDaySheet(+o.dataset.open); });
    $('#lib-list').addEventListener('click', e => {
      const z = e.target.closest('[data-zoom]'); if (z) { e.stopPropagation(); openViewer(z.dataset.zoom, libItem(z.dataset.zoom)); return; }
      const b = e.target.closest('[data-lib]'); if (b) openFormSheet(b.dataset.lib, libItem(b.dataset.lib)); // PILLAR 4: detail sheet
    });
    $('#lib-chips').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; libMuscle = b.dataset.m; renderLibChips(); renderLibrary($('#lib-search').value); });
    const paths = $('#start-paths'); if (paths) paths.addEventListener('click', e => {
      const b = e.target.closest('[data-start-path]'); if (!b) return;
      buzz(6); openStartPath(b.dataset.startPath);
    });
    const pathB = $('#path-body'); if (pathB) pathB.addEventListener('click', e => {
      const start = e.target.closest('#path-start, [data-path-start]'); if (start) { startPathWorkout(start.dataset.pathStart); return; }
      const br = e.target.closest('#path-browse, [data-path-browse]'); if (br) { buzz(6); browsePathEquipment(br.dataset.pathBrowse); return; }
      const ex = e.target.closest('[data-path-ex]'); if (!ex) return;
      const id = ex.dataset.pathEx, m = C.libMeta(id);
      openFormSheet(id, C.hydrateItem({ id, sets: 3, reps: (m && m.reps) || '8-10' }));
    });
    initAiUI(); // v3.5.0
    const mobE = $('#mob-entry'); if (mobE) mobE.addEventListener('click', () => { buzz(6); openMobility(); });
    const mobB = $('#mob-body'); if (mobB) mobB.addEventListener('click', e => {
      const open = e.target.closest('[data-mob-open]'); if (open) { buzz(6); openMobility(open.dataset.mobOpen); return; }
      const start = e.target.closest('#mob-start, [data-mob-start]'); if (start) { startMobilityRoutine(start.dataset.mobStart); return; }
      const ex = e.target.closest('[data-mob-ex]'); if (!ex) return;
      const id = ex.dataset.mobEx, m = C.libMeta(id);
      openFormSheet(id, C.hydrateItem({ id, sets: 3, reps: (m && m.reps) || '8-10' }));
    });

    $('#lib-help') && $('#lib-help').addEventListener('click', e => { const b = e.target.closest('[data-help]'); if (!b) return; buzz(6); const q = $('#lib-search'); q.value = b.dataset.help; LF.type = ''; renderLibChips(); renderLibrary(q.value); const l = $('#lib-result'); if (l) l.scrollIntoView({ block: 'nearest' }); });
    let libRaf = 0; // v3.1.0: instant search, one render per frame while typing
    $('#lib-search').addEventListener('input', e => { cancelAnimationFrame(libRaf); const v = e.target.value; libRaf = requestAnimationFrame(() => { renderLibrary(v); renderLibAi(v); }); }); // v3.5.0: + Ask FitSet AI row
    $('#plates-btn').onclick = () => openPlates();
    $('#wu-calc-btn').onclick = openWarmupCalc;
    $('#finish-btn').onclick = finishFromHome;
    $('#export-json').onclick = downloadBackup;
    document.addEventListener('click', e => { // UPGRADE 1: backup banner buttons (Home + Settings)
      if (e.target.closest('[data-backup-now]')) downloadBackup();
      else if (e.target.closest('[data-backup-later]')) snoozeBackup();
    });
    $('#import-json').onclick = () => $('#import-file').click();
    $('#import-csv').onclick = () => $('#import-csv-file').click(); // v2.2.0 FEATURE 2
    $('#import-csv-file').addEventListener('change', ev => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (f) importCsvFile(f); });
    $('#import-file').addEventListener('change', ev => { // PILLAR 6: validate → preview → Merge / Replace / Cancel
      const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
      if (f) importFile(f);
    });
    $('#snap-list').addEventListener('click', async e => { // PILLAR 2 (+ v2.2.0 download one snapshot as a backup file)
      const dl = e.target.closest('[data-snap-dl]');
      if (dl) { const rec = await Store.getSnapshot(dl.dataset.snapDl); if (rec) { saveDownload(`fitset-snapshot-${C.dayKey(new Date(rec.at))}.json`, rec.json, 'application/json'); toast('Snapshot downloaded'); } return; }
      const b = e.target.closest('[data-restore]'); if (b) restoreSnapshot(b.dataset.restore); });
    $('#persist-btn').onclick = () => enableProtection(); // FIX 12
    $('#snap-now').onclick = async () => { const r = await snapshotNow('Saved by you'); toast(r ? 'Snapshot saved' : 'Could not save a snapshot here'); };
    $('#bw-save').onclick = () => {
      const v = parseFloat($('#bw-input').value);
      if (!(v > 0)) { toast('Enter your body weight'); return; }
      const day = C.dayKey(nowDate());
      db.bodyweight = db.bodyweight.filter(x => x.date !== day);
      db.bodyweight.push({ date: day, weight: v, unit: U() });
      $('#bw-input').value = '';
      save(); ensurePersist(); renderBodyweight(); toast('Body weight saved');
    };
    // nav: tabs, back and home buttons anywhere (also inside sheets, viewer and workout)
    $$('.tabs button').forEach(b => b.onclick = () => { buzz(6); goTab(b.dataset.tab); });
    document.addEventListener('click', e => {
      if (e.target.closest('[data-home]')) { e.preventDefault(); buzz(6); goHome(); return; }
      const bk = e.target.closest('[data-back]'); if (bk) { e.preventDefault(); goBack(); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTop(); });
    document.addEventListener('click', e => { if (e.target.closest('#sum-backup-btn')) { downloadBackup().then(ok => { if (ok) { const x = $('#sum-backup'); if (x) x.remove(); } }); } }); // v2.2.0
    document.addEventListener('visibilitychange', () => { if (!document.hidden && isHomeV()) renderLog(); });
  }

  // ---------------- updates ----------------
  async function checkForUpdates() {
    const st = $('#upd-status'), btn = $('#update-btn');
    const say = t => { if (st) st.textContent = t; };
    if (!('serviceWorker' in navigator)) { say('FitSet v' + VERSION); toast('Updates are automatic in this browser'); return; }
    btn.disabled = true; say('Checking…');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) { location.reload(); return; }
      await reg.update();
      const nw = reg.installing || reg.waiting;
      if (nw) {
        say('Downloading update…');
        const done = () => { say('Updating…'); try { sessionStorage.setItem('ll.upd', '1'); } catch (e) { /* ignore */ } nw.postMessage && nw.postMessage('skipWaiting'); }; // v3.3.5: only this user-started update reloads the page
        if (nw.state === 'installed') done(); else nw.addEventListener('statechange', () => { if (nw.state === 'installed') done(); if (nw.state === 'redundant') { say('Update failed, try again'); btn.disabled = false; } });
        setTimeout(() => location.reload(), 15000); // controllerchange normally reloads first
        return;
      }
      // no new service worker: also make sure the page itself is current
      const r = await fetch('index.html?check=' + Date.now(), { cache: 'no-store' });
      const html = await r.text();
      const m = html.match(/var V = '([\d.]+)'/);
      const live = m && m[1];
      if (live && live !== VERSION) { say('Updating to v' + live + '…'); window.__llReset ? window.__llReset() : location.reload(); return; }
      say('FitSet v' + VERSION + ' · up to date'); toast('You have the latest version');
    } catch (e) { say('Could not check (offline?)'); toast('Could not check for updates. Are you online?'); }
    btn.disabled = false;
  }

  // ---------------- PILLAR 5: launch shortcuts (manifest: Start Workout / View Plan / Export Backup) ----------------
  function handleLaunch(act) {
    if (!act || !S().onboarded) return;
    window.__llLaunch = act; // test hook
    if (act === 'start') {
      const day = homeDay();
      if (day.rest || !(day.exercises || []).length) { toast('Rest day today. Log any set with Quick log.'); openQuickLog(); return; }
      startPlannedFromPlan(); // v3.8.2: ask first if an unfinished session exists
    } else if (act === 'plan') goTab('plan');
    else if (act === 'backup') {
      goTab('settings');
      // share()/downloads need a tap, so we bring the button up and ask for one tap
      setTimeout(() => { const b = $('#export-json'); b.scrollIntoView({ block: 'center' }); b.classList.add('pulse'); try { b.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
        toast('Tap to save or share your backup', 'Export now', () => downloadBackup(), 9000); }, 150);
    }
  }

  // ---------------- v3.0.0: on-screen keyboard guard ----------------
  // Keeps the field you're typing in, and the Log set button, above the keyboard. Android (with
  // interactive-widget=resizes-content) shrinks the page itself; iOS only shrinks visualViewport, so we lift the
  // workout screen, Quick Log drawer and sheets by --kb. While typing, the tab bar and rest bar step aside.
  const KB = (() => {
    const root = document.documentElement, vv = window.visualViewport;
    let tallest = 0, lastW = 0, tmr = 0;
    const typing = el => !!(el && el.matches && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),textarea'));
    function measure() {
      if (innerWidth !== lastW) { lastW = innerWidth; tallest = 0; }
      tallest = Math.max(tallest, innerHeight);
      const kb = vv ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0;
      const lift = kb > 80 ? kb : 0, shrunk = tallest - innerHeight > 120;
      root.style.setProperty('--kb', lift + 'px');
      root.classList.toggle('kb-open', typing(document.activeElement) && (lift > 0 || shrunk));
      return lift;
    }
    function boxOf(el) { // the scrolling box that holds el, and anything pinned over its bottom edge
      const wo = el.closest('#workout'), dr = el.closest('.ql-drawer'), sh = el.closest('.sheet-body');
      const sc = wo ? wo.querySelector('.wo-scroll') : dr || sh || document.scrollingElement;
      const bar = wo ? wo.querySelector('.wo-bar') : null;
      return { sc, bar, inQL: !!dr && /^(weight|reps)$/.test(el.id) };
    }
    function reveal() {
      const el = document.activeElement; if (!typing(el)) return;
      const lift = measure(), { sc: sc0, bar, inQL } = boxOf(el); if (!sc0) return; let sc = sc0;
      const doc = sc === document.scrollingElement; if (doc && bodyScrolls()) sc = document.body; // v3.6.1: body scrolls while the rest timer is docked
      let bottom = innerHeight - lift - 8;
      if (bar && bar.getClientRects().length) bottom = Math.min(bottom, bar.getBoundingClientRect().top - 8);
      if (!doc || sc === document.body) bottom = Math.min(bottom, sc.getBoundingClientRect().bottom - 8);
      const top = (doc ? 64 : Math.max(0, sc.getBoundingClientRect().top)) + 8;
      const r = el.getBoundingClientRect(); let lo = r.top, hi = r.bottom;
      if (inQL) { const lb = $('#log-btn'); if (lb && lb.getClientRects().length) { const b = lb.getBoundingClientRect(); if (b.bottom - lo <= bottom - top) hi = Math.max(hi, b.bottom); } }
      let dy = 0; if (hi > bottom) dy = hi - bottom; if (lo - dy < top) dy = lo - top;
      if (Math.abs(dy) < 2) return;
      if (doc) pageScrollBy(dy); else sc.scrollTop += dy;
    }
    const soon = () => { clearTimeout(tmr); measure(); tmr = setTimeout(reveal, 280); };
    document.addEventListener('focusin', e => { if (typing(e.target)) soon(); });
    document.addEventListener('focusout', () => setTimeout(measure, 60));
    if (vv) { vv.addEventListener('resize', soon); vv.addEventListener('scroll', () => measure()); }
    window.addEventListener('resize', soon);
    measure();
    return { measure, reveal };
  })();
  window.__llKB = KB;

  // ---------------- boot ----------------
  // PILLAR 6: storage opens asynchronously (IndexedDB, ~10–50 ms). The boot guard in index.html waits while
  // window.__llBooting is set. If IndexedDB hangs, we start from the localStorage copy after 4 s.
  window.__llBooting = true;
  async function boot() {
    let info = null;
    try { info = await Promise.race([Store.boot(), new Promise(r => setTimeout(() => r(null), 4000))]); } catch (e) { info = null; }
    if (!info) { Store.abandon && Store.abandon(); let raw = null; try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; } info = { raw, engine: 'ls', note: 'TimeoutError' }; }
    storageInfo = info;
    db = parseDb(info.raw);
    C.setClockZone(S().tz); // v1.0.2: '' (default) = device zone
    curEx = db.meta.currentEx && exById(db.meta.currentEx) ? db.meta.currentEx : null;
    const launch = C.parseLaunch(location.search, location.hash);
    paintIcons();
    if (curEx) { const ls = lastSetOf(curEx); if (ls) { $('#weight').value = fmtNum(w(ls)); $('#reps').value = ls.reps; } else $('#reps').value = 8; }
    else $('#reps').value = 8;
    history.replaceState({ d: 0, v: 'home' }, '', location.pathname + location.search.replace(/^\?r=\d+$/, '').replace(/[?&]action=[a-z]+/i, '').replace(/^&/, '?')); // always open on Home
    document.documentElement.dataset.theme = effTheme(); applyTextSize();
    applyLook(); warmPics();
    if (migrated || (info.choice && info.choice.use === 'ls' && info.engine === 'idb')) save(); // write the upgraded data once
    bindUi();
    showView('home');
    if (typeof wireAiVoiceUi === 'function') wireAiVoiceUi();
    try { window.__llHomeReady = true; } catch (e) {} // v3.3.4: splash fades only after this first Home render
    maybeOnboard();
    if (window.LiftLogSignIn && window.LiftLogAuth) {
      window.LiftLogSignIn.onDone(function (msg) { if (msg) toast(msg); maybeOnboard(); renderSettings(); });
      window.LiftLogAuth.init().then(function () {
        if (window.LiftLogUsage) window.LiftLogUsage.start();
        window.LiftLogSignIn.renderSettingsCard();
        var waitingLink = window.LiftLogAuth.hasEmailLink && window.LiftLogAuth.hasEmailLink(location.href);
        if (waitingLink || (S().onboarded && window.LiftLogSignIn.shouldAsk(true))) {
          window.LiftLogSignIn.maybeAsk(true);
        }
      }).catch(function (e) { console.warn('account init', e); });
    }
    syncNudgeState();
    startClockTick();
    resumeRest();     // UPGRADE 2: a rest that was running before reload continues from its timestamp
    { const aw = activeWorkout(); if (aw && aw.open && !aw.showSummary && !launch && $('#onboard').classList.contains('hidden')) setTimeout(() => { if (activeWorkout() && (!woLayer || woLayer.closed)) startWorkout(); }, 0); } // v1.1.0
    syncWakeLock();   // UPGRADE 2: re-acquire if a workout is in progress
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).then(() => { if ('Notification' in window && Notification.permission === 'granted') setupPeriodic(); }).catch(e => console.warn('SW failed', e));
    }
    window.__liftlog = { loadGuides, openFormSheet, get db() { return db; }, planFromPhrase, todayPlan, planDays, nowDate, nav: NAV, depth, goHome, startWorkout, openQuickLog, setProgTab, openViewer, openMobility, startMobilityRoutine, openStartPath, startPathWorkout, version: VERSION,
      save, wake: () => ({ supported: wakeSupported(), held: !!wakeSentinel, wanted: wakeWanted() }), rest: () => ({ active: !!restIv, end: restEnd, paused: restPaused }),
      storage: () => ({ engine: Store.engine, note: Store.note, migration: Store.migration, choice: storageInfo.choice || null, mirrorOk: Store.mirrorOk }),
      flush: () => Store.flush(), snapshots: () => Store.listSnapshots(), backupObject, refreshSnapCache, clockText, media: () => ({ on: mediaOn, title: mediaTitle }),
      openChartFull, openPRChart, chartZoom: () => window.__llChartZoom || null };
    $('#update-btn') && ($('#update-btn').onclick = checkForUpdates);
    handleLaunch(launch);   // PILLAR 5
    // PILLAR 5: #start / #plan / #backup typed or linked while the app is open
    window.addEventListener('hashchange', () => { const a = C.parseLaunch('', location.hash); if (!a) return; history.replaceState(history.state, '', location.pathname + location.search); handleLaunch(a); });
    setTimeout(loadLogo, 1500); // v1.0.4: the share card draws the logo
    refreshSnapCache();     // v1.0.2: snapshots ride along in the full backup
    dailySnapshot();        // PILLAR 2
    renderStorageRows();    // POLISH 1: "Storage protection" + "Stored in" are filled right away, even offline
  }
  // v3.1.0: fetch the technique guides once the app is idle, so the first guide opens instantly (and is cached offline)
  setTimeout(() => { (window.requestIdleCallback || (f => setTimeout(f, 0)))(() => loadGuides()); }, 2500);
  boot().catch(err => {
    console.error('FitSet startup error', err);
    window.__llBootError = (err && (err.stack || err.message)) || String(err);
    if (window.__llBootFail) window.__llBootFail(window.__llBootError);
  }).finally(() => { window.__llBooting = false; });
  // ================= v3.8.0: Smart Supplement Guide =================
  // One new screen (#supp), opened from a "Supplement Guide" card on Plan under the week (next to the Diet chart card).
  // Reads body weight + unit from FitSet (read-only). Its own choices are saved ONLY in localStorage fitset_supp_prefs.
  // Never writes liftlog.v1, liftlog.snaps or IndexedDB.
  const SUPP_KEY = 'fitset_supp_prefs';
  const SUPP_GOALS = [['muscle', 'Build Muscle & Size'], ['fatloss', 'Fat Loss'], ['cutting', 'Cutting'], ['strength', 'Strength & Power'], ['endurance', 'Endurance & Stamina'], ['general', 'General Fitness & Recovery']];
  const SUPP_DIETS = [['standard', 'Standard'], ['vegetarian', 'Vegetarian'], ['plant', 'Plant-Based']];
  const SUPP_LB_KG = 0.45359237; // exact; C.convert rounds to 0.5, which would skew dose math
  let suppUI = null; // { w: string in current unit, kg: number, unit: 'lb'|'kg', custom: bool, goal, diet }

  function suppLoadPrefs() {
    let p = null; try { p = JSON.parse(localStorage.getItem(SUPP_KEY) || 'null'); } catch (e) { p = null; }
    if (!p || typeof p !== 'object') return null;
    return {
      goal: SUPP_GOALS.some(g => g[0] === p.goal) ? p.goal : null,
      diet: SUPP_DIETS.some(d => d[0] === p.diet) ? p.diet : null,
      kg: +p.weight_kg > 0 && +p.weight_kg < 500 ? +p.weight_kg : null,
      custom: p.custom_weight === true,
    };
  }
  function suppSavePrefs() {
    if (!suppUI) return;
    const kg = suppUI.kg > 0 ? suppUI.kg : suppKgOf(suppUI.w, suppUI.unit || U());
    const p = { v: 1, goal: suppUI.goal, diet: suppUI.diet, custom_weight: !!suppUI.custom && kg > 0, weight_kg: suppUI.custom && kg > 0 ? Math.round(kg * 1000) / 1000 : null, updated_at: new Date().toISOString() };
    try { localStorage.setItem(SUPP_KEY, JSON.stringify(p)); } catch (e) { /* storage full or blocked: guide still works */ }
  }
  function suppKgOf(val, unit) { const n = parseFloat(String(val).replace(',', '.')); if (!(n > 0)) return 0; return unit === 'lb' ? n * SUPP_LB_KG : n; }
  function suppFitSetKg() { // latest logged body weight, else the starting-weight helper's figure (same sources as the Diet chart)
    const last = (db.bodyweight || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    if (last && +last.weight > 0) return { kg: suppKgOf(last.weight, last.unit || 'lb'), src: +last.weight, unit: last.unit || 'lb' };
    const h = S().start_help;
    if (h && +h.bw > 0) return { kg: suppKgOf(h.bw, h.u || 'lb'), src: +h.bw, unit: h.u || 'lb' };
    return null;
  }
  function suppFmtW(n) { const r = Math.round(n * 10) / 10; return String(r); }
  function suppPrefillWeight() {
    const f = suppFitSetKg(); if (!f) return '';
    if (f.unit === U()) return suppFmtW(+f.src);
    return suppFmtW(U() === 'lb' ? f.kg / SUPP_LB_KG : f.kg);
  }
  function suppDisplayFromKg(kg) { return kg > 0 ? suppFmtW(U() === 'lb' ? kg / SUPP_LB_KG : kg) : ''; }
  function suppSyncWeight() { // v3.8.1: entered weight converts when Settings units change (180 lb ↔ 81.6 kg)
    if (!suppUI) return;
    const u = U();
    if (suppUI.custom) {
      let kg = suppUI.kg;
      if (!(kg > 0) && suppUI.w) kg = suppKgOf(suppUI.w, suppUI.unit || u);
      if (!(kg > 0)) { const p = suppLoadPrefs(); if (p && p.kg) kg = p.kg; }
      if (kg > 0) { suppUI.kg = kg; suppUI.w = suppDisplayFromKg(kg); }
    } else {
      suppUI.w = suppPrefillWeight();
      const f = suppFitSetKg(); suppUI.kg = f ? f.kg : 0;
    }
    suppUI.unit = u;
  }
  function suppInit() {
    const p = suppLoadPrefs();
    let w = '', custom = false, kg = 0;
    if (p && p.custom && p.kg) { kg = p.kg; w = suppDisplayFromKg(kg); custom = true; }
    else { w = suppPrefillWeight(); const f = suppFitSetKg(); kg = f ? f.kg : 0; }
    suppUI = { w, kg, unit: U(), custom, goal: (p && p.goal) || 'muscle', diet: (p && p.diet) || 'standard' };
  }
  const suppR = n => Math.round(n);
  const suppR5 = n => Math.round(n / 5) * 5;

  function suppPlan(kg, goal, diet) {
    const veg = diet === 'vegetarian' || diet === 'plant';
    const deficit = goal === 'fatloss' || goal === 'cutting';
    const gName = (SUPP_GOALS.find(g => g[0] === goal) || SUPP_GOALS[0])[1];
    const pLo = suppR(1.6 * kg), pHi = suppR(2.2 * kg);
    const cLo = suppR5(3 * kg), cHi = suppR5(6 * kg), cLow = suppR5(1.5 * kg);
    const load = Math.round(0.3 * kg * 10) / 10;
    const cards = [];
    // Protein
    const protName = diet === 'plant' ? 'Protein (Plant: soy / pea)' : diet === 'vegetarian' ? 'Protein (Whey / Casein, or soy / pea)' : 'Protein (Whey / Casein)';
    cards.push({ id: 'protein', name: protName, pri: goal === 'endurance' || goal === 'general' ? 'Helpful' : 'Essential',
      why: goal === 'muscle' ? 'Muscle grows when you recover with enough protein every day. Hitting your daily total matters more than any other supplement.'
        : deficit ? 'In a calorie deficit, enough protein helps you keep muscle while losing fat and keeps you fuller.'
        : goal === 'strength' ? 'Strength gains come from training plus recovery; daily protein gives your muscles what they need to repair.'
        : goal === 'endurance' ? 'Endurance training breaks down muscle too; enough daily protein helps you recover between sessions.'
        : 'Protein supports muscle repair, recovery and feeling full after training.',
      dose: `<b>${pLo}–${pHi} g protein per day</b> in total from food + shakes (1.6–2.2 g per kg × ${suppFmtW(kg)} kg). A convenient shake is <b>20–40 g</b>.`,
      timing: 'Spread protein across the day (about every 3–4 hours). A shake after training, or any time you are short on food protein.' + (diet === 'plant' ? '' : ' Casein is optional before bed.'),
      how: diet === 'plant' ? 'Mix 1 scoop of soy or pea protein (or a soy + pea blend) with water or a plant milk. Plant proteins digest well; a slightly bigger scoop helps match the amino acids in whey.'
        : diet === 'vegetarian' ? 'Mix 1 scoop of whey (or soy / pea protein) with water or milk. Vegetarians can use dairy protein; soy and pea are good alternatives.'
        : 'Mix 1 scoop of whey with water or milk after training. Casein (slow digesting) is an optional choice before bed.' });
    // Creatine
    let crPri = goal === 'muscle' || goal === 'strength' ? 'Essential' : goal === 'endurance' ? 'Optional' : 'Helpful';
    if (veg && crPri !== 'Essential') crPri = 'Helpful';
    cards.push({ id: 'creatine', name: 'Creatine Monohydrate', pri: crPri,
      why: 'The most researched sports supplement: helps strength, power and muscle size over time.' + (veg ? ' Vegetarians and plant-based eaters usually have lower creatine stores from food, so they often notice extra benefit.' : ''),
      dose: `<b>3–5 g per day</b> for maintenance.${kg >= 90 ? ' Larger athletes can use the top of the range (5 g).' : ''} Optional loading: about <b>${suppFmtW(load)} g per day</b> (0.3 g/kg) split into 4 servings for 5–7 days. Loading is optional and only gets you to full stores faster; it can cause temporary water weight.`,
      timing: 'Every day, at any consistent time, training days and rest days.',
      how: 'Mix in water or take with a meal. Plain creatine monohydrate is all you need; no special form is required.' });
    // Caffeine
    cards.push({ id: 'caffeine', name: 'Caffeine / Pre-Workout', pri: goal === 'general' ? 'Optional' : 'Helpful',
      why: 'Can improve focus, alertness and training performance, especially for hard or tiring sessions. It is optional, not required.',
      dose: `Start at about <b>${cLo} mg</b> (3 mg per kg × ${suppFmtW(kg)} kg). Up to about <b>${cHi} mg</b> (6 mg/kg) only for experienced users. If you are sensitive, start lower, around ${cLow} mg. Count coffee, tea and energy drinks too.`,
      timing: '45–60 minutes before training.',
      how: 'Coffee or a pre-workout with a clear caffeine amount on the label. Avoid late-evening use because it can hurt your sleep, and do not stack several caffeine products.' });
    // Electrolytes
    cards.push({ id: 'electrolytes', name: 'Electrolytes & Hydration', pri: deficit || goal === 'endurance' ? 'Essential' : 'Helpful',
      why: deficit ? 'While cutting or losing fat, lower food and carb intake (and extra cardio or sweat) means you lose more sodium and fluids. Replacing them helps energy and reduces cramps and headaches.'
        : goal === 'endurance' ? 'Long or sweaty sessions lose sodium and fluid in sweat; replacing them helps you keep going and recover.'
        : 'Sweat loses sodium and fluid. Electrolytes help most in heavy sweat sessions, hot gyms or long workouts.',
      dose: 'About <b>2.5–3.5 L of fluid per day</b>, more on training days, plus sodium from food. For sessions over about 60–90 minutes or heavy sweating, an electrolyte drink with about <b>300–600 mg sodium per hour</b>.',
      timing: 'Through the day; during and after long or sweaty sessions.',
      how: 'Water plus normal salted meals covers most days. Use an electrolyte powder or drink for long, hot or heavy-sweat sessions.' });
    // Beta-alanine
    cards.push({ id: 'beta', name: 'Beta-Alanine', pri: goal === 'endurance' ? 'Essential' : goal === 'muscle' || deficit ? 'Helpful' : 'Optional',
      why: 'Helps with high-rep sets and efforts lasting about 1–4 minutes by buffering muscle acidity, so it suits endurance and higher-rep training.',
      dose: '<b>3.2–6 g per day</b> (about 3–6 g), taken daily for at least 2–4 weeks to build up.',
      timing: 'Any time daily; split into smaller doses if needed. Timing around training is not important.',
      how: 'Split into 0.8–1.6 g servings through the day to reduce the harmless skin tingling (paresthesia) some people feel.' });
    // Optional recovery tier
    const o3 = diet === 'plant' ? 'Omega-3 (Algae Oil)' : 'Omega-3 / Fish Oil';
    cards.push({ id: 'omega3', name: o3, pri: 'Optional', why: 'Supports general health, heart health and recovery. Useful if you rarely eat fatty fish' + (veg ? ', which is common for vegetarian and plant-based diets' : '') + '.',
      dose: 'About <b>1–2 g combined EPA + DHA per day</b> if you eat little fatty fish.', timing: 'With a meal, any time of day.', how: diet === 'plant' ? 'Algae oil gives EPA and DHA without fish.' : diet === 'vegetarian' ? 'Fish oil, or algae oil if you avoid fish.' : 'Fish oil capsules or liquid with a meal.' });
    cards.push({ id: 'vitd', name: 'Vitamin D', pri: 'Optional', why: 'Supports bone, muscle and immune health. Many people are low, especially with little sun exposure or in winter.',
      dose: 'Commonly <b>1,000–2,000 IU (25–50 mcg) per day</b>, or as your doctor advises after a blood test.', timing: 'With a meal that contains some fat.', how: 'Vitamin D3 drops, capsules or a multivitamin that includes it.' });
    cards.push({ id: 'magnesium', name: 'Magnesium', pri: 'Optional', why: 'Supports muscle function, sleep and recovery. Helpful if your diet is low in nuts, seeds, beans and whole grains.',
      dose: 'About <b>200–350 mg per day</b> from supplements if needed.', timing: 'Evening or before bed.', how: 'Magnesium glycinate or citrate is usually gentle on the stomach.' });
    // Multivitamin / B12
    cards.push({ id: 'multi', name: veg ? 'Multivitamin / B12' : 'Multivitamin', pri: veg || deficit ? 'Helpful' : 'Optional',
      why: veg ? (diet === 'plant' ? 'Plant-based diets can be low in vitamin B12, and sometimes iron, zinc, iodine and calcium. B12 is essential for plant-based eaters.' : 'Vegetarian diets can be low in vitamin B12 and sometimes iron or zinc. A multivitamin or B12 helps fill gaps.')
        : deficit ? 'In a heavy calorie deficit you eat less food, so it is easier to miss vitamins and minerals. A multivitamin is a simple safety net.'
        : 'A simple safety net if your diet is not varied. Not needed if you eat a balanced diet.',
      dose: veg ? 'One multivitamin a day as labelled, and/or <b>vitamin B12</b> (for example 25–100 mcg daily, or a higher weekly dose as labelled).' : 'One multivitamin a day, as labelled.',
      timing: 'Morning, with breakfast.', how: 'Take with food and water.' });
    return { cards, gName, pLo, pHi, cLo, load };
  }

  function suppTimeline(kg, goal, diet) {
    const veg = diet === 'vegetarian' || diet === 'plant';
    const cLo = suppR5(3 * kg);
    return [
      ['Morning', 'clock', ['Creatine 3–5 g with breakfast', 'Multivitamin' + (veg ? ' / B12' : '') + ' with food', 'Omega-3' + (diet === 'plant' ? ' (algae)' : '') + ' and Vitamin D with a meal', 'Water + a protein-rich breakfast']],
      ['Pre-Workout (45–60m)', 'zap', [`Caffeine, starting around ${cLo} mg (optional)`, 'Beta-alanine (or any time of day)', 'Water; electrolytes if it will be a long or sweaty session']],
      ['Post-Workout', 'trophy', ['Protein shake 20–40 g (or a protein-rich meal)', 'Creatine 3–5 g if not taken yet', 'Rehydrate; electrolytes after heavy sweating']],
      ['Before Bed', 'bed', [(diet === 'plant' ? 'Optional slow plant protein (soy / pea) or a protein snack' : 'Optional casein shake') + ' if you are short on daily protein', 'Magnesium (optional)', 'No caffeine this late']],
    ];
  }

  function renderSuppEntry() {
    const anchor = $('#diet-plan-card'); if (!anchor) return;
    let b = $('#supp-entry');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'supp-entry'; b.className = 'mob-entry supp-entry';
      b.setAttribute('aria-label', 'Supplement Guide: doses for your body weight and goal');
      b.innerHTML = `<span class="mob-entry-ic" aria-hidden="true">${icon('sparkle')}</span><span class="mob-entry-t"><b>Supplement Guide</b><small>Doses for your weight, goal and diet</small></span><span class="mob-entry-chev" aria-hidden="true">${icon('right')}</span>`;
      b.addEventListener('click', () => { buzz(6); go('supp'); });
      anchor.insertAdjacentElement('afterend', b);
    }
  }
  function ensureSuppView() {
    let v = $('#view-supp'); if (v) return v;
    v = document.createElement('section'); v.id = 'view-supp'; v.className = 'view'; v.setAttribute('aria-label', 'Supplement Guide');
    v.innerHTML = '<header class="subbar"><button class="icon-btn" data-back type="button" aria-label="Back"><i data-icon="back"></i></button><h2>Supplement Guide</h2><button class="icon-btn" data-home type="button" aria-label="Home"><i data-icon="home"></i></button></header><div id="supp-body" class="mob-body supp-body"></div>';
    const plan = $('#view-plan'); plan.parentNode.insertBefore(v, plan.nextSibling);
    paintIcons(v);
    return v;
  }
  function suppBadge(p) { return `<span class="supp-badge p-${p.toLowerCase()}">${esc(p)}</span>`; }
  function renderSuppResults() {
    const out = $('#supp-results'); if (!out || !suppUI) return;
    const u = U(), kg = suppKgOf(suppUI.w, u);
    if (!(kg > 0)) { out.innerHTML = '<div class="card supp-empty"><b>Enter your body weight</b><p>Add your body weight above to see doses worked out for you.</p></div>'; return; }
    if (kg < 25 || kg > 300) { out.innerHTML = '<div class="card supp-empty"><b>Check your body weight</b><p>That weight looks unusual. Enter a body weight between about 55 and 660 lb (25–300 kg).</p></div>'; return; }
    const plan = suppPlan(kg, suppUI.goal, suppUI.diet);
    const wShown = `${esc(suppUI.w)} ${u}`;
    const kgShown = u === 'lb' ? ` (about ${suppFmtW(kg)} kg)` : '';
    out.innerHTML = `<p class="supp-for" id="supp-for">For <b>${wShown}</b>${kgShown} · ${esc(plan.gName)} · ${esc((SUPP_DIETS.find(d => d[0] === suppUI.diet) || SUPP_DIETS[0])[1])}</p>
      <div class="supp-cards" id="supp-cards">${plan.cards.map(c => `<article class="card supp-card" data-supp="${c.id}"><div class="supp-card-h"><h3>${esc(c.name)}</h3>${suppBadge(c.pri)}</div>
        <dl class="supp-dl"><dt>Why take it</dt><dd>${esc(c.why)}</dd><dt>Exact Daily Dose for your weight</dt><dd class="supp-dose">${c.dose}</dd><dt>Best Timing</dt><dd>${esc(c.timing)}</dd><dt>How to take it</dt><dd>${esc(c.how)}</dd></dl></article>`).join('')}</div>
      <section class="card supp-timeline" id="supp-timeline" aria-label="Daily Timing Timeline"><h3>Daily Timing Timeline</h3>
        <ol>${suppTimeline(kg, suppUI.goal, suppUI.diet).map(([t, ic, items], i, arr) => `<li><span class="st-dot" aria-hidden="true">${icon(ic)}</span><div><b>${esc(t)}</b><ul>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>${i < arr.length - 1 ? '<span class="st-arrow" aria-hidden="true">↓</span>' : ''}</li>`).join('')}</ol></section>
      <section class="card supp-skip" id="supp-skip"><h3>What you DON’T need to waste money on</h3><ul>
        <li><b>Proprietary blends</b>: labels that hide how much of each ingredient is inside, so you can’t tell the dose.</li>
        <li><b>Fat-burner pills</b>: little proven effect; a calorie deficit, protein and daily steps do the work.</li>
        <li><b>BCAAs</b> if you already hit your daily protein (${plan.pLo}–${plan.pHi} g): complete protein already contains them.</li></ul></section>
      <p class="supp-safety" id="supp-safety" role="note"><b>Safety note:</b> For general educational guidance only — not medical or nutrition advice. Always check with a doctor or qualified professional before starting any supplement, especially if you have kidney, heart, blood pressure, or other health conditions.</p>`;
  }
  function renderSupp() {
    ensureSuppView();
    if (!suppUI) suppInit();
    else suppSyncWeight(); // convert a typed weight and the FitSet prefill into the current unit
    const u = U(), body = $('#supp-body');
    const fit = suppFitSetKg();
    body.innerHTML = `<div class="card supp-inputs" id="supp-inputs">
        <label class="supp-lab" for="supp-weight">Body weight</label>
        <div class="supp-w-row"><input id="supp-weight" type="number" inputmode="decimal" step="any" min="0" value="${esc(suppUI.w)}" placeholder="Weight" aria-label="Body weight in ${u}"><span class="supp-unit" id="supp-unit">${u}</span><button type="button" class="secondary supp-reset${suppUI.custom && fit ? '' : ' hidden'}" id="supp-reset">Use FitSet weight</button></div>
        <small class="supp-hint" id="supp-hint">${suppUI.custom ? 'Edited here. Your FitSet body weight is not changed.' : fit ? 'From your FitSet body weight. You can change it here.' : 'No body weight logged in FitSet yet. Enter it here.'}</small>
        <label class="supp-lab" for="supp-goal">Primary Goal</label>
        <select id="supp-goal" class="supp-select">${SUPP_GOALS.map(([k, n]) => `<option value="${k}"${k === suppUI.goal ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <span class="supp-lab" id="supp-diet-lab">Diet preference</span>
        <div class="seg supp-diet" id="supp-diet" role="radiogroup" aria-labelledby="supp-diet-lab">${SUPP_DIETS.map(([k, n]) => `<button type="button" role="radio" data-d="${k}" aria-checked="${k === suppUI.diet}" class="${k === suppUI.diet ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
      </div>
      <div id="supp-results" aria-live="polite"></div>`;
    const wi = $('#supp-weight');
    wi.addEventListener('input', () => { suppUI.w = wi.value; suppUI.custom = true; suppUI.unit = U(); suppUI.kg = suppKgOf(wi.value, U()); suppSavePrefs(); renderSuppResults(); const rb = $('#supp-reset'); if (rb) rb.classList.toggle('hidden', !suppFitSetKg()); const h = $('#supp-hint'); if (h) h.textContent = 'Edited here. Your FitSet body weight is not changed.'; });
    $('#supp-goal').addEventListener('change', e => { suppUI.goal = e.target.value; suppSavePrefs(); renderSuppResults(); });
    $('#supp-diet').addEventListener('click', e => { const b = e.target.closest('button[data-d]'); if (!b) return; buzz(6); suppUI.diet = b.dataset.d; $$('#supp-diet button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); }); suppSavePrefs(); renderSuppResults(); });
    const rb = $('#supp-reset'); if (rb) rb.addEventListener('click', () => { suppUI.custom = false; suppSyncWeight(); suppSavePrefs(); renderSupp(); });
    renderSuppResults();
  }
  // Register the view without touching the existing view tables' source lines.
  VIEW_IDS.supp = 'view-supp'; TAB_OF.supp = 'plan';
  // ================= end v3.8.0 =================
})();
