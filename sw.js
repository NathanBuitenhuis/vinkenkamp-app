/* Bewaart alleen de app zelf (geen roostergegevens) zodat hij snel opent. */
const VERSIE = 'vk-rooster-v11';
const BESTANDEN = ['./', 'index.html', 'style.css', 'app.js', 'extra.js', 'config.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/vink.svg', 'fonts/RadioCanada.woff2', 'fonts/Sansita-800.woff2', 'fonts/Sansita-700.woff2', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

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
