// Keeps the whole course on the device after the first visit. VERSION and FILES are filled in by prerender.mjs.
const CACHE = 'baori-VERSION', BASE = 'BASE'
const FILES = []
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('baori-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(BASE)) return
  // Pages: the newest from the network, or the saved shell when there is none.
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).catch(() => caches.match(BASE)))
  // Files with a hash in their name never change.
  if (u.pathname.startsWith(BASE + 'assets/')) return e.respondWith(caches.match(e.request).then((r) => r ?? fetch(e.request)))
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request).then((r) => r ?? Response.error())))
})
