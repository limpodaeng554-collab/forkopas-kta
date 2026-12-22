const CACHE_VERSION = 'forkopas-kta-shell-v1';

const SCOPE_URL = new URL(self.registration.scope);
const BASE_PATH = SCOPE_URL.pathname.endsWith('/')
  ? SCOPE_URL.pathname
  : `${SCOPE_URL.pathname}/`;

const OFFLINE_URL = `${BASE_PATH}offline.html`;
const APP_SHELL_URL = BASE_PATH;

// Precache ONLY public static app shell files (never private/auth/member data)
const PRECACHE_URLS = [
  APP_SHELL_URL,
  OFFLINE_URL,
  `${BASE_PATH}manifest.webmanifest`,
  `${BASE_PATH}icons/icon-192x192.png`,
  `${BASE_PATH}icons/icon-512x512.png`,
  `${BASE_PATH}icons/icon-maskable-192x192.png`,
  `${BASE_PATH}icons/icon-maskable-512x512.png`,
  `${BASE_PATH}icons/apple-touch-icon.png`,
  `${BASE_PATH}assets/forkopas-logo.png`,
];

const BYPASS_HOST_PATTERNS = [
  /(^|\.)googleapis\.com$/i,
  /(^|\.)firebaseio\.com$/i,
  /(^|\.)firebaseapp\.com$/i,
  /(^|\.)firebasestorage\.app$/i,
  /(^|\.)cloudinary\.com$/i,
  /(^|\.)google\.com$/i,
  /(^|\.)googleusercontent\.com$/i,
];

const ALLOWED_FONT_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com',
]);

function isBypassRequest(request, url) {
  if (request.method !== 'GET') return true;
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return true;
  if (request.headers.has('Authorization')) return true;

  // Never cache Firebase Auth handler paths
  if (url.pathname.includes('/__/auth') || url.pathname.includes('/__/firebase')) {
    return true;
  }

  // Never intercept Vite dev internals
  if (
    url.pathname.includes('/@vite') ||
    url.pathname.includes('/@react-refresh') ||
    url.pathname.includes('/node_modules/')
  ) {
    return true;
  }

  // Allow caching Google Fonts CSS/woff2 safely
  if (ALLOWED_FONT_HOSTS.has(url.hostname)) {
    return false;
  }

  // Strictly bypass Firebase, Auth, Google APIs, and Cloudinary
  if (BYPASS_HOST_PATTERNS.some((pattern) => pattern.test(url.hostname))) {
    return true;
  }

  // Never cache any other cross-origin requests
  if (url.origin !== self.location.origin) {
    return true;
  }

  // Only handle assets inside this app's scope
  if (!url.pathname.startsWith(BASE_PATH)) {
    return true;
  }

  return false;
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith(`${BASE_PATH}assets/`) ||
    pathname.startsWith(`${BASE_PATH}icons/`) ||
    pathname.endsWith('manifest.webmanifest') ||
    /\.(js|mjs|css|png|jpg|jpeg|webp|svg|ico|woff|woff2|ttf)$/i.test(pathname)
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('forkopas-kta-shell-') && key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (isBypassRequest(request, url)) {
    return;
  }

  // 1. Google Fonts: Cache-First (public font files only)
  if (ALLOWED_FONT_HOSTS.has(url.hostname)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && (response.status === 200 || response.status === 0)) {
          cache.put(request, response.clone()).catch(() => undefined);
        }
        return response;
      })
    );
    return;
  }

  // 2. Navigation requests: Network-First with safe offline.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (
            response &&
            response.ok &&
            response.type === 'basic' &&
            response.status === 200 &&
            (url.pathname === BASE_PATH || url.pathname === `${BASE_PATH}index.html`)
          ) {
            const copy = response.clone();
            caches
              .open(CACHE_VERSION)
              .then((cache) => cache.put(APP_SHELL_URL, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          const offlinePage = await cache.match(OFFLINE_URL);
          if (offlinePage) return offlinePage;
          const shell = await cache.match(APP_SHELL_URL);
          if (shell) return shell;
          return new Response('Offline — tidak ada koneksi internet.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
    );
    return;
  }

  // 3. Same-origin public static assets: Stale-While-Revalidate
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic' && response.status === 200) {
              cache.put(request, response.clone()).catch(() => undefined);
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});
