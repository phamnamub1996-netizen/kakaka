import { useEffect, useState } from 'react';
import type { VietnamBank } from '../data/banks';

interface BankLogoProps {
  bank: VietnamBank;
  size?: 'sm' | 'md';
}

function EmblemGlyph({ bank }: { bank: VietnamBank }) {
  switch (bank.shape) {
    case 'leaf':
      return (
        <path
          d="M12 3.5c4.5 1.8 6.8 5.6 5.6 10.1-1 3.7-4.1 6-8.4 6.6 1.5-2.7 1.9-5.6 1.2-8.8C9.8 8.7 10.4 5.9 12 3.5Z"
          fill={bank.accent}
        />
      );
    case 'diamond':
      return (
        <g fill="none" stroke={bank.accent} strokeWidth="2.1" strokeLinejoin="round">
          <path d="M12 4.5 19 12l-7 7.5L5 12l7-7.5Z" />
          <path d="M12 8.5 15.5 12 12 15.5 8.5 12 12 8.5Z" fill={bank.accent} fillOpacity="0.28" />
        </g>
      );
    case 'triangle':
      return (
        <path
          d="M12 4.8 19.5 18.2H4.5L12 4.8Z"
          fill="none"
          stroke={bank.accent}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      );
    case 'star':
      return (
        <path
          d="M12 4.2l2.15 4.95 5.35.48-4.05 3.55 1.2 5.25L12 15.6l-4.65 2.83 1.2-5.25L4.5 9.63l5.35-.48L12 4.2Z"
          fill={bank.accent}
        />
      );
    case 'wave':
      return (
        <g fill="none" stroke={bank.accent} strokeWidth="2.2" strokeLinecap="round">
          <path d="M4.5 10c2.2-2.6 4.8-2.6 7.5 0s5.3 2.6 7.5 0" />
          <path d="M4.5 14.5c2.2-2.6 4.8-2.6 7.5 0s5.3 2.6 7.5 0" opacity="0.7" />
        </g>
      );
    case 'bars':
      return (
        <g fill={bank.accent}>
          <rect x="5" y="13" width="3" height="6" rx="1" />
          <rect x="10.5" y="9" width="3" height="10" rx="1" />
          <rect x="16" y="5" width="3" height="14" rx="1" />
        </g>
      );
    case 'shield':
      return (
        <path
          d="M12 4 18.5 6.8v4.9c0 3.9-2.8 7-6.5 8.3-3.7-1.3-6.5-4.4-6.5-8.3V6.8L12 4Z"
          fill="none"
          stroke={bank.accent}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      );
    case 'hex':
      return (
        <path
          d="M12 4.2 18.7 8v8L12 19.8 5.3 16V8L12 4.2Z"
          fill="none"
          stroke={bank.accent}
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      );
    case 'grid':
      return (
        <g fill={bank.accent}>
          <rect x="5.5" y="5.5" width="5.5" height="5.5" rx="1.2" />
          <rect x="13" y="5.5" width="5.5" height="5.5" rx="1.2" opacity="0.75" />
          <rect x="5.5" y="13" width="5.5" height="5.5" rx="1.2" opacity="0.75" />
          <rect x="13" y="13" width="5.5" height="5.5" rx="1.2" />
        </g>
      );
    case 'circle':
    default:
      return (
        <g fill="none" stroke={bank.accent} strokeWidth="2.1">
          <circle cx="12" cy="12" r="6.8" />
          <circle cx="12" cy="12" r="2.6" fill={bank.accent} />
        </g>
      );
  }
}

/** Hiển thị logo chính thức từ VietQR; tự động lùi về biểu trưng vector nếu mất mạng hoặc lỗi ảnh. */
export default function BankLogo({ bank, size = 'md' }: BankLogoProps) {
  const candidates = [bank.roundLogoUrl, bank.logoUrl].filter(
    (url, index, arr): url is string => Boolean(url) && arr.indexOf(url) === index,
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [bank.id, bank.roundLogoUrl, bank.logoUrl]);

  const activeUrl = candidates[attempt];
  const dims = size === 'sm' ? 'size-9 rounded-xl' : 'size-11 rounded-2xl';
  const svgSize = size === 'sm' ? 'size-5' : 'size-6';

  if (activeUrl) {
    return (
      <span
        className={`relative grid shrink-0 place-items-center overflow-hidden bg-white shadow-sm ring-1 ring-black/6 ${dims}`}
        aria-hidden="true"
      >
        <img
          src={activeUrl}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          draggable={false}
          onError={() => setAttempt((prev) => prev + 1)}
          className="size-full object-contain p-1"
        />
      </span>
    );
  }

  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden shadow-sm ${dims}`}
      style={{ backgroundColor: bank.primary }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className={`relative z-10 ${svgSize}`}>
        <EmblemGlyph bank={bank} />
      </svg>
      <span
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(145deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 58%)',
        }}
      />
    </span>
  );
}
