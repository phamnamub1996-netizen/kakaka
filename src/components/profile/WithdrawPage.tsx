import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  CreditCard,
  Lock,
  Plus,
  Wallet,
  X,
} from 'lucide-react';
import { useBanks } from '../../hooks/useBanks';
import { formatVnd } from '../../lib/format';
import type { LinkedCard } from '../../types';
import BankLogo from '../BankLogo';
import SubPage from './SubPage';

interface WithdrawPageProps {
  points: number;
  cards: LinkedCard[];
  hasWithdrawPin: boolean;
  hasWithdrawPinHash?: boolean;
  withdrawLocked?: boolean;
  withdrawLockReason?: string | null;
  onOpenChat?: (preset?: string) => void;
  onVerifyPin: (pin: string) => Promise<boolean>;
  onConfirmWithdraw: (vndAmount: number, bankName: string, last4?: string, txCode?: string) => void;
  onLinkCard: () => void;
  onOpenHistory?: () => void;
  onNotify: (text: string) => void;
  onBack: () => void;
}

const PRESET_VND = [100_000, 500_000, 1_000_000, 5_000_000];
const MIN_VND = 10_000;

function resolveCardBank(card: LinkedCard, matchBank: ReturnType<typeof useBanks>['matchBank']) {
  const found = matchBank(card.bankId, card.bank, card.bankCode);
  if (found) return card.bankLogo ? { ...found, roundLogoUrl: card.bankLogo } : found;
  if (card.bankLogo) {
    return {
      id: card.bankId ?? card.id,
      shortName: card.bank,
      fullName: card.bank,
      code: card.bankCode ?? '',
      roundLogoUrl: card.bankLogo,
      primary: '#006775',
      accent: '#e0f4f5',
      shape: 'circle' as const,
    };
  }
  return undefined;
}

interface Receipt {
  code: string;
  vnd: number;
  bank: string;
  last4: string;
  newBalance: number;
  time: string;
}

