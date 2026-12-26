const SW_CACHE_NAME = 'vinclub-pwa-shell-v2';
const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SW_CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SW_CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Luôn đi thẳng mạng cho API phiên bản/cron và tài liệu HTML để tự động nhận bản cập nhật mới nhất.
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/sw.js' ||
    request.mode === 'navigate' ||
    request.destination === 'document'
  ) {
    event.respondWith(
      fetch(request, { cache: 'no-store' }).catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }),
    );
    return;
  }

  // Biểu tượng & manifest: stale-while-revalidate nhẹ để mở app PWA mượt.
  if (url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(SW_CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkPromise;
      }),
    );
  }
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object') return;

  if (payload.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (payload.type === 'SHOW_NOTIFICATION') {
    const title = typeof payload.title === 'string' && payload.title ? payload.title : 'VinClub';
    const body = typeof payload.body === 'string' ? payload.body : '';
    const tag = typeof payload.tag === 'string' ? payload.tag : `vinclub-${Date.now()}`;
    const url = typeof payload.url === 'string' ? payload.url : '/';

    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag,
        renotify: true,
        vibrate: [140, 60, 140],
        data: { url, action: payload.action || 'open' },
      }),
    );
  }
});

self.addEventListener('push', (event) => {
  let title = 'VinClub · Thông báo mới';
  let body = 'Bạn có cập nhật mới trong tài khoản VinClub.';
  let url = '/';
  let tag = `vinclub-push-${Date.now()}`;

  if (event.data) {
    try {
      const data = event.data.json();
      if (typeof data.title === 'string' && data.title) title = data.title;
      if (typeof data.body === 'string' && data.body) body = data.body;
      if (typeof data.url === 'string' && data.url) url = data.url;
      if (typeof data.tag === 'string' && data.tag) tag = data.tag;
    } catch {
      const text = event.data.text();
      if (text) body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag,
      renotify: true,
      vibrate: [140, 60, 140],
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/') || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage({
              type: 'NOTIFICATION_CLICK',
              action: event.notification.data?.action || 'open',
              url: targetUrl,
            });
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
