// public/sw.js
// Offline-First Service Worker for DiDE Participatory Web-GIS.
// Strategies:
//   - App shell & static assets: Stale-While-Revalidate (instant offline boot)
//   - Basemap OSM tiles & PostGIS MVT tiles: Cache-First with bounded eviction
//   - Read-only GIS API endpoints (/api/config, /api/public/event_types, /api/events_all):
//       Network-First with offline cache fallback

const APP_CACHE = 'dide-shell-v2';
const TILE_CACHE = 'dide-tiles-v1';
const API_CACHE = 'dide-api-v1';
const MAX_TILE_ENTRIES = 250;

const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/index.css',
  '/app.js',
  '/i18n/main.js',
  '/manifest.json',
  '/DiDe-Logo.png',
  '/js/offline-pwa.js',
  '/js/ogc-mvt-panel.js',
  '/js/geofence-panel.js',
];

const CACHEABLE_API_PREFIXES = [
  '/api/config',
  '/api/public/event_types',
  '/api/event_types',
  '/api/events_all',
  '/api/boundary',
  '/api/ogc',
  '/api/geofences',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) =>
      Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const keep = new Set([APP_CACHE, TILE_CACHE, API_CACHE]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    const removeCount = keys.length - maxItems;
    await Promise.all(keys.slice(0, removeCount).map((k) => cache.delete(k)));
  }
}

function isTileRequest(url) {
  return (
    /tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/i.test(url.href) ||
    /\/api\/tiles\/.+\/\d+\/\d+\/\d+\.mvt$/i.test(url.pathname)
  );
}

function isCacheableApi(url) {
  if (url.origin !== self.location.origin) return false;
  return CACHEABLE_API_PREFIXES.some((p) => url.pathname === p || url.pathname.startsWith(p + '/'));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 1) Map tiles (OSM + PostGIS MVT): Cache-First + background refresh
  if (isTileRequest(url)) {
    event.respondWith(
      caches.open(TILE_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.status === 200) {
            cache.put(req, fresh.clone()).then(() => trimCache(TILE_CACHE, MAX_TILE_ENTRIES));
          }
          return fresh;
        } catch {
          return new Response('', { status: 204 });
        }
      })
    );
    return;
  }

  // 2) Read-only GIS API endpoints: Network-First with offline fallback
  if (isCacheableApi(url)) {
    event.respondWith(
      caches.open(API_CACHE).then(async (cache) => {
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.status === 200) {
            cache.put(req, fresh.clone());
          }
          return fresh;
        } catch {
          const cached = await cache.match(req);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ offline: true, error: 'offline_cached_unavailable' }),
            { status: 503, headers: { 'Content-Type': 'application/json' } }
          );
        }
      })
    );
    return;
  }

  // 3) Same-origin static assets & shell: Stale-While-Revalidate
  if (url.origin === self.location.origin && !url.pathname.startsWith('/api/')) {
    event.respondWith(
      caches.open(APP_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((fresh) => {
            if (fresh && fresh.status === 200) {
              cache.put(req, fresh.clone());
            }
            return fresh;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});

// Background Sync notification to open clients
self.addEventListener('sync', (event) => {
  if (event.tag === 'dide-offline-sync') {
    event.waitUntil(
      self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then((clients) => {
        clients.forEach((client) => client.postMessage({ type: 'DIDE_TRIGGER_OFFLINE_SYNC' }));
      })
    );
  }
});
