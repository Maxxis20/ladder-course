// Offline support. Everything the course needs is stored on the device at first load.
// Each request then goes to the network, and falls back to the stored copy when the network
// has not answered within WAIT ms (offline answers at once). A late answer still refreshes the copy.
const CACHE = 'rungs-1';
const WAIT = 1200;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/editor.js', 'js/engine.js', 'js/lessons.js', 'js/render.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const rq = e.request;
  if (rq.method !== 'GET' || new URL(rq.url).origin !== location.origin) return;
  const work = (async () => {
    const cache = await caches.open(CACHE);
    const stored = await cache.match(rq, { ignoreSearch: true });
    const fresh = fetch(rq).then(rs => { if (rs.ok) cache.put(rq, rs.clone()); return rs; });
    if (!stored) return fresh;
    e.waitUntil(fresh.catch(() => {}));
    const late = new Promise(done => setTimeout(done, WAIT, stored));
    return Promise.race([fresh.catch(() => stored), late]);
  })();
  e.respondWith(work);
});
