/* FitSet Option B — pure helpers (browser + Node tests). No Firebase, no DOM. */
(function (root) {
  'use strict';

  var PLACEHOLDER = /YOUR_|REPLACE_|PLACEHOLDER|XXXX|PASTE_HERE/i;
  var VISIT_GAP_MS = 30 * 60 * 1000;
  var HEARTBEAT_MS = 60 * 1000;
  var MAX_FLUSH_MS = 10 * 60 * 1000; // security-rules cap per write
  var EVENT_TYPES = { NEW: 'new_visitor', SIGNUP: 'signup' };

  function guestLabel(n) {
    var num = Number(n);
    if (!Number.isFinite(num) || num < 1) return 'Guest';
    return 'Guest ' + Math.floor(num);
  }

  function isPlaceholderConfig(c) {
    if (!c || typeof c !== 'object') return true;
    if (!c.apiKey || !c.projectId || !c.authDomain || !c.appId) return true;
    try { return PLACEHOLDER.test(JSON.stringify(c)); } catch (e) { return true; }
  }

  function isAdminEmail(email, adminEmail) {
    if (!email || !adminEmail) return false;
    return String(email).trim().toLowerCase() === String(adminEmail).trim().toLowerCase();
  }

  function shouldStartNewVisit(lastSeenAt, now, gapMs) {
    var gap = gapMs == null ? VISIT_GAP_MS : gapMs;
    if (!lastSeenAt) return true;
    var t = typeof lastSeenAt === 'number' ? lastSeenAt : Date.parse(lastSeenAt);
    if (!Number.isFinite(t)) return true;
    return (now - t) >= gap;
  }

  function capActiveMsDelta(delta, max) {
    var cap = max == null ? MAX_FLUSH_MS : max;
    var n = Number(delta) || 0;
    if (n < 0) return 0;
    return n > cap ? cap : Math.floor(n);
  }

  function signupLabel(displayName, guestNumber) {
    var name = (displayName || '').trim() || 'Signed-in user';
    if (guestNumber) return name + ' (was ' + guestLabel(guestNumber) + ')';
    return name;
  }

  function mergeProfiles(guest, existing) {
    var g = guest || {};
    var e = existing || {};
    return {
      uid: e.uid,
      kind: e.kind === 'guest' ? (g.kind && g.kind !== 'guest' ? g.kind : 'google') : (e.kind || 'google'),
      guestNumber: e.guestNumber || g.guestNumber || null,
      displayName: e.displayName && e.kind !== 'guest' ? e.displayName : (g.displayName || e.displayName || null),
      email: e.email || g.email || null,
      photoURL: e.photoURL || g.photoURL || null,
      createdAt: e.createdAt || g.createdAt,
      lastSeenAt: Math.max(Number(e.lastSeenAt) || 0, Number(g.lastSeenAt) || 0) || e.lastSeenAt || g.lastSeenAt,
      visitCount: (Number(e.visitCount) || 0) + (Number(g.visitCount) || 0),
      totalActiveMs: (Number(e.totalActiveMs) || 0) + (Number(g.totalActiveMs) || 0),
      linkedFromGuest: g.guestNumber || e.linkedFromGuest || null,
      linkedAt: e.linkedAt || Date.now()
    };
  }

  function mergeDay(a, b) {
    a = a || {}; b = b || {};
    return {
      date: a.date || b.date,
      visits: (Number(a.visits) || 0) + (Number(b.visits) || 0),
      activeMs: (Number(a.activeMs) || 0) + (Number(b.activeMs) || 0),
      lastSeenAt: Math.max(Number(a.lastSeenAt) || 0, Number(b.lastSeenAt) || 0) || null
    };
  }

  function formatDuration(ms) {
    var n = Math.max(0, Math.floor(Number(ms) || 0));
    var s = Math.floor(n / 1000);
    if (s < 60) return s + 's';
    var m = Math.floor(s / 60);
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60);
    var rm = m % 60;
    if (h < 48) return rm ? h + 'h ' + rm + 'm' : h + 'h';
    var d = Math.floor(h / 24);
    var rh = h % 24;
    return rh ? d + 'd ' + rh + 'h' : d + 'd';
  }

  function formatWhen(ts, now) {
    var t = typeof ts === 'number' ? ts : Date.parse(ts);
    if (!Number.isFinite(t)) return '—';
    now = now || Date.now();
    var d = now - t;
    if (d < 45 * 1000) return 'just now';
    if (d < 60 * 60 * 1000) return Math.floor(d / 60000) + ' min ago';
    if (d < 24 * 60 * 60 * 1000) return Math.floor(d / 3600000) + 'h ago';
    if (d < 7 * 24 * 60 * 60 * 1000) return Math.floor(d / 86400000) + 'd ago';
    try {
      return new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) {
      return new Date(t).toISOString();
    }
  }

  function dayKey(ts, tz) {
    var d = ts instanceof Date ? ts : new Date(ts || Date.now());
    if (tz) {
      try {
        var parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
        var get = function (t) { return (parts.find(function (p) { return p.type === t; }) || {}).value; };
        return get('year') + '-' + get('month') + '-' + get('day');
      } catch (e) { /* fall through */ }
    }
    return d.toISOString().slice(0, 10);
  }

  function publicUserCreate(uid, fields) {
    return {
      uid: uid,
      kind: fields.kind || 'guest',
      guestNumber: fields.guestNumber == null ? null : fields.guestNumber,
      displayName: fields.displayName || (fields.guestNumber ? guestLabel(fields.guestNumber) : null),
      email: fields.email || null,
      photoURL: fields.photoURL || null,
      createdAt: fields.createdAt || Date.now(),
      lastSeenAt: fields.lastSeenAt || Date.now(),
      visitCount: 1,
      totalActiveMs: 0,
      linkedFromGuest: fields.linkedFromGuest || null,
      linkedAt: fields.linkedAt || null
    };
  }

  function newVisitorEvent(uid, label, at) {
    return { type: EVENT_TYPES.NEW, uid: uid, label: label, at: at || Date.now(), seen: false, emailed: false };
  }

  function signupEvent(uid, label, at) {
    return { type: EVENT_TYPES.SIGNUP, uid: uid, label: label, at: at || Date.now(), seen: false, emailed: false };
  }

  /* ---- rule-shaped checks (mirrors firestore.rules, used by tests) ---- */
  function validUserCreate(authUid, data) {
    if (!authUid || !data || data.uid !== authUid) return false;
    if (data.kind !== 'guest' && data.kind !== 'google' && data.kind !== 'email') return false;
    if (data.visitCount !== 1) return false;
    if ((Number(data.totalActiveMs) || 0) !== 0) return false;
    if (data.kind === 'guest' && !(data.guestNumber >= 1)) return false;
    return true;
  }

  function validUserUpdate(authUid, before, after, isAdmin) {
    if (isAdmin) return !!(after && after.uid === before.uid);
    if (!authUid || before.uid !== authUid || after.uid !== authUid) return false;
    if (after.createdAt !== before.createdAt) return false;
    if (after.guestNumber !== before.guestNumber) return false;
    if (after.visitCount < before.visitCount || after.visitCount > before.visitCount + 1) return false;
    var delta = after.totalActiveMs - before.totalActiveMs;
    if (delta < 0 || delta > MAX_FLUSH_MS) return false;
    if (before.kind !== 'guest' && after.kind === 'guest') return false;
    return true;
  }

  function validEventCreate(authUid, data) {
    if (!authUid || !data) return false;
    if (data.uid !== authUid) return false;
    if (data.type !== EVENT_TYPES.NEW && data.type !== EVENT_TYPES.SIGNUP) return false;
    if (data.seen !== false || data.emailed !== false) return false;
    return typeof data.label === 'string' && data.label.length > 0 && data.label.length <= 200;
  }

  function validCounterBump(before, after) {
    if (!before || !after) return false;
    return after.nextGuest === before.nextGuest + 1 && after.nextGuest >= 2;
  }

  function summarizeUsers(users, now) {
    now = now || Date.now();
    var startToday = new Date(now); startToday.setHours(0, 0, 0, 0);
    var start7 = now - 7 * 86400000;
    var total = users.length, guests = 0, signedIn = 0, newToday = 0, new7 = 0, visits = 0, active = 0, returning = 0;
    users.forEach(function (u) {
      if (u.kind === 'guest') guests++; else signedIn++;
      var c = Number(u.createdAt) || 0;
      var visitsN = Number(u.visitCount) || 0;
      if (c >= startToday.getTime()) newToday++;
      if (c >= start7) new7++;
      if (visitsN > 1) returning++;
      visits += visitsN;
      active += Number(u.totalActiveMs) || 0;
    });
    return { total: total, guests: guests, signedIn: signedIn, newToday: newToday, new7: new7, returning: returning, visits: visits, totalActiveMs: active };
  }

  var api = {
    PLACEHOLDER: PLACEHOLDER,
    VISIT_GAP_MS: VISIT_GAP_MS,
    HEARTBEAT_MS: HEARTBEAT_MS,
    MAX_FLUSH_MS: MAX_FLUSH_MS,
    EVENT_TYPES: EVENT_TYPES,
    guestLabel: guestLabel,
    isPlaceholderConfig: isPlaceholderConfig,
    isAdminEmail: isAdminEmail,
    shouldStartNewVisit: shouldStartNewVisit,
    capActiveMsDelta: capActiveMsDelta,
    signupLabel: signupLabel,
    mergeProfiles: mergeProfiles,
    mergeDay: mergeDay,
    formatDuration: formatDuration,
    formatWhen: formatWhen,
    dayKey: dayKey,
    publicUserCreate: publicUserCreate,
    newVisitorEvent: newVisitorEvent,
    signupEvent: signupEvent,
    validUserCreate: validUserCreate,
    validUserUpdate: validUserUpdate,
    validEventCreate: validEventCreate,
    validCounterBump: validCounterBump,
    summarizeUsers: summarizeUsers
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LiftLogAuthCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
