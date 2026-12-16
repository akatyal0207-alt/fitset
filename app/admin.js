/* Private admin dashboard. Reads are allowed only for Ady's Google account (see firestore.rules). */
(function () {
  'use strict';
  var Core = window.LiftLogAuthCore;
  var unsubUsers = null, unsubEvents = null;
  var users = [];
  var events = [];
  var seenIds = {};
  var notifOn = false;

  function $(id) { return document.getElementById(id); }
  function toast(m) {
    var t = $('toast'); t.textContent = m; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.add('hidden'); }, 3200);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function showLogin(msg) {
    $('dash').classList.add('hidden');
    $('login').classList.remove('hidden');
    if (msg) { $('login-err').textContent = msg; $('login-err').classList.remove('hidden'); }
    if (!LiftLogAuth.configured()) {
      $('cfg-note').textContent = 'Firebase isn’t configured yet. Finish SETUP.md and paste the config values first.';
      $('btn-login').disabled = true;
    }
  }

  function showDash() {
    $('login').classList.add('hidden');
    $('dash').classList.remove('hidden');
  }

  function renderStats() {
    var s = Core.summarizeUsers(users);
    var unread = events.filter(function (e) { return !e.seen; }).length;
    var badge = $('new-badge');
    if (unread) { badge.textContent = unread + ' new'; badge.classList.remove('hidden'); document.title = '(' + unread + ') FitSet — private dashboard'; }
    else { badge.classList.add('hidden'); document.title = 'FitSet — private dashboard'; }
    $('stats').innerHTML =
      card('Total users', s.total) +
      card('New today', s.newToday) +
      card('Returning', s.returning) +
      card('New in 7 days', s.new7) +
      card('Visits', s.visits) +
      card('Time spent', Core.formatDuration(s.totalActiveMs)) +
      card('Signed in', s.signedIn) +
      card('Guests', s.guests);
  }
  function card(label, val) { return '<div class="stat"><span>' + esc(label) + '</span><b>' + esc(val) + '</b></div>'; }

  function renderEvents() {
    var unread = events.filter(function (e) { return !e.seen; }).sort(function (a, b) { return b.at - a.at; });
    var box = $('events-box');
    if (!unread.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    $('events').innerHTML = unread.map(function (e) {
      var kind = e.type === 'signup' ? 'Signed up' : 'New visitor';
      return '<li><b>' + esc(kind) + '</b> · ' + esc(e.label) + ' <span class="muted">· ' + esc(Core.formatWhen(e.at)) + '</span></li>';
    }).join('');
  }

  function filtered() {
    var q = ($('q').value || '').trim().toLowerCase();
    var f = $('filter').value;
    var unreadUids = {};
    events.forEach(function (e) { if (!e.seen) unreadUids[e.uid] = true; });
    return users.filter(function (u) {
      if (f === 'guest' && u.kind !== 'guest') return false;
      if (f === 'signed' && u.kind === 'guest') return false;
      if (f === 'new' && !unreadUids[u.uid]) return false;
      if (!q) return true;
      var blob = ((u.displayName || '') + ' ' + (u.email || '') + ' ' + (u.guestNumber ? 'guest ' + u.guestNumber : '')).toLowerCase();
      return blob.indexOf(q) >= 0;
    }).sort(function (a, b) { return (b.lastSeenAt || 0) - (a.lastSeenAt || 0); });
  }

  function renderTable() {
    var rows = filtered();
    var unreadUids = {};
    events.forEach(function (e) { if (!e.seen) unreadUids[e.uid] = true; });
    if (!rows.length) {
      $('table-wrap').innerHTML = '<p class="muted">No one matches that filter yet.</p>';
      return;
    }
    $('table-wrap').innerHTML = '<p class="muted" id="table-hint">New vs returning is based on first seen (createdAt) and visit count. Tap a person to open daily records (visits and time spent per day).</p>' +
      '<table><thead><tr><th>Person</th><th>Kind</th><th>Visits</th><th>Time spent</th><th>Last seen</th><th>First seen</th></tr></thead><tbody>' +
      rows.map(function (u) {
        var name = esc(u.displayName || u.email || u.uid);
        var sub = u.email && u.displayName ? '<div class="muted">' + esc(u.email) + '</div>' : '';
        var kind = u.kind === 'guest' ? '<span class="tag g">Guest</span>' : '<span class="tag s">' + esc(u.kind === 'email' ? 'Email' : 'Google') + '</span>';
        if (u.linkedFromGuest) kind += ' <span class="muted">was Guest ' + esc(u.linkedFromGuest) + '</span>';
        return '<tr class="person' + (unreadUids[u.uid] ? ' new' : '') + '" data-uid="' + esc(u.uid) + '">' +
          '<td><b>' + name + '</b>' + sub + '</td><td>' + kind + '</td>' +
          '<td>' + esc(u.visitCount || 0) + '</td>' +
          '<td>' + esc(Core.formatDuration(u.totalActiveMs)) + '</td>' +
          '<td>' + esc(Core.formatWhen(u.lastSeenAt)) + '</td>' +
          '<td>' + esc(Core.formatWhen(u.createdAt)) + '</td></tr>' +
          '<tr class="hidden" id="d-' + esc(u.uid) + '"><td colspan="6" class="detail muted">Loading days…</td></tr>';
      }).join('') + '</tbody></table>';
    $('table-wrap').querySelectorAll('tr.person').forEach(function (tr) {
      tr.onclick = function () { toggleDetail(tr.getAttribute('data-uid')); };
    });
  }

  async function toggleDetail(uid) {
    var row = $('d-' + uid);
    if (!row) return;
    row.classList.toggle('hidden');
    if (row.classList.contains('hidden') || row.dataset.loaded) return;
    try {
      var snap = await LiftLogAuth.db().collection('users').doc(uid).collection('days').orderBy('date', 'desc').limit(30).get();
      var days = [];
      snap.forEach(function (d) { days.push(d.data()); });
      row.dataset.loaded = '1';
      if (!days.length) { row.querySelector('td').innerHTML = 'No daily totals yet.'; return; }
      row.querySelector('td').innerHTML = '<strong>Last ' + days.length + ' days</strong><br>' + days.map(function (d) {
        return esc(d.date) + ' · ' + esc(d.visits || 0) + ' visit' + ((d.visits || 0) === 1 ? '' : 's') + ' · ' + esc(Core.formatDuration(d.activeMs || 0));
      }).join('<br>');
    } catch (e) {
      row.querySelector('td').textContent = 'Could not load days. ' + (e.message || e);
    }
  }

  function redraw() { renderStats(); renderEvents(); renderTable(); }

  function listen() {
    var db = LiftLogAuth.db();
    if (unsubUsers) unsubUsers();
    if (unsubEvents) unsubEvents();
    unsubUsers = db.collection('users').onSnapshot(function (snap) {
      users = [];
      snap.forEach(function (d) { var x = d.data() || {}; x.uid = x.uid || d.id; users.push(x); });
      redraw();
    }, function (err) { toast('Could not read users: ' + err.message); });
    unsubEvents = db.collection('events').orderBy('at', 'desc').limit(100).onSnapshot(function (snap) {
      var fresh = [];
      snap.forEach(function (d) { var x = d.data() || {}; x.id = d.id; fresh.push(x); });
      if (notifOn && events.length) {
        fresh.forEach(function (e) {
          if (!e.seen && !seenIds[e.id] && !events.some(function (o) { return o.id === e.id; })) ping(e);
        });
      }
      fresh.forEach(function (e) { seenIds[e.id] = true; });
      events = fresh;
      redraw();
    }, function (err) { toast('Could not read events: ' + err.message); });
  }

  function ping(e) {
    var title = e.type === 'signup' ? 'New FitSet sign-up' : 'New FitSet visitor';
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification(title, { body: e.label || '', tag: e.id }); } catch (err) {}
    }
  }

  async function markSeen() {
    var db = LiftLogAuth.db();
    var unread = events.filter(function (e) { return !e.seen; });
    if (!unread.length) { toast('Nothing new to mark'); return; }
    var batch = db.batch();
    unread.forEach(function (e) { batch.update(db.collection('events').doc(e.id), { seen: true }); });
    await batch.commit();
    toast('Marked ' + unread.length + ' as read');
  }

  async function enableNotifs() {
    if (!('Notification' in window)) { toast('This browser doesn’t support alerts'); return; }
    var p = Notification.permission;
    if (p !== 'granted') p = await Notification.requestPermission();
    notifOn = p === 'granted';
    $('btn-notify').textContent = notifOn ? 'Alerts on (while this page is open)' : 'Alerts blocked';
    if (notifOn) toast('You’ll get a browser alert for each new visitor while this tab stays open');
  }

  $('btn-login').onclick = async function () {
    $('login-err').classList.add('hidden');
    try {
      await LiftLogAuth.init();
      await LiftLogAuth.signInAdminGoogle();
      showDash();
      listen();
    } catch (e) {
      if (e && e.message === 'not-admin') showLogin('That Google account (' + (e.email || '') + ') isn’t the admin account in firebase-config.js.');
      else showLogin((e && e.message) || String(e));
    }
  };
  $('btn-out').onclick = async function () { await LiftLogAuth.signOut(); showLogin(''); };
  $('btn-seen').onclick = function () { markSeen().catch(function (e) { toast(e.message); }); };
  $('btn-notify').onclick = enableNotifs;
  $('q').oninput = renderTable;
  $('filter').onchange = renderTable;

  LiftLogAuth.init().then(function (snap) {
    if (!LiftLogAuth.configured()) { showLogin(''); return; }
    if (snap && snap.signedIn && snap.isAdmin) { showDash(); listen(); }
    else if (snap && snap.signedIn && !snap.isAdmin) showLogin('Signed in as ' + (snap.user.email || '') + ', which isn’t the admin account.');
    else showLogin('');
  }).catch(function (e) { showLogin(e.message || String(e)); });
})();
