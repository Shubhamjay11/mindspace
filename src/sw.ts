interface PrecacheEntry {
  url: string;
  revision: string | null;
}

interface SWExtendableEvent extends Event {
  waitUntil(f: Promise<unknown>): void;
}

interface SWFetchEvent extends Event {
  request: Request;
  respondWith(r: Response | Promise<Response>): void;
}

interface SWClients {
  claim(): Promise<void>;
}

interface SWScope {
  __WB_MANIFEST?: Array<PrecacheEntry | string>;
  location: Location;
  skipWaiting(): Promise<void>;
  clients: SWClients;
  addEventListener(type: 'install' | 'activate', listener: (event: SWExtendableEvent) => void): void;
  addEventListener(type: 'fetch', listener: (event: SWFetchEvent) => void): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

const sw = self as unknown as SWScope;

const CACHE_PREFIX = 'mindspace';
const PRECACHE_NAME = `${CACHE_PREFIX}-precache-v3`;
const RUNTIME_CACHE = `${CACHE_PREFIX}-runtime-v3`;
const ASSET_CACHE = `${CACHE_PREFIX}-assets-v3`;
const FONT_CACHE = `${CACHE_PREFIX}-fonts-v3`;
const VALID_CACHES = new Set([PRECACHE_NAME, RUNTIME_CACHE, ASSET_CACHE, FONT_CACHE]);

const OFFLINE_FALLBACK_URL = '/offline.html';
const CRITICAL_APP_SHELL = [
  '/',
  '/index.html',
  OFFLINE_FALLBACK_URL,
  '/manifest.webmanifest',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
];

function getPrecacheUrls(): string[] {
  const rawManifest = (self as unknown as SWScope).__WB_MANIFEST;
  const manifest = Array.isArray(rawManifest) ? rawManifest : [];
  const urls = new Set<string>(CRITICAL_APP_SHELL);
  for (const entry of manifest) {
    const rawUrl = typeof entry === 'string' ? entry : entry?.url;
    if (rawUrl) {
      urls.add(rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`);
    }
  }
  return Array.from(urls);
}

sw.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE_NAME);
      const urls = getPrecacheUrls();
      await Promise.allSettled(
        urls.map(async (url) => {
          try {
            const res = await fetch(new Request(url, { cache: 'reload' }));
            if (res.ok) {
              await cache.put(url, res);
            }
          } catch {
            // Best effort per URL so one transient failure does not abort SW install
          }
        })
      );
      await sw.skipWaiting();
    })()
  );
});

sw.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.map((key) => {
          if (!VALID_CACHES.has(key)) {
            return caches.delete(key);
          }
          return Promise.resolve(false);
        })
      );
      await sw.clients.claim();
    })()
  );
});

function isBypassedExternalHost(hostname: string): boolean {
  return (
    hostname.includes('googleapis.com') ||
    hostname.includes('script.google.com') ||
    hostname.includes('firebaseapp.com') ||
    hostname.includes('gstatic.com') ||
    hostname.includes('google.com')
  );
}

function isViteDevInternalRequest(url: URL): boolean {
  return (
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/@id/') ||
    url.pathname.includes('/node_modules/.vite/') ||
    url.searchParams.has('t')
  );
}

async function handleNavigation(request: Request): Promise<Response> {
  const runtimeCache = await caches.open(RUNTIME_CACHE);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      await runtimeCache.put(request, networkResponse.clone());
      return networkResponse;
    }
    throw new Error(`Navigation returned ${networkResponse?.status}`);
  } catch {
    const cachedExact = await caches.match(request);
    if (cachedExact) return cachedExact;

    const cachedIndex =
      (await caches.match('/index.html')) || (await caches.match('/'));
    if (cachedIndex) return cachedIndex;

    const offlinePage = await caches.match(OFFLINE_FALLBACK_URL);
    if (offlinePage) return offlinePage;

    return new Response(
      '<!doctype html><html><body><h1>MindSpace is offline</h1><p>Reconnect to load the app.</p></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

async function handleNetworkFirst(request: Request, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      await cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    const cached = (await cache.match(request)) || (await caches.match(request));
    if (cached) return cached;
    return new Response('', { status: 504, statusText: 'Offline asset unavailable' });
  }
}

async function handleCacheFirst(request: Request, cacheName: string): Promise<Response> {
  const cached = await caches.match(request);
  if (cached) return cached;

  const cache = await caches.open(cacheName);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
      await cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    return new Response('', { status: 504, statusText: 'Offline resource unavailable' });
  }
}

sw.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept Vite HMR / dev module internals
  if (isViteDevInternalRequest(url)) return;

  // Never cache server API calls
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(
            JSON.stringify({ ok: false, offline: true, error: 'You are offline.' }),
            { status: 503, headers: { 'Content-Type': 'application/json' } }
          )
      )
    );
    return;
  }

  // Google Fonts: CacheFirst
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(handleCacheFirst(request, FONT_CACHE));
    return;
  }

  // Never cache Google OAuth, Drive, Sheets, Firebase Auth, or external API traffic
  if (url.origin !== sw.location.origin || isBypassedExternalHost(url.hostname)) {
    return;
  }

  // Explicit request for offline fallback page
  if (url.pathname === OFFLINE_FALLBACK_URL) {
    event.respondWith(handleCacheFirst(request, PRECACHE_NAME));
    return;
  }

  // Navigation requests: NetworkFirst -> Cached App Shell -> /offline.html
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  // Critical scripts, stylesheets, workers: NetworkFirst so fresh builds/edits take effect immediately
  const dest = request.destination;
  if (dest === 'script' || dest === 'style' || dest === 'worker') {
    event.respondWith(handleNetworkFirst(request, RUNTIME_CACHE));
    return;
  }

  // Icons, images, fonts, manifest: CacheFirst
  if (
    dest === 'image' ||
    dest === 'font' ||
    dest === 'manifest' ||
    /\.(png|svg|ico|webp|woff2?|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(handleCacheFirst(request, ASSET_CACHE));
  }
});

export {};
