/* v3.7.1: restored the offline-capable service worker (precache of the app shell + thumbnails, network-first code,
   offline fallback from cache). Same-origin GET only, so Firebase AI, Auth and reCAPTCHA are never intercepted. */
/* FitSet service worker: offline app shell + best-effort nudge via Periodic Background Sync.
   Update-safe: code (HTML/JS/CSS) is network-first and always revalidated, so a new release can never run against old cached code.
   Only images are cache-first.
   PILLAR 5 (v1.0.0): the whole app shell is precached (page, styles, all scripts incl. store.js, exercise data in plan.js,
   manifest, every icon incl. shortcut icons; system fonts only, nothing external) plus all exercise thumbnails (~2 MB).
   Big viewer pictures go in a cache-first runtime cache the first time you open them (6 MB total, so not precached).
   Code stays network-first so self-repair still works, but with a 4 s cap: on a dead or very slow connection the
   cached copy answers instead of a long white screen, and offline boot is instant. */
const CACHE_NAME = 'fitset-v3.8.3'; // v3.8.1: bump on every release
const VERSION = CACHE_NAME;
const IMG_CACHE = 'liftlog-img-v1'; // runtime cache for big viewer pictures (survives releases; names never change)
const NET_TIMEOUT = 4000;
const SHELL = ['./', 'index.html', 'styles.css', 'exlib.js', 'posture.js', 'plan.js', 'core.js', 'store.js', 'app.js', 'guides.js', 'signin.css', 'auth-core.js', 'firebase-loader.js', 'auth.js', 'usage.js', 'signin-ui.js', 'firebase-config.js', 'ai.js', 'privacy.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/icon-maskable-192.png', 'icons/apple-touch-icon.png',
  'icons/apple-touch-icon-167.png', 'icons/apple-touch-icon-152.png', 'icons/apple-touch-icon-120.png', 'icons/favicon.ico',
  'icons/icon-16.png', 'icons/icon-32.png', 'icons/icon-96.png',
  'icons/shortcut-start.png', 'icons/shortcut-plan.png', 'icons/shortcut-backup.png'];
