import { useEffect, useState } from 'react';
import { Bell, Mail } from 'lucide-react';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function HeroBanner({ slides, interval = 5000, unread = '9+', unreadMail = '0', onAction }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || slides.length < 2 || reducedMotion()) return undefined;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % slides.length), interval);
    return () => clearTimeout(timer);
  }, [index, paused, slides.length, interval]);

  // Pointer enter/leave bao cả hover chuột lẫn nhấn giữ trên màn hình cảm ứng.
  return (
    <header
      className="relative h-[220px] w-full overflow-hidden bg-brand-deep sm:h-[270px] lg:h-[310px]"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      {slides.map((slide, i) => (
        <img
          key={slide.id}
          src={slide.src}
          alt={slide.alt}
          aria-hidden={i !== index}
          draggable={false}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ${
            i === index ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ))}
      <div className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/60 via-black/10 via-45% to-transparent" />

      <div className="absolute inset-x-0 top-6 px-4 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between text-white">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/IMG_1947_2786c707.png"
              alt="Logo VinClub"
              referrerPolicy="no-referrer"
              draggable={false}
              className="h-9 w-11 rounded-xl border border-[#d8b394]/55 bg-white/95 object-contain p-0.5 shadow-md shadow-black/30"
            />
            <span className="text-[21px] font-bold tracking-tight sm:text-[24px]">VinClub</span>
          </div>
        <div className="-mr-2 flex">
          <button
            type="button"
            aria-label={unread && unread !== '0' ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
            onClick={() => onAction('Thông báo')}
            className="relative grid size-11 place-items-center rounded-full transition active:scale-95 active:bg-white/15"
          >
            <Bell size={24} strokeWidth={1.75} />
            {unread && unread !== '0' && (
              <span className="absolute top-0.5 right-0 rounded-full bg-red-600 px-1.5 text-[11px] leading-[17px] font-semibold tabular-nums">
                {unread}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label={unreadMail && unreadMail !== '0' ? `Hộp thư, ${unreadMail} chưa đọc` : 'Hộp thư'}
            onClick={() => onAction('Hộp thư')}
            className="relative grid size-11 place-items-center rounded-full transition active:scale-95 active:bg-white/15"
          >
            <Mail size={24} strokeWidth={1.75} />
            {unreadMail && unreadMail !== '0' && (
              <span className="absolute top-0.5 right-0 rounded-full bg-red-600 px-1.5 text-[11px] leading-[17px] font-semibold tabular-nums">
                {unreadMail}
              </span>
            )}
          </button>
        </div>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-12 flex justify-center">
        {slides.map((slide, i) => (
          <button
            key={slide.id}
            type="button"
            aria-label={`Ảnh ${i + 1}: ${slide.alt}`}
            aria-current={i === index}
            onClick={() => setIndex(i)}
            className="px-1 py-2.5"
          >
            <span
              className={`block h-1.5 rounded-full bg-white shadow-sm transition-all ${
                i === index ? 'w-4' : 'w-1.5 opacity-60'
              }`}
            />
          </button>
        ))}
      </div>
    </header>
  );
}
