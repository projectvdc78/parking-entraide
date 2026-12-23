// Service worker : l'application s'ouvre même sans réseau (le mode en ligne a besoin du réseau).
// Stratégie « réseau d'abord » pour toujours servir la dernière version publiée.
const CACHE = 'pe-v20';
const SHELL = [
  './',
  'index.html',
  'config.js',
  'css/app.css',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'vendor/leaflet/leaflet.css',
  'vendor/leaflet/leaflet-src.esm.js',
  'vendor/htm-preact.js',
  'js/main.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))),
  );
});

// Notification push envoyée par le serveur (appli fermée ou en arrière-plan)
self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : '' };
  }
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // l'appli ouverte s'actualise tout de suite
      for (const c of wins) c.postMessage({ type: 'pe-push', kind: d.kind || null });
      // Appli à l'écran : elle affiche déjà le message. Safari (iPhone) exige quand même
      // une notification à chaque envoi, sinon il coupe l'abonnement.
      const ua = self.navigator.userAgent || '';
      const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|Firefox|Android/.test(ua);
      if (!safari && wins.some((c) => c.visibilityState === 'visible' && c.focused)) return;
      await self.registration.showNotification(d.title || 'Parkavoo', {
        body: d.body || '',
        tag: d.tag || 'pe',
        renotify: true,
        requireInteraction: !!d.urgent,
        icon: 'icons/icon-192.png',
        badge: 'icons/icon-192.png',
        vibrate: d.urgent ? [200, 100, 200, 100, 200] : [100],
        data: { url: './' },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      if (list[0]) return list[0].focus();
      return self.clients.openWindow('./');
    }),
  );
});
