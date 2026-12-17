/* Bewaart alleen de app zelf (geen roostergegevens) zodat hij snel opent. */
const VERSIE = 'vk-rooster-v15';
const BESTANDEN = ['./', 'index.html', 'style.css', 'app.js', 'extra.js', 'redding.js', 'config.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/badge-96.png', 'icons/vink.svg', 'fonts/RadioCanada.woff2', 'fonts/Sansita-800.woff2', 'fonts/Sansita-700.woff2', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSIE).then((c) => c.addAll(BESTANDEN)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSIE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Eerst online (nieuwste versie), anders uit de cache.
  e.respondWith(
    fetch(e.request).then((r) => {
      const kopie = r.clone();
      caches.open(VERSIE).then((c) => c.put(e.request, kopie));
      return r;
    }).catch(() => caches.match(e.request).then((m) => m || caches.match('index.html')))
  );
});

/* ---------- pushmeldingen ---------- */
self.window = self;
try { importScripts('config.js'); } catch (e) { /* geen config */ }

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let b = null;
    try {
      const sub = await self.registration.pushManager.getSubscription();
      const ep = self.ROOSTER_CONFIG && self.ROOSTER_CONFIG.endpoint;
      if (sub && ep) {
        const r = await fetch(ep, { method: 'POST', body: JSON.stringify({ actie: 'f2_push_bericht', endpoint: sub.endpoint }), redirect: 'follow', credentials: 'omit' });
        const j = await r.json();
        b = j && j.bericht;
      }
    } catch (err) { /* dan de standaardtekst */ }
    b = b || { titel: 'Vinkenkamp', tekst: 'Er is nieuws in je rooster-app.', scherm: 'verzoeken' };
    await self.registration.showNotification(b.titel, {
      body: b.tekst,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      tag: 'vk-' + (b.scherm || 'nieuws'),
      renotify: true,
      vibrate: [80, 40, 80],
      data: { scherm: b.scherm || 'verzoeken' }
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const scherm = (e.notification.data && e.notification.data.scherm) || 'verzoeken';
  e.waitUntil((async () => {
    const vensters = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const v of vensters) {
      if ('focus' in v) { v.postMessage({ soort: 'open', scherm: scherm }); return v.focus(); }
    }
    return self.clients.openWindow('./#' + scherm);
  })());
});