const IMAGES = [ // thumbnails: precached at install (~3.6 MB, 98 exercises)
  'images/exercises/Ab_Roller/0.jpg',
  'images/exercises/Ab_Roller/1.jpg',
  'images/exercises/Alternate_Incline_Dumbbell_Curl/0.jpg',
  'images/exercises/Alternate_Incline_Dumbbell_Curl/1.jpg',
  'images/exercises/Arm_Circles/0.jpg',
  'images/exercises/Arm_Circles/1.jpg',
  'images/exercises/Arnold_Dumbbell_Press/0.jpg',
  'images/exercises/Arnold_Dumbbell_Press/1.jpg',
  'images/exercises/Band_Pull_Apart/0.jpg',
  'images/exercises/Band_Pull_Apart/1.jpg',
  'images/exercises/Barbell_Bench_Press_-_Medium_Grip/0.jpg',
  'images/exercises/Barbell_Bench_Press_-_Medium_Grip/1.jpg',
  'images/exercises/Barbell_Curl/0.jpg',
  'images/exercises/Barbell_Curl/1.jpg',
  'images/exercises/Barbell_Deadlift/0.jpg',
  'images/exercises/Barbell_Deadlift/1.jpg',
  'images/exercises/Barbell_Glute_Bridge/0.jpg',
  'images/exercises/Barbell_Glute_Bridge/1.jpg',
  'images/exercises/Barbell_Hip_Thrust/0.jpg',
  'images/exercises/Barbell_Hip_Thrust/1.jpg',
  'images/exercises/Barbell_Incline_Bench_Press_-_Medium_Grip/0.jpg',
  'images/exercises/Barbell_Incline_Bench_Press_-_Medium_Grip/1.jpg',
  'images/exercises/Barbell_Shrug/0.jpg',
  'images/exercises/Barbell_Shrug/1.jpg',
  'images/exercises/Barbell_Squat/0.jpg',
  'images/exercises/Barbell_Squat/1.jpg',
  'images/exercises/Bent_Over_Barbell_Row/0.jpg',
  'images/exercises/Bent_Over_Barbell_Row/1.jpg',
  'images/exercises/Bent_Over_Two-Dumbbell_Row/0.jpg',
  'images/exercises/Bent_Over_Two-Dumbbell_Row/1.jpg',
  'images/exercises/Bodyweight_Squat/0.jpg',
  'images/exercises/Bodyweight_Squat/1.jpg',
  'images/exercises/Bodyweight_Walking_Lunge/0.jpg',
  'images/exercises/Bodyweight_Walking_Lunge/1.jpg',
  'images/exercises/Butterfly/0.jpg',
  'images/exercises/Butterfly/1.jpg',
  'images/exercises/Cable_Crossover/0.jpg',
  'images/exercises/Cable_Crossover/1.jpg',
  'images/exercises/Cable_Crunch/0.jpg',
  'images/exercises/Cable_Crunch/1.jpg',
  'images/exercises/Cable_Hammer_Curls_-_Rope_Attachment/0.jpg',
  'images/exercises/Cable_Hammer_Curls_-_Rope_Attachment/1.jpg',
  'images/exercises/Cable_Rope_Overhead_Triceps_Extension/0.jpg',
  'images/exercises/Cable_Rope_Overhead_Triceps_Extension/1.jpg',
  'images/exercises/Cable_Seated_Lateral_Raise/0.jpg',
  'images/exercises/Cable_Seated_Lateral_Raise/1.jpg',
  'images/exercises/Cat_Stretch/0.jpg',
  'images/exercises/Cat_Stretch/1.jpg',
  'images/exercises/Childs_Pose/0.jpg',
  'images/exercises/Childs_Pose/1.jpg',
  'images/exercises/Chin-Up/0.jpg',
  'images/exercises/Chin-Up/1.jpg',
  'images/exercises/Close-Grip_Barbell_Bench_Press/0.jpg',
  'images/exercises/Close-Grip_Barbell_Bench_Press/1.jpg',
  'images/exercises/Concentration_Curls/0.jpg',
  'images/exercises/Concentration_Curls/1.jpg',
  'images/exercises/Crunches/0.jpg',
  'images/exercises/Crunches/1.jpg',
  'images/exercises/Decline_Barbell_Bench_Press/0.jpg',
  'images/exercises/Decline_Barbell_Bench_Press/1.jpg',
  'images/exercises/Dips_-_Chest_Version/0.jpg',
  'images/exercises/Dips_-_Chest_Version/1.jpg',
  'images/exercises/Dips_-_Triceps_Version/0.jpg',
  'images/exercises/Dips_-_Triceps_Version/1.jpg',
  'images/exercises/Dumbbell_Bench_Press/0.jpg',
  'images/exercises/Dumbbell_Bench_Press/1.jpg',
  'images/exercises/Dumbbell_Bicep_Curl/0.jpg',
  'images/exercises/Dumbbell_Bicep_Curl/1.jpg',
  'images/exercises/Dumbbell_Floor_Press/0.jpg',
  'images/exercises/Dumbbell_Floor_Press/1.jpg',
  'images/exercises/Dumbbell_Flyes/0.jpg',
  'images/exercises/Dumbbell_Flyes/1.jpg',
  'images/exercises/Dumbbell_Lunges/0.jpg',
  'images/exercises/Dumbbell_Lunges/1.jpg',
  'images/exercises/Dumbbell_Shoulder_Press/0.jpg',
  'images/exercises/Dumbbell_Shoulder_Press/1.jpg',
  'images/exercises/Dumbbell_Shrug/0.jpg',
  'images/exercises/Dumbbell_Shrug/1.jpg',
  'images/exercises/Dumbbell_Step_Ups/0.jpg',
  'images/exercises/Dumbbell_Step_Ups/1.jpg',
  'images/exercises/EZ-Bar_Curl/0.jpg',
  'images/exercises/EZ-Bar_Curl/1.jpg',
  'images/exercises/EZ-Bar_Skullcrusher/0.jpg',
  'images/exercises/EZ-Bar_Skullcrusher/1.jpg',
  'images/exercises/Face_Pull/0.jpg',
  'images/exercises/Face_Pull/1.jpg',
  'images/exercises/Farmers_Walk/0.jpg',
  'images/exercises/Farmers_Walk/1.jpg',
  'images/exercises/Flat_Bench_Lying_Leg_Raise/0.jpg',
  'images/exercises/Flat_Bench_Lying_Leg_Raise/1.jpg',
  'images/exercises/Front_Barbell_Squat/0.jpg',
  'images/exercises/Front_Barbell_Squat/1.jpg',
  'images/exercises/Goblet_Squat/0.jpg',
  'images/exercises/Goblet_Squat/1.jpg',
  'images/exercises/Hack_Squat/0.jpg',
  'images/exercises/Hack_Squat/1.jpg',
  'images/exercises/Hammer_Curls/0.jpg',
  'images/exercises/Hammer_Curls/1.jpg',
  'images/exercises/Hanging_Leg_Raise/0.jpg',
  'images/exercises/Hanging_Leg_Raise/1.jpg',
  'images/exercises/Hyperextensions_Back_Extensions/0.jpg',
  'images/exercises/Hyperextensions_Back_Extensions/1.jpg',
  'images/exercises/Incline_Dumbbell_Press/0.jpg',
  'images/exercises/Incline_Dumbbell_Press/1.jpg',
  'images/exercises/Incline_Push-Up/0.jpg',
  'images/exercises/Incline_Push-Up/1.jpg',
  'images/exercises/Inverted_Row/0.jpg',
  'images/exercises/Inverted_Row/1.jpg',
  'images/exercises/Kneeling_Hip_Flexor/0.jpg',
  'images/exercises/Kneeling_Hip_Flexor/1.jpg',
  'images/exercises/Leg_Extensions/0.jpg',
  'images/exercises/Leg_Extensions/1.jpg',
  'images/exercises/Leg_Press/0.jpg',
  'images/exercises/Leg_Press/1.jpg',
  'images/exercises/Leverage_Chest_Press/0.jpg',
  'images/exercises/Leverage_Chest_Press/1.jpg',
  'images/exercises/Leverage_Iso_Row/0.jpg',
  'images/exercises/Leverage_Iso_Row/1.jpg',
  'images/exercises/Lying_Leg_Curls/0.jpg',
  'images/exercises/Lying_Leg_Curls/1.jpg',
  'images/exercises/Machine_Shoulder_Military_Press/0.jpg',
  'images/exercises/Machine_Shoulder_Military_Press/1.jpg',
  'images/exercises/Machine_Triceps_Extension/0.jpg',
  'images/exercises/Machine_Triceps_Extension/1.jpg',
  'images/exercises/Mountain_Climbers/0.jpg',
  'images/exercises/Mountain_Climbers/1.jpg',
  'images/exercises/One-Arm_Dumbbell_Row/0.jpg',
  'images/exercises/One-Arm_Dumbbell_Row/1.jpg',
  'images/exercises/One-Arm_Kettlebell_Swings/0.jpg',
  'images/exercises/One-Arm_Kettlebell_Swings/1.jpg',
  'images/exercises/Palms-Down_Wrist_Curl_Over_A_Bench/0.jpg',
  'images/exercises/Palms-Down_Wrist_Curl_Over_A_Bench/1.jpg',
  'images/exercises/Palms-Up_Barbell_Wrist_Curl_Over_A_Bench/0.jpg',
  'images/exercises/Palms-Up_Barbell_Wrist_Curl_Over_A_Bench/1.jpg',
  'images/exercises/Plank/0.jpg',
  'images/exercises/Plank/1.jpg',
  'images/exercises/Preacher_Curl/0.jpg',
  'images/exercises/Preacher_Curl/1.jpg',
  'images/exercises/Pullups/0.jpg',
  'images/exercises/Pullups/1.jpg',
  'images/exercises/Pushups/0.jpg',
  'images/exercises/Pushups/1.jpg',
  'images/exercises/Romanian_Deadlift/0.jpg',
  'images/exercises/Romanian_Deadlift/1.jpg',
  'images/exercises/Russian_Twist/0.jpg',
  'images/exercises/Russian_Twist/1.jpg',
  'images/exercises/Scapular_Pull-Up/0.jpg',
  'images/exercises/Scapular_Pull-Up/1.jpg',
  'images/exercises/Seated_Bent-Over_Rear_Delt_Raise/0.jpg',
  'images/exercises/Seated_Bent-Over_Rear_Delt_Raise/1.jpg',
  'images/exercises/Seated_Cable_Rows/0.jpg',
  'images/exercises/Seated_Cable_Rows/1.jpg',
  'images/exercises/Seated_Calf_Raise/0.jpg',
  'images/exercises/Seated_Calf_Raise/1.jpg',
  'images/exercises/Seated_Leg_Curl/0.jpg',
  'images/exercises/Seated_Leg_Curl/1.jpg',
  'images/exercises/Side_Bridge/0.jpg',
  'images/exercises/Side_Bridge/1.jpg',
  'images/exercises/Side_Lateral_Raise/0.jpg',
  'images/exercises/Side_Lateral_Raise/1.jpg',
  'images/exercises/Single_Leg_Glute_Bridge/0.jpg',
  'images/exercises/Single_Leg_Glute_Bridge/1.jpg',
  'images/exercises/Smith_Machine_Squat/0.jpg',
  'images/exercises/Smith_Machine_Squat/1.jpg',
  'images/exercises/Split_Squat_with_Dumbbells/0.jpg',
  'images/exercises/Split_Squat_with_Dumbbells/1.jpg',
  'images/exercises/Standing_Calf_Raises/0.jpg',
  'images/exercises/Standing_Calf_Raises/1.jpg',
  'images/exercises/Standing_Dumbbell_Triceps_Extension/0.jpg',
  'images/exercises/Standing_Dumbbell_Triceps_Extension/1.jpg',
  'images/exercises/Standing_Hip_Circles/0.jpg',
  'images/exercises/Standing_Hip_Circles/1.jpg',
  'images/exercises/Standing_Military_Press/0.jpg',
  'images/exercises/Standing_Military_Press/1.jpg',
  'images/exercises/Stiff-Legged_Dumbbell_Deadlift/0.jpg',
  'images/exercises/Stiff-Legged_Dumbbell_Deadlift/1.jpg',
  'images/exercises/Straight-Arm_Pulldown/0.jpg',
  'images/exercises/Straight-Arm_Pulldown/1.jpg',
  'images/exercises/Sumo_Deadlift/0.jpg',
  'images/exercises/Sumo_Deadlift/1.jpg',
  'images/exercises/T-Bar_Row_with_Handle/0.jpg',
  'images/exercises/T-Bar_Row_with_Handle/1.jpg',
  'images/exercises/Thigh_Abductor/0.jpg',
  'images/exercises/Thigh_Abductor/1.jpg',
  'images/exercises/Thigh_Adductor/0.jpg',
  'images/exercises/Thigh_Adductor/1.jpg',
  'images/exercises/Tricep_Dumbbell_Kickback/0.jpg',
  'images/exercises/Tricep_Dumbbell_Kickback/1.jpg',
  'images/exercises/Triceps_Pushdown_-_Rope_Attachment/0.jpg',
  'images/exercises/Triceps_Pushdown_-_Rope_Attachment/1.jpg',
  'images/exercises/Walking_Treadmill/0.jpg',
  'images/exercises/Walking_Treadmill/1.jpg',
  'images/exercises/Wide-Grip_Lat_Pulldown/0.jpg',
  'images/exercises/Wide-Grip_Lat_Pulldown/1.jpg',
  'images/exercises/Worlds_Greatest_Stretch/0.jpg',
  'images/exercises/Worlds_Greatest_Stretch/1.jpg',
];

