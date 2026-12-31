// Service worker de la page de veille : réseau d'abord, cache de repli.
// Objectif : que la page du matin s'affiche même sans réseau (données de la veille en cache).
var CACHE = 'veille-actualite-v1';
self.addEventListener('install', function(e) {
  e.waitUntil(caches.open(CACHE).then(function(c) { return c.addAll(['./', 'index.html', 'robots.txt']); }).then(function() { return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e) {
  e.waitUntil(caches.keys().then(function(ks) {
    return Promise.all(ks.filter(function(k) { return k !== CACHE; }).map(function(k) { return caches.delete(k); }));
  }).then(function() { return self.clients.claim(); }));
});
self.addEventListener('fetch', function(e) {
  if (e.request.method !== 'GET') { return; }
  e.respondWith(
    fetch(e.request).then(function(r) {
      var copie = r.clone();
      caches.open(CACHE).then(function(c) { c.put(e.request, copie); });
      return r;
    }).catch(function() {
      return caches.match(e.request, { ignoreSearch: true }).then(function(m) { return m || caches.match('index.html'); });
    })
  );
});
