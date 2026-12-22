/* Urgences Québec service worker.
 * Bump VERSION on any change to this file to drop old caches.
 * HTML, JS, and CSS are network-first so a new Vercel deploy is not hidden by an old cache.
 * Live data (/api/*) is never cached.
 */
const VERSION = "urgences-qc-v4";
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
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function putInCache(cacheName, req, res) {
  if (res && res.ok && res.type === "basic") {
    const copy = res.clone();
    caches.open(cacheName).then((cache) => cache.put(req, copy));
  }
  return res;
}

function networkFirst(req, cacheName) {
  return fetch(req)
    .then((res) => putInCache(cacheName, req, res))
    .catch(() => caches.match(req));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate" || url.pathname === "/sw.js") {
    event.respondWith(
      networkFirst(req, PAGES_CACHE).then((cached) => cached || caches.match(OFFLINE_URL))
    );
    return;
  }

  // App bundles and styles: always try the network first so a new deploy replaces old files.
  if (
    url.pathname.startsWith("/_next/static/") ||
    req.destination === "script" ||
    req.destination === "style"
  ) {
    event.respondWith(networkFirst(req, STATIC_CACHE).then((cached) => cached || fetch(req)));
    return;
  }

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
});
