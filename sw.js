/*
  Service Worker: legt alle Dateien in den Cache, damit die App offline läuft.
  Nach jeder Änderung an einer Datei VERSION erhöhen (z. B. training-v2),
  sonst bekommt das iPhone die neue Fassung nicht.
*/
var VERSION = 'training-v25';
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
    caches.open(VERSION).then(function (c) { return c.addAll(DATEIEN); })
      .then(function () { return self.skipWaiting(); })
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

  ev.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (treffer) {
      if (treffer) return treffer;
      return fetch(req).then(function (antwort) {
        if (antwort && antwort.ok && antwort.type === 'basic') {
          var kopie = antwort.clone();
          caches.open(VERSION).then(function (c) { c.put(req, kopie); });
        }
        return antwort;
      }).catch(function () {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
