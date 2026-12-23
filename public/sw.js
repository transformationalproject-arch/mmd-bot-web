// Always load the latest version, and use the saved copy only when offline.
const CACHE_NAME = 'mmd-bot-v2';

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(['/client', '/manifest.json']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names.filter(n => n !== CACHE_NAME).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { pathname } = new URL(event.request.url);
  if (event.request.method !== 'GET' || !['/client', '/manifest.json'].includes(pathname)) return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
