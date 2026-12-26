import { useEffect } from 'react';
import { ArrowLeft, Sparkles } from 'lucide-react';

interface CrystalHeartModalProps {
  onClose: () => void;
}

/**
 * Trang tách biệt hoàn toàn cho dự án "Trái Tim Pha Lê 3D".
 * Chạy gói build độc lập (/crystal-heart/index.html) trong iframe để không ảnh hưởng
 * đến mã nguồn, CSS, Three.js hay trạng thái của ứng dụng chính.
 */
export default function CrystalHeartModal({ onClose }: CrystalHeartModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Trái Tim Pha Lê 3D"
      className="fixed inset-0 z-[95] flex h-dvh w-screen items-center justify-center overflow-hidden overscroll-none bg-[#070207] text-[#fdf2f8] sm:p-4"
    >
      {/* Khung cố định theo kích thước màn hình điện thoại, khóa kín viền và trên dưới */}
      <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden overscroll-none bg-[#0d050c] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] sm:h-[min(100dvh-2rem,844px)] sm:rounded-[28px] sm:border sm:border-rose-300/20 sm:p-0 sm:shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-rose-300/15 bg-[#140712] px-3 sm:h-12 sm:px-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-rose-300/20 bg-rose-950/60 px-2.5 text-[12px] font-semibold whitespace-nowrap text-rose-100 transition hover:bg-rose-900/70 active:scale-95 sm:h-8.5 sm:px-3 sm:text-[12.5px]"
          >
            <ArrowLeft size={14} className="shrink-0" />
            <span>Quay lại</span>
          </button>

          <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold tracking-wide text-rose-100 sm:text-[13px]">
            <Sparkles size={13.5} className="shrink-0 text-amber-300" />
            <span className="truncate">Trái Tim Pha Lê 3D</span>
          </div>

          <span className="w-[68px] shrink-0 sm:w-[74px]" aria-hidden="true" />
        </header>

        <iframe
          src="/crystal-heart/index.html"
          title="Trái Tim Pha Lê 3D"
          allow="autoplay; fullscreen"
          scrolling="no"
          className="block min-h-0 w-full flex-1 overflow-hidden border-0 bg-[#0d050c]"
        />
      </div>
    </div>
  );
}
