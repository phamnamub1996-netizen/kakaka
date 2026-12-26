export type PushPermissionState = NotificationPermission | 'unsupported';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export interface SystemPushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  action?: 'notifications' | 'cskh' | 'open';
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let installCaptureInitialized = false;
const installListeners = new Set<() => void>();

function notifyInstallListeners() {
  installListeners.forEach((cb) => cb());
}

export function initPwaInstallCapture(): void {
  if (typeof window === 'undefined' || installCaptureInitialized) return;
  installCaptureInitialized = true;

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    globalDeferredPrompt = event as BeforeInstallPromptEvent;
    notifyInstallListeners();
  });

  window.addEventListener('appinstalled', () => {
    globalDeferredPrompt = null;
    notifyInstallListeners();
  });
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return globalDeferredPrompt;
}

export function clearDeferredInstallPrompt(): void {
  globalDeferredPrompt = null;
  notifyInstallListeners();
}

export function subscribePwaInstallState(listener: () => void): () => void {
  installListeners.add(listener);
  return () => {
    installListeners.delete(listener);
  };
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isClassicIos = /iPhone|iPad|iPod/i.test(ua);
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isClassicIos || isIpadOs;
}

export function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const displayStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches;
  const iosStandalone =
    'standalone' in window.navigator &&
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(displayStandalone || iosStandalone);
}

export function getNotificationPermission(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              installing.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
        return reg;
      })
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export async function requestPushPermission(): Promise<PushPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  await registerAppServiceWorker();
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

/**
 * Gửi thông báo đẩy hệ thống (PWA Notification qua Service Worker) để hiển thị
 * ngay cả khi người dùng thu nhỏ trình duyệt, chuyển tab hoặc tắt màn hình điện thoại.
 */
export async function sendSystemPushNotification(payload: SystemPushPayload): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const title = payload.title || 'VinClub';
  const body = payload.body || '';
  const tag = payload.tag || `vinclub-${Date.now()}`;
  const url = payload.url || '/';
  const action = payload.action || 'open';

  try {
    const reg =
      (await registerAppServiceWorker()) ??
      (await navigator.serviceWorker?.getRegistration('/')) ??
      null;

    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, {
        body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag,
        data: { url, action },
      });
      return true;
    }

    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'SHOW_NOTIFICATION',
        title,
        body,
        tag,
        url,
        action,
      });
      return true;
    }

    const notif = new Notification(title, {
      body,
      icon: '/icons/icon-192.png',
      tag,
    });
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}
