// Offline: serve from cache, refresh the cache in the background (bump V to force a clean cache).
const V = 'pb-v37';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  'audio/red.mp3', 'audio/blue.mp3', 'audio/green.mp3', 'audio/yellow.mp3',
  'audio/left.mp3', 'audio/right.mp3', 'audio/stop.mp3', 'audio/back.mp3',
  'audio/one.mp3', 'audio/two.mp3', 'audio/three.mp3', 'audio/four.mp3',
  'audio/ready.mp3', 'audio/go.mp3', 'audio/rest.mp3', 'audio/done.mp3'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))) return; // never cache sync calls
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }).catch(() => hit);
    // The page itself: network first so updates show on the next open; cache when offline.
    return e.request.mode === 'navigate' ? net.then(r => r || hit) : (hit || net);
  }));
});
