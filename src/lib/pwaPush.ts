import { auth } from '../firebase';

export type PushPermissionState = NotificationPermission | 'unsupported';

export type BackgroundPushStatus =
  | 'subscribed'
  | 'permission-only'
  | 'default'
  | 'denied'
  | 'ios-needs-install'
  | 'unsupported';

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
  image?: string;
  action?: 'notifications' | 'cskh' | 'open';
}

export interface ServerWebPushPayload {
  targetUserId: string;
  title: string;
  body: string;
  tag?: string;
  url?: string;
  image?: string;
  action?: 'notifications' | 'cskh' | 'open';
  unreadCount?: number;
}

export interface SubscribeWebPushResult {
  ok: boolean;
  status: BackgroundPushStatus;
  deviceCount?: number;
  error?: string;
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let installCaptureInitialized = false;
let cachedVapidPublicKey: string | null = null;
let lastSubscribedEndpoint: string | null = null;

const installListeners = new Set<() => void>();
const pushStatusListeners = new Set<() => void>();

function notifyInstallListeners() {
  installListeners.forEach((cb) => cb());
}

function notifyPushStatusListeners() {
  pushStatusListeners.forEach((cb) => cb());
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
    notifyPushStatusListeners();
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

export function subscribePushStatusChange(listener: () => void): () => void {
  pushStatusListeners.add(listener);
  return () => {
    pushStatusListeners.delete(listener);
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

export function isPushManagerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function clearAppBadge(): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
  if (typeof nav.clearAppBadge === 'function') {
    void nav.clearAppBadge().catch(() => undefined);
  }
  if (navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_APP_BADGE' });
  }
}

export function setAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount <= 0) {
    clearAppBadge();
    return;
  }
  const nav = navigator as Navigator & { setAppBadge?: (contents?: number) => Promise<void> };
  if (typeof nav.setAppBadge === 'function') {
    void nav.setAppBadge(safeCount).catch(() => undefined);
  }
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

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

async function getFirebaseIdToken(): Promise<string | null> {
  try {
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken();
  } catch {
    return null;
  }
}

async function fetchVapidPublicKey(forceRefresh = false): Promise<string | null> {
  if (cachedVapidPublicKey && !forceRefresh) return cachedVapidPublicKey;
  try {
    const res = await fetch('/api/push/public-key', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; publicKey?: string };
    if (data?.ok && typeof data.publicKey === 'string' && data.publicKey.length > 20) {
      cachedVapidPublicKey = data.publicKey;
      return cachedVapidPublicKey;
    }
    return null;
  } catch {
    return null;
  }
}

function detectPushPlatform(): string {
  if (typeof navigator === 'undefined') return 'web';
  if (isIosDevice()) return isStandaloneMode() ? 'ios-pwa' : 'ios-safari';
  if (/Android/i.test(navigator.userAgent || '')) {
    return isStandaloneMode() ? 'android-pwa' : 'android-web';
  }
  return isStandaloneMode() ? 'desktop-pwa' : 'desktop-web';
}

export async function getBackgroundPushStatus(): Promise<BackgroundPushStatus> {
  if (typeof window === 'undefined') return 'unsupported';
  if (isIosDevice() && !isStandaloneMode()) {
    return 'ios-needs-install';
  }
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  const perm = Notification.permission;
  if (perm === 'denied') return 'denied';
  if (perm !== 'granted') return 'default';

  if (!isPushManagerSupported()) {
    return 'permission-only';
  }

  try {
    const reg =
      (await registerAppServiceWorker()) ??
      (await navigator.serviceWorker.getRegistration('/')) ??
      null;
    const sub = await reg?.pushManager?.getSubscription();
    if (sub && sub.endpoint) {
      lastSubscribedEndpoint = sub.endpoint;
      return 'subscribed';
    }
    return 'permission-only';
  } catch {
    return 'permission-only';
  }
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
 * Đăng ký thiết bị nhận Web Push nền (VAPID / RFC 8030) từ máy chủ VinClub
 * để thông báo tự động hiện ra màn hình khóa điện thoại ngay cả khi đã tắt app.
 */
export async function subscribeDeviceToWebPush(): Promise<SubscribeWebPushResult> {
  if (typeof window === 'undefined') {
    return { ok: false, status: 'unsupported', error: 'Trình duyệt không hỗ trợ thông báo đẩy.' };
  }

  if (isIosDevice() && !isStandaloneMode()) {
    return {
      ok: false,
      status: 'ios-needs-install',
      error: 'Trên iPhone/iPad, hãy thêm VinClub vào Màn hình chính trước để nhận thông báo ra màn hình khóa.',
    };
  }

  if (!('Notification' in window)) {
    return {
      ok: false,
      status: 'unsupported',
      error: 'Thiết bị hoặc trình duyệt hiện tại chưa hỗ trợ thông báo đẩy.',
    };
  }

  const permission = await requestPushPermission();
  if (permission === 'denied') {
    notifyPushStatusListeners();
    return {
      ok: false,
      status: 'denied',
      error: 'Trình duyệt đang chặn thông báo. Hãy bật lại quyền Thông báo trong Cài đặt trình duyệt.',
    };
  }
  if (permission !== 'granted') {
    notifyPushStatusListeners();
    return {
      ok: false,
      status: 'default',
      error: 'Bạn chưa cấp quyền hiển thị thông báo.',
    };
  }

  if (!isPushManagerSupported()) {
    notifyPushStatusListeners();
    return { ok: true, status: 'permission-only' };
  }

  try {
    await registerAppServiceWorker();
    const reg = await navigator.serviceWorker.ready;
    const publicKey = await fetchVapidPublicKey(true);
    if (!publicKey) {
      notifyPushStatusListeners();
      return {
        ok: true,
        status: 'permission-only',
        error: 'Đã bật thông báo trình duyệt nhưng máy chủ Push chưa sẵn sàng.',
      };
    }

    const appServerKey = urlBase64ToUint8Array(publicKey);
    let subscription = await reg.pushManager.getSubscription();

    // Nếu VAPID public key phía máy chủ đã thay đổi, hủy đăng ký cũ và đăng ký lại tự động
    if (subscription && subscription.options?.applicationServerKey) {
      const existingKey = new Uint8Array(subscription.options.applicationServerKey);
      if (!uint8ArraysEqual(existingKey, appServerKey)) {
        await subscription.unsubscribe().catch(() => undefined);
        subscription = null;
      }
    }

    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey,
      });
    }

    const idToken = await getFirebaseIdToken();
    if (!idToken) {
      lastSubscribedEndpoint = subscription.endpoint;
      notifyPushStatusListeners();
      return { ok: true, status: 'subscribed' };
    }

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        platform: detectPushPlatform(),
      }),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      notifyPushStatusListeners();
      return {
        ok: false,
        status: 'permission-only',
        error: errData.error || 'Không thể lưu đăng ký thiết bị lên máy chủ.',
      };
    }

    const data = (await res.json()) as { deviceCount?: number };
    lastSubscribedEndpoint = subscription.endpoint;
    notifyPushStatusListeners();
    return {
      ok: true,
      status: 'subscribed',
      deviceCount: data.deviceCount ?? 1,
    };
  } catch {
    notifyPushStatusListeners();
    return {
      ok: true,
      status: 'permission-only',
      error: 'Thiết bị chỉ hỗ trợ thông báo khi mở trình duyệt (hãy cài app lên màn hình chính).',
    };
  }
}

