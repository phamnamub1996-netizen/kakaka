import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';

const THEME_WAVE_ART = '/assets/aistudio/0B1E7CB3-9131-453B-8E4D-CC8333EAD6C7_4205455e.jpeg';

interface SubPageProps {
  title: string;
  onBack: () => void;
  action?: ReactNode;
  children: ReactNode;
}

/** Khung chung của các trang con. Phủ lên trang Cá nhân nên quay lại vẫn đúng vị trí cuộn cũ. */
export default function SubPage({ title, onBack, action, children }: SubPageProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    headingRef.current?.focus();
    return () => previous?.focus();
  }, []);

  return (
    <div
      className="absolute inset-0 z-50 flex animate-rise flex-col bg-canvas"
      onKeyDown={(event) => event.key === 'Escape' && !event.defaultPrevented && onBack()}
    >
      <header className="relative shrink-0 overflow-hidden bg-ocean-gradient px-2 pt-3.5 pb-2 text-white sm:px-4">
        <img src={THEME_WAVE_ART} alt="" className="absolute inset-0 size-full object-cover object-center opacity-90" />
        <div className="absolute inset-0 bg-linear-to-r from-[#083a56]/70 via-[#06697f]/45 to-[#0bb8c4]/25" />
        <div className="relative mx-auto flex w-full max-w-4xl items-center">
          <button type="button" aria-label="Quay lại" onClick={onBack} className="grid size-10 shrink-0 place-items-center rounded-full transition active:bg-white/15 focus-visible:outline-white">
            <ChevronLeft size={23} strokeWidth={1.85} />
          </button>
          <h1 ref={headingRef} tabIndex={-1} className="flex-1 truncate text-center text-[17px] leading-8 font-semibold outline-none">
            {title}
          </h1>
          <div className="grid h-10 min-w-10 place-items-center">{action}</div>
        </div>
      </header>
      <main className="no-scrollbar flex-1 overflow-y-auto px-4 pt-3.5 pb-10 sm:px-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">{children}</div>
      </main>
    </div>
  );
}

/** Nhóm nút chọn một trong nhiều mục. */
export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 rounded-full bg-brand/10 p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`h-9 flex-1 rounded-full text-[13px] font-medium whitespace-nowrap transition ${
            option.value === value ? 'bg-white text-brand shadow-sm' : 'text-muted'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
