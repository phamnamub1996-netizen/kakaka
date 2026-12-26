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
      className="fixed inset-0 z-[95] flex h-[100dvh] w-screen items-center justify-center overflow-hidden overscroll-none bg-[#070207] text-[#fdf2f8] sm:p-4"
    >
      {/* Khung mobile-first 100dvh tôn trọng vùng an toàn tai thỏ / Dynamic Island */}
      <div className="relative flex h-full w-full max-w-[430px] flex-col justify-between overflow-hidden overscroll-none bg-[#0d050c] pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] sm:h-[min(100dvh-2rem,844px)] sm:rounded-[28px] sm:border sm:border-rose-300/20 sm:p-0 sm:shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        <header className="flex min-h-[48px] shrink-0 items-center justify-between gap-2 border-b border-rose-300/15 bg-[#140712] px-3 sm:px-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-rose-300/25 bg-rose-950/70 px-3 text-[12px] font-semibold whitespace-nowrap text-rose-100 transition hover:bg-rose-900/75 active:scale-95"
          >
            <ArrowLeft size={14} className="shrink-0" />
            <span>Quay lại</span>
          </button>

          <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold tracking-wide text-rose-100 sm:text-[13px]">
            <Sparkles size={13.5} className="shrink-0 text-amber-300" />
            <span className="truncate">Trái Tim Pha Lê 3D</span>
          </div>

          <span className="w-[74px] shrink-0" aria-hidden="true" />
        </header>

        {/* Sân khấu 3D cô lập cử chỉ: aspect-ratio 3/4, max-height 68dvh, touch-action: none, overscroll-behavior: contain */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-3 py-3 sm:px-4">
          <div
            className="relative mx-auto w-full overflow-hidden rounded-2xl border border-rose-300/25 bg-[#0d050c] shadow-[0_18px_56px_rgba(244,63,94,0.2)]"
            style={{
              aspectRatio: '3 / 4',
              maxHeight: '68dvh',
              maxWidth: 'min(100%, calc(68dvh * 0.75))',
              touchAction: 'none',
              overscrollBehavior: 'contain',
            }}
          >
            <iframe
              src="/crystal-heart/index.html"
              title="Trái Tim Pha Lê 3D"
              allow="autoplay; fullscreen"
              scrolling="no"
              className="block size-full overflow-hidden border-0 bg-[#0d050c]"
              style={{
                touchAction: 'none',
                overscrollBehavior: 'contain',
              }}
            />
          </div>

          <p className="mt-3 text-center text-[clamp(0.68rem,2.9vw,0.76rem)] leading-snug text-rose-200/80">
            Kéo 1 ngón để xoay 3D · Chạm trái tim mở bài thơ · 2 ngón thu phóng
          </p>
        </div>
      </div>
    </div>
  );
}
