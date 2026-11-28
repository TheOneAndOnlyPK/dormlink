/* ============================================================================
   DormLink — service worker
   ----------------------------------------------------------------------------
   Caches the app shell so the exit routes, the floor plan and the duty phone
   number still open in a stairwell with no signal. Live things (noise reports,
   an active alert) are whatever was last stored in that browser.

   Deliberately NETWORK-FIRST, not cache-first. This app carries safety
   information, so a phone with a signal should always get the current file and
   never a copy from last week. The cache is the offline fallback only.
   ============================================================================ */

var CACHE = 'dormlink-v3';

var SHELL = [
  './',
  './index.html',
  './app.css',
  './data.js',
  './store.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;

  // Leave anything that is not a plain same-origin read alone — including the
  // Google Fonts request, which falls back to the stack declared in the CSS.
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(req).then(function (res) {
      // Refresh the offline copy whenever the network answers.
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        // Offline and uncached: hand navigations the shell so the app still opens.
        if (req.mode === 'navigate') return caches.match('./index.html');
        return new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});
