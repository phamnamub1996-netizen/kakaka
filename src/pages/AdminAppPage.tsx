import { useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import AdminPortalV2 from '../components/admin-v2/AdminPortalV2';
import type { ServerCronStatus } from '../components/admin-v2/types';
import type { Account } from '../hooks/useAccount';

interface AdminAppPageProps {
  account: Account;
  serverCronStatus: ServerCronStatus | null;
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
 * Sử dụng giao diện quản trị viên mới (Dark Indigo/Emerald) kết nối trực tiếp Firestore & ANH_LEO_USER_SYNC_V1.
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
    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previousTheme = metaTheme?.getAttribute('content') ?? '#083a56';
    metaTheme?.setAttribute('content', '#191930');
    return () => {
      document.title = previousTitle || 'VinClub — Đặc quyền hội viên';
      metaTheme?.setAttribute('content', previousTheme);
    };
  }, []);

  return (
    <div className="fixed inset-0 flex w-full flex-col overflow-hidden bg-[#191930] font-sans text-white">
      {!account.isRealtimeOnline && (
        <div className="z-[94] shrink-0 border-b border-amber-400/30 bg-amber-500/15 px-4 py-2 text-center text-xs font-medium text-amber-200">
          Mất kết nối mạng — mọi thao tác quản trị sẽ tự đồng bộ khi có mạng trở lại.
        </div>
      )}

      {(updatingVersion || deferredUpdateReady) && (
        <div
          role="status"
          aria-live="polite"
          className="z-[96] flex shrink-0 items-center justify-center gap-2 border-b border-[#1BB97D]/40 bg-[#1BB97D] px-4 py-2 text-center text-xs font-semibold text-[#0E1726] shadow-sm"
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
              className="rounded-lg bg-[#0E1726]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#0E1726] hover:bg-[#0E1726]/25"
            >
              Cập nhật ngay
            </button>
          )}
        </div>
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AdminPortalV2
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
        className="pointer-events-none fixed inset-x-6 top-[calc(env(safe-area-inset-top,0px)+4.5rem)] z-[110] flex justify-center"
      >
        {toast && (
          <span
            key={toast.id}
            className="animate-rise rounded-2xl bg-[#584CF4] px-4 py-2.5 text-center text-xs font-semibold text-white shadow-xl"
          >
            {toast.text}
          </span>
        )}
      </div>
    </div>
  );
}
