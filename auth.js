/* FitSet Option B — Google / email-link / guest sign-in.
   Workouts never leave the phone. Only identity + usage events go online. */
(function (g) {
  'use strict';
  var Core = g.LiftLogAuthCore;
  var LS_EMAIL = 'liftlog.auth.email';
  var LS_ASKED = 'liftlog.auth.asked';
  var LS_SIGNOUT = 'liftlog.auth.signedOut';

  var firebase = null, app = null, auth = null, db = null;
  var profile = null, unsubAuth = null;
  var listeners = [];
  var ready = null;
  var adminEmail = '';

  function emit() {
    var snap = current();
    listeners.slice().forEach(function (fn) { try { fn(snap); } catch (e) { console.warn(e); } });
  }

  function current() {
    var u = auth && auth.currentUser;
    if (!u || !profile) {
      return { signedIn: false, user: null, profile: null, isAdmin: false, configured: LiftLogFirebaseLoader.configured() };
    }
    return {
      signedIn: true,
      user: u,
      profile: profile,
      isAdmin: !!(u.email && Core.isAdminEmail(u.email, adminEmail) && u.emailVerified !== false),
      configured: true
    };
  }

  function docRef(col, id) { return db.collection(col).doc(id); }

  function withTimeout(p, ms, label) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error((label || 'Firebase') + ' timed out')); }, ms || 20000);
      p.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  async function nextGuestNumber() {
    var ref = docRef('meta', 'counters');
    var n = await db.runTransaction(async function (tx) {
      var snap = await tx.get(ref);
      var next = 1;
      if (snap.exists) {
        next = (snap.data().nextGuest || 1);
        tx.update(ref, { nextGuest: next + 1 });
      } else {
        tx.set(ref, { nextGuest: 2 });
      }
      return next;
    });
    return n;
  }

  async function writeProfile(uid, data, isNew) {
    var ref = docRef('users', uid);
    if (isNew) await ref.set(data);
    else await ref.set(data, { merge: true });
  }

  async function loadProfile(uid) {
    var snap = await docRef('users', uid).get();
    return snap.exists ? snap.data() : null;
  }

  async function writeEvent(data) {
    await db.collection('events').add(data);
  }

  async function ensureProfile(u, kindHint) {
    var existing = await loadProfile(u.uid);
    if (existing) {
      profile = existing;
      var patch = { lastSeenAt: Date.now() };
      if (u.email && !existing.email) patch.email = u.email;
      if (u.displayName && existing.kind === 'guest' && kindHint && kindHint !== 'guest') {
        /* linking handled elsewhere */
      }
      await docRef('users', u.uid).set(patch, { merge: true });
      profile = Object.assign({}, existing, patch);
      return { profile: profile, isNew: false };
    }
    var kind = kindHint || (u.isAnonymous ? 'guest' : (u.providerData || []).some(function (p) { return p.providerId === 'password' || p.providerId === 'emailLink'; }) ? 'email' : 'google');
    var fields = { kind: kind, email: u.email || null, displayName: u.displayName || null, photoURL: u.photoURL || null, createdAt: Date.now(), lastSeenAt: Date.now() };
    if (kind === 'guest') {
      fields.guestNumber = await nextGuestNumber();
      fields.displayName = Core.guestLabel(fields.guestNumber);
    }
    var data = Core.publicUserCreate(u.uid, fields);
    await writeProfile(u.uid, data, true);
    await writeEvent(Core.newVisitorEvent(u.uid, data.displayName, data.createdAt));
    profile = data;
    return { profile: profile, isNew: true };
  }

  /* v3.6.0 item 10: one profile job per user at a time. signInAnonymously() fires onAuthStateChanged, so the listener
     and continueAsGuest() used to create the profile at the same moment: two guest numbers, and the second create()
     landed as an update with a different guestNumber/createdAt, which the rules reject (permission-denied on the first
     tap; the second tap worked because the profile existed by then). Also retried once after a token refresh, because
     the very first Firestore call right after sign-in can still go out without the new ID token. */
  var profileJobs = {};
  function isPermErr(e) { return !!e && (e.code === 'permission-denied' || e.code === 'firestore/permission-denied' || /insufficient permissions|permission/i.test(String(e.message || ''))); }
  function ensureProfileOnce(u, kindHint) {
    var k = u && u.uid; if (!k) return Promise.reject(new Error('no user'));
    if (profileJobs[k]) return profileJobs[k];
    var job = (async function () {
      try { return await ensureProfile(u, kindHint); }
      catch (e) {
        if (!isPermErr(e)) throw e;
        try { await u.getIdToken(true); } catch (e2) { /* offline: the retry below decides */ }
        await new Promise(function (r) { setTimeout(r, 400); });
        return ensureProfile(u, kindHint);
      }
    })();
    profileJobs[k] = job;
    job.then(function () { delete profileJobs[k]; }, function () { delete profileJobs[k]; });
    return job;
  }

  async function onAuth(u) {
    if (!u) {
      profile = null;
      emit();
      return;
    }
    try {
      await ensureProfileOnce(u, u.isAnonymous ? 'guest' : null);
    } catch (e) {
      console.warn('FitSet account profile failed', e);
    }
    emit();
    if (g.LiftLogUsage && g.LiftLogUsage.onAuth) g.LiftLogUsage.onAuth(current());
  }

  function googleProvider() {
    var p = new firebase.auth.GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    return p;
  }

  async function linkOrSignInGoogle() {
    needAuth();
    var u = auth.currentUser;
    var provider = googleProvider();
    try {
      if (u && u.isAnonymous) {
        try {
          var cred = await auth.currentUser.linkWithPopup(provider);
          return afterNamedSignIn(cred.user, 'google', true);
        } catch (err) {
          if (err && (err.code === 'auth/credential-already-in-use' || err.code === 'auth/email-already-in-use')) {
            return mergeAnonymousIntoExisting(err.credential);
          }
          if (err && err.code === 'auth/popup-blocked') {
            await auth.currentUser.linkWithRedirect(provider);
            return current();
          }
          if (err && err.code === 'auth/popup-closed-by-user') throw err;
          throw err;
        }
      }
      try {
        var res = await auth.signInWithPopup(provider);
        return afterNamedSignIn(res.user, 'google', false);
      } catch (err) {
        if (err && err.code === 'auth/popup-blocked') {
          await auth.signInWithRedirect(provider);
          return current();
        }
        throw err;
      }
    } catch (e) { throw e; }
  }

  async function mergeAnonymousIntoExisting(credential) {
    var guestUser = auth.currentUser;
    var guestId = guestUser && guestUser.uid;
    var guestProf = profile ? Object.assign({}, profile) : (guestId ? await loadProfile(guestId) : null);
    var guestDays = guestId ? await readDays(guestId) : [];
    /* Delete the guest record while still signed in as the guest (rules allow self-delete).
       Data is already in memory. After signInWithCredential we would no longer be allowed to delete it. */
    if (guestId) {
      try { await deleteUserTree(guestId); } catch (e) { console.warn(e); }
    }
    var res = await auth.signInWithCredential(credential);
    var dest = await ensureProfile(res.user, 'google');
    var merged = Core.mergeProfiles(guestProf, dest.profile);
    merged.kind = 'google';
    merged.email = res.user.email || merged.email;
    merged.displayName = res.user.displayName || merged.displayName;
    merged.photoURL = res.user.photoURL || merged.photoURL;
    merged.linkedAt = Date.now();
    merged.linkedFromGuest = (guestProf && guestProf.guestNumber) || merged.linkedFromGuest;
    await writeProfile(res.user.uid, merged, false);
    await mergeDays(res.user.uid, guestDays);
    await writeEvent(Core.signupEvent(res.user.uid, Core.signupLabel(merged.displayName, guestProf && guestProf.guestNumber)));
    profile = Object.assign({}, merged);
    emit();
    return current();
  }

  async function readDays(uid) {
    var snap = await db.collection('users').doc(uid).collection('days').get();
    var out = [];
    snap.forEach(function (d) { out.push({ id: d.id, data: d.data() }); });
    return out;
  }

  async function mergeDays(uid, days) {
    if (!days || !days.length) return;
    var batch = db.batch();
    var col = db.collection('users').doc(uid).collection('days');
    for (var i = 0; i < days.length; i++) {
      var ref = col.doc(days[i].id);
      var cur = await ref.get();
      var merged = Core.mergeDay(cur.exists ? cur.data() : null, days[i].data);
      batch.set(ref, merged, { merge: true });
    }
    await batch.commit();
  }

  async function deleteUserTree(uid) {
    var days = await db.collection('users').doc(uid).collection('days').get();
    var batch = db.batch();
    days.forEach(function (d) { batch.delete(d.ref); });
    batch.delete(db.collection('users').doc(uid));
    await batch.commit();
  }

  async function afterNamedSignIn(u, kind, wasLinked) {
    var before = profile ? Object.assign({}, profile) : await loadProfile(u.uid);
    var wasGuest = !!(before && before.kind === 'guest') || wasLinked;
    var guestNumber = before && before.guestNumber;
    var data = Object.assign({}, before || Core.publicUserCreate(u.uid, { kind: kind }), {
      kind: kind,
      email: u.email || (before && before.email) || null,
      displayName: u.displayName || (before && before.kind !== 'guest' && before.displayName) || u.email || 'Signed-in user',
      photoURL: u.photoURL || (before && before.photoURL) || null,
      lastSeenAt: Date.now(),
      linkedAt: wasGuest ? Date.now() : (before && before.linkedAt) || null,
      linkedFromGuest: guestNumber || (before && before.linkedFromGuest) || null,
      guestNumber: guestNumber || (before && before.guestNumber) || null
    });
    var isNew = !before;
    if (isNew) {
      data.visitCount = 1;
      data.totalActiveMs = 0;
      data.createdAt = Date.now();
      await writeProfile(u.uid, data, true);
      await writeEvent(Core.newVisitorEvent(u.uid, data.displayName, data.createdAt));
      await writeEvent(Core.signupEvent(u.uid, Core.signupLabel(data.displayName, null)));
    } else {
      await writeProfile(u.uid, data, false);
      if (wasGuest) await writeEvent(Core.signupEvent(u.uid, Core.signupLabel(data.displayName, guestNumber)));
    }
    profile = data;
    try { localStorage.removeItem(LS_SIGNOUT); } catch (e) {}
    emit();
    return current();
  }

  function needAuth() {
    if (!auth) {
      var err = new Error('You’re offline, or sign-in isn’t available right now.');
      err.code = 'auth/network-request-failed';
      throw err;
    }
  }

  async function continueAsGuest() {
    try { localStorage.removeItem(LS_SIGNOUT); } catch (e) {}
    if (ready) { try { await withTimeout(ready, 15000, 'Account setup'); } catch (e) { /* fall through to needAuth */ } } // v3.6.0 item 10: a tap during start-up waits for it
    needAuth();
    if (auth.currentUser) { if (!profile) { try { await ensureProfileOnce(auth.currentUser, auth.currentUser.isAnonymous ? 'guest' : null); } catch (e) { console.warn('FitSet guest profile', e); } } return current(); }
    var res = await withTimeout(auth.signInAnonymously(), 20000, 'Guest sign-in');
    try { await ensureProfileOnce(res.user, 'guest'); }
    catch (e) {
      /* v3.6.0 item 10: you are signed in as a guest either way; the profile is saved on the next auth event. No error. */
      console.warn('FitSet guest profile', e);
    }
    emit();
    return current();
  }

  async function sendEmailLink(email) {
    needAuth();
    email = String(email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address');
    var path = location.pathname;
    if (/admin\.html$/i.test(path)) path = path.replace(/admin\.html$/i, '') || '/';
    var url = (location.origin + path).split('#')[0];
    var actionCodeSettings = {
      url: url + (url.indexOf('?') >= 0 ? '&' : '?') + 'llSignIn=1',
      handleCodeInApp: true
    };
    await auth.sendSignInLinkToEmail(email, actionCodeSettings);
    try { localStorage.setItem(LS_EMAIL, email); } catch (e) {}
    return true;
  }

  function hasEmailLink(href) {
    if (!auth) return false;
    return auth.isSignInWithEmailLink(href || location.href);
  }

  async function completeEmailLink(href, emailHint) {
    needAuth();
    href = href || location.href;
    if (!auth.isSignInWithEmailLink(href)) return null;
    var email = emailHint || (function () { try { return localStorage.getItem(LS_EMAIL); } catch (e) { return null; } })();
    if (!email) throw new Error('need-email');
    var cred = firebase.auth.EmailAuthProvider.credentialWithLink(email, href);
    var u = auth.currentUser;
    try {
      if (u && u.isAnonymous) {
        try {
          var linked = await u.linkWithCredential(cred);
          await afterNamedSignIn(linked.user, 'email', true);
        } catch (err) {
          if (err && (err.code === 'auth/credential-already-in-use' || err.code === 'auth/email-already-in-use')) {
            await mergeAnonymousIntoExisting(err.credential || cred);
          } else throw err;
        }
      } else {
        var res = await auth.signInWithEmailLink(email, href);
        await afterNamedSignIn(res.user, 'email', false);
      }
    } finally {
      try { localStorage.removeItem(LS_EMAIL); } catch (e) {}
      try {
        var clean = new URL(href);
        clean.searchParams.delete('llSignIn');
        ['apiKey', 'oobCode', 'mode', 'lang', 'continueUrl'].forEach(function (k) { clean.searchParams.delete(k); });
        history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash);
      } catch (e) {}
    }
    return current();
  }

  async function signOut() {
    try { localStorage.setItem(LS_SIGNOUT, '1'); } catch (e) {}
    if (g.LiftLogUsage && g.LiftLogUsage.flush) await g.LiftLogUsage.flush();
    if (!auth) { profile = null; emit(); return current(); }
    await auth.signOut();
    profile = null;
    emit();
    return current();
  }

  async function signInAdminGoogle() {
    needAuth();
    var res = await auth.signInWithPopup(googleProvider());
    await ensureProfile(res.user, 'google');
    if (!Core.isAdminEmail(res.user.email, adminEmail)) {
      var email = res.user.email;
      await auth.signOut();
      var err = new Error('not-admin');
      err.email = email;
      throw err;
    }
    emit();
    return current();
  }

  function asked() { try { return localStorage.getItem(LS_ASKED) === '1'; } catch (e) { return false; } }
  function markAsked() { try { localStorage.setItem(LS_ASKED, '1'); } catch (e) {} }
  function signedOutFlag() { try { return localStorage.getItem(LS_SIGNOUT) === '1'; } catch (e) { return false; } }

  async function init(opts) {
    if (ready) return ready;
    opts = opts || {};
    adminEmail = (opts.adminEmail || g.LIFTLOG_ADMIN_EMAIL || '').trim();
    ready = (async function () {
      try {
        if (!g.LiftLogFirebaseLoader || !g.LiftLogFirebaseLoader.configured()) return current();
        firebase = await g.LiftLogFirebaseLoader.load();
        if (!firebase) return current();
        var cfg = g.LIFTLOG_FIREBASE;
        app = firebase.apps && firebase.apps.length ? firebase.apps[0] : firebase.initializeApp(cfg);
        auth = firebase.auth();
        db = firebase.firestore();
        try { await db.enablePersistence({ synchronizeTabs: true }); } catch (e) { /* multi-tab or private mode */ }
        try {
          var redir = await auth.getRedirectResult();
          if (redir && redir.user) {
            var linked = redir.operationType === 'link';
            var kind = (redir.user.providerData || []).some(function (p) { return p.providerId === 'password'; }) ? 'email' : 'google';
            await afterNamedSignIn(redir.user, kind, linked || !!(profile && profile.kind === 'guest'));
          }
        } catch (e) {
          if (e && (e.code === 'auth/credential-already-in-use' || e.code === 'auth/email-already-in-use') && e.credential) {
            try { await mergeAnonymousIntoExisting(e.credential); } catch (e2) { console.warn(e2); }
          } else if (e && e.code !== 'auth/popup-closed-by-user') console.warn(e);
        }
        if (auth.isSignInWithEmailLink(location.href)) {
          try { await completeEmailLink(location.href); }
          catch (e) { if (e && e.message !== 'need-email') console.warn(e); }
        }
        unsubAuth = auth.onAuthStateChanged(function (u) { onAuth(u); });
        return new Promise(function (resolve) {
          var stop = auth.onAuthStateChanged(function (u) {
            stop();
            onAuth(u).then(function () { resolve(current()); }).catch(function (err) {
              console.warn('account state', err);
              resolve(current());
            });
          });
        });
      } catch (e) {
        try { console.warn('account init', e); } catch (e2) {}
        return current();
      }
    })();
    return ready;
  }

  g.LiftLogAuth = {
    init: init,
    current: current,
    onChange: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; },
    signInWithGoogle: function () { return linkOrSignInGoogle(); },
    sendEmailLink: sendEmailLink,
    hasEmailLink: hasEmailLink,
    completeEmailLink: completeEmailLink,
    continueAsGuest: continueAsGuest,
    signOut: signOut,
    signInAdminGoogle: signInAdminGoogle,
    asked: asked,
    markAsked: markAsked,
    signedOutFlag: signedOutFlag,
    configured: function () { return !!(g.LiftLogFirebaseLoader && g.LiftLogFirebaseLoader.configured()); },
    adminEmail: function () { return adminEmail; },
    db: function () { return db; },
    auth: function () { return auth; },
    profile: function () { return profile; }
  };
})(window);
