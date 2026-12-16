/* Load the official Firebase compat SDK from gstatic, once, only when configured.
   Offline, failed loads, and automated tests never throw — FitSet still boots normally. */
(function (g) {
  'use strict';
  var C = g.LiftLogAuthCore;
  var promise = null;

  function sdkVer() { return g.LIFTLOG_FIREBASE_SDK || '11.10.0'; }

  function configured() {
    return C ? !C.isPlaceholderConfig(g.LIFTLOG_FIREBASE) : false;
  }

  function shouldSkipLoad() {
    if (g.LIFTLOG_SKIP_FIREBASE) return true;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    // Playwright/automation: do not hit the live project unless a test opts in.
    if (g.LIFTLOG_LOAD_FIREBASE) return false;
    if (typeof navigator !== 'undefined' && navigator.webdriver) return true;
    return false;
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Failed to load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function load() {
    if (promise) return promise;
    if (!configured() || shouldSkipLoad()) return Promise.resolve(null);
    if (g.firebase && g.firebase.auth && g.firebase.firestore) {
      promise = Promise.resolve(g.firebase);
      return promise;
    }
    var base = 'https://www.gstatic.com/firebasejs/' + sdkVer() + '/';
    promise = loadScript(base + 'firebase-app-compat.js')
      .then(function () { return loadScript(base + 'firebase-auth-compat.js'); })
      .then(function () { return loadScript(base + 'firebase-firestore-compat.js'); })
      .then(function () {
        if (!g.firebase) throw new Error('Firebase SDK loaded but firebase is missing');
        return g.firebase;
      })
      .catch(function (err) {
        promise = null; // allow a later retry when back online
        try { console.warn('Firebase SDK unavailable', err && err.message ? err.message : err); } catch (e) {}
        return null;
      });
    return promise;
  }

  g.LiftLogFirebaseLoader = { load: load, configured: configured, sdkVer: sdkVer, shouldSkipLoad: shouldSkipLoad };
})(window);
