/* Opens the app instantly, also without a connection. Learning data lives in IndexedDB, never here. */
const FILES = [/* filled in by the build */];
// On this computer the renamed app replaces the old one; on the shared website address both can exist side by side.
const ROOT = new URL(self.registration.scope).pathname === '/';
const CACHE = 'skillexp-dev';
// A new version waits until a page asks for it (src/lib/update.ts) or the app is closed, so an open page never loses the files it was built with.
self.addEventListener('message', (e) => { if (e.data === 'take-over') void self.skipWaiting(); });
// 'reload' goes past the browser's own cache, which may still hold the page of the previous version.
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', ...FILES].map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => (n.startsWith('skillexp-') || (ROOT && n.startsWith('atlarea-'))) && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  // Every build has its own cache, so a stored page and its files always belong together.
  e.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(key)) ?? fetch(e.request)));
});
