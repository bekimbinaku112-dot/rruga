/* Rruga — service worker: app-i hapet edhe pa internet; pllakat e hartës ruhen për përdorim offline. */
const V = 'rruga-1.0.3b';
const TILES = 'rruga-tiles';
const SHELL = ['./', './index.html', './app.css', './app.js', './manifest.webmanifest', './leaflet.js', './leaflet.css', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.hostname === 'tile.openstreetmap.org') { e.respondWith(tile(req)); return; }
  if (u.origin !== self.location.origin) return;
  e.respondWith(networkFirst(req));
});
async function networkFirst(req) {
  const c = await caches.open(V);
  try {
    const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
    if (res && res.ok) c.put(req, res.clone());
    return res;
  } catch {
    const hit = (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
    return hit || new Response('Pa internet', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}
let puts = 0;
async function tile(req) {
  const c = await caches.open(TILES);
  const hit = await c.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok) { c.put(req, res.clone()); if (++puts % 60 === 0) trim(c); }
    return res;
  } catch { return Response.error(); }
}
async function trim(c) {
  const ks = await c.keys();
  if (ks.length > 2000) for (const k of ks.slice(0, ks.length - 1600)) await c.delete(k);
}
