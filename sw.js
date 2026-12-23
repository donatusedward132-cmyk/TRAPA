const CACHE = 'trapa-shell-v6';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg', './marketplace/index.html', './studio/index.html'];
const ASSET_URLS = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));

function safeNotificationTarget(value) {
  try {
    const target = new URL(typeof value === "string" ? value : "./", self.registration.scope);
    const scope = new URL(self.registration.scope);
    if (target.origin !== scope.origin || !target.pathname.startsWith(scope.pathname)) return scope.href;
    if (target.username || target.password) return scope.href;
    return target.href;
  } catch {
    return self.registration.scope;
  }
}

self.addEventListener("push", event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const title = typeof payload.title === "string" ? payload.title.trim().slice(0, 60) : "";
  const body = typeof payload.body === "string" ? payload.body.trim().slice(0, 180) : "";
  const safeTitle = title || "TRAPA notification";
  const target = safeNotificationTarget(payload.url);
  const tag = typeof payload.tag === "string" ? payload.tag.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) : "trapa";
  event.waitUntil(self.registration.showNotification(safeTitle, {
    body,
    icon: new URL("./icon.svg", self.registration.scope).href,
    badge: new URL("./icon.svg", self.registration.scope).href,
    tag: tag || "trapa",
    data: { url: target },
    renotify: false
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = safeNotificationTarget(event.notification.data?.url);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url === target && "focus" in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
    return undefined;
  })());
});

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys
        .filter(key => key.startsWith('trapa-shell-') && key !== CACHE)
        .map(key => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  // Never cache cross-origin requests, API responses, or arbitrary user data.
  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)));
        }
        return response;
      }).catch(async () => {
        const requested = await caches.match(request);
        if (requested) return requested;
        const fallback = requestUrl.pathname.includes('/marketplace/')
          ? await caches.match('./marketplace/index.html')
          : requestUrl.pathname.includes('/studio/')
            ? await caches.match('./studio/index.html')
            : await caches.match('./index.html');
        return fallback || Response.error();
      })
    );
    return;
  }

  // Only the fixed, public app-shell assets are eligible for offline caching.
  if (!ASSET_URLS.has(request.url)) return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    const refresh = fetch(request).then(response => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    });
    if (cached) {
      event.waitUntil(refresh.then(() => undefined).catch(() => undefined));
      return cached;
    }
    try {
      return await refresh;
    } catch {
      return Response.error();
    }
  })());
});
