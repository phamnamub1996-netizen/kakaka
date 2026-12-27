import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Copy,
  Gift as GiftIcon,
  History,
  Info,
  Sparkles,
} from 'lucide-react';
import { LUCKY_WHEEL_MILESTONES, gifts, vouchers } from '../data/account';
import type { Account } from '../hooks/useAccount';
import { copyText } from '../lib/copyText.js';
import { formatVnd } from '../lib/format';
import type { Voucher } from '../types';
import Sheet from './Sheet';

const EXTRA_SPIN_COST = 200_000;

function formatCountdownToMidnight(): string {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

type Prize =
  | {
      id: string;
      label: string;
      subLabel?: string;
      kind: 'points';
      amount: number;
      bg: string;
      fg: string;
      weight: number;
    }
  | {
      id: string;
      label: string;
      subLabel?: string;
      kind: 'voucher';
      voucher: Omit<Voucher, 'quantity'>;
      bg: string;
      fg: string;
      weight: number;
    }
  | {
      id: string;
      label: string;
      subLabel?: string;
      kind: 'miss';
      bg: string;
      fg: string;
      weight: number;
    };

const PRIZES: Prize[] = [
  { id: 'vnd-50k', label: '+50K', subLabel: 'VNĐ', kind: 'points', amount: 50_000, bg: '#fffaf0', fg: '#083a56', weight: 22 },
  {
    id: 'vpl-20',
    label: 'Vinpearl',
    subLabel: '-20%',
    kind: 'voucher',
    voucher: { ...vouchers[0] },
    bg: '#077d8e',
    fg: '#ffffff',
    weight: 10,
  },
  { id: 'vnd-200k', label: '+200K', subLabel: 'VNĐ', kind: 'points', amount: 200_000, bg: '#f0d394', fg: '#231b06', weight: 14 },
  { id: 'miss', label: 'Chúc may', subLabel: 'mắn', kind: 'miss', bg: '#0a485c', fg: '#e5f1f3', weight: 16 },
  { id: 'vnd-100k', label: '+100K', subLabel: 'VNĐ', kind: 'points', amount: 100_000, bg: '#fffaf0', fg: '#083a56', weight: 18 },
  {
    id: 'vf-sac',
    label: 'VinFast',
    subLabel: '5 lượt sạc',
    kind: 'voucher',
    voucher: { ...vouchers[1] },
    bg: '#077d8e',
    fg: '#ffffff',
    weight: 8,
  },
  { id: 'vnd-500k', label: '+500K', subLabel: 'VNĐ', kind: 'points', amount: 500_000, bg: '#f0d394', fg: '#231b06', weight: 5 },
  {
    id: 'vui-ve',
    label: 'Giải trí',
    subLabel: 'Vé cuối tuần',
    kind: 'voucher',
    voucher: {
      id: gifts[2].id,
      title: gifts[2].title,
      brand: gifts[2].brand,
      image: gifts[2].image,
      code: gifts[2].code,
      expires: gifts[2].expires,
    },
    bg: '#0a485c',
    fg: '#e5f1f3',
    weight: 7,
  },
];

const SLICE_COUNT = PRIZES.length;
const SLICE_DEG = 360 / SLICE_COUNT;
const RADIUS = 136;
const CENTER = 160;

function polar(angleDeg: number, r: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CENTER + r * Math.cos(rad), y: CENTER + r * Math.sin(rad) };
}

function slicePath(index: number) {
  const start = index * SLICE_DEG;
  const end = start + SLICE_DEG;
  const p1 = polar(start, RADIUS);
  const p2 = polar(end, RADIUS);
  return `M ${CENTER} ${CENTER} L ${p1.x} ${p1.y} A ${RADIUS} ${RADIUS} 0 0 1 ${p2.x} ${p2.y} Z`;
}

function pickWeightedPrizeIndex() {
  const total = PRIZES.reduce((sum, p) => sum + p.weight, 0);
  let r = Math.random() * total;
  for (let i = 0; i < PRIZES.length; i += 1) {
    r -= PRIZES[i].weight;
    if (r <= 0) return i;
  }
  return 0;
}

interface LuckyWheelPageProps {
  account: Account;
  onBack: () => void;
  onNotify: (text: string) => void;
}

