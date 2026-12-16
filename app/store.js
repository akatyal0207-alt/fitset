/* FitSet storage — PILLAR 6 (v1.0.0, v1.0.1: reconnect + snapshot listing from both stores).
   IndexedDB is the primary store (much bigger quota than localStorage, and it holds the rolling snapshots). It is
   wrapped in a tiny promise helper below (no libraries).
   localStorage keeps a synchronous mirror of the same JSON while it fits (~5 MB). The mirror makes old v0.x data
   migrate in place, is the fallback when IndexedDB is unavailable (some private modes / locked-down WebViews), and
   survives the app being killed in the middle of an async write. User data is never deleted by the migration.
   Every save bumps db.meta.rev; at startup the copy with the higher rev wins (Core.pickStored). */
(function (root) {
  'use strict';
  const C = root.Core;
  const DB_NAME = 'liftlog', DB_VER = 1, LS_KEY = 'liftlog.v1', LS_SNAPS = 'liftlog.snaps';
  const LS_SNAP_BUDGET = 1500000; // chars: in localStorage-only mode, snapshots must leave room for the real data

  // ---------- tiny promise wrapper ----------
  const req2p = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const txDone = tx => new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error || new DOMException('Transaction aborted', 'AbortError'));
  });
  function openDB(timeoutMs) {
    return new Promise((resolve, reject) => {
      let idb = null;
      try { idb = root.indexedDB; } catch (e) { reject(e); return; }
      if (!idb || typeof idb.open !== 'function') { reject(Object.assign(new Error('IndexedDB is not available'), { name: 'NotSupportedError' })); return; }
      let settled = false;
      const timer = setTimeout(() => { if (!settled) { settled = true; reject(Object.assign(new Error('IndexedDB took too long to open'), { name: 'TimeoutError' })); } }, timeoutMs);
      let r;
      try { r = idb.open(DB_NAME, DB_VER); } catch (e) { settled = true; clearTimeout(timer); reject(e); return; }
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');                    // 'state', 'migration'
        if (!d.objectStoreNames.contains('snaps')) d.createObjectStore('snaps', { keyPath: 'id' }); // rolling snapshots
      };
      r.onsuccess = () => {
        const d = r.result;
        if (settled) { d.close(); return; }
        settled = true; clearTimeout(timer);
        d.onversionchange = () => d.close();
        resolve(d);
      };
      r.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); reject(r.error); } };
    });
  }
  function wrap(d) {
    return {
      get: (store, key) => req2p(d.transaction(store, 'readonly').objectStore(store).get(key)),
      all: store => req2p(d.transaction(store, 'readonly').objectStore(store).getAll()),
      put: (store, val, key) => { const tx = d.transaction(store, 'readwrite'); const os = tx.objectStore(store); key === undefined ? os.put(val) : os.put(val, key); return txDone(tx); },
      del: (store, key) => { const tx = d.transaction(store, 'readwrite'); tx.objectStore(store).delete(key); return txDone(tx); },
    };
  }
  const ls = () => { try { return root.localStorage; } catch (e) { return null; } };
  const lsGet = k => { try { const s = ls(); return s ? s.getItem(k) : null; } catch (e) { return null; } };
  const revOf = raw => { try { const d = JSON.parse(raw); return (d && d.meta && +d.meta.rev) || 0; } catch (e) { return 0; } };

  const S = {
    engine: 'ls',        // 'idb' once IndexedDB is open and holds a verified copy
    note: '',            // why we are on localStorage, if we are
    migration: null,     // { at, verified, from } after the one-time copy of v0.x localStorage data
    mirrorOk: true,      // last localStorage mirror write worked
    onError: null,       // app callback (err, where) for failed primary writes
    h: null,
  };

  // ---------- startup: open, reconcile the two copies, migrate once ----------
  S.boot = async function boot() {
    const lsRaw = lsGet(LS_KEY);
    let h = null, rec = null;
    try {
      h = wrap(await openDB(2500));
      rec = await h.get('kv', 'state');
    } catch (e) {
      S.engine = 'ls'; S.note = (e && e.name) || 'Error';
      return { raw: lsRaw, engine: 'ls', note: S.note };
    }
    const choice = C.pickStored(lsRaw, rec);
    const iso = new Date().toISOString();
    if (choice.snapshotIdb) { // an older app version wrote newer data: keep what IndexedDB had, just in case
      try { await snapIdb(h, 'Before loading data saved by an older version', rec.json); } catch (e) { /* best effort */ }
    }
    let raw = choice.use === 'ls' ? lsRaw : choice.use === 'idb' ? rec.json : null;
    if (choice.use === 'ls') {
      // copy into IndexedDB, then read it back: only a byte-identical copy counts as verified
      try {
        await h.put('kv', { rev: revOf(lsRaw), json: lsRaw, at: iso }, 'state');
        const back = await h.get('kv', 'state');
        if (!back || back.json !== lsRaw) throw Object.assign(new Error('copy did not match'), { name: 'VerifyError' });
        if (choice.migrate) await h.put('kv', { at: iso, verified: true, from: 'localStorage', bytes: lsRaw.length, rev: revOf(lsRaw) }, 'migration');
      } catch (e) {
        S.engine = 'ls'; S.note = (e && e.name) || 'Error';
        return { raw, engine: 'ls', note: S.note, choice };
      }
    } else if (choice.use === 'idb' && lsRaw !== rec.json) {
      try { const s = ls(); if (s) s.setItem(LS_KEY, rec.json); S.mirrorOk = true; } catch (e) { S.mirrorOk = false; } // refresh the mirror
    }
    if (S.abandoned) return { raw: lsRaw, engine: 'ls', note: S.note }; // app gave up waiting and already booted from localStorage
    S.h = h; S.engine = 'idb';
    try { S.migration = (await h.get('kv', 'migration')) || null; } catch (e) { S.migration = null; }
    return { raw, engine: 'idb', choice, migration: S.migration };
  };

  /** v1.0.1: reopen IndexedDB after a stale connection error */
  S.reopen = async function reopen() { if (S.abandoned) return false; try { S.h = wrap(await openDB(2500)); S.engine = 'idb'; return true; } catch (e) { return false; } };
  /** the app stopped waiting for boot() (IndexedDB hung): stay on localStorage for this page load */
  S.abandon = () => { S.abandoned = true; S.engine = 'ls'; S.note = 'TimeoutError'; };

  // ---------- writes: localStorage mirror now (sync), IndexedDB right after (coalesced, async) ----------
  let writing = false, pending = null;
  async function flushIdb() {
    if (writing || !pending || !S.h) return;
    writing = true;
    const job = pending; pending = null;
    const put = () => S.h.put('kv', { rev: job.rev, json: job.json, at: new Date().toISOString() }, 'state');
    try { await put(); }
    catch (e) {
      // v1.0.1: a closed/stale connection (tab backgrounded, browser upgrade) is not "storage blocked": reopen once and retry
      let ok = false;
      if (await S.reopen()) { try { await put(); ok = true; } catch (e2) { e = e2; } }
      if (!ok && S.onError) S.onError(e, 'idb', S.mirrorOk);
    }
    finally { writing = false; if (pending) flushIdb(); }
  }
  /** returns { ok, quota, error } for the PRIMARY store's synchronous part (localStorage when it is the primary) */
  S.write = function write(json, rev) {
    const r = C.safeWrite(ls(), LS_KEY, json);
    S.mirrorOk = r.ok;
    if (S.engine === 'idb') { pending = { json, rev }; flushIdb(); return { ok: true, mirror: r.ok }; }
    return r;
  };
  /** resolves when the latest IndexedDB write has landed (tests, before-unload paths) */
  S.flush = () => new Promise(res => { const t = () => (writing || pending ? setTimeout(t, 10) : res(true)); t(); });

  // ---------- PILLAR 2: rolling snapshots (newest 3) ----------
  async function snapIdb(h, reason, json, extra) {
    const rec = Object.assign({ id: 'snap-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), reason,
      bytes: json.length, hash: C.hashStr(json), json }, extra || {});
    await h.put('snaps', rec);
    const { drop } = C.retainSnapshots(await h.all('snaps'), new Date()); // v2.2.0: newest 3 + one per day for 14 days
    for (const d of drop) await h.del('snaps', d.id);
    return rec;
  }
  const lsSnaps = () => { try { return JSON.parse(lsGet(LS_SNAPS)) || []; } catch (e) { return []; } };
  S.snapshot = async function snapshot(reason, json, extra) {
    try {
      if (S.engine === 'idb' && S.h) return strip(await snapIdb(S.h, reason, json, extra));
      // localStorage-only mode: keep as many of the newest 3 as fit in the budget
      const rec = Object.assign({ id: 'snap-' + Date.now().toString(36), at: new Date().toISOString(), reason, bytes: json.length, hash: C.hashStr(json), json }, extra || {});
      let keep = C.rollSnapshots(lsSnaps().concat(rec)).keep;
      while (keep.length > 1 && keep.reduce((a, x) => a + x.bytes, 0) > LS_SNAP_BUDGET) keep = keep.slice(0, -1);
      if (rec.bytes > LS_SNAP_BUDGET) return null;
      const r = C.safeWrite(ls(), LS_SNAPS, JSON.stringify(keep));
      return r.ok ? strip(rec) : null;
    } catch (e) { return null; }
  };
  const strip = r => { if (!r) return r; const o = Object.assign({}, r); delete o.json; return o; };
  // v1.0.1: always read BOTH places (snapshots written while on localStorage stay visible after IndexedDB opens, and the
  // other way round), retry once on a stale IndexedDB connection, and de-duplicate by id.
  async function allSnaps() {
    let idb = [];
    if (S.engine === 'idb' && S.h) {
      try { idb = await S.h.all('snaps'); }
      catch (e) { if (await S.reopen()) { try { idb = await S.h.all('snaps'); } catch (e2) { idb = []; } } }
    }
    const seen = new Set(idb.map(x => x.id));
    return idb.concat(lsSnaps().filter(x => x && x.id && !seen.has(x.id)));
  }
  S.listSnapshots = async function () { try { return C.rollSnapshots(await allSnaps(), 99).keep.map(strip); } catch (e) { return []; } };
  // v2.2.0: small key/value access (the auto-backup file handle lives in IndexedDB; handles can't go in localStorage)
  S.kvGet = async function (k) { try { return S.engine === 'idb' && S.h ? await S.h.get('kv', k) : null; } catch (e) { return null; } };
  S.kvSet = async function (k, v) { try { if (S.engine !== 'idb' || !S.h) return false; await S.h.put('kv', v, k); return true; } catch (e) { return false; } };
  S.getSnapshot = async function (id) { try { return (await allSnaps()).find(x => x.id === id) || null; } catch (e) { return null; } };
  S.snapshotsRaw = allSnaps;
  // v1.0.2: make the stored snapshots exactly `records` (newest 3; used by backup import). Both places are rewritten so an
  // old copy in the other store can't come back.
  S.setSnapshots = async function setSnapshots(records) {
    const keep = C.rollSnapshots((records || []).filter(x => x && x.id && typeof x.json === 'string'), C.MAX_SNAPSHOTS).keep;
    try {
      if (S.engine === 'idb' && S.h) {
        let old; try { old = await S.h.all('snaps'); } catch (e) { if (!(await S.reopen())) throw e; old = await S.h.all('snaps'); }
        for (const r of keep) await S.h.put('snaps', r);
        const ids = new Set(keep.map(r => r.id));
        for (const o of old) if (!ids.has(o.id)) await S.h.del('snaps', o.id);
        try { ls().removeItem(LS_SNAPS); } catch (e) { /* ignore */ }
        return keep.length;
      }
      let fit = keep;
      while (fit.length && fit.reduce((a, x) => a + x.bytes, 0) > LS_SNAP_BUDGET) fit = fit.slice(0, -1);
      return C.safeWrite(ls(), LS_SNAPS, JSON.stringify(fit)).ok ? fit.length : 0;
    } catch (e) { return 0; }
  };

  root.LLStore = S;
})(typeof self !== 'undefined' ? self : this);
