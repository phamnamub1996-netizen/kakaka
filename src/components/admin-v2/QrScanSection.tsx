import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import type { AppLanguage } from './types';

/** Entry points understood by the standalone app in public/qr-studio. */
type StudioView = 'camera' | 'anh-nen' | 'danh-sach';

const STUDIO_URL = '/qr-studio/index.html';

const TEXT = {
  vi: {
    title: 'Quét mã QR',
    body: 'Quét mã ngân hàng, gắn vào ảnh nền có sẵn rồi tải ảnh về.',
    scan: 'Quét bằng camera',
    background: 'Chọn ảnh nền',
    saved: 'Danh sách đã lưu',
    openApp: 'Mở ứng dụng QR đầy đủ',
    close: 'Đóng',
  },
  en: {
    title: 'Scan a QR code',
    body: 'Scan a bank code, place it on your background image, then download it.',
    scan: 'Scan with camera',
    background: 'Choose background',
    saved: 'Saved list',
    openApp: 'Open full QR app',
    close: 'Close',
  },
} satisfies Record<AppLanguage, Record<string, string>>;

/** Viewfinder framing a QR code's three finder squares. */
function ViewfinderMark({ className }: { className?: string }) {
  const finders = [
    [24, 24],
    [66, 24],
    [24, 66],
  ];
  const modules = [
    [57, 27], [57, 39], [27, 57], [39, 57], [57, 57], [69, 57], [81, 63],
    [63, 69], [75, 75], [57, 81], [69, 87], [87, 81], [87, 57], [51, 51],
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
          <rect x={x + 2.5} y={y + 2.5} width="25" height="25" rx="5" stroke="currentColor" strokeWidth="5" />
          <rect x={x + 10} y={y + 10} width="10" height="10" rx="2" fill="currentColor" />
        </g>
      ))}
      {modules.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="6" height="6" rx="1" fill="currentColor" />
      ))}
    </svg>
  );
}

export function QrScanSection({ language }: { language: AppLanguage }) {
  const t = TEXT[language];
  const [view, setView] = useState<StudioView | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Native modal dialog: traps focus, closes on Escape, returns focus to the button.
  useEffect(() => {
    if (view) dialogRef.current?.showModal();
  }, [view]);

  const secondary =
    'min-h-[48px] px-3 sm:px-4 rounded-2xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold transition-colors cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

  return (
    <>
      <section
        aria-labelledby="admin-qr-title"
        className="rounded-[28px] bg-[#584CF4] text-white p-5 sm:p-7 xl:flex xl:items-center xl:gap-8"
      >
        <div className="flex items-center gap-5 xl:contents">
          <ViewfinderMark className="w-[88px] h-[88px] xl:w-36 xl:h-36 shrink-0 order-last xl:order-first" />
          <div className="flex-1 min-w-0">
            <h2 id="admin-qr-title" className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {t.title}
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-white/90 max-w-[42ch] text-balance">{t.body}</p>
          </div>
        </div>

        <div className="mt-5 xl:mt-0 grid grid-cols-2 gap-2.5 xl:w-[320px] xl:shrink-0">
          <button
            type="button"
            onClick={() => setView('camera')}
            className="col-span-2 min-h-[56px] px-5 rounded-2xl bg-white hover:bg-[#ECEAFF] text-[#3A2FD0] text-base font-bold flex items-center justify-center gap-2.5 transition-colors cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Camera className="w-5 h-5" aria-hidden="true" />
            {t.scan}
          </button>
          <button type="button" onClick={() => setView('anh-nen')} className={secondary}>
            {t.background}
          </button>
          <button type="button" onClick={() => setView('danh-sach')} className={secondary}>
            {t.saved}
          </button>
          <a
            href="/qr-studio/index.html"
            target="_blank"
            rel="noopener"
            className="col-span-2 min-h-[48px] px-4 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold flex items-center justify-center transition-colors touch-manipulation focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {t.openApp}
          </a>
        </div>
      </section>

      {view && (
        <dialog
          ref={dialogRef}
          onClose={() => setView(null)}
          aria-label={t.title}
          className="m-auto w-full h-dvh max-w-none max-h-none md:w-[min(1120px,94vw)] md:h-[92dvh] md:rounded-[28px] overflow-hidden bg-[#191930] text-white backdrop:bg-black/70"
        >
          <div className="h-full flex flex-col pt-[env(safe-area-inset-top,0px)]">
            <div className="flex items-center justify-between gap-4 pl-5 pr-3 py-2 border-b border-white/10 shrink-0">
              <p className="text-base font-bold truncate">{t.title}</p>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-[44px] px-4 rounded-2xl bg-[#2B2C4D] hover:bg-[#373963] text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer touch-manipulation shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                {t.close}
              </button>
            </div>
            {/* Unmounted on close, which also releases the camera. */}
            <iframe
              src={`${STUDIO_URL}#${view}`}
              title={t.title}
              allow="camera"
              className="flex-1 w-full min-h-0 border-0"
            />
          </div>
        </dialog>
      )}
    </>
  );
}
