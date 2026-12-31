// Owner app offline shell. Cache first for the app files; cloud calls (other origins) are never cached.
var VERSION = 'kai-owner-v5-1';
var FILES = ['./', './index.html', './logic.js', './kai-cloud.js', './qrcode.js', './firebase-config.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './dosa.svg', './tokens.css', './kai-ui.css', './kai-ui.js', './fonts/GoogleSansFlex-var.ttf', './fonts/NotoSansDevanagari-500.ttf', './fonts/NotoSansDevanagari-700.ttf'];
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
      var net = fetch(req).then(function (res) { if (res && res.ok) cache.put(req, res.clone()); return res; })
        .catch(function () { return hit || (req.mode === 'navigate' ? cache.match('./index.html') : undefined); });
      return hit || net;
    });
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (cs) { return cs.length ? cs[0].focus() : self.clients.openWindow('./index.html'); }));
});
