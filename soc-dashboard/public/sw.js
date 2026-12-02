/* App Liderman service worker: app shell offline. API calls are never cached here;
   offline records are queued in IndexedDB by the app and synced when coverage returns. */
const CACHE = 'liderman-shell-v4';
// Paths are relative to this file, so the app also works under a sub-path (GitHub Pages).
const SHELL = ['app.html', 'manifest.webmanifest', 'icons/icon-192.png', 'uploads/liderman_sin_fondo.png', 'uploads/pasted-1787502536697-0.png'];
const APP = new URL('app.html', self.location).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  if (e.request.mode === 'navigate') {
    // Network first for pages so updates arrive; cached shell when offline.
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(APP, copy)); return r; })
      .catch(() => caches.match(APP)));
    return;
  }
  // Hashed build assets, icons and images: cache first.
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  })));
});

// ---------- Web Push: avisos (Feed de Impacto) and pánico/emergencia alerts ----------
self.addEventListener('push', e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { body: e.data && e.data.text() }; }
  const title = data.title || 'App Liderman';
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: new URL('icons/icon-192.png', self.location).href,
    badge: new URL('icons/icon-192.png', self.location).href,
    tag: data.tag,
    renotify: !!data.tag,
    requireInteraction: /P[ÁA]NICO|EMERGENCIA/i.test(title),
    vibrate: [200, 100, 200],
    data: { url: new URL(data.url || 'app.html', self.location).href },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || APP;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => c.url.startsWith(new URL('./', self.location).href));
    if (open) { open.focus(); return open.navigate ? open.navigate(url).catch(() => open) : open; }
    return self.clients.openWindow(url);
  }));
});
