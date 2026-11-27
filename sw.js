/*
  Service Worker: hält alle Dateien bereit, damit die App offline läuft.
  Online wird immer zuerst die neueste Fassung geladen (Netz zuerst),
  offline kommt sie aus dem Cache. Nach jeder Änderung VERSION erhöhen.
*/
var VERSION = 'training-v26';
var DATEIEN = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(
    caches.open(VERSION).then(function (c) {
      return c.addAll(DATEIEN.map(function (d) { return new Request(d, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(
    caches.keys().then(function (namen) {
      return Promise.all(namen.filter(function (n) { return n !== VERSION; })
        .map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  var url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') >= 0) return; // Daten nie aus dem Cache

  // Netz zuerst (ohne Browser-Cache), damit Updates sofort ankommen
  ev.respondWith(
    fetch(req, { cache: 'no-store' }).then(function (antwort) {
      if (antwort && antwort.ok && antwort.type === 'basic') {
        var kopie = antwort.clone();
        caches.open(VERSION).then(function (c) { c.put(req, kopie); });
      }
      return antwort;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (treffer) {
        if (treffer) return treffer;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
