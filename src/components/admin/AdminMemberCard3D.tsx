import { useState } from 'react';
import {
  Ban,
  Coins,
  Copy,
  CreditCard,
  Lock,
  RotateCw,
  SlidersHorizontal,
  Unlock,
  Wifi,
} from 'lucide-react';
import { formatVnd } from '../../lib/format';
import {
  computeDailyInterest,
  computeLockedProjectBalance,
} from '../../services/dailyInterestService';
import type { AdminUserRecord, CardTier, LinkedCard } from '../../types';

export function formatUnmaskedBankAccount(card: LinkedCard): string {
  const digits = (card.accountNumber ?? '').replace(/\D/g, '');
  if (digits) {
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  }
  return card.last4 ? `Số đuôi ${card.last4} (chưa lưu đủ số cũ)` : 'Chưa có số TK';
}

export function getRawBankAccount(card: LinkedCard): string {
  const digits = (card.accountNumber ?? '').replace(/\D/g, '');
  return digits || card.last4 || '';
}

const CARD_3D_STYLES: Record<
  CardTier,
  {
    frontBg: string;
    backBg: string;
    accentText: string;
    chipBorder: string;
    tierName: string;
  }
> = {
  member: {
    frontBg: 'bg-linear-to-br from-[#062d42] via-[#084c6b] to-[#0a7a8c]',
    backBg: 'bg-linear-to-br from-[#062537] via-[#073b54] to-[#084c6b]',
    accentText: 'text-cyan-200',
    chipBorder: 'border-amber-200/70',
    tierName: 'MEMBER',
  },
  gold: {
    frontBg: 'bg-linear-to-br from-[#523407] via-[#8c5a0d] to-[#c78b24]',
    backBg: 'bg-linear-to-br from-[#3d2605] via-[#664109] to-[#875810]',
    accentText: 'text-amber-200',
    chipBorder: 'border-amber-100/80',
    tierName: 'GOLD',
  },
  platinum: {
    frontBg: 'bg-linear-to-br from-[#1e293b] via-[#334155] to-[#475569]',
    backBg: 'bg-linear-to-br from-[#0f172a] via-[#1e293b] to-[#334155]',
    accentText: 'text-slate-200',
    chipBorder: 'border-slate-200/75',
    tierName: 'PLATINUM',
  },
  diamond: {
    frontBg: 'bg-linear-to-br from-[#050b16] via-[#0d2238] to-[#0b4f6c]',
    backBg: 'bg-linear-to-br from-[#040812] via-[#0a1a2c] to-[#0d2d45]',
    accentText: 'text-sky-200',
    chipBorder: 'border-cyan-200/75',
    tierName: 'DIAMOND',
  },
};

interface AdminMemberCard3DProps {
  user: AdminUserRecord;
  effectiveTier: CardTier;
  kycLabel: { text: string; cls: string };
  interestToggleBusy: boolean;
  lockBusy: boolean;
  onToggleDailyInterest: (user: AdminUserRecord) => void;
  onToggleAccountLock: (user: AdminUserRecord, nextLocked: boolean) => void;
  onToggleWithdrawLock: (user: AdminUserRecord, nextLocked: boolean) => void;
  onOpenAdjust: (user: AdminUserRecord) => void;
  onOpenDetail: (user: AdminUserRecord, tab?: 'controls' | 'profile' | 'history') => void;
  onCopyValue: (label: string, value: string) => void;
}

