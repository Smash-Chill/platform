// Service worker (P4.8).
//
// The one thing this must deliver: a referee opening the app with no signal, after
// having used it once, gets the screen rather than a browser error (D-04).
//
// It caches at runtime rather than precaching a build manifest. Vite's asset names are
// hashed, so a precache list would have to be generated at build time, which means a
// plugin and a dependency; runtime caching needs neither and gives the same result from
// the second visit onward. If precaching ever matters, vite-plugin-pwa is the upgrade.
//
// Navigation is network-first so a referee always gets the current app when online, and
// falls back to the cached shell when not. Assets are cache-first because they are
// content-hashed: a changed file has a changed name.

const CACHE = 'snc-v1';
const SHELL = '/index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([SHELL, '/', '/manifest.webmanifest', '/icon.svg']))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never cache Firebase traffic: scores and claims must always go to the server, and a
  // cached reply would be worse than an error.
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put(SHELL, copy));
          return response;
        })
        .catch(() => caches.match(SHELL).then((cached) => cached ?? Response.error())),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached !== undefined) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
