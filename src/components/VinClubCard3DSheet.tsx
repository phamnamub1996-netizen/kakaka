import {
  Component,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  ArrowDownRight,
  Check,
  Layers,
  Lock,
  Move3d,
  RotateCw,
  X,
} from 'lucide-react';
import { TIER_THRESHOLDS } from '../data/account';
import {
  CARD_3D_CONFIG,
  CARD_3D_TIER_ORDER,
  getCard3DTheme,
  type Card3DTierTheme,
} from '../data/card3dConfig';
import { formatVnd } from '../lib/format';
import type { CardTier, Member } from '../types';
import Card3DControlsBar, {
  getSimulatedCardCredentials,
  loadCardSecurityState,
  saveCardSecurityState,
  type SimulatedCardSecurityState,
} from './Card3DControlsBar';

export interface VinClubCard3DInteractiveProps {
  member: Pick<Member, 'name' | 'tier' | 'memberCode'> & { balance?: string };
  /** Hạng thẻ đang hiển thị (mặc định là member.tier). */
  displayTier?: CardTier;
  /** Lợi nhuận lũy kế hiển thị gọn 1 dòng ở mặt sau thẻ. */
  cumulativeProfit?: number;
  /** Đánh dấu rõ khi lợi nhuận đang là dữ liệu mô phỏng. */
  isProfitSimulated?: boolean;
  /** Mở/cuộn nhanh tới mục Lịch sử lợi nhuận gói đầu tư. */
  onJumpToProfitHistory?: () => void;
  /** Nhãn cho nút cuộn/mở nhanh ở mặt sau thẻ. */
  profitJumpLabel?: string;
  /** Cho phép hiển thị nút bật/tắt 2D tĩnh đi kèm ngay dưới thẻ (nhúng inline). */
  compactControls?: boolean;
  /** Cho phép mở modal xem thẻ 3D đầy đủ (khi nhúng trong WalletSheet). */
  onOpenFullModal?: () => void;
  /** Gửi thông báo toast khi người dùng sao chép số thẻ, khóa thẻ hoặc đổi PIN/hạn mức. */
  onNotify?: (text: string) => void;
}

interface VinClubCard3DSheetProps {
  open: boolean;
  member: Pick<Member, 'name' | 'tier' | 'memberCode'> & { balance?: string };
  /** Số dư khả dụng thực tế (VNĐ) đồng bộ trực tiếp với tài khoản hội viên. */
  availableBalance?: number;
  cumulativeProfit?: number;
  isProfitSimulated?: boolean;
  onJumpToProfitHistory?: () => void;
  onNotify?: (text: string) => void;
  onClose: () => void;
}

interface CardFaceProps {
  theme: Card3DTierTheme;
  memberName: string;
  memberCode: string;
  balance?: string;
  isCurrentTier: boolean;
  revealed?: boolean;
  locked?: boolean;
  glareX: number;
  glareY: number;
  enableSpecular: boolean;
}

interface CardBackFaceProps {
  theme: Card3DTierTheme;
  memberName: string;
  memberCode: string;
  balance?: string;
  revealed?: boolean;
  locked?: boolean;
  cumulativeProfit?: number;
  isProfitSimulated?: boolean;
  onJumpToProfitHistory?: () => void;
  profitJumpLabel?: string;
}

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

/** Rào chắn lỗi 3D: nếu render 3D gặp lỗi trình duyệt, tự chuyển sang thẻ 2D/CSS sạch. */
class Card3DErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Dự phòng an toàn bằng fallback 2D/CSS.
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function useCard3DCapability() {
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  const [supports3D, setSupports3D] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setSystemReducedMotion(mq.matches);
    syncMotion();

    const can3D =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('transform-style', 'preserve-3d');
    setSupports3D(can3D);

    mq.addEventListener?.('change', syncMotion);
    return () => mq.removeEventListener?.('change', syncMotion);
  }, []);

  return { systemReducedMotion, supports3D };
}

