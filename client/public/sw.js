// Akashvani Offline-First Service Worker (non-blocking, zero startup impact)
const SHELL_CACHE = "akashvani-shell-v2";
const API_CACHE = "akashvani-api-v2";
const TILE_CACHE = "akashvani-tiles-v1";
const MAX_CACHED_TILES = 350;

const PRECACHE_URLS = [
  "/",
  "/manifest.json",
  "/resq-logo.png",
  "/assets/maplibre-gl-worker.mjs",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const allowed = new Set([SHELL_CACHE, API_CACHE, TILE_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !allowed.has(k)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

function isTileUrl(url) {
  return (
    url.hostname.includes("arcgisonline.com") ||
    url.hostname.includes("tile.openstreetmap.org") ||
    url.hostname.includes("worldpop.arcgis.com") ||
    url.hostname.includes("utility.arcgis.com")
  );
}

async function trimTileCache() {
  try {
    const cache = await caches.open(TILE_CACHE);
    const keys = await cache.keys();
    if (keys.length > MAX_CACHED_TILES) {
      const overflow = keys.length - MAX_CACHED_TILES;
      await Promise.all(keys.slice(0, overflow).map((k) => cache.delete(k)));
    }
  } catch {
    // Ignore quota trimming errors
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Skip Vite dev HMR internals so local dev stays instant
  if (
    url.pathname.startsWith("/@vite") ||
    url.pathname.startsWith("/@react-refresh") ||
    url.pathname.startsWith("/__manus__") ||
    url.pathname.includes("hot-update")
  ) {
    return;
  }

  // 1. Page navigations: Network-first with cached shell fallback
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put("/", copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match("/").then((cached) => cached || Response.error()))
    );
    return;
  }

  // 2. tRPC GET API calls: Network-first with cached offline response
  if (url.pathname.startsWith("/api/trpc/")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const ct = res.headers.get("content-type") || "";
          if (res.ok && ct.includes("application/json")) {
            const copy = res.clone();
            caches.open(API_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || Response.error()))
    );
    return;
  }

  // 3. Map tiles: Cache-first for offline terrain/imagery continuity
  if (isTileUrl(url)) {
    event.respondWith(
      caches.open(TILE_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req)
            .then((res) => {
              if (res.ok) {
                cache.put(req, res.clone()).then(() => trimTileCache()).catch(() => {});
              }
              return res;
            })
            .catch(() => Response.error());
        })
      )
    );
    return;
  }

  // 4. Same-origin bundled assets/icons: Cache-first with background refresh
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(SHELL_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const networkPromise = fetch(req)
            .then((res) => {
              if (res.ok) {
                cache.put(req, res.clone()).catch(() => {});
              }
              return res;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow("/?workspace=notifications");
      }
      return undefined;
    })
  );
});
