// Network first, cache as fallback, so new releases show up immediately.
var CACHE = 'oct-festival-v1.14.3';
var SHELL = ['./', 'index.html', 'css/fonts.css?v=1.14.3', 'css/app.css?v=1.14.3', 'js/config.js?v=1.14.3', 'js/agenda.js?v=1.14.3', 'js/huw-rules.js?v=1.14.3', 'js/station-criteria.js?v=1.14.3', 'js/station-rules.js?v=1.14.3', 'js/station-forms.js?v=1.14.3', 'js/api.js?v=1.14.3', 'js/huw.js?v=1.14.3', 'js/zb-rules.js?v=1.14.3', 'js/zb.js?v=1.14.3', 'js/app.js?v=1.14.3',
  'kenz/', 'tank/', 'assets/lockup-horizontal.png', 'assets/huw-river.jpg', 'assets/huw-bank-left.jpg', 'assets/huw-bank-right.jpg', 'assets/mars-evexia.png', 'assets/icon-192.png', 'assets/huw-icon.jpg', 'assets/agenda/tile.jpg', 'assets/agenda/kenz.jpg', 'assets/agenda/tank.jpg', 'assets/agenda/hadsa.jpg', 'assets/agenda/lemby.jpg', 'assets/agenda/nazer.jpg', 'assets/agenda/haram.jpg', 'assets/agenda/gt.jpg', 'assets/lockup-primary.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, cp); }); return r; })
    .catch(function () { return caches.match(e.request).then(function (m) { return m || caches.match('index.html'); }); }));
});
