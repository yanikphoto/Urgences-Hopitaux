/* Urgences Québec service worker.
 * Bump VERSION on any change to this file to drop old caches.
 * Live data (/api/*) is NEVER cached: wait times must always come from the network.
 */
const VERSION = "urgences-qc-v2";
const STATIC_CACHE = VERSION + "-static";
const PAGES_CACHE = VERSION + "-pages";
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png", "/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function putInCache(cacheName, req, res) {
  if (res && res.ok && res.type === "basic") {
    const copy = res.clone();
    caches.open(cacheName).then((c) => c.put(req, copy));
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Live data and API routes: straight to the network, never cached.
  if (url.pathname.startsWith("/api/")) return;

  // Pages: network-first so users always get the latest app; cached copy only when offline.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => putInCache(PAGES_CACHE, req, res))
        .catch(() => caches.match(req).then((cached) => cached || caches.match(OFFLINE_URL)))
    );
    return;
  }

  // Next.js build assets are content-hashed and immutable: cache-first is safe.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => putInCache(STATIC_CACHE, req, res)))
    );
    return;
  }

  // Icons, images, fonts: serve cached, refresh in the background.
  if (url.pathname.startsWith("/icons/") || req.destination === "image" || req.destination === "font") {
    event.respondWith(
      caches.match(req).then((cached) => {
        const network = fetch(req)
          .then((res) => putInCache(STATIC_CACHE, req, res))
          .catch(() => cached);
        return cached || network;
      })
    );
  }
  // Everything else: default network behaviour.
});