/**
 * Tự động đồng bộ ngầm đăng ký Push khi hội viên đăng nhập lại hoặc máy chủ khởi động lại
 * (chỉ chạy khi người dùng đã cấp quyền Notification trước đó, không làm phiền popup).
 */
export async function syncExistingPushSubscription(): Promise<void> {
  if (typeof window === 'undefined' || !isPushManagerSupported()) return;
  if (Notification.permission !== 'granted') return;
  const idToken = await getFirebaseIdToken();
  if (!idToken) return;
  await subscribeDeviceToWebPush().catch(() => undefined);
}

export async function unsubscribeDeviceFromWebPush(): Promise<boolean> {
  if (typeof window === 'undefined' || !isPushManagerSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = await reg?.pushManager?.getSubscription();
    const endpoint = sub?.endpoint || lastSubscribedEndpoint;
    const idToken = await getFirebaseIdToken();
    if (endpoint && idToken) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ endpoint }),
      }).catch(() => undefined);
    }
    if (sub) {
      await sub.unsubscribe().catch(() => undefined);
    }
    lastSubscribedEndpoint = null;
    notifyPushStatusListeners();
    return true;
  } catch {
    return false;
  }
}

/**
 * Gửi yêu cầu tới máy chủ VinClub để đẩy Web Push mã hóa trực tiếp tới điện thoại của người nhận
 * (hoạt động cả khi người nhận đã tắt ứng dụng hoàn toàn).
 */