export default function LuckyWheelPage({
  account,
  onBack,
  onNotify,
}: LuckyWheelPageProps) {
  const {
    points,
    luckyWheel,
    isFirebaseSyncedUser,
    refreshWheelState,
    buyWheelSpin,
    performServerWheelSpin,
    consumeWheelSpin,
    addWheelHistory,
    earnPoints,
    grantVoucher,
  } = account;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const timerRef = useRef<number | null>(null);

  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [pendingRequest, setPendingRequest] = useState(false);
  const [wonPrize, setWonPrize] = useState<Prize | null>(null);
  const [activeSheet, setActiveSheet] = useState<'rules' | 'history' | null>(null);
  const [resetCountdown, setResetCountdown] = useState(formatCountdownToMidnight);

  const freeSpins = luckyWheel.availableSpins;
  const history = luckyWheel.history;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    headingRef.current?.focus();
    void refreshWheelState();
    const interval = window.setInterval(() => {
      setResetCountdown(formatCountdownToMidnight());
    }, 1000);
    return () => {
      window.clearInterval(interval);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      previous?.focus();
    };
  }, [refreshWheelState]);

  const handleBuySpin = async () => {
    if (spinning || pendingRequest) return;
    if (points < EXTRA_SPIN_COST) {
      onNotify(`Cần tối thiểu ${formatVnd(EXTRA_SPIN_COST)} để đổi thêm lượt`);
      return;
    }
    setPendingRequest(true);
    try {
      const res = await buyWheelSpin();
      if (!res.ok) {
        onNotify(res.error || 'Không thể đổi thêm lượt quay.');
        return;
      }
      onNotify('Đã đổi thành công +1 lượt quay');
    } finally {
      setPendingRequest(false);
    }
  };

  const handleSpin = async () => {
    if (spinning || pendingRequest) return;
    if (freeSpins <= 0) {
      onNotify('Chưa có lượt quay. Nạp từ 500.000 đ hoặc đổi bằng số dư VNĐ.');
      return;
    }

    let winIndex: number;
    let syncAfterAnimation: (() => void) | null = null;

    if (isFirebaseSyncedUser) {
      setPendingRequest(true);
      try {
        const res = await performServerWheelSpin();
        if (!res.ok) {
          onNotify(res.error || 'Không thể thực hiện lượt quay.');
          return;
        }
        winIndex = res.prizeIndex;
        syncAfterAnimation = res.syncAfterAnimation;
      } finally {
        setPendingRequest(false);
      }
    } else {
      winIndex = pickWeightedPrizeIndex();
      consumeWheelSpin();
    }

    const prize = PRIZES[winIndex] ?? PRIZES[0];
    setSpinning(true);

    // Tâm của ô trúng cần xoay về góc 0° (vị trí kim chỉ trên đỉnh).
    const centerAngle = winIndex * SLICE_DEG + SLICE_DEG / 2;
    const targetMod = (360 - centerAngle) % 360;
    const currentMod = ((rotation % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const spins = reduced ? 0 : 5 * 360;
    setRotation(rotation + spins + delta);

    const finish = () => {
      setSpinning(false);
      setWonPrize(prize);
      if (syncAfterAnimation) {
        syncAfterAnimation();
      } else {
        if (prize.kind === 'points') {
          earnPoints(prize.amount, `Trúng Vòng quay may mắn (+${formatVnd(prize.amount)})`);
        } else if (prize.kind === 'voucher') {
          grantVoucher(prize.voucher);
        }
        const time = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        const desc =
          prize.kind === 'points'
            ? `+${formatVnd(prize.amount)}`
            : prize.kind === 'voucher'
              ? prize.voucher.title
              : 'Chúc may mắn lần sau';
        addWheelHistory({ id: Date.now(), label: desc, time, kind: prize.kind });
      }
    };

    if (reduced) {
      finish();
    } else {
      timerRef.current = window.setTimeout(finish, 4250);
    }
  };

  const handleCopyCode = async (code: string) => {
    const ok = await copyText(code);
    onNotify(ok ? `Đã sao chép mã ${code}` : `Mã ưu đãi: ${code}`);
  };

  return (
    <>
      <div
        className="absolute inset-0 z-50 flex h-dvh animate-rise flex-col overflow-hidden bg-gradient-to-b from-brand-deep via-[#063f52] to-brand-deep text-white"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.defaultPrevented && !wonPrize && !activeSheet) {
            onBack();
          }
        }}
      >
        {/* Đầu trang gọn */}
        <header className="shrink-0 px-2 pt-[calc(env(safe-area-inset-top,0px)+0.875rem)] pb-1 sm:px-4">
          <div className="mx-auto flex w-full max-w-2xl items-center">
            <button
              type="button"
              aria-label="Quay lại"
              onClick={onBack}
              className="grid size-10 shrink-0 place-items-center rounded-full transition active:bg-white/15 focus-visible:outline-white"
            >
              <ChevronLeft size={23} strokeWidth={1.85} />
            </button>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="flex-1 truncate text-center text-[17px] font-semibold outline-none"
            >
              Vòng quay may mắn
            </h1>
            <div className="flex shrink-0 items-center">
              <button
                type="button"
                aria-label="Lịch sử quay"
                onClick={() => setActiveSheet('history')}
                className="relative grid size-10 place-items-center rounded-full transition hover:bg-white/10 active:bg-white/15 focus-visible:outline-white"
              >
                <History size={19} strokeWidth={1.85} />
                {history.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[#f0d394]" />
                )}
              </button>
              <button
                type="button"
                aria-label="Thể lệ"
                onClick={() => setActiveSheet('rules')}
                className="grid size-10 place-items-center rounded-full transition hover:bg-white/10 active:bg-white/15 focus-visible:outline-white"
              >
                <Info size={19} strokeWidth={1.85} />
              </button>
            </div>
          </div>
        </header>

        {/* Toàn bộ nội dung gói gọn trong 1 màn hình */}
        <main className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col justify-between gap-2 px-4 pt-1 pb-5 sm:px-6 sm:pb-6">
          {/* Thanh thông số + Mốc thưởng gọn */}
          <div className="flex shrink-0 flex-col gap-2">
            <div className="grid grid-cols-3 divide-x divide-white/15 rounded-2xl bg-white/10 py-2 text-center backdrop-blur-sm">
              <div>
                <p className="text-[10.5px] text-white/70">Lượt quay</p>
                <p className="text-[15.5px] font-semibold text-[#f0d394] tabular-nums">
                  {freeSpins}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-white/70">Số dư (VNĐ)</p>
                <p className="text-[15.5px] font-semibold text-white tabular-nums">
                  {formatVnd(points)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-white/70">Làm mới</p>
                <p className="text-[13.5px] leading-[22px] font-semibold text-white/95 tabular-nums">
                  {resetCountdown}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5" aria-label="Mốc nạp nhận lượt quay">
              {LUCKY_WHEEL_MILESTONES.map((milestone) => {
                const reached = luckyWheel.dailyTopUpAmount >= milestone.amount;
                const shortAmount =
                  milestone.amount >= 1_000_000
                    ? `${milestone.amount / 1_000_000}Tr`
                    : `${milestone.amount / 1_000}K`;
                return (
                  <div
                    key={milestone.amount}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-center text-[11.5px] tabular-nums ${
                      reached
                        ? 'bg-[#f0d394]/20 text-[#f0d394] ring-1 ring-[#f0d394]/50'
                        : 'bg-white/8 text-white/80'
                    }`}
                  >
                    {reached && <Check size={12} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />}
                    <span className="truncate font-semibold">
                      {shortAmount} · {milestone.spins} lượt
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Vòng quay co giãn tự động theo chiều cao màn hình */}
          <section
            aria-label="Vòng quay phần thưởng"
            className="flex min-h-0 flex-1 flex-col items-center justify-center"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none relative z-20 -mb-3.5 drop-shadow-md"
            >
              <svg width="30" height="32" viewBox="0 0 34 36">
                <path
                  d="M17 34 L3 10 A14 14 0 0 1 31 10 Z"
                  fill="#f0d394"
                  stroke="#083a56"
                  strokeWidth="2.5"
                />
                <circle cx="17" cy="11" r="4" fill="#083a56" />
              </svg>
            </div>

            <div className="relative aspect-square w-full max-w-[min(324px,48dvh,calc(100vw-48px))]">
              <div
                style={{
                  transform: `rotate(${rotation}deg)`,
                  transition: spinning
                    ? 'transform 4.2s cubic-bezier(0.14, 0.85, 0.22, 1)'
                    : 'none',
                }}
                className="size-full rounded-full drop-shadow-2xl"
              >
                <svg viewBox="0 0 320 320" className="size-full">
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={154}
                    fill="#0d3140"
                    stroke="#f0d394"
                    strokeWidth="4"
                  />
                  {Array.from({ length: 16 }).map((_, idx) => {
                    const pt = polar(idx * 22.5, 146);
                    return (
                      <circle
                        key={idx}
                        cx={pt.x}
                        cy={pt.y}
                        r={idx % 2 === 0 ? 3.5 : 2.5}
                        fill={idx % 2 === 0 ? '#fff5d1' : '#d6b064'}
                      />
                    );
                  })}

                  {PRIZES.map((prize, index) => {
                    const mid = index * SLICE_DEG + SLICE_DEG / 2;
                    return (
                      <g key={prize.id}>
                        <path
                          d={slicePath(index)}
                          fill={prize.bg}
                          stroke="#f0d394"
                          strokeWidth="1.2"
                        />
                        <g transform={`rotate(${mid} ${CENTER} ${CENTER})`}>
                          <text
                            x={CENTER}
                            y={CENTER - 94}
                            fill={prize.fg}
                            fontSize="12.5"
                            fontWeight="700"
                            textAnchor="middle"
                          >
                            {prize.label}
                          </text>
                          {prize.subLabel && (
                            <text
                              x={CENTER}
                              y={CENTER - 77}
                              fill={prize.fg}
                              fontSize="10.5"
                              fontWeight="500"
                              opacity="0.9"
                              textAnchor="middle"
                            >
                              {prize.subLabel}
                            </text>
                          )}
                        </g>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <button
                type="button"
                disabled={spinning}
                onClick={handleSpin}
                aria-label={spinning ? 'Đang quay' : 'Quay ngay'}
                className="absolute top-1/2 left-1/2 z-10 grid size-[24%] min-h-[62px] min-w-[62px] max-h-[76px] max-w-[76px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-[#f0d394] bg-brand-deep text-[13.5px] font-bold tracking-wide text-[#f0d394] shadow-xl transition hover:bg-brand active:scale-95 disabled:opacity-80 focus-visible:outline-white"
              >
                {spinning ? '...' : 'QUAY'}
              </button>
            </div>
          </section>

          {/* Thanh hành động gọn ở đáy */}
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              disabled={spinning}
              onClick={freeSpins > 0 ? handleSpin : handleBuySpin}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#f0d394] px-4 text-[14.5px] font-semibold text-[#231b06] shadow-md transition hover:bg-[#f6dd9f] active:scale-[0.98] disabled:opacity-60"
            >
              <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
              <span>
                {spinning
                  ? 'Đang quay…'
                  : freeSpins > 0
                    ? 'Quay ngay'
                    : `Đổi +1 lượt · ${formatVnd(EXTRA_SPIN_COST)}`}
              </span>
            </button>

            {freeSpins > 0 && (
              <button
                type="button"
                disabled={spinning}
                onClick={handleBuySpin}
                className="h-12 shrink-0 rounded-full bg-white/12 px-4 text-[13px] font-semibold text-white transition hover:bg-white/18 active:scale-[0.98] disabled:opacity-50"
              >
                +1 lượt
              </button>
            )}
          </div>
        </main>
      </div>

      {/* Thể lệ */}
      {activeSheet === 'rules' && (
        <Sheet title="Thể lệ vòng quay" onClose={() => setActiveSheet(null)}>
          <div className="mt-2 flex flex-col gap-3">
            <ul className="divide-y divide-brand/10 rounded-2xl bg-white px-4 shadow-sm">
              {LUCKY_WHEEL_MILESTONES.map((milestone) => {
                const reached = luckyWheel.dailyTopUpAmount >= milestone.amount;
                return (
                  <li
                    key={milestone.amount}
                    className="flex items-center justify-between py-3 text-[13.5px]"
                  >
                    <span className={reached ? 'font-semibold text-brand' : 'text-ink'}>
                      Nạp tích lũy {formatVnd(milestone.amount)}
                    </span>
                    <span className="font-semibold text-brand tabular-nums">
                      {milestone.spins} lượt quay
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="px-1 text-[12.5px] leading-relaxed text-muted">
              Đã nạp hôm nay: <strong className="text-ink tabular-nums">{formatVnd(luckyWheel.dailyTopUpAmount)}</strong>. Vòng quay tự động cập nhật mới sau 00:00 hàng ngày. Có thể đổi thêm lượt với mức {formatVnd(EXTRA_SPIN_COST)}/lượt.
            </p>
            <button
              type="button"
              onClick={() => setActiveSheet(null)}
              className="h-11 w-full rounded-full bg-brand text-[14px] font-semibold text-white"
            >
              Đã hiểu
            </button>
          </div>
        </Sheet>
      )}

      {/* Lịch sử */}
      {activeSheet === 'history' && (
        <Sheet title="Lịch sử hôm nay" onClose={() => setActiveSheet(null)}>
          <div className="mt-2 flex flex-col gap-3">
            {history.length === 0 ? (
              <p className="rounded-2xl bg-white px-4 py-6 text-center text-[13.5px] text-muted shadow-sm">
                Chưa có lượt quay nào trong hôm nay.
              </p>
            ) : (
              <ul className="divide-y divide-brand/10 rounded-2xl bg-white px-4 shadow-sm">
                {history.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3 text-[13.5px]">
                    <span className="truncate font-medium text-ink">{item.label}</span>
                    <span className="shrink-0 text-[12px] text-muted tabular-nums">{item.time}</span>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => setActiveSheet(null)}
              className="h-11 w-full rounded-full bg-brand text-[14px] font-semibold text-white"
            >
              Đóng
            </button>
          </div>
        </Sheet>
      )}

      {/* Hộp thông báo kết quả quay */}
      {wonPrize && (
        <Sheet
          title={wonPrize.kind === 'miss' ? 'Rất tiếc!' : 'Chúc mừng bạn!'}
          onClose={() => setWonPrize(null)}
        >
          <div className="mt-3 flex flex-col items-center gap-3 rounded-2xl bg-white p-5 text-center shadow-sm">
            <span className="grid size-13 place-items-center rounded-full bg-mint text-brand">
              <GiftIcon size={26} strokeWidth={1.8} aria-hidden="true" />
            </span>

            <div>
              <h3 className="text-[18px] font-semibold text-ink">
                {wonPrize.kind === 'points'
                  ? `+${formatVnd(wonPrize.amount)}`
                  : wonPrize.kind === 'voucher'
                    ? wonPrize.voucher.title
                    : 'Chúc bạn may mắn lần sau'}
              </h3>
              <p className="mt-1 text-[13px] text-muted">
                {wonPrize.kind === 'points'
                  ? 'Đã cộng vào số dư tài khoản.'
                  : wonPrize.kind === 'voucher'
                    ? `Đã lưu vào Kho Voucher (${wonPrize.voucher.brand}).`
                    : 'Thử lại ở lượt tiếp theo nhé!'}
              </p>
            </div>

            {wonPrize.kind === 'voucher' && (
              <div className="w-full rounded-xl border border-dashed border-brand/35 bg-canvas px-4 py-2.5">
                <p className="font-mono text-[17px] font-semibold tracking-wider text-brand-deep">
                  {wonPrize.voucher.code}
                </p>
              </div>
            )}

            <div className="flex w-full gap-2.5 pt-1">
              {wonPrize.kind === 'voucher' && (
                <button
                  type="button"
                  onClick={() => void handleCopyCode(wonPrize.voucher.code)}
                  className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-mint text-[13.5px] font-semibold text-brand transition active:scale-[0.98]"
                >
                  <Copy size={15} strokeWidth={1.9} aria-hidden="true" />
                  <span>Chép mã</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setWonPrize(null)}
                className="h-11 flex-1 rounded-full bg-brand text-[14px] font-semibold text-white transition active:scale-[0.98]"
              >
                {freeSpins > 0 ? 'Quay tiếp' : 'Hoàn tất'}
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
