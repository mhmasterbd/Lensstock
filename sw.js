const CACHE_PREFIX = 'lens-stock-';
const CACHE_NAME = CACHE_PREFIX + 'v2026-12-24-3';
const APP_SHELL = ['./', './index.html', './manifest.json'];
const SCOPE_PATH = new URL('./', self.location).pathname;
const NETWORK_TIMEOUT_MS = 4000;

// কোনো ফাইল ক্যাশ না হলে install ব্যর্থ হবে, পুরনো ভার্সনই চলবে
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' }))))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// শুধু এই অ্যাপের পুরনো ক্যাশ মুছবে
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Firebase, Google API সহ বাইরের সব রিকোয়েস্ট সরাসরি যাবে
  if (url.origin !== self.location.origin) return;

  const isShellPage = req.mode === 'navigate' &&
    (url.pathname === SCOPE_PATH || url.pathname === SCOPE_PATH + 'index.html');

  if (isShellPage) {
    const network = fetch(req).then(async (res) => {
      if (res.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put('./index.html', res.clone()).catch(() => {});
      }
      return res;
    });
    event.waitUntil(network.catch(() => {}));
    event.respondWith((async () => {
      const cached = await caches.match('./index.html', { cacheName: CACHE_NAME });
      if (!cached) return network;
      const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), NETWORK_TIMEOUT_MS));
      return Promise.race([network.then((res) => (res.ok ? res : cached)), timeout])
        .catch(() => cached);
    })());
    return;
  }

  if (req.mode === 'navigate') return;

  event.respondWith(
    caches.match(req, { cacheName: CACHE_NAME }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
