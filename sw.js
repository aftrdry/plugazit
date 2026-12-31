/* PlugAzit service worker: a safety net for weak mobile connections, not an offline app.
 *
 * Every request still goes to the network first, so a new deploy shows up on the next load exactly as before.
 * Only when the network fails (or a page load hangs longer than NAV_TIMEOUT_MS) does the last good copy of the
 * site come from this cache, instead of the browser's "can't connect" error page. That happens most when a
 * phone reloads a tab it had put to sleep while the signal is weak.
 *
 * Handled: page loads, this site's own files (scripts, styles, images), and the pinned libraries and fonts
 * from cdn.jsdelivr.net. Not handled: Supabase (deals, login, community), exchange rates and every other
 * request; they go straight to the network as before.
 */
const CACHE = 'plugazit-shell-v1';
const NAV_TIMEOUT_MS = 6000;
const SHELL = ['/', '/style.css', '/app.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('plugazit-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isCacheable(request, url) {
  if (request.method !== 'GET') return false;
  if (url.origin === self.location.origin) {
    // Vercel's own scripts and analytics, and the worker itself, always go to the network.
    return !url.pathname.startsWith('/_vercel/') && url.pathname !== '/sw.js';
  }
  return url.hostname === 'cdn.jsdelivr.net';
}

function save(request, response) {
  if (!response || !response.ok || response.type === 'opaque') return;
  const copy = response.clone();
  caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
}

async function fromCache(request, isNavigation) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: isNavigation });
  if (hit) return hit;
  // Any address of the single-page site (/?deal=123 included) can fall back to the home page.
  if (isNavigation && new URL(request.url).pathname === '/') return cache.match('/');
  return undefined;
}

async function handleNavigation(event) {
  const request = event.request;
  const network = fetch(request).then((res) => { save(request, res); return res; });
  event.waitUntil(network.catch(() => {}));
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(resolve, NAV_TIMEOUT_MS, 'slow'); });
  try {
    const first = await Promise.race([network, slow]);
    if (first !== 'slow') return first;
    const cached = await fromCache(request, true);
    return cached || network;
  } catch (err) {
    const cached = await fromCache(request, true);
    if (cached) return cached;
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function handleAsset(request) {
  try {
    const res = await fetch(request);
    save(request, res);
    return res;
  } catch (err) {
    const cached = await fromCache(request, false);
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (!isCacheable(request, url)) return;
  if (request.mode === 'navigate') {
    // Only the single-page site itself; guides, PDFs and other documents load as before.
    if (url.origin !== self.location.origin || url.pathname !== '/') return;
    event.respondWith(handleNavigation(event));
    return;
  }
  event.respondWith(handleAsset(request));
});
