import { useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Download,
  PlusSquare,
  Send,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import {
  clearDeferredInstallPrompt,
  getBackgroundPushStatus,
  getDeferredInstallPrompt,
  initPwaInstallCapture,
  isIosDevice,
  isStandaloneMode,
  registerAppServiceWorker,
  sendSystemPushNotification,
  sendTestBackgroundPush,
  subscribeDeviceToWebPush,
  subscribePushStatusChange,
  subscribePwaInstallState,
  type BackgroundPushStatus,
  type BeforeInstallPromptEvent,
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
  const [pushStatus, setPushStatus] = useState<BackgroundPushStatus>('default');
  const [guideOpen, setGuideOpen] = useState(false);
  const [requestingPush, setRequestingPush] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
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

    const syncPushState = () => {
      setInstalled(isStandaloneMode());
      void getBackgroundPushStatus().then(setPushStatus);
    };

    const unsubscribeInstall = subscribePwaInstallState(syncInstallState);
    const unsubscribePush = subscribePushStatusChange(syncPushState);

    const onAppInstalled = () => {
      setInstalled(true);
      clearDeferredInstallPrompt();
      setGuideOpen(false);
      syncPushState();
      onNotify?.('Đã cài ứng dụng VinClub lên màn hình chính thành công!');
    };

    syncInstallState();
    syncPushState();
    window.addEventListener('appinstalled', onAppInstalled);
    document.addEventListener('visibilitychange', syncPushState);

    return () => {
      unsubscribeInstall();
      unsubscribePush();
      window.removeEventListener('appinstalled', onAppInstalled);
      document.removeEventListener('visibilitychange', syncPushState);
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
    if (pushStatus === 'ios-needs-install') {
      setGuideOpen(true);
      onNotify?.('Trên iPhone/iPad, hãy thêm VinClub vào màn hình chính trước để nhận thông báo ra màn hình khóa.');
      return;
    }

    setRequestingPush(true);
    try {
      const result = await subscribeDeviceToWebPush();
      setPushStatus(result.status);
      if (result.ok && result.status === 'subscribed') {
        await sendSystemPushNotification({
          title: 'VinClub · Đã bật thông báo màn hình khóa',
          body: 'Thông báo biến động số dư, dự án mới và CSKH sẽ tự động gửi ra điện thoại ngay cả khi tắt app.',
          tag: 'vinclub-push-welcome',
          action: 'notifications',
          url: '/?open=notifications',
        });
        onNotify?.('Đã bật thông báo đẩy nền thành công!');
      } else if (result.status === 'ios-needs-install') {
        setGuideOpen(true);
        onNotify?.(
          result.error ||
            'Trên iPhone/iPad, hãy thêm VinClub vào màn hình chính trước để bật thông báo đẩy.',
        );
      } else if (result.error) {
        onNotify?.(result.error);
      }
    } finally {
      setRequestingPush(false);
    }
  };

  const handleTestBackgroundPush = async () => {
    if (testingPush) return;
    setTestingPush(true);
    try {
      const res = await sendTestBackgroundPush(5);
      if (res.ok) {
        onNotify?.(
          'Sẽ gửi thông báo sau 5 giây — hãy thoát ứng dụng hoặc khóa màn hình để kiểm tra!',
        );
      } else {
        onNotify?.(res.error || 'Chưa thể gửi thử thông báo nền.');
      }
    } finally {
      setTestingPush(false);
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

  const pushEnabled = pushStatus === 'subscribed';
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
                Thông báo tự động ra màn hình điện thoại
              </p>
              <p className="mt-0.5 text-[clamp(0.72rem,3.1vw,0.78rem)] leading-snug text-muted">
                Nhận ngay biến động số dư, dự án sắp mở &amp; tin nhắn CSKH mà không cần mở ứng dụng.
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
              onClick={() => void handleEnablePush()}
              className="inline-flex min-h-[40px] w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border border-brand/25 bg-white px-3 py-2 text-center text-[clamp(0.76rem,3.3vw,0.82rem)] font-semibold text-brand-deep transition hover:bg-mint/40 active:scale-[0.98] disabled:opacity-60 sm:w-auto sm:flex-1"
            >
              <BellRing size={14} strokeWidth={2.1} className="shrink-0 text-brand" />
              <span className="truncate">
                {requestingPush ? 'Đang kích hoạt...' : 'Bật thông báo màn hình khóa'}
              </span>
            </button>
          ) : (
            <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-1">
              <span className="inline-flex min-h-[40px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-[clamp(0.74rem,3.2vw,0.8rem)] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <CheckCircle2 size={14} className="shrink-0" />
                <span className="truncate">Đã bật thông báo nền</span>
              </span>
              <button
                type="button"
                disabled={testingPush}
                onClick={() => void handleTestBackgroundPush()}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-brand/25 bg-white px-3 py-2 text-[12.5px] font-semibold text-brand-deep transition hover:bg-mint/40 active:scale-[0.98] disabled:opacity-60"
              >
                <Send size={13} className="shrink-0 text-brand" />
                <span>{testingPush ? 'Đang hẹn...' : 'Thử (5s)'}</span>
              </button>
            </div>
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
                      Mở biểu tượng VinClub &amp; bật Thông báo màn hình khóa{' '}
                      <Bell size={13} className="mb-0.5 inline" />
                    </p>
                    <p className="mt-0.5 text-[12px] text-emerald-800/80">
                      iOS sẽ tự động đẩy thông báo biến động số dư, dự án mới và CSKH trực tiếp ra màn hình khóa kể cả khi tắt app.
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
