import { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Download,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import {
  clearDeferredInstallPrompt,
  getDeferredInstallPrompt,
  getNotificationPermission,
  initPwaInstallCapture,
  isIosDevice,
  isStandaloneMode,
  registerAppServiceWorker,
  requestPushPermission,
  sendSystemPushNotification,
  subscribePwaInstallState,
  type BeforeInstallPromptEvent,
  type PushPermissionState,
} from '../lib/pwaPush';

interface PwaInstallPushBarProps {
  onNotify?: (text: string) => void;
  variant?: 'settings' | 'banner';
}

const DISMISS_KEY = 'vinclub.pwaBarDismissed.v1';

export default function PwaInstallPushBar({
  onNotify,
  variant = 'settings',
}: PwaInstallPushBarProps) {
  const isSettings = variant === 'settings';
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getDeferredInstallPrompt(),
  );
  const [installed, setInstalled] = useState(() => isStandaloneMode());
  const [ios] = useState(() => isIosDevice());
  const [pushPermission, setPushPermission] = useState<PushPermissionState>(() =>
    getNotificationPermission(),
  );
  const [guideOpen, setGuideOpen] = useState(false);
  const [requestingPush, setRequestingPush] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    if (isSettings) return false;
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    initPwaInstallCapture();
    void registerAppServiceWorker();

    const syncInstallState = () => {
      setDeferredPrompt(getDeferredInstallPrompt());
      setInstalled(isStandaloneMode());
    };

    const unsubscribeInstall = subscribePwaInstallState(syncInstallState);

    const onAppInstalled = () => {
      setInstalled(true);
      clearDeferredInstallPrompt();
      setGuideOpen(false);
      onNotify?.('Đã cài ứng dụng VinClub lên màn hình chính thành công!');
    };

    const syncPermission = () => {
      setPushPermission(getNotificationPermission());
      setInstalled(isStandaloneMode());
    };

    syncInstallState();
    window.addEventListener('appinstalled', onAppInstalled);
    document.addEventListener('visibilitychange', syncPermission);

    return () => {
      unsubscribeInstall();
      window.removeEventListener('appinstalled', onAppInstalled);
      document.removeEventListener('visibilitychange', syncPermission);
    };
  }, [onNotify]);

  const handleInstallClick = async () => {
    const promptEvent = deferredPrompt ?? getDeferredInstallPrompt();
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === 'accepted') {
          setInstalled(true);
          clearDeferredInstallPrompt();
          onNotify?.('Đang thêm VinClub vào màn hình chính...');
          return;
        }
      } catch {
        // Dự phòng mở hướng dẫn cài nhanh
      }
    }
    setGuideOpen(true);
  };

  const handleEnablePush = async () => {
    if (ios && !installed && pushPermission === 'unsupported') {
      setGuideOpen(true);
      onNotify?.('Trên iPhone/iPad, hãy thêm VinClub vào màn hình chính để bật thông báo đẩy.');
      return;
    }

    setRequestingPush(true);
    try {
      const result = await requestPushPermission();
      setPushPermission(result);
      if (result === 'granted') {
        await sendSystemPushNotification({
          title: 'VinClub · Đã bật thông báo đẩy',
          body: 'Bạn sẽ nhận ngay thông báo biến động số dư và tin nhắn CSKH mới kể cả khi tắt màn hình.',
          tag: 'vinclub-push-welcome',
          action: 'notifications',
        });
        onNotify?.('Đã bật thông báo đẩy thành công!');
      } else if (result === 'denied') {
        onNotify?.(
          'Trình duyệt đang chặn thông báo. Vui lòng bật lại quyền Thông báo trong Cài đặt trình duyệt.',
        );
      } else if (result === 'unsupported') {
        setGuideOpen(true);
        onNotify?.('Hãy thêm VinClub vào màn hình chính để thiết bị hỗ trợ thông báo đẩy.');
      }
    } finally {
      setRequestingPush(false);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Bỏ qua nếu trình duyệt chặn storage
    }
  };

  const pushEnabled = pushPermission === 'granted';
  if (!isSettings && (dismissed || (installed && pushEnabled))) {
    return null;
  }

  return (
    <>
      <section
        aria-label="Cài ứng dụng và thông báo đẩy VinClub"
        className={
          isSettings
            ? 'shrink-0 overflow-hidden rounded-2xl bg-white p-4 shadow-sm'
            : 'mx-4 mt-3 overflow-hidden rounded-2xl border border-brand/15 bg-gradient-to-r from-[#f0f9fa] via-white to-[#eef7f8] p-3 shadow-xs sm:mx-auto sm:max-w-[720px]'
        }
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-deep text-white shadow-xs">
              <Smartphone size={18} strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[clamp(0.82rem,3.6vw,0.9rem)] font-bold text-brand-deep">
                Trải nghiệm VinClub như ứng dụng gốc
              </p>
              <p className="mt-0.5 text-[clamp(0.72rem,3.1vw,0.78rem)] leading-snug text-muted">
                Nhận thông báo biến động số dư &amp; tin nhắn CSKH ngay cả khi tắt màn hình.
              </p>
            </div>
          </div>
          {!isSettings && (
            <button
              type="button"
              aria-label="Ẩn gợi ý cài ứng dụng"
              onClick={handleDismiss}
              className="grid size-7 shrink-0 place-items-center rounded-full text-muted transition hover:bg-brand/10 hover:text-brand-deep"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
          {!installed ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex min-h-[40px] w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-brand-deep px-3 py-2 text-center text-[clamp(0.76rem,3.3vw,0.82rem)] font-semibold text-white shadow-xs transition hover:bg-brand active:scale-[0.98] sm:w-auto sm:flex-1"
            >
              <Download size={14} strokeWidth={2.2} className="shrink-0" />
              <span className="truncate">Thêm VinClub vào màn hình chính</span>
            </button>
          ) : (
            <span className="inline-flex min-h-[40px] w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[clamp(0.76rem,3.3vw,0.82rem)] font-semibold text-emerald-700 ring-1 ring-emerald-200 sm:w-auto sm:flex-1">
              <CheckCircle2 size={14} className="shrink-0" />
              <span className="truncate">Đã cài trên màn hình chính</span>
            </span>
          )}

          {!pushEnabled ? (
            <button
              type="button"
              disabled={requestingPush}
              onClick={handleEnablePush}
              className="inline-flex min-h-[40px] w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border border-brand/25 bg-white px-3 py-2 text-center text-[clamp(0.76rem,3.3vw,0.82rem)] font-semibold text-brand-deep transition hover:bg-mint/40 active:scale-[0.98] disabled:opacity-60 sm:w-auto sm:flex-1"
            >
              <BellRing size={14} strokeWidth={2.1} className="shrink-0 text-brand" />
              <span className="truncate">{requestingPush ? 'Đang kích hoạt...' : 'Bật thông báo đẩy'}</span>
            </button>
          ) : (
            <span className="inline-flex min-h-[40px] w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[clamp(0.76rem,3.3vw,0.82rem)] font-semibold text-emerald-700 ring-1 ring-emerald-200 sm:w-auto sm:flex-1">
              <CheckCircle2 size={14} className="shrink-0" />
              <span className="truncate">Đã bật thông báo đẩy</span>
            </span>
          )}
        </div>
      </section>

      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Hướng dẫn thêm VinClub vào màn hình chính"
          className="fixed inset-0 z-[88] flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-md animate-rise rounded-3xl bg-white p-5 text-ink shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/icon-192.png"
                  alt="Biểu tượng VinClub"
                  className="size-11 rounded-2xl border border-brand/15 object-cover shadow-xs"
                />
                <div>
                  <h3 className="text-[16px] font-bold text-brand-deep">
                    Thêm VinClub vào màn hình chính
                  </h3>
                  <p className="text-[12px] text-muted">
                    {ios ? 'Hướng dẫn nhanh trên iPhone / iPad (Safari)' : 'Hướng dẫn cài đặt nhanh 1 chạm'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng hướng dẫn"
                onClick={() => setGuideOpen(false)}
                className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-slate-100"
              >
                <X size={16} />
              </button>
            </div>

            {ios ? (
              <ol className="mt-4 space-y-2.5 text-[13px] text-slate-700">
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-deep text-[12px] font-bold text-white">
                    1
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">
                      Nhấn nút Chia sẻ <Share size={13} className="mb-0.5 inline text-brand" /> ở thanh dưới Safari
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted">
                      (Mở link VinClub bằng trình duyệt Safari trên iPhone/iPad).
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-deep text-[12px] font-bold text-white">
                    2
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">
                      Cuộn xuống chọn <PlusSquare size={13} className="mb-0.5 inline text-brand" /> &ldquo;Thêm vào Màn hình chính&rdquo;
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted">
                      Sau đó nhấn <strong>Thêm</strong> ở góc trên bên phải.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-emerald-50/70 p-3 ring-1 ring-emerald-200/70">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-600 text-[12px] font-bold text-white">
                    3
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-emerald-900">
                      Mở biểu tượng VinClub &amp; bật Thông báo đẩy <Bell size={13} className="mb-0.5 inline" />
                    </p>
                    <p className="mt-0.5 text-[12px] text-emerald-800/80">
                      iOS sẽ gửi thông báo biến động số dư và tin nhắn CSKH trực tiếp ra màn hình khóa.
                    </p>
                  </div>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-[13px] text-slate-700">
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-deep text-[12px] font-bold text-white">
                    1
                  </span>
                  <p>
                    Mở menu trình duyệt (biểu tượng <strong>⋮</strong> ở góc trên bên phải Chrome / Edge).
                  </p>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-deep text-[12px] font-bold text-white">
                    2
                  </span>
                  <p>
                    Chọn <strong>&ldquo;Cài đặt ứng dụng&rdquo;</strong> hoặc{' '}
                    <strong>&ldquo;Thêm vào màn hình chính&rdquo;</strong> → Nhấn <strong>Cài đặt</strong>.
                  </p>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-brand-deep text-[14px] font-semibold text-white transition hover:bg-brand active:scale-[0.98]"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
}
