import { useEffect, useState } from 'react';
import { Check, Copy, Lock, TicketPercent } from 'lucide-react';
import { benefits, gifts, TIER_ORDER, TIER_THRESHOLDS } from '../data/account';
import { getTier } from '../data/tiers.js';
import type { Account } from '../hooks/useAccount';
import { copyText } from '../lib/copyText.js';
import { formatDate, formatVnd } from '../lib/format';
import type { CardTier, Gift, Voucher } from '../types';
import Sheet from './Sheet';
import TierCardArt from './TierCardArt';
import SubPage, { Segmented } from './profile/SubPage';

const BRAND_FILTERS = ['Tất cả', 'Vinhomes', 'Vinpearl', 'VinFast', 'Giải trí'] as const;
const TIER_OPTIONS = TIER_ORDER.map((value) => ({ value, label: getTier(value).label }));

const rank = (tier: CardTier) => TIER_ORDER.indexOf(tier);

interface ExclusiveOffersPageProps {
  account: Account;
  onBack: () => void;
  onNotify: (text: string) => void;
}

export default function ExclusiveOffersPage({
  account,
  onBack,
  onNotify,
}: ExclusiveOffersPageProps) {
  const { member, points, vouchers, redeemGift } = account;
  const [brand, setBrand] = useState<(typeof BRAND_FILTERS)[number]>('Tất cả');
  const [selectedTier, setSelectedTier] = useState<CardTier>(member.tier);
  const [activeVoucher, setActiveVoucher] = useState<Voucher | null>(null);
  const [pendingGift, setPendingGift] = useState<Gift | null>(null);

  useEffect(() => {
    setSelectedTier(member.tier);
  }, [member.tier]);

  const memberRank = rank(member.tier);
  const nextTier = memberRank < TIER_ORDER.length - 1 ? TIER_ORDER[memberRank + 1] : null;
  const currentRange = TIER_THRESHOLDS[member.tier];
  const nextTarget = nextTier ? TIER_THRESHOLDS[nextTier].min : currentRange.min;
  const currentFloor = currentRange.min;
  const progress = nextTier
    ? Math.max(
        0,
        Math.min(100, ((points - currentFloor) / Math.max(1, nextTarget - currentFloor)) * 100),
      )
    : 100;
  const pointsLeft = nextTier ? Math.max(0, nextTarget - points) : 0;

  const filteredVouchers =
    brand === 'Tất cả' ? vouchers : vouchers.filter((v) => v.brand === brand);
  const filteredGifts =
    brand === 'Tất cả' ? gifts : gifts.filter((g) => g.brand === brand);
  const tierBenefits = benefits.filter((b) => b.from === selectedTier);

  const handleCopy = async (code: string) => {
    const ok = await copyText(code);
    onNotify(ok ? `Đã sao chép mã ${code}` : `Mã ưu đãi: ${code}`);
  };

  const confirmRedeem = () => {
    if (!pendingGift) return;
    if (points < pendingGift.cost) {
      onNotify('Số dư VNĐ chưa đủ để đổi ưu đãi này');
      setPendingGift(null);
      return;
    }
    redeemGift(pendingGift);
    onNotify(`Đã đổi thành công: ${pendingGift.title}`);
    setPendingGift(null);
  };

  return (
    <>
      <SubPage title="Ưu đãi đặc quyền" onBack={onBack}>
        <div className="flex shrink-0 flex-col gap-4 pb-3">
          {/* Thẻ hạng hiện tại & tiến độ số dư */}
          <section
            aria-label="Hạng thẻ và tiến độ"
            className="rounded-2xl bg-white p-3.5 shadow-sm"
          >
            <TierCardArt
              member={{
                name: member.name,
                memberCode: member.memberCode,
                tier: member.tier,
                balance: member.balance,
              }}
            />

            <div className="mt-3 grid grid-cols-2 divide-x divide-brand/10 border-t border-brand/10 pt-3 text-center">
              <div>
                <p className="text-[11.5px] text-muted">Số dư khả dụng</p>
                <p className="mt-0.5 text-[15.5px] font-semibold text-brand-deep tabular-nums">
                  {formatVnd(points)}
                </p>
              </div>
              <div>
                <p className="text-[11.5px] text-muted">Ưu đãi hiện có</p>
                <p className="mt-0.5 text-[15.5px] font-semibold text-brand-deep tabular-nums">
                  {member.vouchers} mã
                </p>
              </div>
            </div>

            <div className="mt-3 border-t border-brand/10 pt-2.5">
              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="font-medium text-ink">
                  {account.tierLockedByAdmin
                    ? `Đã kích hoạt hạng đặc quyền ${getTier(member.tier).label}`
                    : nextTier
                      ? `Tiến độ lên hạng ${getTier(nextTier).label}`
                      : 'Hạng cao nhất · Trọn bộ đặc quyền'}
                </span>
                <span className="shrink-0 text-muted tabular-nums">
                  {account.tierLockedByAdmin
                    ? 'Đang hiệu lực'
                    : nextTier
                      ? `Còn ${formatVnd(pointsLeft)}`
                      : '100%'}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="mt-2 h-2 overflow-hidden rounded-full bg-mint"
              >
                <div
                  className="h-full rounded-full bg-brand transition-all duration-300"
                  style={{ width: `${account.tierLockedByAdmin ? 100 : progress}%` }}
                />
              </div>
            </div>
          </section>

          {/* Bộ lọc nhanh theo thương hiệu */}
          <div
            role="group"
            aria-label="Lọc ưu đãi theo thương hiệu"
            className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4"
          >
            {BRAND_FILTERS.map((item) => {
              const active = item === brand;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBrand(item)}
                  className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition active:scale-95 ${
                    active
                      ? 'bg-brand-deep text-white shadow-sm'
                      : 'bg-white text-muted shadow-sm hover:text-ink'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>

          {/* Ưu đãi nổi bật đổi bằng VNĐ */}
          <section aria-labelledby="offers-featured-title" className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between px-1">
              <h2
                id="offers-featured-title"
                className="text-[16px] font-semibold text-ink"
              >
                Đổi ưu đãi bằng số dư VNĐ
              </h2>
              <span className="text-[12px] text-muted tabular-nums">
                {filteredGifts.length} ưu đãi
              </span>
            </div>

            {filteredGifts.length === 0 ? (
              <p className="rounded-2xl bg-white px-4 py-6 text-center text-[13.5px] text-muted shadow-sm">
                Chưa có ưu đãi đổi thưởng cho thương hiệu này.
              </p>
            ) : (
              <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1">
                {filteredGifts.map((gift) => {
                  const enough = points >= gift.cost;
                  return (
                    <article
                      key={gift.id}
                      className="flex w-[min(240px,74vw)] shrink-0 snap-start flex-col rounded-2xl bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={gift.image}
                          alt={gift.brand}
                          draggable={false}
                          className="size-11 shrink-0 rounded-[18%] object-cover shadow-sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-medium text-brand">
                            {gift.brand}
                          </p>
                          <p className="text-[11.5px] text-muted tabular-nums">
                            HSD {formatDate(gift.expires)}
                          </p>
                        </div>
                      </div>
                      <h3 className="mt-3 line-clamp-2 min-h-[40px] text-[14.5px] leading-snug font-semibold text-ink">
                        {gift.title}
                      </h3>
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-brand/10 pt-3">
                        <span className="text-[13.5px] font-semibold text-brand-deep tabular-nums">
                          {formatVnd(gift.cost)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingGift(gift)}
                          className={`h-9 shrink-0 rounded-full px-3.5 text-[12.5px] font-semibold whitespace-nowrap transition active:scale-95 ${
                            enough
                              ? 'bg-brand text-white hover:bg-brand-deep'
                              : 'bg-canvas text-muted'
                          }`}
                        >
                          {enough ? 'Đổi ngay' : 'Chưa đủ'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Ưu đãi của bạn (dùng mã ngay) */}
          <section aria-labelledby="offers-owned-title" className="flex flex-col gap-2.5">
            <div className="flex items-baseline justify-between px-1">
              <h2
                id="offers-owned-title"
                className="text-[16px] font-semibold text-ink"
              >
                Mã ưu đãi sẵn sàng dùng
              </h2>
              <span className="text-[12px] text-muted tabular-nums">
                {filteredVouchers.reduce((s, v) => s + v.quantity, 0)} mã
              </span>
            </div>

            {filteredVouchers.length === 0 ? (
              <p className="rounded-2xl bg-white px-4 py-6 text-center text-[13.5px] text-muted shadow-sm">
                Bạn chưa có mã ưu đãi nào cho thương hiệu này.
              </p>
            ) : (
              <ul className="divide-y divide-brand/10 rounded-2xl bg-white px-4 shadow-sm">
                {filteredVouchers.map((voucher) => (
                  <li
                    key={voucher.id}
                    className="flex items-center gap-3 py-3.5"
                  >
                    <img
                      src={voucher.image}
                      alt={voucher.brand}
                      draggable={false}
                      className="size-11 shrink-0 rounded-[18%] object-cover shadow-sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-ink">
                        {voucher.title}
                      </p>
                      <p className="mt-0.5 text-[12px] text-muted tabular-nums">
                        {voucher.brand} · HSD {formatDate(voucher.expires)} · x{voucher.quantity}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveVoucher(voucher)}
                      className="h-9 shrink-0 rounded-full bg-mint px-3 text-[12.5px] font-semibold whitespace-nowrap text-brand transition hover:bg-brand/15 active:scale-95"
                    >
                      Dùng mã
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* So sánh quyền lợi theo hạng thẻ */}
          <section aria-labelledby="offers-compare-title" className="flex flex-col gap-2.5">
            <h2
              id="offers-compare-title"
              className="px-1 text-[16px] font-semibold text-ink"
            >
              Quyền lợi theo hạng thẻ
            </h2>
            <Segmented
              label="Chọn hạng thẻ để so sánh"
              options={TIER_OPTIONS}
              value={selectedTier}
              onChange={setSelectedTier}
            />
            <ul className="divide-y divide-brand/10 rounded-2xl bg-white px-4 shadow-sm">
              {tierBenefits.map((benefit) => {
                const owned = rank(benefit.from) <= memberRank;
                const Icon = owned ? Check : Lock;
                return (
                  <li key={`${benefit.from}-${benefit.title}`} className="flex items-start gap-3 py-3.5">
                    <span
                      className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${
                        owned ? 'bg-mint text-brand' : 'bg-canvas text-muted'
                      }`}
                    >
                      <Icon
                        size={16}
                        strokeWidth={1.85}
                        role="img"
                        aria-label={owned ? 'Đã mở khóa' : 'Chưa mở khóa'}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-ink">
                        {benefit.title}
                      </p>
                      <p className="mt-0.5 text-[13px] leading-snug text-muted">
                        {benefit.detail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </SubPage>

      {/* Ngăn kéo xem và sao chép mã ưu đãi */}
      {activeVoucher && (
        <Sheet title="Sử dụng mã ưu đãi" onClose={() => setActiveVoucher(null)}>
          <div className="mt-3 flex flex-col items-center gap-3 rounded-2xl bg-white p-5 text-center shadow-sm">
            <span className="grid size-12 place-items-center rounded-full bg-mint text-brand">
              <TicketPercent size={24} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[12px] font-medium text-brand">{activeVoucher.brand}</p>
              <h3 className="mt-0.5 text-[16px] font-semibold text-ink">
                {activeVoucher.title}
              </h3>
              <p className="mt-1 text-[12.5px] text-muted tabular-nums">
                HSD {formatDate(activeVoucher.expires)} · Còn {activeVoucher.quantity} lượt
              </p>
            </div>
            <div className="w-full rounded-xl border border-dashed border-brand/35 bg-canvas px-4 py-3">
              <p className="text-[11px] text-muted">Mã ưu đãi (mẫu minh họa)</p>
              <p className="mt-1 font-mono text-[19px] font-semibold tracking-wider text-brand-deep">
                {activeVoucher.code}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(activeVoucher.code)}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand text-[14px] font-semibold text-white transition hover:bg-brand-deep active:scale-[0.98]"
            >
              <Copy size={17} strokeWidth={1.9} aria-hidden="true" />
              <span>Sao chép mã</span>
            </button>
          </div>
        </Sheet>
      )}

      {/* Ngăn kéo xác nhận đổi ưu đãi */}
      {pendingGift && (
        <Sheet title="Xác nhận đổi ưu đãi" onClose={() => setPendingGift(null)}>
          <div className="mt-3 flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <img
                src={pendingGift.image}
                alt={pendingGift.brand}
                className="size-12 shrink-0 rounded-[18%] object-cover shadow-sm"
              />
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-brand">{pendingGift.brand}</p>
                <p className="text-[15px] font-semibold text-ink">{pendingGift.title}</p>
                <p className="mt-0.5 text-[12px] text-muted tabular-nums">
                  HSD {formatDate(pendingGift.expires)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-y border-brand/10 py-3 text-[13.5px]">
              <span className="text-muted">Chi phí đổi ưu đãi</span>
              <span className="font-semibold text-brand-deep tabular-nums">
                {formatVnd(pendingGift.cost)}
              </span>
            </div>

            <p className="text-[12.5px] leading-relaxed text-muted tabular-nums">
              {points >= pendingGift.cost
                ? `Số dư sau khi đổi: ${formatVnd(points - pendingGift.cost)}. Mã ưu đãi sẽ được lưu vào Kho Voucher.`
                : `Bạn cần thêm ${formatVnd(pendingGift.cost - points)} để đổi ưu đãi này.`}
            </p>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setPendingGift(null)}
                className="h-11 flex-1 rounded-xl bg-canvas text-[14px] font-medium text-ink transition active:scale-[0.98]"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={points < pendingGift.cost}
                onClick={confirmRedeem}
                className="h-11 flex-1 rounded-xl bg-brand text-[14px] font-semibold text-white transition active:scale-[0.98] disabled:opacity-40"
              >
                Xác nhận đổi
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