export default function AdminMemberCard3D({
  user,
  effectiveTier,
  kycLabel,
  interestToggleBusy,
  lockBusy,
  onToggleDailyInterest,
  onToggleAccountLock,
  onToggleWithdrawLock,
  onOpenAdjust,
  onOpenDetail,
  onCopyValue,
}: AdminMemberCard3DProps) {
  const [flipped, setFlipped] = useState(false);

  const style = CARD_3D_STYLES[effectiveTier] ?? CARD_3D_STYLES.member;
  const interestOn = Boolean(user.dailyInterestEnabled);
  const dailyEst = computeDailyInterest(
    user.points,
    user.tierLockedByAdmin ? user.tier : null,
  );
  const lockedProjectBalance = computeLockedProjectBalance(user.investments);
  const primaryCard = user.cards.find((c) => c.isDefault) ?? user.cards[0] ?? null;

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-xs transition hover:border-[#077d8e]/40 hover:shadow-md">
      {/* Khung thẻ ngân hàng 3D lật trước / sau */}
      <div
        className="relative h-[272px] w-full select-none sm:h-[282px]"
        style={{ perspective: '1300px' }}
      >
        <div
          className="relative size-full transition-transform duration-700"
          style={{
            transformStyle: 'preserve-3d',
            transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* ================= MẶT TRƯỚC THẺ NGÂN HÀNG 3D ================= */}
          <div
            onClick={() => setFlipped(true)}
            role="button"
            tabIndex={0}
            aria-label={`Lật xem mặt sau thẻ hội viên ${user.fullName}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setFlipped(true);
              }
            }}
            className={`absolute inset-0 flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl p-4 text-white shadow-lg ring-1 ring-white/15 ${style.frontBg}`}
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
          >
            {/* Ánh sáng kim loại 3D */}
            <div className="pointer-events-none absolute -top-16 -right-14 size-44 rounded-full bg-white/12 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-16 -left-10 size-40 rounded-full bg-cyan-300/15 blur-2xl" />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(255,255,255,0.16),transparent_48%)]" />

            {/* Hàng 1: Thương hiệu thẻ, Hạng thẻ & Nút lật */}
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-extrabold tracking-[0.16em] text-white/95">
                    VINCLUB {style.tierName}
                  </span>
                  <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs tabular-nums">
                    Lãi {dailyEst.rate}%/ngày
                  </span>
                  {user.tierLockedByAdmin && (
                    <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-100">
                      Gán hạng
                    </span>
                  )}
                </div>
                <p className={`mt-0.5 truncate text-[11px] font-medium ${style.accentText}`}>
                  {primaryCard
                    ? `${primaryCard.bank}${primaryCard.bankCode ? ` (${primaryCard.bankCode})` : ''} · ${primaryCard.type}`
                    : 'Chưa liên kết thẻ ngân hàng'}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {user.accountLocked && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-red-500/90 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                    <Lock size={10} />
                    Khóa TK
                  </span>
                )}
                {user.withdrawLocked && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-orange-500/90 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                    <Ban size={10} />
                    Khóa rút
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFlipped(true);
                  }}
                  title="Lật mặt sau xem toàn bộ hồ sơ cá nhân"
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-white/15 px-2 text-[10.5px] font-semibold text-white backdrop-blur-xs transition hover:bg-white/25"
                >
                  <RotateCw size={11} />
                  <span>Mặt sau</span>
                </button>
              </div>
            </div>

            {/* Hàng 2: Chip EMV + Số tài khoản ngân hàng LỘ RÕ KHÔNG CHE */}
            <div className="relative z-10 my-1 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {/* Chip EMV mô phỏng */}
                  <span
                    aria-hidden="true"
                    className={`relative grid h-7 w-10 grid-cols-3 gap-px overflow-hidden rounded-md border bg-linear-to-br from-amber-200 via-amber-300 to-amber-500 p-0.5 shadow-inner ${style.chipBorder}`}
                  >
                    <span className="rounded-[1px] border border-amber-800/35" />
                    <span className="rounded-[1px] border border-amber-800/35" />
                    <span className="rounded-[1px] border border-amber-800/35" />
                    <span className="rounded-[1px] border border-amber-800/35" />
                    <span className="rounded-[1px] border border-amber-800/35" />
                    <span className="rounded-[1px] border border-amber-800/35" />
                  </span>
                  <Wifi size={16} className="rotate-90 text-white/75" aria-hidden="true" />
                </div>

                <span
                  className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                    user.kyc.status === 'verified'
                      ? 'bg-emerald-400/25 text-emerald-100 ring-1 ring-emerald-300/40'
                      : user.kyc.status === 'pending'
                        ? 'bg-amber-400/25 text-amber-100 ring-1 ring-amber-300/40'
                        : 'bg-white/12 text-white/80'
                  }`}
                >
                  KYC: {kycLabel.text}
                </span>
              </div>

              <div className="rounded-xl bg-black/22 px-3 py-2 backdrop-blur-xs ring-1 ring-white/12">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-white/70">
                    Số tài khoản / Số thẻ ngân hàng (Lộ rõ)
                  </span>
                  {primaryCard && getRawBankAccount(primaryCard) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyValue('số tài khoản', getRawBankAccount(primaryCard));
                      }}
                      className="inline-flex h-5.5 items-center gap-1 rounded bg-white/15 px-1.5 text-[10px] font-semibold text-white transition hover:bg-white/30"
                    >
                      <Copy size={10} />
                      <span>Sao chép</span>
                    </button>
                  )}
                </div>
                <p className="mt-0.5 truncate font-mono text-[16px] font-bold tracking-[0.12em] text-white tabular-nums sm:text-[17px]">
                  {primaryCard ? formatUnmaskedBankAccount(primaryCard) : 'CHƯA ĐĂNG KÝ NGÂN HÀNG'}
                </p>
                {primaryCard?.holderName && (
                  <p className="mt-0.5 truncate text-[10.5px] font-semibold uppercase tracking-wide text-white/80">
                    Chủ TK: {primaryCard.holderName}
                    {user.cards.length > 1 ? ` (+${user.cards.length - 1} thẻ khác ở mặt sau)` : ''}
                  </p>
                )}
              </div>
            </div>

            {/* Hàng 3: Tên hội viên & Số dư khả dụng */}
            <div className="relative z-10 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[9.5px] uppercase tracking-wider text-white/65">
                  Hội viên · @{user.username}
                </p>
                <p className="truncate text-[14px] font-bold uppercase tracking-wide text-white">
                  {user.fullName}
                </p>
                <p className="truncate text-[11px] text-white/80 tabular-nums">
                  {user.phone} · Mã: {user.memberCode}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="text-[9.5px] uppercase tracking-wider text-white/70">
                  Số dư khả dụng
                </p>
                <p className="text-[16px] font-extrabold text-white drop-shadow-xs">
                  {formatVnd(user.points)}
                </p>
                {lockedProjectBalance > 0 && (
                  <p className="text-[10.5px] text-cyan-200">
                    Gói: {formatVnd(lockedProjectBalance)}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* ================= MẶT SAU THẺ NGÂN HÀNG 3D (TOÀN BỘ THÔNG TIN CÁ NHÂN) ================= */}
          <div
            className={`absolute inset-0 flex flex-col overflow-hidden rounded-2xl text-white shadow-lg ring-1 ring-white/15 ${style.backBg}`}
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            {/* Dải từ thẻ ngân hàng */}
            <div className="flex h-10 shrink-0 items-center justify-between bg-slate-950/90 px-3.5">
              <span className="truncate font-mono text-[11px] tracking-wider text-slate-300">
                HỒ SƠ CÁ NHÂN · {user.memberCode}
              </span>
              <button
                type="button"
                onClick={() => setFlipped(false)}
                className="inline-flex h-6.5 items-center gap-1 rounded-full bg-white/15 px-2.5 text-[10.5px] font-semibold text-white transition hover:bg-white/25"
              >
                <RotateCw size={11} />
                <span>Mặt trước</span>
              </button>
            </div>

            {/* Nội dung toàn bộ thông tin cá nhân & ngân hàng (cuộn mượt) */}
            <div className="no-scrollbar flex-1 space-y-2 overflow-y-auto px-3.5 py-2.5 text-[11.5px]">
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-xl bg-white/10 p-2.5 backdrop-blur-xs">
                <div className="min-w-0">
                  <span className="block text-[9.5px] text-white/65">Họ & tên</span>
                  <span className="block truncate font-bold text-white">{user.fullName}</span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[9.5px] text-white/65">Số điện thoại</span>
                  <span className="block truncate font-semibold text-white tabular-nums">
                    {user.info.phone || user.phone}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[9.5px] text-white/65">Số CCCD</span>
                  <span className="block truncate font-mono font-semibold text-amber-200 tabular-nums">
                    {user.info.cccd || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[9.5px] text-white/65">Ngày sinh / Giới tính</span>
                  <span className="block truncate font-semibold text-white">
                    {user.info.birthday || '—'} · {user.info.gender || '—'}
                  </span>
                </div>
                <div className="col-span-2 min-w-0">
                  <span className="block text-[9.5px] text-white/65">Email đăng ký</span>
                  <span className="block truncate font-medium text-white">
                    {user.info.email || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="col-span-2 min-w-0">
                  <span className="block text-[9.5px] text-white/65">Địa chỉ / Tỉnh thành</span>
                  <span className="block truncate font-medium text-white">
                    {[user.info.address, user.info.province].filter(Boolean).join(', ') ||
                      'Chưa cập nhật'}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[9.5px] text-white/65">Nghề nghiệp</span>
                  <span className="block truncate font-medium text-white">
                    {user.info.occupation || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[9.5px] text-white/65">Mã giới thiệu / Ngày ĐK</span>
                  <span className="block truncate font-medium text-white tabular-nums">
                    {user.referralCode || '—'} · {user.registeredAt}
                  </span>
                </div>
              </div>

              {/* Toàn bộ thẻ ngân hàng đã liên kết (LỘ RÕ STK) */}
              <div className="rounded-xl bg-black/25 p-2.5 ring-1 ring-white/10">
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-cyan-200">
                  <CreditCard size={11} />
                  <span>Ngân hàng liên kết ({user.cards.length})</span>
                </p>
                {user.cards.length > 0 ? (
                  <ul className="mt-1.5 space-y-1.5">
                    {user.cards.map((c) => {
                      const raw = getRawBankAccount(c);
                      return (
                        <li
                          key={c.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white/8 px-2 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-bold text-white">
                              {c.bank}
                              {c.bankCode ? ` (${c.bankCode})` : ''}
                              {c.isDefault ? ' · Mặc định' : ''}
                            </p>
                            <p className="truncate font-mono text-[12px] font-bold tracking-wider text-amber-200 tabular-nums">
                              {formatUnmaskedBankAccount(c)}
                            </p>
                            {c.holderName && (
                              <p className="truncate text-[10px] uppercase text-white/75">
                                {c.holderName}
                              </p>
                            )}
                          </div>
                          {raw && (
                            <button
                              type="button"
                              onClick={() => onCopyValue('số tài khoản', raw)}
                              className="inline-flex h-6 shrink-0 items-center gap-1 rounded bg-white/15 px-1.5 text-[10px] font-semibold text-white hover:bg-white/25"
                            >
                              <Copy size={10} />
                              <span>Copy</span>
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-1 text-[11px] text-white/65">Chưa liên kết thẻ ngân hàng.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Thanh điều khiển trực tiếp gắn liền ngay dưới thẻ 3D */}
      <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5">
        {/* Hàng 1: Công tắc Bật/Tắt lãi 09:00 + ước tính lãi ngày */}
        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
          <div className="min-w-0">
            <p className="text-[11.5px] font-bold text-slate-800">Tự động cộng lãi 09:00</p>
            <p className="truncate text-[11px] text-slate-500 tabular-nums">
              {interestOn
                ? `Đang bật · +${formatVnd(dailyEst.amount)}/ngày (${dailyEst.rate}%)`
                : `Đang tắt · ${dailyEst.rate}%/ngày`}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={interestOn}
            aria-label={`Bật hoặc tắt lãi 09:00 cho ${user.fullName}`}
            disabled={interestToggleBusy}
            onClick={() => onToggleDailyInterest(user)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
              interestOn ? 'bg-emerald-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block size-4.5 transform rounded-full bg-white shadow transition-transform ${
                interestOn ? 'translate-x-5.5' : 'translate-x-0.75'
              }`}
            />
          </button>
        </div>

        {/* Hàng 2: Các nút thao tác nhanh (Khóa TK, Khóa rút, +/- VNĐ, Lật thẻ, Chi tiết) */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <button
            type="button"
            disabled={lockBusy}
            onClick={() => onToggleAccountLock(user, !user.accountLocked)}
            className={`inline-flex h-8.5 items-center justify-center gap-1 rounded-lg px-2 text-[11.5px] font-semibold transition disabled:opacity-50 ${
              user.accountLocked
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
            }`}
          >
            {user.accountLocked ? <Unlock size={12.5} /> : <Lock size={12.5} />}
            <span>{user.accountLocked ? 'Mở TK' : 'Khóa TK'}</span>
          </button>

          <button
            type="button"
            disabled={lockBusy}
            onClick={() => onToggleWithdrawLock(user, !user.withdrawLocked)}
            className={`inline-flex h-8.5 items-center justify-center gap-1 rounded-lg px-2 text-[11.5px] font-semibold transition disabled:opacity-50 ${
              user.withdrawLocked
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100'
            }`}
          >
            {user.withdrawLocked ? <Unlock size={12.5} /> : <Ban size={12.5} />}
            <span>{user.withdrawLocked ? 'Mở rút' : 'Khóa rút'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAdjust(user)}
            className="inline-flex h-8.5 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11.5px] font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Coins size={12.5} className="text-[#077d8e]" />
            <span>+/- VNĐ</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenDetail(user, 'controls')}
            className="relative inline-flex h-8.5 items-center justify-center gap-1 rounded-lg bg-[#077d8e] px-2 text-[11.5px] font-semibold text-white transition hover:bg-[#083a56]"
          >
            <SlidersHorizontal size={12.5} />
            <span>Quản lý</span>
            {user.kyc.status === 'pending' && (
              <span
                aria-label="Có hồ sơ KYC chờ duyệt"
                className="size-2 rounded-full bg-amber-300"
              />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
