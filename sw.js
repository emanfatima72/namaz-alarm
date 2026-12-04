/* sw.js — Offline cache for Namaz Alarm.
 * Cache-first: after the first load, the whole app works with no internet.
 */
var CACHE_NAME = 'namaz-alarm-v5';
var ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './compare.js',
  './logic.js',
  './manifest.json',
  './audio/islamic_alarm.mp3',
  './audio/kafir_kafir.mp3',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE_NAME ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (cached) {
      return cached || fetch(event.request);
    })
  );
});
