import { useId } from 'react';
import { getCard3DTheme } from '../data/card3dConfig';
import type { CardTier } from '../types';
import './CenterCardFab3D.css';

export interface CenterCardFab3DProps {
  onClick?: () => void;
  /** true khi ngăn kéo ví đang mở. */
  isActive?: boolean;
  cardTier?: CardTier;
}

/**
 * Nút thẻ 3D ở giữa thanh điều hướng:
 * - Đế đĩa hologram bên dưới tách riêng và đứng yên.
 * - Thẻ phía trên lơ lửng, xoay 360° với đúng ảnh & màu thẻ gốc (Member / Gold / Platinum / Diamond).
 */
export default function CenterCardFab3D({
  onClick,
  isActive = false,
  cardTier = 'member',
}: CenterCardFab3DProps) {
  const uid = useId().replace(/:/g, '');
  const beamGradId = `vinclub-beam-${uid}`;
  const discCoreId = `vinclub-disc-core-${uid}`;
  const discMetalId = `vinclub-disc-metal-${uid}`;

  const theme = getCard3DTheme(cardTier);

  return (
    <button
      type="button"
      aria-label={`Thẻ của tôi — ${theme.label}`}
      aria-haspopup="dialog"
      aria-expanded={isActive}
      data-active={isActive}
      onClick={onClick}
      className="card3d relative -mt-6 h-[76px] w-[74px] shrink-0 rounded-2xl min-[380px]:-mt-7 min-[380px]:h-[82px] min-[380px]:w-[82px] sm:w-[88px]"
    >
      <span aria-hidden="true" className="pointer-events-none relative block size-full">
        {/* Đế đĩa hologram bên dưới: tách riêng và đứng yên hoàn toàn, đồng bộ sắc ánh theo màu thẻ gốc. */}
        <span className="card3d-disc absolute inset-x-0 bottom-0 block h-[34px]">
          <svg
            viewBox="0 0 180 72"
            fill="none"
            className="size-full overflow-visible drop-shadow-[0_4px_10px_rgba(6,28,46,0.38)]"
          >
            <defs>
              <linearGradient id={beamGradId} x1="90" y1="0" x2="90" y2="54" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor={theme.fabDiscCore} stopOpacity="0" />
                <stop offset="55%" stopColor={theme.fabDiscStroke} stopOpacity="0.18" />
                <stop offset="100%" stopColor={theme.fabDiscCore} stopOpacity="0.46" />
              </linearGradient>
              <radialGradient id={discCoreId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={theme.fabDiscCore} stopOpacity="0.98" />
                <stop offset="45%" stopColor={theme.fabDiscStroke} stopOpacity="0.82" />
                <stop offset="82%" stopColor={theme.fabDiscStroke} stopOpacity="0.28" />
                <stop offset="100%" stopColor="#083B54" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={discMetalId} x1="18" y1="44" x2="162" y2="62" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#0a2030" />
                <stop offset="32%" stopColor="#17445f" />
                <stop offset="52%" stopColor="#0e2c40" />
                <stop offset="76%" stopColor="#1b4d6b" />
                <stop offset="100%" stopColor="#091d2b" />
              </linearGradient>
            </defs>

            <path d="M44 2 L136 2 L124 48 L56 48 Z" fill={`url(#${beamGradId})`} />
            <ellipse cx="90" cy="54" rx="74" ry="14" stroke={theme.fabDiscStroke} strokeOpacity="0.34" strokeWidth="1.2" />
            <path
              d="M24 48 C24 57.2 53.5 64.5 90 64.5 C126.5 64.5 156 57.2 156 48 L156 53.5 C156 62.7 126.5 70 90 70 C53.5 70 24 62.7 24 53.5 Z"
              fill={`url(#${discMetalId})`}
              stroke={theme.fabDiscStroke}
              strokeOpacity="0.62"
              strokeWidth="1.1"
            />
            <ellipse cx="90" cy="48" rx="66" ry="14" fill="#0b3148" stroke={theme.fabDiscStroke} strokeWidth="1.15" />
            <ellipse cx="90" cy="46.2" rx="54" ry="11" fill="#08263a" stroke={theme.fabDiscCore} strokeOpacity="0.7" strokeWidth="1" />
            <ellipse
              cx="90"
              cy="45.8"
              rx="44"
              ry="8.6"
              stroke={theme.fabDiscCore}
              strokeOpacity="0.72"
              strokeWidth="1.3"
              strokeDasharray="2 3.2"
            />
            <ellipse cx="90" cy="45.5" rx="32" ry="6.8" fill={`url(#${discCoreId})`} />
            <ellipse cx="90" cy="45.5" rx="16" ry="3.4" fill={theme.fabDiscCore} fillOpacity="0.78" />
          </svg>
        </span>

        {/* Thẻ 3D dùng ảnh & màu gốc theo hạng Member / Gold / Platinum / Diamond, lơ lửng và xoay 360° */}
        <span className="card3d-stage absolute top-0 left-1/2 h-[46px] w-[70px] -translate-x-1/2">
          <span className="card3d-tilt">
            <span className="card3d-float">
              <span className="card3d-spin">
                <span className="card3d-face card3d-face--front">
                  <span
                    className="card3d-front-shell"
                    style={{
                      background: theme.frontGradient,
                      borderColor: theme.fabBorder,
                      boxShadow: `0 6px 12px ${theme.shadowColor}, 0 0 12px ${theme.fabGlow}`,
                    }}
                  >
                    <img
                      src={theme.fullArt}
                      alt=""
                      draggable={false}
                      className="size-full object-cover"
                    />
                    <span className="card3d-front-sheen" />
                  </span>
                </span>

                <span className="card3d-face card3d-face--back">
                  <span
                    className="card3d-back-shell"
                    style={{
                      background: theme.fabBackGradient,
                      borderColor: theme.fabBorder,
                    }}
                  >
                    <span className="card3d-back-stripe" />
                    <span className="card3d-back-brand">VinClub</span>
                    <span className="card3d-back-tier">{theme.label}</span>
                  </span>
                </span>
              </span>
            </span>
          </span>
        </span>
      </span>
    </button>
  );
}