export default function WithdrawPage({
  points,
  cards,
  hasWithdrawPin,
  hasWithdrawPinHash,
  withdrawLocked,
  withdrawLockReason,
  onOpenChat,
  onVerifyPin,
  onConfirmWithdraw,
  onLinkCard,
  onOpenHistory,
  onNotify,
  onBack,
}: WithdrawPageProps) {
  const { matchBank } = useBanks();
  const defaultCard = cards.find((c) => c.isDefault) ?? cards[0] ?? null;

  const [rawVnd, setRawVnd] = useState('100000');
  const [selectedCardId, setSelectedCardId] = useState<string>(defaultCard?.id ?? '');
  const [error, setError] = useState('');
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const selectedCard = cards.find((c) => c.id === selectedCardId) ?? defaultCard;
  const vndAmount = Number(rawVnd.replace(/\D/g, '')) || 0;
  const isValid = !withdrawLocked && vndAmount >= MIN_VND && vndAmount <= points && Boolean(selectedCard);

  const handleVndInput = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 12);
    setRawVnd(digits);
    setError('');
  };

  const executeWithdraw = () => {
    if (withdrawLocked || !selectedCard) return;
    const now = new Date();
    const txCode = `RUT-${String(now.getTime()).slice(-6)}`;
    onConfirmWithdraw(vndAmount, selectedCard.bank, selectedCard.last4, txCode);
    setReceipt({
      code: txCode,
      vnd: vndAmount,
      bank: selectedCard.bank,
      last4: selectedCard.last4,
      newBalance: Math.max(0, points - vndAmount),
      time: now.toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
    });
    setPinModalOpen(false);
    setPin('');
    setPinError('');
    onNotify(`Đã gửi yêu cầu rút ${formatVnd(vndAmount)} chờ duyệt`);
  };

  const handleStartWithdraw = () => {
    if (withdrawLocked) {
      setError(
        withdrawLockReason ||
          'Tính năng rút tiền đang được Quản trị viên tạm khóa. Vui lòng liên hệ CSKH để được hỗ trợ.',
      );
      return;
    }
    if (!selectedCard) {
      setError('Vui lòng liên kết thẻ ngân hàng để nhận tiền.');
      return;
    }
    if (vndAmount < MIN_VND) {
      setError(`Số tiền rút tối thiểu là ${formatVnd(MIN_VND)}.`);
      return;
    }
    if (vndAmount > points) {
      setError(`Số dư hiện tại không đủ (tối đa ${formatVnd(points)}).`);
      return;
    }
    setError('');
    if (!hasWithdrawPin || !hasWithdrawPinHash) {
      setError(
        hasWithdrawPin
          ? 'Mật khẩu rút tiền cần được chuẩn hóa bảo mật mới. Vui lòng nhấn "Thiết lập lại PIN" bên dưới.'
          : 'Bạn cần đăng ký mật khẩu rút tiền 6 số trước khi gửi yêu cầu rút tiền.',
      );
      return;
    }
    setPin('');
    setPinError('');
    setPinModalOpen(true);
  };

  const handlePinConfirm = async () => {
    if (verifyingPin) return;
    if (pin.length !== 6) {
      setPinError('Vui lòng nhập đủ 6 chữ số mật khẩu rút tiền.');
      return;
    }
    setVerifyingPin(true);
    setPinError('');
    try {
      const ok = await onVerifyPin(pin);
      if (!ok) {
        setPinError('Mật khẩu rút tiền không chính xác. Vui lòng kiểm tra lại.');
        return;
      }
      executeWithdraw();
    } finally {
      setVerifyingPin(false);
    }
  };

  if (receipt) {
    return (
      <SubPage title="Rút tiền" onBack={onBack}>
        <div className="flex shrink-0 flex-col gap-3.5 pb-4">
          <section className="flex flex-col items-center rounded-2xl bg-white p-5 text-center shadow-sm">
            <span className="grid size-14 place-items-center rounded-full bg-amber-50 text-amber-600">
              <CheckCircle2 size={32} strokeWidth={1.85} aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-[17px] font-semibold text-ink">Yêu cầu rút tiền đang chờ duyệt</h2>
            <p className="mt-1 text-[28px] font-semibold tracking-tight text-brand-deep tabular-nums">
              {formatVnd(receipt.vnd)}
            </p>
            <p className="text-[13px] text-muted tabular-nums">
              Đã tạm giữ -{formatVnd(receipt.vnd)} để chờ quản trị viên phê duyệt
            </p>

            <dl className="mt-4 w-full divide-y divide-brand/10 border-t border-brand/10 text-sm">
              <div className="flex justify-between py-2.5">
                <dt className="text-muted">Mã giao dịch</dt>
                <dd className="font-medium text-ink tabular-nums">{receipt.code}</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted">Trạng thái</dt>
                <dd className="font-semibold text-amber-700">Chờ quản trị viên phê duyệt</dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted">Tài khoản nhận</dt>
                <dd className="font-medium text-ink">
                  {receipt.bank} •••• {receipt.last4}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted">Số dư còn lại</dt>
                <dd className="font-semibold text-brand tabular-nums">
                  {formatVnd(receipt.newBalance)}
                </dd>
              </div>
              <div className="flex justify-between py-2.5">
                <dt className="text-muted">Thời gian</dt>
                <dd className="font-medium text-ink tabular-nums">{receipt.time}</dd>
              </div>
            </dl>
          </section>

          <div className="grid grid-cols-2 gap-2.5">
            {onOpenHistory ? (
              <button
                type="button"
                onClick={onOpenHistory}
                className="h-12 rounded-full bg-mint text-[14px] font-semibold text-brand transition active:scale-[0.98]"
              >
                Xem lịch sử
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="h-12 rounded-full bg-mint text-[14px] font-semibold text-brand transition active:scale-[0.98]"
              >
                Rút tiếp
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="h-12 rounded-full bg-brand text-[14px] font-semibold text-white transition active:scale-[0.98]"
            >
              Hoàn tất
            </button>
          </div>
        </div>
      </SubPage>
    );
  }

  return (
    <SubPage title="Rút tiền" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-3.5 pb-4">
        {/* Thẻ số dư khả dụng */}
        <section className="flex items-center justify-between rounded-2xl bg-linear-to-br from-brand to-brand-deep px-4 py-3.5 text-white shadow-sm">
          <div>
            <p className="text-[12px] text-white/75">Số dư khả dụng</p>
            <p className="mt-0.5 text-[22px] font-semibold tracking-tight tabular-nums">
              {formatVnd(points)}
            </p>
          </div>
          <div className="rounded-xl bg-white/12 px-3 py-1.5 text-right">
            <p className="text-[11px] text-white/75">Phí rút tiền</p>
            <p className="text-[12.5px] font-semibold text-[#f0d394]">Miễn phí</p>
          </div>
        </section>

        {withdrawLocked && (
          <section className="rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900 shadow-xs">
            <div className="flex items-start gap-2.5">
              <Lock size={18} className="mt-0.5 shrink-0 text-red-600" />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold text-red-800">
                  Tính năng rút tiền đang tạm khóa
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-red-700">
                  {withdrawLockReason ||
                    'Quản trị viên đã tạm khóa chức năng rút tiền trên tài khoản này để rà soát đối soát.'}
                </p>
                {onOpenChat && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenChat(
                        'Chào CSKH, tài khoản của tôi đang bị tạm khóa tính năng rút tiền. Nhờ hỗ trợ kiểm tra giúp tôi.',
                      )
                    }
                    className="mt-2.5 inline-flex h-9 items-center rounded-xl bg-red-600 px-3.5 text-[12.5px] font-semibold text-white hover:bg-red-700"
                  >
                    Liên hệ CSKH hỗ trợ
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Nhập số tiền cần rút */}
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="withdraw-vnd" className="text-[14px] font-semibold text-ink">
              Số tiền rút (VNĐ)
            </label>
            <button
              type="button"
              onClick={() => {
                setRawVnd(String(points));
                setError('');
              }}
              className="text-[12px] font-semibold text-brand active:opacity-75"
            >
              Rút tối đa
            </button>
          </div>

          <div className="mt-2 flex items-center rounded-xl bg-canvas px-3.5 ring-1 ring-brand/20 focus-within:ring-2 focus-within:ring-brand">
            <input
              id="withdraw-vnd"
              type="text"
              inputMode="numeric"
              value={vndAmount > 0 ? vndAmount.toLocaleString('vi-VN') : ''}
              onChange={(e) => handleVndInput(e.target.value)}
              placeholder="0"
              className="h-12 min-w-0 flex-1 bg-transparent text-[21px] font-semibold text-ink tabular-nums outline-none placeholder:text-muted/50"
            />
            <span className="ml-2 text-[14px] font-semibold text-muted">VNĐ</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[clamp(0.74rem,3.2vw,0.8rem)]">
            <span className="text-muted">Thực nhận · Miễn phí</span>
            <span className="font-semibold text-brand tabular-nums">
              {formatVnd(vndAmount)}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-2">
            {PRESET_VND.map((preset) => {
              const active = vndAmount === preset;
              const disabled = preset > points;
              const label =
                preset >= 1_000_000
                  ? `${preset / 1_000_000} Tr`
                  : `${preset / 1_000}K`;
              return (
                <button
                  key={preset}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active}
                  onClick={() => {
                    setRawVnd(String(preset));
                    setError('');
                  }}
                  className={`flex h-10 min-w-0 flex-col items-center justify-center rounded-xl px-1 transition active:scale-[0.97] disabled:opacity-40 ${
                    active
                      ? 'bg-brand text-white shadow-sm'
                      : 'bg-canvas text-ink ring-1 ring-brand/10 hover:bg-mint/50'
                  }`}
                >
                  <span className="max-w-full truncate text-[clamp(0.7rem,3.1vw,0.78rem)] font-semibold tabular-nums">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Tài khoản nhận tiền */}
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="flex items-center gap-1.5 text-[14px] font-semibold text-ink">
            <Wallet size={16} strokeWidth={1.9} className="text-brand" aria-hidden="true" />
            <span>Tài khoản nhận tiền</span>
          </h2>

          {cards.length > 0 ? (
            <ul className="mt-2.5 flex flex-col gap-2">
              {cards.map((card) => {
                const active = selectedCard?.id === card.id;
                const bank = resolveCardBank(card, matchBank);
                return (
                  <li key={card.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedCardId(card.id);
                        setError('');
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition active:scale-[0.99] ${
                        active
                          ? 'bg-mint/60 ring-1.5 ring-brand'
                          : 'bg-canvas ring-1 ring-brand/10'
                      }`}
                    >
                      {bank ? (
                        <BankLogo bank={bank} size="sm" />
                      ) : (
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-brand">
                          <CreditCard size={18} strokeWidth={1.75} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold text-ink">
                          {card.bank}
                        </span>
                        <span className="block text-[12px] text-muted tabular-nums">
                          {card.type} · •••• {card.last4}
                        </span>
                      </span>
                      <span
                        className={`grid size-5 shrink-0 place-items-center rounded-full ${
                          active ? 'bg-brand text-white' : 'ring-1.5 ring-brand/25'
                        }`}
                      >
                        {active && <Check size={12} strokeWidth={2.6} />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-[13px] text-muted">
              Chưa có thẻ ngân hàng liên kết.
            </p>
          )}

          <button
            type="button"
            onClick={onLinkCard}
            className="mt-2.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-mint/60 text-[13px] font-semibold text-brand transition active:scale-[0.98]"
          >
            <Plus size={16} strokeWidth={2} aria-hidden="true" />
            <span>Liên kết thẻ ngân hàng</span>
          </button>
        </section>

        {(!hasWithdrawPin || !hasWithdrawPinHash) && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-900">
            <span className="flex items-center gap-2">
              <Lock size={15} strokeWidth={1.9} className="shrink-0" aria-hidden="true" />
              {hasWithdrawPin
                ? 'Cần thiết lập lại mật khẩu rút tiền 6 số để kích hoạt xác thực bảo mật.'
                : 'Chưa đăng ký mật khẩu rút tiền 6 số.'}
            </span>
            <button
              type="button"
              onClick={onLinkCard}
              className="shrink-0 font-semibold text-brand underline-offset-2 hover:underline"
            >
              {hasWithdrawPin ? 'Thiết lập lại PIN' : 'Thiết lập'}
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2 text-[12.5px] font-medium text-red-700">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={withdrawLocked}
          onClick={handleStartWithdraw}
          className={`h-12 w-full rounded-full text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
            isValid ? 'bg-brand-deep hover:bg-brand' : 'bg-brand-deep/45'
          }`}
        >
          {withdrawLocked ? 'Tính năng rút tiền đang tạm khóa' : `Rút tiền · ${formatVnd(vndAmount)}`}
        </button>
      </div>

      {/* Hộp xác thực mật khẩu rút tiền 6 số */}
      {pinModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="withdraw-pin-title"
          className="absolute inset-0 z-40 flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-6"
        >
          <div className="w-full animate-rise rounded-3xl bg-white p-5 shadow-2xl sm:max-w-md">
            <div className="flex items-center justify-between gap-2">
              <h3 id="withdraw-pin-title" className="text-[16px] font-semibold text-ink">
                Nhập mật khẩu rút tiền
              </h3>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setPinModalOpen(false)}
                className="grid size-9 place-items-center rounded-full text-muted hover:bg-canvas"
              >
                <X size={19} strokeWidth={2} />
              </button>
            </div>
            <p className="mt-1 text-[13px] text-muted">
              Xác nhận rút <strong className="text-ink tabular-nums">{formatVnd(vndAmount)}</strong> về {selectedCard?.bank} •••• {selectedCard?.last4}.
            </p>

            <input
              type="password"
              inputMode="numeric"
              autoFocus
              maxLength={6}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                setPinError('');
              }}
              placeholder="••••••"
              aria-label="Mật khẩu rút tiền 6 chữ số"
              className="mt-4 h-13 w-full rounded-xl bg-canvas text-center font-mono text-[24px] tracking-[0.55em] text-ink ring-1 ring-brand/20 outline-none focus:ring-2 focus:ring-brand"
            />
            {pinError && (
              <p role="alert" className="mt-2 text-center text-[12.5px] font-medium text-red-600">
                {pinError}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="h-11 rounded-full bg-mint text-[14px] font-semibold text-brand"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={verifyingPin}
                onClick={() => void handlePinConfirm()}
                className="h-11 rounded-full bg-brand text-[14px] font-semibold text-white disabled:opacity-60"
              >
                {verifyingPin ? 'Đang xác thực...' : 'Xác nhận rút'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setPinModalOpen(false);
                onLinkCard();
              }}
              className="mt-3 block w-full text-center text-[12px] font-medium text-brand hover:underline"
            >
              Quên mật khẩu rút tiền? Thiết lập lại PIN
            </button>
          </div>
        </div>
      )}
    </SubPage>
  );
}
