/* Sign-in screen, email-link prompt, and Settings account card.
   Uses in-app markup only (no window.confirm). Buttons are at least 48px. */
(function (g) {
  'use strict';

  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function googleSvg() {
    return '<svg class="ll-g" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.4c-.3 1.4-1.1 2.6-2.4 3.4v2.8h3.9c2.3-2.1 3.6-5.2 3.6-8.3z"/><path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-2.8c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3c2 4 6.1 6.4 10.6 6.4z"/><path fill="#FBBC05" d="M5.4 14.6c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V7.2H1.4C.5 8.9 0 10.4 0 12.4c0 2 .5 3.5 1.4 5.2l4-3z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.1 15.2 0 12 0 7.5 0 3.4 2.4 1.4 6.4l4 3c.9-2.8 3.5-4.6 6.6-4.6z"/></svg>';
  }

  function gateHtml(opts) {
    opts = opts || {};
    var needEmail = !!opts.needEmail;
    return '<div class="ll-acc-inner">' +
      '<div class="ll-acc-mark" aria-hidden="true">🏋️</div>' +
      '<h2 id="ll-acc-title">' + (needEmail ? 'Finish signing in' : 'Save your place, optionally') + '</h2>' +
      '<p class="ll-acc-lead">' + (needEmail
        ? 'Enter the same email — we sent a sign-in link to it.'
        : 'Continue with Google is the quickest. Or try the app without an account. Workouts always stay on this phone.') + '</p>' +
      (needEmail ? '' : (
        '<button type="button" class="ll-acc-btn ll-acc-google" id="ll-btn-google">' + googleSvg() + '<span>Continue with Google</span></button>' +
        '<div class="ll-acc-or"><span>or email me a sign-in link</span></div>'
      )) +
      '<form id="ll-email-form" class="ll-acc-email" action="#">' +
        '<label class="hidden" for="ll-email">Email</label>' +
        '<input id="ll-email" type="email" inputmode="email" autocomplete="email" required placeholder="you@email.com" minlength="3">' +
        '<button type="submit" class="ll-acc-btn ll-acc-secondary" id="ll-btn-email">' + (needEmail ? 'Finish sign-in' : 'Send link') + '</button>' +
      '</form>' +
      (needEmail ? '' :
        '<button type="button" class="ll-acc-btn ll-acc-guest" id="ll-btn-guest">Try without an account</button>' +
        '<p class="ll-acc-note">You’ll show as Guest 1, Guest 2, and so on. You can sign in later and keep the same history.</p>') +
      '<p class="ll-acc-status" id="ll-acc-status" role="status"></p>' +
      '<p class="ll-acc-legal">By continuing, only your sign-in and how long you use the app are stored online. <a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a>.</p>' +
    '</div>';
  }

  function setStatus(msg, kind) {
    var s = el('ll-acc-status');
    if (!s) return;
    s.textContent = msg || '';
    s.dataset.kind = kind || '';
  }

  function busy(on) {
    ['ll-btn-google', 'll-btn-guest', 'll-btn-email'].forEach(function (id) {
      var b = el(id); if (b) b.disabled = !!on;
    });
  }

  async function handleGoogle() {
    busy(true); setStatus('Opening Google…');
    try {
      await g.LiftLogAuth.signInWithGoogle();
      closeGate('Signed in');
    } catch (e) {
      busy(false);
      if (e && e.code === 'auth/popup-closed-by-user') { setStatus(''); return; }
      setStatus(friendly(e), 'err');
    }
  }

  async function handleGuest() {
    busy(true); setStatus('Setting up a guest profile…');
    try {
      var snap = await g.LiftLogAuth.continueAsGuest();
      var name = snap.profile && snap.profile.displayName || 'Guest';
      closeGate('You’re in as ' + name);
    } catch (e) {
      busy(false);
      setStatus(friendly(e), 'err');
    }
  }

  async function handleEmail(ev) {
    if (ev) ev.preventDefault();
    var email = (el('ll-email') && el('ll-email').value || '').trim();
    busy(true);
    try {
      if (g.LiftLogAuth.hasEmailLink && g.LiftLogAuth.hasEmailLink(location.href)) {
        await g.LiftLogAuth.completeEmailLink(location.href, email);
        closeGate('Signed in');
        return;
      }
      await g.LiftLogAuth.sendEmailLink(email);
      setStatus('Check ' + email + ' for a sign-in link. You can close this and open the link on this phone.', 'ok');
      busy(false);
    } catch (e) {
      busy(false);
      if (e && e.message === 'need-email') { setStatus('Enter the email you used.', 'err'); return; }
      setStatus(friendly(e), 'err');
    }
  }

  function friendly(e) {
    var c = e && e.code, m = (e && e.message) || String(e || 'Something went wrong');
    if (c === 'auth/network-request-failed' || /timed out/i.test(m)) return 'You’re offline, or the network is slow. Try again in a moment.';
    if (c === 'auth/unauthorized-domain') return 'This site isn’t on the allowed list yet. Ady needs to add it in Firebase.';
    if (c === 'auth/operation-not-allowed') return 'That sign-in method isn’t turned on yet in Firebase.';
    if (c === 'auth/too-many-requests') return 'Too many tries. Wait a minute and try again.';
    if (c === 'auth/invalid-email') return 'That email doesn’t look right.';
    if (c === 'auth/quota-exceeded') return 'The free sign-in limit was reached today. Try again tomorrow.';
    if (m === 'need-email') return 'Enter the email you used.';
    return 'Couldn’t finish that. ' + m.replace(/^Firebase:\s*/i, '');
  }

  function closeGate(toastMsg) {
    g.LiftLogAuth.markAsked();
    var gate = el('account-gate');
    if (gate) { gate.classList.add('hidden'); gate.innerHTML = ''; }
    document.documentElement.classList.remove('ll-acc-open');
    if (toastMsg && g.LiftLogAuth && document.getElementById('toast') && typeof window !== 'undefined') {
      try {
        var t = document.getElementById('toast');
        /* Prefer the app toast if present — integration wires LiftLogSignIn.onDone */
      } catch (e) {}
    }
    if (typeof g.LiftLogSignIn._onDone === 'function') g.LiftLogSignIn._onDone(toastMsg);
    renderSettingsCard();
  }

  function openGate(opts) {
    var gate = el('account-gate');
    if (!gate) return;
    gate.innerHTML = gateHtml(opts);
    gate.classList.remove('hidden');
    document.documentElement.classList.add('ll-acc-open');
    var gbtn = el('ll-btn-google'); if (gbtn) gbtn.onclick = handleGoogle;
    var guest = el('ll-btn-guest'); if (guest) guest.onclick = handleGuest;
    var form = el('ll-email-form'); if (form) form.onsubmit = handleEmail;
    if (opts && opts.needEmail && el('ll-email')) el('ll-email').focus();
  }

  function shouldAsk(onboarded) {
    if (!g.LiftLogAuth || !g.LiftLogAuth.configured()) return false;
    if (g.LiftLogAuth.current().signedIn) return false;
    if (g.LiftLogAuth.hasEmailLink && g.LiftLogAuth.hasEmailLink(location.href)) return true;
    // Automated tests must not be blocked by the account gate (Playwright sets navigator.webdriver).
    // Set window.LIFTLOG_FORCE_AUTH_UI = true to exercise the gate in a test.
    if (typeof navigator !== 'undefined' && navigator.webdriver && !g.LIFTLOG_FORCE_AUTH_UI) return false;
    if (!onboarded) return false;
    if (g.LiftLogAuth.asked() && !g.LiftLogAuth.signedOutFlag()) return false;
    return true;
  }

  function maybeAsk(onboarded) {
    if (!shouldAsk(onboarded)) return false;
    var need = g.LiftLogAuth.hasEmailLink && g.LiftLogAuth.hasEmailLink(location.href) &&
      !((function () { try { return localStorage.getItem('liftlog.auth.email'); } catch (e) { return null; } })());
    openGate({ needEmail: !!need });
    return true;
  }

  function accountCardHtml(snap) {
    if (!snap || !snap.configured) {
      return '<div class="set-row col"><span>Account<small>Online accounts aren’t set up on this copy of the app yet.</small></span></div>';
    }
    if (!snap.signedIn) {
      return '<div class="set-row col"><span>Account<small>Sign in with Google, or keep using the app without an account.</small></span>' +
        '<div class="btn-pair ll-acc-set-btns">' +
        '<button type="button" class="pill-btn" id="ll-set-google">Continue with Google</button>' +
        '<button type="button" class="pill-btn" id="ll-set-guest">Try without an account</button>' +
        '</div>' +
        '<button type="button" class="pill-btn" id="ll-set-email-open">Email me a sign-in link</button>' +
        '</div>' +
        '<form id="ll-set-email-form" class="ll-set-email hidden">' +
        '<input id="ll-set-email" type="email" autocomplete="email" required placeholder="you@email.com">' +
        '<button type="submit" class="pill-btn">Send link</button></form>' +
        '<p class="ll-acc-status" id="ll-set-status" role="status"></p>' +
        '<div class="set-row"><span>Privacy policy</span><a class="pill-btn" href="privacy.html">Read</a></div>';
    }
    var p = snap.profile || {};
    var name = p.displayName || (p.kind === 'guest' ? 'Guest' : 'Signed in');
    var line = p.kind === 'guest'
      ? 'Using the app as ' + name + '. Sign in any time to attach this use to your name.'
      : (p.email ? esc(p.email) : 'Signed in') + (p.linkedFromGuest ? ' · was Guest ' + p.linkedFromGuest : '');
    return '<div class="set-row col"><span>Account<small>' + esc(line) + '</small></span>' +
      (p.photoURL ? '<img class="ll-acc-ava" alt="" src="' + esc(p.photoURL) + '">' : '') +
      '<b class="ll-acc-name">' + esc(name) + '</b></div>' +
      (p.kind === 'guest'
        ? '<div class="btn-pair ll-acc-set-btns"><button type="button" class="pill-btn" id="ll-set-google">Continue with Google</button>' +
          '<button type="button" class="pill-btn" id="ll-set-email-open">Use email instead</button></div>' +
          '<form id="ll-set-email-form" class="ll-set-email hidden"><input id="ll-set-email" type="email" autocomplete="email" required placeholder="you@email.com"><button type="submit" class="pill-btn">Send link</button></form>'
        : '<div class="set-row"><span>Sign out<small>Workouts stay on this phone. Usage tracking stops until you sign in again.</small></span>' +
          '<button type="button" class="pill-btn" id="ll-set-out">Sign out</button></div>') +
      '<p class="ll-acc-status" id="ll-set-status" role="status"></p>' +
      '<div class="set-row"><span>Privacy policy</span><a class="pill-btn" href="privacy.html">Read</a></div>';
  }

  function bindSettingsCard() {
    var gbtn = el('ll-set-google'); if (gbtn) gbtn.onclick = function () { handleSettingsAction('google'); };
    var guest = el('ll-set-guest'); if (guest) guest.onclick = function () { handleSettingsAction('guest'); };
    var out = el('ll-set-out'); if (out) out.onclick = function () { handleSettingsAction('out'); };
    var open = el('ll-set-email-open');
    if (open) open.onclick = function () {
      var f = el('ll-set-email-form'); if (f) f.classList.toggle('hidden');
      var i = el('ll-set-email'); if (i) i.focus();
    };
    var form = el('ll-set-email-form');
    if (form) form.onsubmit = async function (ev) {
      ev.preventDefault();
      var status = el('ll-set-status');
      try {
        await g.LiftLogAuth.sendEmailLink(el('ll-set-email').value);
        if (status) status.textContent = 'Check your email for a sign-in link.';
      } catch (e) { if (status) status.textContent = friendly(e); }
    };
  }

  async function handleSettingsAction(which) {
    var status = el('ll-set-status');
    try {
      if (which === 'google') await g.LiftLogAuth.signInWithGoogle();
      if (which === 'guest') await g.LiftLogAuth.continueAsGuest();
      if (which === 'out') await g.LiftLogAuth.signOut();
      renderSettingsCard();
    } catch (e) {
      if (status) status.textContent = friendly(e);
    }
  }

  function renderSettingsCard() {
    var host = el('account-card');
    if (!host) return;
    var snap = g.LiftLogAuth ? g.LiftLogAuth.current() : { configured: false, signedIn: false };
    host.innerHTML = accountCardHtml(snap);
    bindSettingsCard();
  }

  g.LiftLogSignIn = {
    openGate: openGate,
    closeGate: closeGate,
    maybeAsk: maybeAsk,
    shouldAsk: shouldAsk,
    renderSettingsCard: renderSettingsCard,
    onDone: function (fn) { g.LiftLogSignIn._onDone = fn; },
    _onDone: null,
    friendly: friendly
  };
})(window);
