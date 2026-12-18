/* Copy this file to firebase-config.js (in this folder, and later into app/)
   and paste the values from Firebase → Project settings → Your apps → SDK setup.
   These values are public by design (they only work on authorized domains).
   Nothing is created in Firebase until Ady signs in and finishes SETUP.md. */
window.LIFTLOG_FIREBASE = {
  apiKey: "PASTE_HERE",
  authDomain: "PASTE_HERE.firebaseapp.com",
  projectId: "PASTE_HERE",
  storageBucket: "PASTE_HERE.appspot.com",
  messagingSenderId: "PASTE_HERE",
  appId: "PASTE_HERE"
};

/* The Google account that can open the private dashboard (Ady's Gmail). */
window.LIFTLOG_ADMIN_EMAIL = "PASTE_HERE@gmail.com";

/* Optional: official SDK version loaded from https://www.gstatic.com/firebasejs/ */
window.LIFTLOG_FIREBASE_SDK = "11.10.0";
/* Optional (v3.5.1): FitSet AI. Leave appCheckSiteKey empty to keep AI off. */
window.LIFTLOG_AI = { model: "gemini-3.5-flash-lite", sdk: "13.4.0", appCheckProvider: "recaptcha-enterprise", appCheckSiteKey: "", appCheckDebug: false, dailyLimit: 10 };
