/* Real Firebase web config for FitSet (project lift-log-891cf).
   These values are public by design — they only work on authorized domains
   (fitset.deed.page and localhost) and are locked down by Firestore rules. */
window.LIFTLOG_FIREBASE = {
  apiKey: "AIzaSyC1Q5bhDTGUrwKl_pHMoK41Vpf7_jh0K7w",
  authDomain: "lift-log-891cf.firebaseapp.com",
  projectId: "lift-log-891cf",
  storageBucket: "lift-log-891cf.firebasestorage.app",
  messagingSenderId: "400793290564",
  appId: "1:400793290564:web:1c9987d37d54c5a8643911"
};
window.LIFTLOG_ADMIN_EMAIL = "akatyal0207@gmail.com";
window.LIFTLOG_FIREBASE_SDK = "11.10.0";
/* v3.5.1 FitSet AI (Firebase AI Logic → Gemini Developer API, App Check reCAPTCHA Enterprise).
   The site key is public by design. appCheckDebug: true only for local testing on localhost. */
window.LIFTLOG_AI = {
  model: "gemini-3.5-flash-lite",
  sdk: "13.4.0",
  appCheckProvider: "recaptcha-enterprise", // or "recaptcha-v3"
  appCheckSiteKey: "6Ld7ikEuAAAAANmOtfF9PwqMfkiyiU3Q6KiBZJxA",
  appCheckDebug: false,
  dailyLimit: 10
};
