// Offline cache. Serves from cache first, then refreshes the cache from the network in the
// background, so a new version shows up on the next open. Bump VERSION to drop old caches.
var VERSION = 'kai-v6-1';
var FILES = ['./', './index.html', './app.js', './app.css', './i18n.js', './logic.js', './kai-cloud.js', './qrcode.js', './firebase-config.js', './dosa.svg', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './tokens.css', './kai-ui.css', './kai-ui.js', './fonts/GoogleSansFlex-var.ttf', './fonts/NotoSansDevanagari-500.ttf', './fonts/NotoSansDevanagari-700.ttf'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(function (cache) {
    return cache.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(function () {
        return hit || (req.mode === 'navigate' ? cache.match('./index.html') : undefined);
      });
      return hit || net;
    });
  }));
});
