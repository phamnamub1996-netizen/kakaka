const SW_CACHE_NAME = 'vinclub-pwa-shell-v5';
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

  // Không bao giờ can thiệp module Vite dev hoặc chunk JS/CSS đã hash.
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/assets/') ||
    request.destination === 'script' ||
    request.destination === 'style'
  ) {
    return;
  }

  // Luôn đi thẳng mạng cho API và tài liệu HTML để tự động nhận bản cập nhật mới nhất.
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

  if (payload.type === 'CLEAR_APP_BADGE') {
    if (self.navigator && typeof self.navigator.clearAppBadge === 'function') {
      event.waitUntil(self.navigator.clearAppBadge().catch(() => undefined));
    }
    return;
  }

  if (payload.type === 'SHOW_NOTIFICATION') {
    const title = typeof payload.title === 'string' && payload.title ? payload.title : 'VinClub';
    const body = typeof payload.body === 'string' ? payload.body : '';
    const tag = typeof payload.tag === 'string' ? payload.tag : `vinclub-${Date.now()}`;
    const action = typeof payload.action === 'string' ? payload.action : 'notifications';
    const url =
      typeof payload.url === 'string' && payload.url.startsWith('/')
        ? payload.url
        : action === 'cskh'
          ? '/?open=cskh'
          : action === 'privileges'
            ? '/?open=privileges'
            : '/?open=notifications';

    const options = {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag,
      renotify: true,
      vibrate: [140, 60, 140],
      data: { url, action },
    };
    if (typeof payload.image === 'string' && (payload.image.startsWith('/') || payload.image.startsWith('https://'))) {
      options.image = payload.image;
    }

    event.waitUntil(self.registration.showNotification(title, options));
  }
});

// Nhận Web Push từ máy chủ ngay cả khi người dùng đã đóng app / tắt màn hình điện thoại
self.addEventListener('push', (event) => {
  let title = 'VinClub · Thông báo mới';
  let body = 'Bạn có cập nhật mới trong tài khoản VinClub.';
  let url = '/?open=notifications';
  let action = 'notifications';
  let tag = `vinclub-push-${Date.now()}`;
  let image;
  let unreadCount;

  if (event.data) {
    try {
      const data = event.data.json();
      if (typeof data.title === 'string' && data.title) title = data.title;
      if (typeof data.body === 'string' && data.body) body = data.body;
      if (typeof data.action === 'string' && data.action) action = data.action;
      if (typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//')) {
        url = data.url;
      } else {
        url =
          action === 'cskh'
            ? '/?open=cskh'
            : action === 'privileges'
              ? '/?open=privileges'
              : '/?open=notifications';
      }
      if (typeof data.tag === 'string' && data.tag) tag = data.tag;
      if (typeof data.image === 'string' && (data.image.startsWith('/') || data.image.startsWith('https://'))) {
        image = data.image;
      }
      if (typeof data.unreadCount === 'number' && Number.isFinite(data.unreadCount)) {
        unreadCount = data.unreadCount;
      }
    } catch {
      const text = event.data.text();
      if (text) body = text;
    }
  }

  const options = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag,
    renotify: true,
    vibrate: [150, 60, 150],
    timestamp: Date.now(),
    data: { url, action },
  };
  if (image) {
    options.image = image;
  }

  const tasks = [self.registration.showNotification(title, options)];
  if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
    tasks.push(
      (typeof unreadCount === 'number' && unreadCount > 0
        ? self.navigator.setAppBadge(unreadCount)
        : self.navigator.setAppBadge()
      ).catch(() => undefined),
    );
  }

  event.waitUntil(Promise.all(tasks));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = typeof data.action === 'string' ? data.action : 'notifications';
  const rawUrl = typeof data.url === 'string' ? data.url : '';
  const targetUrl =
    rawUrl && rawUrl.startsWith('/') && !rawUrl.startsWith('//')
      ? rawUrl
      : action === 'cskh'
        ? '/?open=cskh'
        : action === 'privileges'
          ? '/?open=privileges'
          : '/?open=notifications';

  const clearBadge =
    self.navigator && typeof self.navigator.clearAppBadge === 'function'
      ? self.navigator.clearAppBadge().catch(() => undefined)
      : Promise.resolve();

  event.waitUntil(
    Promise.all([
      clearBadge,
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            if ('focus' in client) {
              client.postMessage({
                type: 'NOTIFICATION_CLICK',
                action,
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
    ]),
  );
});
