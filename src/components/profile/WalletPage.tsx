import { ArrowDownLeft, ArrowUpRight, CheckCircle2, CreditCard, History, Plus, ShieldCheck } from 'lucide-react';
import { useBanks } from '../../hooks/useBanks';
import type { LinkedCard, Member } from '../../types';
import BankLogo from '../BankLogo';
import TierCardArt from '../TierCardArt';
import SubPage from './SubPage';

interface WalletPageProps {
  member: Member;
  cards: LinkedCard[];
  hasWithdrawPin: boolean;
  onSetDefault: (id: string) => void;
  onUnlink: (id: string) => void;
  onLinkCard: () => void;
  onTopUp: () => void;
  onWithdraw: () => void;
  onOpenHistory?: () => void;
  onNotify: (text: string) => void;
  onBack: () => void;
}

export default function WalletPage({
  member,
  cards,
  hasWithdrawPin,
  onSetDefault,
  onLinkCard,
  onTopUp,
  onWithdraw,
  onOpenHistory,
  onNotify,
  onBack,
}: WalletPageProps) {
  const { matchBank } = useBanks();

  return (
    <SubPage title="Ví & Thẻ liên kết" onBack={onBack}>
      <div className="shrink-0">
        <TierCardArt member={member} />
      </div>
      <div className="flex shrink-0 items-center justify-between rounded-2xl bg-white px-4 py-3 shadow-sm">
        <span className="text-sm text-muted">Số dư khả dụng</span>
        <span className="text-lg font-semibold tabular-nums">{member.balance}</span>
      </div>

      <div className={`grid shrink-0 gap-2 ${onOpenHistory ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button
          type="button"
          onClick={onTopUp}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-brand px-3 text-[13px] font-semibold text-white shadow-sm transition active:scale-[0.98]"
        >
          <ArrowDownLeft size={16} strokeWidth={2} className="shrink-0" />
          <span className="truncate">Nạp tiền</span>
        </button>
        <button
          type="button"
          onClick={onWithdraw}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-white px-3 text-[13px] font-semibold text-brand-deep ring-1 ring-brand/20 shadow-sm transition hover:bg-mint/40 active:scale-[0.98]"
        >
          <ArrowUpRight size={16} strokeWidth={2} className="shrink-0 text-brand" />
          <span className="truncate">Rút tiền</span>
        </button>
        {onOpenHistory && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-white px-3 text-[13px] font-semibold text-ink ring-1 ring-brand/12 shadow-sm transition hover:bg-mint/35 active:scale-[0.98]"
          >
            <History size={16} strokeWidth={1.9} className="shrink-0 text-brand" />
            <span className="truncate">Lịch sử</span>
          </button>
        )}
      </div>

      <h2 className="mt-2 font-semibold">Thẻ ngân hàng</h2>
      {cards.length === 0 && (
        <p className="rounded-2xl bg-white px-4 py-3 text-sm text-muted shadow-sm">
          Chưa có thẻ ngân hàng liên kết.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {cards.map((card) => {
          const found = matchBank(card.bankId, card.bank, card.bankCode);
          const matchedBank = found
            ? card.bankLogo
              ? { ...found, roundLogoUrl: card.bankLogo }
              : found
            : card.bankLogo
              ? {
                  id: card.bankId ?? card.id,
                  shortName: card.bank,
                  fullName: card.bank,
                  code: card.bankCode ?? '',
                  roundLogoUrl: card.bankLogo,
                  primary: '#006775',
                  accent: '#e0f4f5',
                  shape: 'circle' as const,
                }
              : undefined;
          return (
            <li key={card.id} className="rounded-2xl bg-white px-4 pt-3 pb-1 shadow-sm">
              <div className="flex items-center gap-3">
                {matchedBank ? (
                  <BankLogo bank={matchedBank} size="md" />
                ) : (
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mint text-brand">
                    <CreditCard size={22} strokeWidth={1.75} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{card.bank}</span>
                  <span className="block truncate text-xs text-muted">
                    {card.holderName ? `${card.type} · ${card.holderName}` : card.type}
                  </span>
                </span>
                <span className="text-sm font-medium tabular-nums" aria-label={`Bốn số cuối ${card.last4}`}>
                  •••• {card.last4}
                </span>
              </div>
            <div className="mt-2 flex h-11 items-center justify-between border-t border-brand/10 text-[13px] font-medium">
              {card.isDefault ? (
                <span className="rounded-full bg-mint px-2.5 py-1 text-brand">Thẻ mặc định</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onSetDefault(card.id);
                    onNotify(`Đã đặt ${card.bank} làm thẻ mặc định`);
                  }}
                  className="h-11 text-brand"
                >
                  Đặt làm mặc định
                </button>
              )}
              <span className="text-xs text-muted">Đã bảo mật liên kết</span>
            </div>
            </li>
          );
        })}
      </ul>

      {hasWithdrawPin && (
        <div className="flex shrink-0 items-center gap-2 rounded-2xl bg-mint/70 px-4 py-3 text-[13px] font-medium text-brand">
          <CheckCircle2 size={17} strokeWidth={1.9} className="shrink-0" aria-hidden="true" />
          <span>Đã đăng ký mật khẩu rút tiền (6 chữ số)</span>
        </div>
      )}

      <button
        type="button"
        onClick={onLinkCard}
        className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-white transition active:scale-[0.98]"
      >
        <Plus size={20} strokeWidth={1.75} />
        Liên kết thẻ mới
      </button>
      <p className="flex items-center gap-2 text-xs text-muted">
        <ShieldCheck size={16} strokeWidth={1.75} className="shrink-0 text-brand" />
        Chỉ hiển thị 4 số cuối · Ngân hàng đã liên kết không thể tự ý xóa hoặc thay đổi.
      </p>
    </SubPage>
  );
}