// cache: 'reload' skips the browser HTTP cache (deed.page sends stale-while-revalidate, which can hand back the OLD file)
const fresh = u => fetch(new Request(u, { cache: 'reload' }));
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await Promise.all(SHELL.map(async u => { const r = await fresh(u); if (!r.ok) throw new Error('install ' + u + ' ' + r.status); await c.put(u, r); }));
    await Promise.all(IMAGES.map(u => c.match(u).then(hit => hit || fetch(u).then(r => r.ok && c.put(u, r))).catch(() => {})));
    // v3.3.5: no automatic skipWaiting. A new version installs quietly and takes over on the next open (or when the
    // user taps Check for updates). Taking over mid-session fired controllerchange -> page reload -> a dark blink.
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const cur = await caches.open(VERSION);
    // carry over images (and big viewer images) from old caches so nothing is re-downloaded, then drop every old cache
    for (const k of keys.filter(k => (k.startsWith('liftlog-v') || k.startsWith('fitset-v')) && k !== VERSION)) { // (liftlog-img-* and liftlog-state are kept)
      const old = await caches.open(k);
      for (const req of await old.keys()) {
        if (/\/images\//.test(new URL(req.url).pathname) && !(await cur.match(req))) { const r = await old.match(req); if (r) await cur.put(req, r); }
      }
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

const isImage = p => /\/images\/|\/icons\/|\.(png|jpe?g|gif|webp|svg)$/i.test(p);
const shellFile = url => (url.pathname.split('/').filter(Boolean).pop() || 'index.html');
const keyFor = (req, url) => {
  if (req.mode === 'navigate') {
    const file = shellFile(url);
    if (/\.html$/.test(file) && file !== 'index.html') return file;
    return 'index.html';
  }
  return url.pathname.replace(/^.*\//, '') || 'index.html';
};
self.addEventListener('fetch', e => {
  const req = e.request;
  // v3.7.1: only same-origin GET requests are handled; cross-origin (Firebase, Google APIs, reCAPTCHA, Auth) and POST/PUT never go through the service worker
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const url = new URL(req.url);
  const host = url.hostname;
  // Never intercept Firebase / Google identity — auth and Firestore must always hit the network.
  if (/gstatic\.com$/.test(host) || /googleapis\.com$/.test(host) || /firebaseapp\.com$/.test(host) || /firebaseio\.com$/.test(host) || /firebasestorage\.app$/.test(host) || host === 'identitytoolkit.googleapis.com' || /securetoken\.googleapis\.com$/.test(host)) {
    return;
  }
  if (url.origin !== location.origin) return;
  // Admin dashboard is online-only and must stay fresh (never cache, never remap to the app shell).
  if (/^admin\.(html|js|css)$/.test(shellFile(url))) return;
  if (isImage(url.pathname)) {
    // images: cache-first (they never change for a given name), fill the runtime cache on first view
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(/\/exercises-(lg|x|m|f)\//.test(url.pathname) ? IMG_CACHE : VERSION).then(c => c.put(req, copy)); }
      return r;
    })));
    return;
  }
  // page, JS, CSS, manifest: network-first, revalidated (no-cache), so code always matches; cache is the offline fallback.
  // If the network hasn't answered in NET_TIMEOUT ms (lie-fi), answer from cache; the network copy still refreshes the cache.
  e.respondWith((async () => {
    const key = keyFor(req, url);
    const cached = () => caches.match(key, { ignoreSearch: true }).then(r => r || caches.match(req, { ignoreSearch: true }));
    const net = fetch(req.mode === 'navigate' ? new Request(url.href, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' }))
      .then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(key, copy)); } return r; });
    e.waitUntil(net.then(() => {}, () => {}));
    let timer;
    const slow = new Promise(res => { timer = setTimeout(() => res('slow'), NET_TIMEOUT); });
    try {
      const r = await Promise.race([net, slow]);
      if (r !== 'slow') { clearTimeout(timer); return r; }
      const c = await cached();
      return c || await net;
    } catch (err) {
      clearTimeout(timer);
      return (await cached()) || Response.error();
    }
  })());
});

async function checkNudge() {
  const cache = await caches.open('liftlog-state');
  const res = await cache.match('nudge.json');
  if (!res) return;
  const s = await res.json();
  if (!s.enabled || !s.lastSessionAt || s.hasToday && new Date(s.lastSessionAt).toDateString() === new Date().toDateString()) return;
  const a = new Date(s.lastSessionAt); a.setHours(0, 0, 0, 0);
  const b = new Date(); b.setHours(0, 0, 0, 0);
  const gap = Math.round((b - a) / 86400000);
  if (gap < s.nudgeDays || s.nudgedFor === s.lastSessionId) return; // only one per gap
  await self.registration.showNotification('FitSet', {
    body: `It's been ${gap} days.${s.summary ? ` Last time: ${s.summary}.` : ''}`,
    icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'liftlog-nudge',
  });
  s.nudgedFor = s.lastSessionId;
  await cache.put('nudge.json', new Response(JSON.stringify(s), { headers: { 'content-type': 'application/json' } }));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'liftlog-nudge') e.waitUntil(checkNudge()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => (cs[0] ? cs[0].focus() : self.clients.openWindow('./'))));
});
