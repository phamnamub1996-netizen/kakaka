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
      className="fixed inset-0 z-[95] flex flex-col bg-[#0d050c] pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-[#fdf2f8]"
    >
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-rose-300/15 bg-[#140712] px-3 sm:px-5">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-rose-300/20 bg-rose-950/60 px-3 text-[12.5px] font-semibold text-rose-100 transition hover:bg-rose-900/70 active:scale-95"
        >
          <ArrowLeft size={15} />
          <span>Quay lại</span>
        </button>

        <div className="flex items-center gap-1.5 text-[13px] font-semibold tracking-wide text-rose-100">
          <Sparkles size={14} className="text-amber-300" />
          <span>Trái Tim Pha Lê 3D</span>
        </div>

        <span className="w-[82px]" aria-hidden="true" />
      </header>

      <iframe
        src="/crystal-heart/index.html"
        title="Trái Tim Pha Lê 3D"
        allow="autoplay; fullscreen"
        className="min-h-0 w-full flex-1 border-0 bg-[#0d050c]"
      />
    </div>
  );
}
