/* App Liderman service worker: app shell offline. API calls are never cached here;
   offline records are queued in IndexedDB by the app and synced when coverage returns. */
const CACHE = 'liderman-shell-v1';
const SHELL = ['/app.html', '/manifest.webmanifest', '/icons/icon-192.png', '/uploads/liderman_sin_fondo.png', '/uploads/pasted-1787412769403-0.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') {
    // Network first for pages so updates arrive; cached shell when offline.
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put('/app.html', copy)); return r; })
      .catch(() => caches.match('/app.html')));
    return;
  }
  // Hashed build assets, icons and images: cache first.
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  })));
});
