import { useEffect, type ComponentProps } from 'react';
import { RefreshCw } from 'lucide-react';
import AdminPortal from '../components/AdminPortal';
import type { Account } from '../hooks/useAccount';

interface AdminAppPageProps {
  account: Account;
  serverCronStatus: ComponentProps<typeof AdminPortal>['serverCronStatus'];
  updatingVersion: boolean;
  deferredUpdateReady: boolean;
  onApplyUpdateNow: () => void;
  toast: { id: number; text: string } | null;
  onNotify: (text: string) => void;
  onSwitchToMemberApp: () => void;
  onLogout: () => void;
}

/**
 * Trang Quản trị viên VinClub hoàn toàn tách biệt (/admin).
 * Không gắn cây giao diện hội viên (Trang chủ, BottomNav, Thẻ, CSKH) bên dưới.
 */
export default function AdminAppPage({
  account,
  serverCronStatus,
  updatingVersion,
  deferredUpdateReady,
  onApplyUpdateNow,
  toast,
  onNotify,
  onSwitchToMemberApp,
  onLogout,
}: AdminAppPageProps) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'VinClub Admin — Cổng Quản trị viên';
    return () => {
      document.title = previousTitle || 'VinClub — Đặc quyền hội viên';
    };
  }, []);

  return (
    <div className="fixed inset-0 flex w-full flex-col overflow-hidden bg-[#f4f6f9] font-sans text-slate-900">
      {!account.isRealtimeOnline && (
        <div className="z-[94] shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900 shadow-xs">
          Mất kết nối mạng — mọi thao tác quản trị sẽ tự đồng bộ khi có mạng trở lại.
        </div>
      )}

      {(updatingVersion || deferredUpdateReady) && (
        <div
          role="status"
          aria-live="polite"
          className="z-[96] flex shrink-0 items-center justify-center gap-2 border-b border-emerald-200 bg-emerald-600 px-4 py-2 text-center text-xs font-semibold text-white shadow-sm"
        >
          <RefreshCw size={13} className="animate-spin" />
          <span>
            {updatingVersion
              ? 'Đang tự động cập nhật phiên bản VinClub Admin mới nhất...'
              : 'Đã có bản cập nhật mới — áp dụng ngay khi bạn hoàn tất thao tác.'}
          </span>
          {deferredUpdateReady && !updatingVersion && (
            <button
              type="button"
              onClick={onApplyUpdateNow}
              className="rounded-lg bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-white/30"
            >
              Cập nhật ngay
            </button>
          )}
        </div>
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AdminPortal
          open
          standalone
          account={account}
          serverCronStatus={serverCronStatus}
          onClose={onSwitchToMemberApp}
          onLogout={onLogout}
          onNotify={onNotify}
        />
      </div>

      <div
        role="status"
        className="pointer-events-none fixed inset-x-6 bottom-6 z-[110] flex justify-center"
      >
        {toast && (
          <span
            key={toast.id}
            className="animate-rise rounded-2xl bg-slate-900/92 px-4 py-2.5 text-center text-sm text-white shadow-lg"
          >
            {toast.text}
          </span>
        )}
      </div>
    </div>
  );
}
