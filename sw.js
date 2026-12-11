// Offline copy. Network first, so a new version shows as soon as there is a connection; the cache answers without one.
var CACHE = 'outofthered-1';
var FILES = ['./', 'index.html', 'style.css', 'game.js', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png',
  'fonts/zilla-slab-500-latin.woff2', 'fonts/zilla-slab-700-latin.woff2', 'fonts/public-sans-latin.woff2'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
});
