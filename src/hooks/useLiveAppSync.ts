import { useCallback, useEffect, useRef, useState } from 'react';
import { registerAppServiceWorker } from '../lib/pwaPush';

export interface ServerDailyInterestCronStatus {
  timezone: string;
  cutoffHour: number;
  lastRunDate: string | null;
  lastRunAt: number | null;
  lastSummary: {
    dateKey: string;
    creditedCount: number;
    alreadyProcessedCount: number;
    skippedCount: number;
    failedCount: number;
    totalInterestPaid: number;
  } | null;
}

export interface LiveAppVersionPayload {
  version: string;
  serverTime: number;
  dailyInterestCron?: ServerDailyInterestCronStatus;
}

export interface LiveAppSyncState {
  currentVersion: string | null;
  updatingVersion: boolean;
  deferredUpdateReady: boolean;
  serverCronStatus: ServerDailyInterestCronStatus | null;
  applyUpdateNow: () => void;
}

const POLL_INTERVAL_MS = 25_000;

function isUserActivelyTyping(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(el.isContentEditable);
}

/**
 * Tự động theo dõi phiên bản ứng dụng theo thời gian thực qua `/api/version` & Service Worker.
 * Khi có bản cập nhật mới từ máy chủ, ứng dụng tự động áp dụng ngay mà người dùng không cần bấm tải lại trang.
 */
export function useLiveAppSync(): LiveAppSyncState {
  const initialVersionRef = useRef<string | null>(null);
  const reloadScheduledRef = useRef(false);
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [updatingVersion, setUpdatingVersion] = useState(false);
  const [deferredUpdateReady, setDeferredUpdateReady] = useState(false);
  const [serverCronStatus, setServerCronStatus] =
    useState<ServerDailyInterestCronStatus | null>(null);

  const performSeamlessReload = useCallback(() => {
    if (reloadScheduledRef.current) return;
    reloadScheduledRef.current = true;
    setUpdatingVersion(true);
    setDeferredUpdateReady(false);

    // Xóa cache cũ nếu còn và chuyển sang bản mới mượt mà sau 900ms để hiển thị thông báo ngắn.
    window.setTimeout(() => {
      try {
        if ('caches' in window) {
          void caches
            .keys()
            .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
            .finally(() => {
              window.location.reload();
            });
          return;
        }
      } catch {
        // Bỏ qua lỗi cache API
      }
      window.location.reload();
    }, 900);
  }, []);

  const triggerUpdateIfSafe = useCallback(() => {
    if (reloadScheduledRef.current) return;
    if (isUserActivelyTyping()) {
      setDeferredUpdateReady(true);
      return;
    }
    performSeamlessReload();
  }, [performSeamlessReload]);

  const apiUnavailableRef = useRef(false);

  const checkServerVersion = useCallback(async () => {
    if (typeof window === 'undefined' || apiUnavailableRef.current) return;
    try {
      const res = await fetch(`/api/version?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        apiUnavailableRef.current = true;
        return;
      }
      const data = (await res.json()) as LiveAppVersionPayload;
      if (data.dailyInterestCron) {
        setServerCronStatus(data.dailyInterestCron);
      }
      if (!data.version || typeof data.version !== 'string') return;

      if (!initialVersionRef.current) {
        initialVersionRef.current = data.version;
        setCurrentVersion(data.version);
        return;
      }

      if (data.version !== initialVersionRef.current) {
        setCurrentVersion(data.version);
        triggerUpdateIfSafe();
      }
    } catch {
      // Mạng tạm gián đoạn hoặc deploy dạng Static SPA (Vercel) không có /api/version
      apiUnavailableRef.current = true;
    }
  }, [triggerUpdateIfSafe]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    let swReg: ServiceWorkerRegistration | null = null;
    let hadController = Boolean(navigator.serviceWorker?.controller);

    void registerAppServiceWorker().then((reg) => {
      swReg = reg;
    });

    const onControllerChange = () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      triggerUpdateIfSafe();
    };

    navigator.serviceWorker?.addEventListener('controllerchange', onControllerChange);
    void checkServerVersion();

    const intervalId = window.setInterval(() => {
      void checkServerVersion();
      void swReg?.update().catch(() => undefined);
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkServerVersion();
        void swReg?.update().catch(() => undefined);
      }
    };

    const onOnline = () => {
      void checkServerVersion();
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange);
    };
  }, [checkServerVersion, triggerUpdateIfSafe]);

  // Nếu người dùng đang gõ chữ lúc có bản mới, tự động cập nhật ngay khi rời ô nhập liệu.
  useEffect(() => {
    if (!deferredUpdateReady) return undefined;
    const onFocusOut = () => {
      window.setTimeout(() => {
        if (!isUserActivelyTyping()) {
          performSeamlessReload();
        }
      }, 450);
    };
    document.addEventListener('focusout', onFocusOut);
    return () => document.removeEventListener('focusout', onFocusOut);
  }, [deferredUpdateReady, performSeamlessReload]);

  return {
    currentVersion,
    updatingVersion,
    deferredUpdateReady,
    serverCronStatus,
    applyUpdateNow: performSeamlessReload,
  };
}
