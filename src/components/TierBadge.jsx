import { useId } from 'react';
import { getTier, WING_PATH } from '../data/tiers.js';

// Ngôi sao 4 cánh, vẽ quanh gốc toạ độ.
const STAR = 'M0-10Q1.500-1.500 10 0 1.500 1.500 0 10-1.500 1.500-10 0-1.500-1.500 0-10z';
const SPARKLES = [
  { x: 50, y: 30, scale: 1, delay: '0s' },
  { x: 60, y: 78, scale: 1.2, delay: '-0.9s' },
  { x: 26, y: 60, scale: 0.7, delay: '-1.7s' },
];

/** tier: 'member' | 'gold' | 'platinum' | 'diamond'. onDark: dùng tông sáng khi đặt trên nền tối. */
export default function TierBadge({ tier, onDark = false }) {
  const id = useId();
  const { label, badge } = getTier(tier);
  const { rim, sparkle } = badge;
  const colors = (onDark && badge.onDark) || badge.colors;

  return (
    <svg
      role="img"
      aria-label={`Hạng ${label}`}
      data-tier={tier}
      viewBox="0 4 90 92"
      className="size-6 shrink-0 overflow-visible drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]"
    >
      <defs>
        <linearGradient id={id} x1="0.2" y1="0" x2="0.8" y2="1">
          {colors.map((color, i) => (
            <stop key={color} offset={i / (colors.length - 1)} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <path d={WING_PATH} fill={`url(#${id})`} stroke={rim} strokeWidth={rim && 3.5} strokeLinejoin="round" />
      {sparkle &&
        SPARKLES.map(({ x, y, scale, delay }) => (
          <g key={delay} transform={`translate(${x} ${y}) scale(${scale})`}>
            <path d={STAR} fill="#fff" className="animate-twinkle" style={{ animationDelay: delay }} />
          </g>
        ))}
    </svg>
  );
}
