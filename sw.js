/* Service worker Ritme: menyimpan berkas aplikasi agar bisa dipakai offline. */
const CACHE = 'ritme-v7';
const CORE = ['index.html', 'styles.css', 'engine.js', 'app.js'];
const FILES = ['./', 'index.html', 'styles.css', 'engine.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(FILES.map((f) => fetch(new Request(f, { cache: 'reload' })).then((r) => { if (r && r.ok) return c.put(f, r); }))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith('http')) return;
  const url = new URL(e.request.url);
  const isCore = url.origin === self.location.origin && (url.pathname.endsWith('/') || CORE.some((f) => url.pathname.endsWith('/' + f)));
  const req = isCore ? new Request(e.request, { cache: 'no-cache' }) : e.request;
  // Network-First untuk aset inti agar responden selalu menerima versi terbaru; fallback cache saat offline
  e.respondWith(fetch(req).then((res) => {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return res;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});
