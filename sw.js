const CACHE_NAME = 'fitset-v3.7'; // हर नई अपडेट पर यह नंबर बदल दें

self.addEventListener('install', (event) => {
  self.skipWaiting(); // नया वर्शन तुरंत एक्टिवेट करने के लिए
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name)) // पुराना कैश डिलीट करेगा
      );
    }).then(() => self.clients.claim()) // सभी खुले हुए टैब्स/ऐप पर कंट्रोल ले लेगा
  );
});

// हमेशा पहले नेटवर्क से ताज़ा फ़ाइल ले, ऑफलाइन होने पर ही कैश यूज़ करे
self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