/** Mặt trước thẻ VinClub giữ nguyên ảnh & màu thẻ gốc (Member / Gold / Platinum / Diamond) kèm lớp ánh phản xạ 3D. */
function CardFrontFace({
  theme,
  memberName,
  memberCode,
  balance,
  isCurrentTier,
  revealed = false,
  locked = false,
  glareX,
  glareY,
  enableSpecular,
}: CardFaceProps) {
  const isDark = theme.id === 'diamond';
  const creds = getSimulatedCardCredentials(memberCode);

  return (
    <div
      className="relative flex size-full flex-col justify-between overflow-hidden rounded-[22px] p-4 select-none sm:p-5"
      style={{
        background: theme.frontGradient,
        color: theme.textColor,
        boxShadow: `inset 0 0 0 1px ${theme.rimColor}, 0 22px 44px -16px ${theme.shadowColor}`,
      }}
    >
      {/* Ảnh thẻ gốc theo đúng 4 hạng Member / Gold / Platinum / Diamond */}
      <img
        src={theme.fullArt}
        alt={`Thẻ VinClub hạng ${theme.label}`}
        draggable={false}
        className={`pointer-events-none absolute inset-0 size-full object-cover transition duration-300 ${
          locked ? 'grayscale-[45%] brightness-75' : ''
        }`}
      />

      {/* Lớp phủ chân thẻ cùng tông màu gốc giúp chữ tên chủ thẻ luôn sắc nét */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[22px]"
        style={{
          background: `linear-gradient(10deg, ${theme.scrim}f2 0%, ${theme.scrim}b3 34%, transparent 62%)`,
          boxShadow: `inset 0 0 0 1px ${theme.rimColor}`,
        }}
      />

      {/* Lớp phủ mờ nhẹ khi thẻ đang ở trạng thái tạm khóa */}
      {locked && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[22px] bg-slate-950/28 backdrop-blur-[0.5px]"
        />
      )}

      {/* Ánh phản xạ động theo thao tác nghiêng/con trỏ */}
      {enableSpecular && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-200"
            style={{
              background: `radial-gradient(circle at ${glareX}% ${glareY}%, ${theme.sheenColor} 0%, ${theme.accentGlow} 26%, transparent 62%)`,
              mixBlendMode: isDark ? 'screen' : 'soft-light',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-12 opacity-40"
            style={{
              background: `linear-gradient(${110 + (glareX - 50) * 0.65}deg, transparent 36%, ${theme.sheenColor} 50%, transparent 64%)`,
            }}
          />
        </>
      )}

      {/* Góc phải trên giữ thoáng để không đè logo VINCLUB gốc góc trái trên */}
      <div className="relative flex items-start justify-end gap-1.5">
        {locked && (
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
            <Lock size={10.5} strokeWidth={2.4} aria-hidden="true" />
            <span>Tạm khóa</span>
          </span>
        )}
        {isCurrentTier && (
          <span
            className="rounded-md px-2 py-0.5 text-[10.5px] font-bold backdrop-blur-xs"
            style={{
              backgroundColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.52)',
              color: theme.textColor,
              boxShadow: `inset 0 0 0 1px ${theme.rimColor}`,
            }}
          >
            Hạng hiện tại
          </span>
        )}
      </div>

      {/* Hàng cuối: Số dư khả dụng đồng bộ + Số thẻ (ẩn/hiện) + tên chủ thẻ + mã hội viên */}
      <div className="relative space-y-1">
        {balance && (
          <div
            className="flex items-baseline justify-between gap-2 rounded-xl px-2.5 py-1 backdrop-blur-xs"
            style={{
              backgroundColor: isDark ? 'rgba(0,0,0,0.34)' : 'rgba(255,255,255,0.56)',
              boxShadow: `inset 0 0 0 1px ${theme.rimColor}`,
            }}
          >
            <span className="text-[10px] font-semibold" style={{ color: theme.mutedTextColor }}>
              Số dư khả dụng
            </span>
            <span className="truncate text-[13.5px] font-extrabold tracking-tight tabular-nums sm:text-[14.5px]">
              {balance}
            </span>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-2">
          <p className="min-w-0 truncate font-mono text-[clamp(0.74rem,3.3vw,0.85rem)] font-semibold tracking-[0.11em] tabular-nums">
            {revealed ? creds.fullNumber : creds.maskedNumber}
          </p>
          <span
            className="shrink-0 font-mono text-[10px] font-semibold tabular-nums"
            style={{ color: theme.mutedTextColor }}
          >
            EXP {creds.expiry}
          </span>
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-normal" style={{ color: theme.mutedTextColor }}>
              Chủ thẻ · {theme.label}
            </p>
            <p className="truncate text-[13.5px] font-extrabold tracking-tight sm:text-[14.5px]">
              {memberName}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[10px] font-normal" style={{ color: theme.mutedTextColor }}>
              Mã hội viên
            </p>
            <p className="text-[11.5px] font-bold tabular-nums">{memberCode}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Mặt sau thẻ VinClub: dải từ + dải CVV/EXP + số dư khả dụng & lợi nhuận lũy kế + tóm tắt quyền lợi. */
function CardBackFace({
  theme,
  memberName,
  memberCode,
  balance,
  revealed = false,
  locked = false,
  cumulativeProfit,
  isProfitSimulated,
  onJumpToProfitHistory,
  profitJumpLabel = 'Lịch sử lợi nhuận',
}: CardBackFaceProps) {
  const hasProfitSummary = typeof cumulativeProfit === 'number';
  const showFinancialBar = Boolean(balance) || hasProfitSummary;
  const creds = getSimulatedCardCredentials(memberCode);

  return (
    <div
      className="relative flex size-full flex-col justify-between overflow-hidden rounded-[22px] text-white select-none"
      style={{
        background: theme.backGradient,
        boxShadow: `inset 0 0 0 1px ${theme.rimColor}, 0 22px 44px -16px ${theme.shadowColor}`,
      }}
    >
      {/* Dải từ trên mặt sau + tên chủ thẻ + CVV & EXP chuẩn tabular-nums */}
      <div className="mt-2.5 flex h-7 w-full shrink-0 items-center justify-between gap-2 bg-black/60 px-3.5 sm:mt-3 sm:px-5">
        <span className="truncate text-[10.5px] font-semibold uppercase tracking-wide text-white/90">
          {memberName || `VinClub · ${theme.label}`}
        </span>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[10.5px] tabular-nums">
          <span className="text-white/75">EXP {creds.expiry}</span>
          <span className="rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-900">
            CVV {revealed ? creds.cvv : '•••'}
          </span>
        </div>
      </div>

      {/* Số dư khả dụng đồng bộ + lợi nhuận lũy kế + nút mở nhanh Lịch sử lợi nhuận */}
      {showFinancialBar && (
        <div className="mx-3.5 mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/8 px-2.5 py-1.5 sm:mx-5 sm:px-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {balance && (
              <div className="min-w-0">
                <p className="truncate text-[9.5px] text-white/75">Số dư khả dụng</p>
                <p className="truncate text-[11.5px] font-bold text-white tabular-nums">
                  {balance}
                </p>
              </div>
            )}
            {hasProfitSummary && (
              <div className={`min-w-0 ${balance ? 'border-l border-white/15 pl-2.5' : ''}`}>
                <p className="truncate text-[9.5px] text-white/75">
                  Lợi nhuận{isProfitSimulated ? ' (mô phỏng)' : ''}
                </p>
                <p className="truncate text-[11.5px] font-bold text-[#7df0c4] tabular-nums">
                  +{formatVnd(cumulativeProfit)}
                </p>
              </div>
            )}
          </div>
          {onJumpToProfitHistory && (
            <button
              type="button"
              onPointerDown={(event) => event.stopPropagation()}
              onPointerUp={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onJumpToProfitHistory();
              }}
              className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg bg-white/16 px-2 text-[10px] font-semibold whitespace-nowrap text-white transition hover:bg-white/25 active:scale-95"
            >
              <span>{profitJumpLabel}</span>
              <ArrowDownRight size={11.5} strokeWidth={2.2} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Tóm tắt quyền lợi */}
      <div className="min-h-0 flex-1 overflow-hidden px-3.5 py-1.5 sm:px-5">
        <p className="text-[10.5px] font-bold" style={{ color: theme.accentColor }}>
          Quyền lợi hạng {theme.label}
        </p>
        <ul className="mt-0.5 space-y-0.5">
          {theme.backBenefits.slice(0, hasProfitSummary ? 3 : 4).map((benefit) => (
            <li key={benefit} className="flex items-start gap-1.5 text-[10.5px] leading-snug font-normal text-white/90 sm:text-[11px]">
              <Check
                size={11.5}
                strokeWidth={2.4}
                className="mt-0.5 shrink-0"
                style={{ color: theme.accentColor }}
                aria-hidden="true"
              />
              <span className="line-clamp-1">{benefit}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Dòng chân thẻ */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/12 px-3.5 py-1.5 text-[10px] text-white/65 sm:px-5">
        <span className="truncate font-mono tabular-nums">
          {revealed ? creds.fullNumber : creds.maskedNumber} · {memberCode}
        </span>
        <span className="ml-2 shrink-0 font-bold text-white/90">
          {locked ? 'Đang khóa' : theme.label}
        </span>
      </div>
    </div>
  );
}

/** Fallback 2D/CSS sạch khi người dùng bật Giảm chuyển động hoặc không hỗ trợ/lỗi 3D. */
function Card2DFallback({
  theme,
  memberName,
  memberCode,
  balance,
  isCurrentTier,
  revealed,
  locked,
  flipped,
  cumulativeProfit,
  isProfitSimulated,
  onJumpToProfitHistory,
  profitJumpLabel,
}: {
  theme: Card3DTierTheme;
  memberName: string;
  memberCode: string;
  balance?: string;
  isCurrentTier: boolean;
  revealed?: boolean;
  locked?: boolean;
  flipped: boolean;
  cumulativeProfit?: number;
  isProfitSimulated?: boolean;
  onJumpToProfitHistory?: () => void;
  profitJumpLabel?: string;
}) {
  return (
    <div className="mx-auto aspect-[8/5] w-full max-w-[380px]">
      {flipped ? (
        <CardBackFace
          theme={theme}
          memberName={memberName}
          memberCode={memberCode}
          balance={balance}
          revealed={revealed}
          locked={locked}
          cumulativeProfit={cumulativeProfit}
          isProfitSimulated={isProfitSimulated}
          onJumpToProfitHistory={onJumpToProfitHistory}
          profitJumpLabel={profitJumpLabel}
        />
      ) : (
        <CardFrontFace
          theme={theme}
          memberName={memberName}
          memberCode={memberCode}
          balance={balance}
          isCurrentTier={isCurrentTier}
          revealed={revealed}
          locked={locked}
          glareX={32}
          glareY={28}
          enableSpecular={false}
        />
      )}
    </div>
  );
}

/** Sân khấu thẻ 3D tương tác: nghiêng theo con trỏ/vuốt và lật mặt sau mượt mà. */
function InteractiveCard3DStage({
  theme,
  memberName,
  memberCode,
  balance,
  isCurrentTier,
  revealed,
  locked,
  flipped,
  onToggleFlip,
  cumulativeProfit,
  isProfitSimulated,
  onJumpToProfitHistory,
  profitJumpLabel,
}: {
  theme: Card3DTierTheme;
  memberName: string;
  memberCode: string;
  balance?: string;
  isCurrentTier: boolean;
  revealed?: boolean;
  locked?: boolean;
  flipped: boolean;
  onToggleFlip: () => void;
  cumulativeProfit?: number;
  isProfitSimulated?: boolean;
  onJumpToProfitHistory?: () => void;
  profitJumpLabel?: string;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 30, gy: 24, active: false });

  const updateTiltFromPoint = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height) * 2 - 1));

    setTilt({
      rx: Number((-ny * 13).toFixed(2)),
      ry: Number((nx * 16).toFixed(2)),
      gx: Math.round(((nx + 1) / 2) * 100),
      gy: Math.round(((ny + 1) / 2) * 100),
      active: true,
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0, gx: 30, gy: 24, active: false });
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragOriginRef.current = { x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    updateTiltFromPoint(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragOriginRef.current) {
      const dx = Math.abs(event.clientX - dragOriginRef.current.x);
      const dy = Math.abs(event.clientY - dragOriginRef.current.y);
      if (dx > 8 || dy > 8) {
        dragOriginRef.current.moved = true;
      }
      updateTiltFromPoint(event.clientX, event.clientY);
      return;
    }
    if (event.pointerType === 'mouse') {
      updateTiltFromPoint(event.clientX, event.clientY);
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    dragOriginRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (origin && !origin.moved) {
      onToggleFlip();
    }
    resetTilt();
  };

  const totalRotateY = (flipped ? 180 : 0) + (flipped ? -tilt.ry : tilt.ry);
  const totalRotateX = tilt.rx;

  return (
    <div
      ref={stageRef}
      role="button"
      tabIndex={0}
      aria-pressed={flipped}
      aria-label={
        flipped
          ? `Mặt sau thẻ ${theme.label}. Bấm để quay lại mặt trước`
          : `Mặt trước thẻ ${theme.label}. Rê hoặc vuốt để nghiêng 3D, bấm để lật mặt sau xem lợi nhuận và quyền lợi`
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragOriginRef.current = null;
        resetTilt();
      }}
      onPointerLeave={() => {
        if (!dragOriginRef.current) resetTilt();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onToggleFlip();
        }
      }}
      className="mx-auto aspect-[8/5] w-full max-w-[380px] cursor-grab touch-none outline-none active:cursor-grabbing"
      style={{ perspective: '1100px' }}
    >
      <div
        className="relative size-full will-change-transform"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${totalRotateX}deg) rotateY(${totalRotateY}deg)`,
          transition: tilt.active
            ? 'transform 90ms ease-out'
            : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Mặt trước */}
        <div
          className="absolute inset-0"
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
        >
          <CardFrontFace
            theme={theme}
            memberName={memberName}
            memberCode={memberCode}
            balance={balance}
            isCurrentTier={isCurrentTier}
            revealed={revealed}
            locked={locked}
            glareX={tilt.gx}
            glareY={tilt.gy}
            enableSpecular
          />
        </div>

        {/* Mặt sau */}
        <div
          className="absolute inset-0"
          style={{
            transform: 'rotateY(180deg)',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
        >
          <CardBackFace
            theme={theme}
            memberName={memberName}
            memberCode={memberCode}
            balance={balance}
            revealed={revealed}
            locked={locked}
            cumulativeProfit={cumulativeProfit}
            isProfitSimulated={isProfitSimulated}
            onJumpToProfitHistory={onJumpToProfitHistory}
            profitJumpLabel={profitJumpLabel}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * Thẻ VinClub 3D tái sử dụng (nhúng trực tiếp trong "Thẻ của tôi" hoặc modal):
 * giữ nguyên hiệu ứng nghiêng/lật 3D, màu/ảnh gốc Member / Gold / Platinum / Diamond và fallback 2D/CSS.
 */
export function VinClubCard3DInteractive({
  member,
  displayTier,
  cumulativeProfit,
  isProfitSimulated,
  onJumpToProfitHistory,
  profitJumpLabel = 'Xem lịch sử',
  compactControls = true,
  onOpenFullModal,
  onNotify,
}: VinClubCard3DInteractiveProps) {
  const [flipped, setFlipped] = useState(false);
  const [prefer2D, setPrefer2D] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [security, setSecurity] = useState<SimulatedCardSecurityState>(() =>
    loadCardSecurityState(member.memberCode),
  );
  const { systemReducedMotion, supports3D } = useCard3DCapability();

  useEffect(() => {
    setSecurity(loadCardSecurityState(member.memberCode));
  }, [member.memberCode]);

  const handleSecurityChange = (next: SimulatedCardSecurityState) => {
    setSecurity(next);
    saveCardSecurityState(member.memberCode, next);
  };

  const resolvedTier = displayTier ?? member.tier;
  const theme = getCard3DTheme(resolvedTier);
  const isCurrentTier = resolvedTier === member.tier;
  const use2DFallback = systemReducedMotion || !supports3D || prefer2D;

  const fallbackNode = (
    <Card2DFallback
      theme={theme}
      memberName={member.name}
      memberCode={member.memberCode}
      balance={member.balance}
      isCurrentTier={isCurrentTier}
      revealed={revealed}
      locked={security.locked}
      flipped={flipped}
      cumulativeProfit={cumulativeProfit}
      isProfitSimulated={isProfitSimulated}
      onJumpToProfitHistory={onJumpToProfitHistory}
      profitJumpLabel={profitJumpLabel}
    />
  );

  return (
    <div className="space-y-2.5">
      {use2DFallback ? (
        fallbackNode
      ) : (
        <Card3DErrorBoundary fallback={fallbackNode}>
          <InteractiveCard3DStage
            theme={theme}
            memberName={member.name}
            memberCode={member.memberCode}
            balance={member.balance}
            isCurrentTier={isCurrentTier}
            revealed={revealed}
            locked={security.locked}
            flipped={flipped}
            onToggleFlip={() => setFlipped((prev) => !prev)}
            cumulativeProfit={cumulativeProfit}
            isProfitSimulated={isProfitSimulated}
            onJumpToProfitHistory={onJumpToProfitHistory}
            profitJumpLabel={profitJumpLabel}
          />
        </Card3DErrorBoundary>
      )}

      {compactControls && (
        <>
          <div className="mx-auto flex max-w-[380px] flex-wrap items-center justify-between gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setFlipped((prev) => !prev)}
              className="inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white px-2.5 text-center text-[clamp(0.7rem,3.1vw,0.78rem)] font-semibold text-brand-deep shadow-xs ring-1 ring-brand/15 transition hover:bg-mint/35 active:scale-[0.98] sm:px-3"
            >
              <RotateCw size={13.5} strokeWidth={2} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{flipped ? 'Mặt trước thẻ' : 'Lật mặt sau thẻ'}</span>
            </button>

            {!systemReducedMotion && supports3D && (
              <button
                type="button"
                aria-pressed={prefer2D}
                onClick={() => setPrefer2D((prev) => !prev)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl bg-white px-2.5 text-[clamp(0.7rem,3.1vw,0.78rem)] font-semibold whitespace-nowrap text-muted shadow-xs ring-1 ring-brand/12 transition hover:text-brand-deep active:scale-[0.98] sm:px-3"
              >
                {prefer2D ? (
                  <>
                    <Move3d size={13.5} className="shrink-0" aria-hidden="true" />
                    <span>Bật 3D</span>
                  </>
                ) : (
                  <>
                    <Layers size={13.5} className="shrink-0" aria-hidden="true" />
                    <span>2D</span>
                  </>
                )}
              </button>
            )}

            {onOpenFullModal && (
              <button
                type="button"
                onClick={onOpenFullModal}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-xl bg-brand-deep px-2.5 text-[clamp(0.7rem,3.1vw,0.78rem)] font-semibold whitespace-nowrap text-white transition hover:bg-brand active:scale-[0.98] sm:px-3"
              >
                <Move3d size={13.5} className="shrink-0" aria-hidden="true" />
                <span>4 hạng thẻ</span>
              </button>
            )}
          </div>

          <Card3DControlsBar
            memberCode={member.memberCode}
            revealed={revealed}
            onToggleReveal={() => setRevealed((prev) => !prev)}
            security={security}
            onSecurityChange={handleSecurityChange}
            onNotify={onNotify}
          />
        </>
      )}
    </div>
  );
}

export default function VinClubCard3DSheet({
  open,
  member,
  availableBalance,
  cumulativeProfit,
  isProfitSimulated,
  onJumpToProfitHistory,
  onNotify,
  onClose,
}: VinClubCard3DSheetProps) {
  const [selectedTier, setSelectedTier] = useState<CardTier>(member.tier);
  const [flipped, setFlipped] = useState(false);
  const [prefer2D, setPrefer2D] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [security, setSecurity] = useState<SimulatedCardSecurityState>(() =>
    loadCardSecurityState(member.memberCode),
  );
  const { systemReducedMotion, supports3D } = useCard3DCapability();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedTier(member.tier);
    setFlipped(false);
    setSecurity(loadCardSecurityState(member.memberCode));
  }, [open, member.tier, member.memberCode]);

  const handleSecurityChange = (next: SimulatedCardSecurityState) => {
    setSecurity(next);
    saveCardSecurityState(member.memberCode, next);
  };

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prev?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const theme = getCard3DTheme(selectedTier);
  const isCurrentTier = selectedTier === member.tier;
  const use2DFallback = systemReducedMotion || !supports3D || prefer2D;

  const liveBalance =
    typeof availableBalance === 'number' && Number.isFinite(availableBalance)
      ? Math.max(0, Math.floor(availableBalance))
      : Number((member.balance ?? '0').replace(/\D/g, '')) || 0;
  const liveBalanceLabel = member.balance || formatVnd(liveBalance);
  const tierRange = TIER_THRESHOLDS[selectedTier];
  const targetAmount = tierRange.max ?? tierRange.min;
  const liveProgressPercent =
    targetAmount > 0 ? Math.min(100, Math.round((liveBalance / targetAmount) * 100)) : 100;
  const remainingAmount = Math.max(0, targetAmount - liveBalance);
  const liveProgressNote =
    tierRange.max === null
      ? liveBalance >= tierRange.min
        ? 'Số dư khả dụng đã đạt mốc hạng cao nhất Diamond (từ 8.000.000.000 đ).'
        : `Còn ${formatVnd(remainingAmount)} số dư khả dụng để đạt mốc hạng Diamond.`
      : remainingAmount === 0
        ? `Số dư khả dụng đã vượt mốc hạng ${theme.sampleNextTierName ?? theme.label}.`
        : `Còn ${formatVnd(remainingAmount)} số dư khả dụng để đạt mốc hạng ${theme.sampleNextTierName ?? theme.label}.`;

  const fallbackNode = (
    <Card2DFallback
      theme={theme}
      memberName={member.name}
      memberCode={member.memberCode}
      balance={liveBalanceLabel}
      isCurrentTier={isCurrentTier}
      revealed={revealed}
      locked={security.locked}
      flipped={flipped}
      cumulativeProfit={cumulativeProfit}
      isProfitSimulated={isProfitSimulated}
      onJumpToProfitHistory={onJumpToProfitHistory}
      profitJumpLabel="Lịch sử lợi nhuận"
    />
  );

  return (
    <div
      className="fixed inset-0 z-[88] flex items-end justify-center bg-[#061826]/60 backdrop-blur-[3px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Xem thẻ VinClub 3D"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="no-scrollbar max-h-[92dvh] w-full animate-rise overflow-y-auto rounded-t-3xl bg-[#f7fafb] px-4 pt-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink shadow-2xl outline-none sm:max-w-lg sm:rounded-3xl sm:px-6 sm:py-5"
      >
        {/* Đầu modal */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-brand">
              Thẻ hội viên VinClub
            </p>
            <h2 className="truncate font-display text-[20px] font-extrabold tracking-[-0.02em] text-brand-deep">
              {theme.fullTitle}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng cửa sổ thẻ 3D"
            onClick={onClose}
            className="-mr-1.5 grid size-11 shrink-0 place-items-center rounded-full text-brand-deep transition hover:bg-brand/10 active:scale-95"
          >
            <X size={21} strokeWidth={1.9} />
          </button>
        </div>

        {/* Bộ chọn 4 hạng thẻ giữ nguyên danh sách gốc: Member / Gold / Platinum / Diamond */}
        <div
          role="tablist"
          aria-label="Chọn hạng thẻ Member, Gold, Platinum, Diamond"
          className="mt-3 grid grid-cols-4 gap-1 rounded-2xl border border-brand/12 bg-white p-1 sm:gap-1.5"
        >
          {CARD_3D_TIER_ORDER.map((tierId) => {
            const item = CARD_3D_CONFIG[tierId];
            const active = tierId === selectedTier;
            return (
              <button
                key={tierId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedTier(tierId)}
                className={`min-h-[38px] min-w-0 truncate rounded-xl px-1 py-1.5 text-center text-[clamp(0.68rem,3vw,0.78rem)] font-semibold transition sm:min-h-[40px] sm:px-1.5 ${
                  active
                    ? 'bg-brand-deep text-white shadow-xs'
                    : 'text-muted hover:bg-canvas hover:text-brand-deep'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Sân khấu thẻ 3D hoặc Fallback 2D/CSS */}
        <div className="mt-4">
          {use2DFallback ? (
            fallbackNode
          ) : (
            <Card3DErrorBoundary fallback={fallbackNode}>
              <InteractiveCard3DStage
                theme={theme}
                memberName={member.name}
                memberCode={member.memberCode}
                balance={liveBalanceLabel}
                isCurrentTier={isCurrentTier}
                revealed={revealed}
                locked={security.locked}
                flipped={flipped}
                onToggleFlip={() => setFlipped((prev) => !prev)}
                cumulativeProfit={cumulativeProfit}
                isProfitSimulated={isProfitSimulated}
                onJumpToProfitHistory={onJumpToProfitHistory}
                profitJumpLabel="Lịch sử lợi nhuận"
              />
            </Card3DErrorBoundary>
          )}
        </div>

        {/* Thanh điều khiển: lật mặt thẻ + chế độ 3D/2D */}
        <div className="mx-auto mt-3.5 flex max-w-[380px] flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setFlipped((prev) => !prev)}
            className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-deep px-3 py-2 text-center text-[clamp(0.75rem,3.3vw,0.85rem)] font-semibold text-white transition hover:bg-brand active:scale-[0.98] sm:gap-2 sm:px-4"
          >
            <RotateCw size={15} strokeWidth={2} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">
              {flipped ? 'Quay lại mặt trước' : 'Lật mặt sau xem CVV & lợi nhuận'}
            </span>
          </button>

          {!systemReducedMotion && supports3D && (
            <button
              type="button"
              aria-pressed={prefer2D}
              onClick={() => setPrefer2D((prev) => !prev)}
              className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-brand/18 bg-white px-3 text-[clamp(0.74rem,3.2vw,0.8rem)] font-semibold whitespace-nowrap text-brand-deep transition hover:bg-mint/35 active:scale-[0.98] sm:px-3.5"
            >
              {prefer2D ? (
                <>
                  <Move3d size={15} className="shrink-0" aria-hidden="true" />
                  <span>Bật 3D</span>
                </>
              ) : (
                <>
                  <Layers size={15} className="shrink-0" aria-hidden="true" />
                  <span>Chế độ 2D</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Tiện ích bảo mật thẻ 3D: Ẩn/hiện số & CVV, Copy số thẻ, Khóa thẻ, Đổi PIN/Hạn mức */}
        <div className="mt-2.5">
          <Card3DControlsBar
            memberCode={member.memberCode}
            revealed={revealed}
            onToggleReveal={() => setRevealed((prev) => !prev)}
            security={security}
            onSecurityChange={handleSecurityChange}
            onNotify={onNotify}
          />
        </div>

        <p className="mt-2.5 text-center text-[12px] text-muted">
          {use2DFallback
            ? systemReducedMotion
              ? 'Đang dùng chế độ 2D tĩnh theo tùy chọn Giảm chuyển động của thiết bị.'
              : !supports3D
                ? 'Thiết bị không hỗ trợ 3D CSS, đang hiển thị bản 2D sắc nét.'
                : 'Đang hiển thị bản 2D tĩnh — bấm nút phía trên để lật hai mặt thẻ.'
            : 'Vuốt hoặc rê con trỏ trên thẻ để nghiêng ánh phản xạ 3D · Chạm thẻ để lật mặt sau.'}
        </p>

        {/* Số dư khả dụng & tiến độ hạng thẻ đồng bộ thời gian thực với tài khoản */}
        <section className="mt-4 rounded-2xl border border-brand/12 bg-white p-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold text-brand-deep">
                Số dư khả dụng &amp; tiến độ · {theme.label}
              </p>
              <p className="mt-0.5 text-[13px] font-normal text-muted">{theme.tagline}</p>
            </div>
            <span className="shrink-0 text-[15px] font-bold text-brand-deep tabular-nums">
              {liveProgressPercent}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={liveProgressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Tiến độ số dư khả dụng hạng ${theme.label}`}
            className="mt-3 h-2 w-full overflow-hidden rounded-full"
            style={{ background: theme.progressTrack }}
          >
            <div
              className="h-full rounded-full transition-[width] duration-300"
              style={{
                width: `${liveProgressPercent}%`,
                background: theme.progressFill,
              }}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px] tabular-nums">
            <span className="font-semibold text-ink">
              {liveBalanceLabel} / {formatVnd(targetAmount)}
            </span>
            <span className="text-muted">
              {theme.sampleNextTierName ? `Mốc tiếp: ${theme.sampleNextTierName}` : 'Bậc tối cao'}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-muted">{liveProgressNote}</p>
        </section>
      </div>
    </div>
  );
}