export async function dispatchServerWebPush(
  payload: ServerWebPushPayload,
): Promise<{ ok: boolean; delivered: number }> {
  try {
    const idToken = await getFirebaseIdToken();
    if (!idToken) return { ok: false, delivered: 0 };

    const safeImage =
      payload.image &&
      !payload.image.startsWith('data:') &&
      (payload.image.startsWith('/') || payload.image.startsWith('https://'))
        ? payload.image
        : undefined;

    const res = await fetch('/api/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        targetUserId: payload.targetUserId,
        title: payload.title,
        body: payload.body,
        tag: payload.tag,
        url: payload.url,
        action: payload.action ?? 'notifications',
        ...(safeImage ? { image: safeImage } : {}),
        ...(typeof payload.unreadCount === 'number' ? { unreadCount: payload.unreadCount } : {}),
      }),
    });

    if (!res.ok) return { ok: false, delivered: 0 };
    const data = (await res.json()) as { ok?: boolean; delivered?: number };
    return { ok: Boolean(data.ok), delivered: Number(data.delivered || 0) };
  } catch {
    return { ok: false, delivered: 0 };
  }
}

/**
 * Gửi thử thông báo Web Push từ máy chủ sau N giây (mặc định 5 giây) để người dùng có thể
 * thoát app hoặc khóa màn hình điện thoại và kiểm chứng thông báo tự động hiện ra ngoài màn hình.
 */
export async function sendTestBackgroundPush(
  delaySeconds = 5,
): Promise<{ ok: boolean; scheduled?: boolean; delaySeconds?: number; error?: string }> {
  try {
    const idToken = await getFirebaseIdToken();
    if (!idToken) {
      return { ok: false, error: 'Vui lòng đăng nhập tài khoản trước khi gửi thử thông báo.' };
    }
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        delaySeconds,
        title: 'VinClub · Thông báo biến động số dư',
        body: 'Thiết bị của bạn đã kết nối thông báo nền thành công — mọi biến động số dư và dự án mới sẽ tự động hiện trên màn hình khóa.',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      scheduled?: boolean;
      delaySeconds?: number;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Chưa gửi được thông báo thử nghiệm.' };
    }
    return {
      ok: true,
      scheduled: Boolean(data.scheduled),
      delaySeconds: data.delaySeconds ?? delaySeconds,
    };
  } catch {
    return { ok: false, error: 'Không thể kết nối máy chủ thông báo đẩy.' };
  }
}

/**
 * Gửi thông báo hệ thống cục bộ qua Service Worker (dùng khi trang vẫn đang mở / chạy nền).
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
  const action = payload.action || 'notifications';
  const url = payload.url || (action === 'cskh' ? '/?open=cskh' : '/?open=notifications');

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
