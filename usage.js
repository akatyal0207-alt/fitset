/* Track visits and time spent. Queues locally if offline. Never reads workouts. */
(function (g) {
  'use strict';
  var Core = g.LiftLogAuthCore;
  var LS_Q = 'liftlog.usage.queue';
  var running = false, startedAt = 0, lastTick = 0, pendingMs = 0, pendingVisit = false;
  var timer = null, uid = null, dayTz = undefined;

  function loadQ() {
    try { return JSON.parse(localStorage.getItem(LS_Q) || 'null') || { ms: 0, visit: false }; }
    catch (e) { return { ms: 0, visit: false }; }
  }
  function saveQ(q) {
    try { localStorage.setItem(LS_Q, JSON.stringify(q)); } catch (e) {}
  }

  function visible() {
    return document.visibilityState !== 'hidden';
  }

  function account() {
    return g.LiftLogAuth ? g.LiftLogAuth.current() : { signedIn: false };
  }

  function accrue() {
    if (!running || !visible()) { lastTick = Date.now(); return; }
    var now = Date.now();
    pendingMs += Math.max(0, now - lastTick);
    lastTick = now;
  }

  async function flush() {
    accrue();
    var q = loadQ();
    q.ms = (q.ms || 0) + pendingMs;
    q.visit = q.visit || pendingVisit;
    pendingMs = 0;
    pendingVisit = false;
    var cur = account();
    if (!cur.signedIn || !cur.user || !g.LiftLogAuth.db()) {
      saveQ(q);
      return;
    }
    if (!q.ms && !q.visit) return;
    var db = g.LiftLogAuth.db();
    var ms = Core.capActiveMsDelta(q.ms);
    /* leftover beyond the cap stays queued for the next flush */
    var leftover = Math.max(0, (q.ms || 0) - ms);
    var uRef = db.collection('users').doc(cur.user.uid);
    var day = Core.dayKey(Date.now(), dayTz);
    var dRef = uRef.collection('days').doc(day);
    var inc = firebase.firestore.FieldValue.increment;
    var patch = { lastSeenAt: Date.now() };
    if (ms) patch.totalActiveMs = inc(ms);
    if (q.visit) patch.visitCount = inc(1);
    try {
      var batch = db.batch();
      batch.set(uRef, patch, { merge: true });
      var dayPatch = { date: day, lastSeenAt: Date.now() };
      if (ms) dayPatch.activeMs = inc(ms);
      if (q.visit) dayPatch.visits = inc(1);
      batch.set(dRef, dayPatch, { merge: true });
      await batch.commit();
      saveQ({ ms: leftover, visit: false });
      if (cur.profile) {
        cur.profile.lastSeenAt = patch.lastSeenAt;
        cur.profile.totalActiveMs = (Number(cur.profile.totalActiveMs) || 0) + ms;
        if (q.visit) cur.profile.visitCount = (Number(cur.profile.visitCount) || 0) + 1;
      }
    } catch (e) {
      saveQ({ ms: (q.ms || 0), visit: q.visit });
      console.warn('usage flush failed', e);
    }
  }

  function startSession() {
    var cur = account();
    if (!cur.signedIn) return;
    var last = cur.profile && cur.profile.lastSeenAt;
    if (Core.shouldStartNewVisit(last, Date.now())) pendingVisit = true;
    running = true;
    startedAt = lastTick = Date.now();
    if (timer) clearInterval(timer);
    timer = setInterval(function () { flush(); }, Core.HEARTBEAT_MS);
  }

  function stop() {
    running = false;
    if (timer) { clearInterval(timer); timer = null; }
    return flush();
  }

  function onVis() {
    if (document.visibilityState === 'hidden') flush();
    else {
      lastTick = Date.now();
      if (account().signedIn && !running) startSession();
    }
  }

  function onAuth(snap) {
    if (snap && snap.signedIn) {
      uid = snap.user.uid;
      startSession();
      flush();
    } else {
      uid = null;
      stop();
    }
  }

  function start() {
    if (!g.LiftLogAuth || !g.LiftLogAuth.configured()) return;
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', function () { flush(); });
    window.addEventListener('online', function () { flush(); });
    var snap = account();
    if (snap.signedIn) onAuth(snap);
    g.LiftLogAuth.onChange(onAuth);
  }

  g.LiftLogUsage = {
    start: start,
    stop: stop,
    flush: flush,
    onAuth: onAuth,
    _pending: function () { return { ms: pendingMs, visit: pendingVisit, queued: loadQ() }; }
  };
})(window);
