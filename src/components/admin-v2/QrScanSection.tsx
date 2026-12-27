import { Bookmark, Camera, ImagePlus, QrCode, Upload } from 'lucide-react';
import type { QrStudioInitialIntent } from './QrStudioView';
import type { AppLanguage } from './types';

interface QrScanSectionProps {
  language: AppLanguage;
  onOpenQrStudio: (intent?: QrStudioInitialIntent) => void;
}

const TEXT = {
  vi: {
    title: 'Quét & Thay mã QR vào ảnh',
    body: 'Quét mã ngân hàng bằng camera hoặc tải ảnh lên, tự động gắn vào ảnh nền, chỉnh chữ và tải ảnh PNG ngay trong trang quản trị.',
    scan: 'Quét bằng camera',
    upload: 'Tải ảnh mã lên',
    background: 'Đổi ảnh nền',
    saved: 'Danh sách đã lưu',
    openStudio: 'Mở xưởng QR đầy đủ',
  },
  en: {
    title: 'Scan & Replace QR on Image',
    body: 'Scan bank QR codes by camera or image upload, place them on custom templates, edit details, and export PNG right inside Admin.',
    scan: 'Scan with camera',
    upload: 'Upload QR image',
    background: 'Change background',
    saved: 'Saved list',
    openStudio: 'Open full QR studio',
  },
} satisfies Record<AppLanguage, Record<string, string>>;

function ViewfinderMark({ className }: { className?: string }) {
  const finders = [
    [24, 24],
    [66, 24],
    [24, 66],
  ];
  const modules = [
    [57, 27],
    [57, 39],
    [27, 57],
    [39, 57],
    [57, 57],
    [69, 57],
    [81, 63],
    [63, 69],
    [75, 75],
    [57, 81],
    [69, 87],
    [87, 81],
    [87, 57],
    [51, 51],
  ];
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true" fill="none">
      <path
        d="M6 32V18A12 12 0 0 1 18 6h14M88 6h14a12 12 0 0 1 12 12v14M114 88v14a12 12 0 0 1-12 12H88M32 114H18a12 12 0 0 1-12-12V88"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
      {finders.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect
            x={x + 2.5}
            y={y + 2.5}
            width="25"
            height="25"
            rx="5"
            stroke="currentColor"
            strokeWidth="5"
          />
          <rect x={x + 10} y={y + 10} width="10" height="10" rx="2" fill="currentColor" />
        </g>
      ))}
      {modules.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="6" height="6" rx="1" fill="currentColor" />
      ))}
    </svg>
  );
}

export function QrScanSection({ language, onOpenQrStudio }: QrScanSectionProps) {
  const t = TEXT[language];

  const secondaryBtn =
    'min-h-[46px] px-3.5 rounded-2xl bg-white/14 hover:bg-white/22 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

  return (
    <section
      aria-labelledby="admin-qr-title"
      className="rounded-[28px] bg-[#584CF4] text-white p-5 sm:p-7 xl:flex xl:items-center xl:gap-8 shadow-[0_14px_38px_rgba(88,76,244,0.28)]"
    >
      <div className="flex items-center gap-5 xl:contents">
        <ViewfinderMark className="w-[82px] h-[82px] sm:w-[96px] sm:h-[96px] xl:w-32 xl:h-32 shrink-0 order-last xl:order-first text-white/95" />
        <div className="flex-1 min-w-0">
          <h2 id="admin-qr-title" className="text-xl sm:text-2xl font-extrabold tracking-tight text-balance">
            {t.title}
          </h2>
          <p className="mt-1.5 text-sm text-white/90 max-w-[48ch] leading-relaxed">{t.body}</p>
          <button
            type="button"
            onClick={() => onOpenQrStudio()}
            className="mt-3.5 min-h-[40px] px-3.5 rounded-xl bg-black/20 hover:bg-black/30 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer touch-manipulation whitespace-nowrap"
          >
            <QrCode className="w-4 h-4" aria-hidden="true" />
            <span>{t.openStudio}</span>
          </button>
        </div>
      </div>

      <div className="mt-5 xl:mt-0 grid grid-cols-2 gap-2.5 xl:w-[340px] xl:shrink-0">
        <button
          type="button"
          onClick={() => onOpenQrStudio('camera')}
          className="col-span-2 min-h-[54px] px-5 rounded-2xl bg-white hover:bg-[#ECEAFF] active:scale-[0.99] text-[#3A2FD0] text-sm sm:text-base font-bold flex items-center justify-center gap-2.5 transition-all cursor-pointer touch-manipulation whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Camera className="w-5 h-5" aria-hidden="true" />
          <span>{t.scan}</span>
        </button>

        <button type="button" onClick={() => onOpenQrStudio('upload')} className={secondaryBtn}>
          <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t.upload}</span>
        </button>

        <button type="button" onClick={() => onOpenQrStudio('background')} className={secondaryBtn}>
          <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t.background}</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenQrStudio('saved')}
          className="col-span-2 min-h-[44px] px-4 rounded-2xl bg-white/10 hover:bg-white/18 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Bookmark className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.saved}</span>
        </button>
      </div>
    </section>
  );
}
