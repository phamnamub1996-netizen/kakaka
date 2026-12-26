import { useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { type VietnamBank } from '../../data/banks';
import { useBanks } from '../../hooks/useBanks';
import BankLogo from '../BankLogo';
import SubPage, { Segmented } from './SubPage';

const CARD_TYPES = [
  { value: 'Thẻ ghi nợ', label: 'Thẻ ghi nợ' },
  { value: 'Thẻ tín dụng', label: 'Thẻ tín dụng' },
  { value: 'Tài khoản NH', label: 'Tài khoản' },
] as const;

const isWeakPin = (pin: string) =>
  /^(\d)\1{5}$/.test(pin) ||
  pin === '123456' ||
  pin === '654321' ||
  pin === '012345' ||
  pin === '543210';

const formatCardDisplay = (digits: string) =>
  digits.replace(/(\d{4})(?=\d)/g, '$1 ');

interface PinFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (digits: string) => void;
  show: boolean;
  onToggleShow: () => void;
  placeholder?: string;
}

function PinInputBoxes({
  id,
  label,
  value,
  onChange,
  show,
  onToggleShow,
}: PinFieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[13px] font-medium text-ink">
          {label}
        </label>
        <button
          type="button"
          onClick={onToggleShow}
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          className="inline-flex h-8 items-center gap-1 rounded-full px-2 text-[12px] font-medium text-brand active:bg-mint"
        >
          {show ? <EyeOff size={14} strokeWidth={1.9} /> : <Eye size={14} strokeWidth={1.9} />}
          <span>{show ? 'Ẩn' : 'Hiện'}</span>
        </button>
      </div>

      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          inputMode="numeric"
          autoComplete="new-password"
          maxLength={6}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
          className="absolute inset-0 z-10 size-full cursor-text opacity-0"
        />
        <div
          aria-hidden="true"
          className="grid grid-cols-6 gap-2"
        >
          {Array.from({ length: 6 }).map((_, idx) => {
            const char = value[idx];
            const isCurrent = focused && (idx === value.length || (idx === 5 && value.length === 6));
            return (
              <span
                key={idx}
                className={`grid h-12 place-items-center rounded-xl border text-[18px] font-semibold tabular-nums transition ${
                  isCurrent
                    ? 'border-brand bg-mint/35 ring-2 ring-brand/25'
                    : char
                      ? 'border-brand/50 bg-white text-brand-deep'
                      : 'border-brand/15 bg-canvas text-muted'
                }`}
              >
                {char ? (show ? char : '•') : ''}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface LinkCardPageProps {
  defaultHolderName: string;
  hasWithdrawPin: boolean;
  onSubmit: (payload: {
    bank: string;
    bankId: string;
    bankCode?: string;
    bankFullName?: string;
    bankBin?: string;
    bankLogo?: string;
    type: string;
    accountNumber: string;
    last4: string;
    holderName: string;
    setAsDefault: boolean;
    pin: string;
  }) => void;
  onBack: () => void;
}

export default function LinkCardPage({
  defaultHolderName,
  hasWithdrawPin,
  onSubmit,
  onBack,
}: LinkCardPageProps) {
  const { banks, loading, fromApi } = useBanks();
  const [query, setQuery] = useState('');
  const [showAllBanks, setShowAllBanks] = useState(false);
  const [selectedBank, setSelectedBank] = useState<VietnamBank | null>(null);
  const [cardType, setCardType] = useState<string>('Tài khoản NH');
  const [cardNumber, setCardNumber] = useState('');
  const [holderName, setHolderName] = useState(defaultHolderName.toUpperCase());
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');

  const effectiveSelected =
    selectedBank ?? banks.find((b) => b.code.toUpperCase() === 'VCB') ?? banks[0] ?? null;

  const trimmedQuery = query.trim().toLowerCase();
  const filteredBanks = trimmedQuery
    ? banks.filter(
        (bank) =>
          bank.shortName.toLowerCase().includes(trimmedQuery) ||
          bank.code.toLowerCase().includes(trimmedQuery) ||
          (bank.bin && bank.bin.includes(trimmedQuery)) ||
          bank.fullName.toLowerCase().includes(trimmedQuery),
      )
    : showAllBanks
      ? banks
      : banks.filter((b) => b.popular).slice(0, 8);

  const digits = cardNumber.replace(/\D/g, '');
  const pinValid = /^\d{6}$/.test(pin);
  const pinMatches = pinValid && pin === confirmPin;
  const pinWeak = pinValid && isWeakPin(pin);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!effectiveSelected) {
      setError('Vui lòng chọn ngân hàng liên kết.');
      return;
    }
    if (digits.length < 8) {
      setError('Vui lòng nhập số thẻ hoặc số tài khoản hợp lệ (tối thiểu 8 chữ số).');
      return;
    }
    if (!holderName.trim()) {
      setError('Vui lòng nhập tên chủ thẻ / chủ tài khoản.');
      return;
    }
    if (!pinValid) {
      setError('Vui lòng đăng ký mật khẩu rút tiền gồm đúng 6 chữ số.');
      return;
    }
    if (pinWeak) {
      setError('Mật khẩu rút tiền quá dễ đoán. Vui lòng chọn 6 chữ số khác.');
      return;
    }
    if (!pinMatches) {
      setError('Mật khẩu xác nhận không khớp. Vui lòng nhập lại.');
      return;
    }

    setError('');
    onSubmit({
      bank: effectiveSelected.shortName,
      bankId: effectiveSelected.id,
      bankCode: effectiveSelected.code,
      bankFullName: effectiveSelected.fullName,
      bankBin: effectiveSelected.bin,
      bankLogo: effectiveSelected.roundLogoUrl || effectiveSelected.logoUrl,
      type: cardType,
      accountNumber: digits,
      last4: digits.slice(-4),
      holderName: holderName.trim().toUpperCase(),
      setAsDefault,
      pin,
    });
  };

  return (
    <SubPage title="Liên kết thẻ mới" onBack={onBack}>
      <form onSubmit={handleSubmit} className="flex shrink-0 flex-col gap-5 pb-4" noValidate>
        {/* Bước 1: Chọn ngân hàng */}
        <section aria-labelledby="bank-select-title" className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="bank-select-title" className="text-[15px] font-semibold text-ink">
              1. Chọn ngân hàng
            </h2>
            <span className="text-[12px] text-muted tabular-nums">
              {loading ? 'Đang cập nhật…' : `${banks.length} ngân hàng${fromApi ? ' · VietQR' : ''}`}
            </span>
          </div>

          <div className="relative mt-3">
            <Search
              size={17}
              strokeWidth={1.85}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm tên, mã ngân hàng hoặc BIN..."
              aria-label="Tìm kiếm ngân hàng"
              className="h-11 w-full rounded-xl bg-canvas pr-3 pl-10 text-[14px] text-ink placeholder:text-muted"
            />
          </div>

          {effectiveSelected && (
            <div className="mt-3 flex items-center gap-3 rounded-xl bg-mint/55 px-3 py-2.5">
              <BankLogo bank={effectiveSelected} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold text-brand-deep">
                  {effectiveSelected.shortName}
                  <span className="ml-1.5 text-[11.5px] font-normal text-muted">
                    {effectiveSelected.code}
                  </span>
                </p>
                <p className="line-clamp-2 text-[11.5px] leading-snug text-muted">
                  {effectiveSelected.fullName}
                </p>
              </div>
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-white">
                <Check size={14} strokeWidth={2.5} aria-hidden="true" />
              </span>
            </div>
          )}

          {filteredBanks.length === 0 ? (
            <p className="py-5 text-center text-[13px] text-muted">
              Không tìm thấy ngân hàng phù hợp với “{query}”.
            </p>
          ) : (
            <ul className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-2">
              {filteredBanks.map((bank) => {
                const isSelected = effectiveSelected?.id === bank.id;
                return (
                  <li key={bank.id}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedBank(bank)}
                      className={`flex w-full flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center transition active:scale-95 sm:p-2 ${
                        isSelected
                          ? 'bg-mint/60 ring-2 ring-brand'
                          : 'bg-canvas/70 hover:bg-canvas'
                      }`}
                    >
                      <BankLogo bank={bank} size="sm" />
                      <span className="w-full truncate text-[10.5px] leading-tight font-medium text-ink sm:text-[11px]">
                        {bank.shortName}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!trimmedQuery && banks.length > 8 && (
            <button
              type="button"
              onClick={() => setShowAllBanks((open) => !open)}
              className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-canvas text-[13px] font-medium text-brand transition hover:bg-mint/60 active:scale-[0.99]"
            >
              <span>
                {showAllBanks
                  ? 'Thu gọn danh sách'
                  : `Xem tất cả ${banks.length} ngân hàng`}
              </span>
              <ChevronDown
                size={16}
                strokeWidth={1.9}
                aria-hidden="true"
                className={`transition-transform duration-200 ${showAllBanks ? 'rotate-180' : ''}`}
              />
            </button>
          )}
        </section>

        {/* Bước 2: Thông tin thẻ / tài khoản */}
        <section aria-labelledby="card-info-title" className="flex flex-col gap-3.5 rounded-2xl bg-white p-4 shadow-sm">
          <h2 id="card-info-title" className="text-[15px] font-semibold text-ink">
            2. Thông tin thẻ / tài khoản
          </h2>

          <Segmented
            label="Chọn loại liên kết"
            options={[...CARD_TYPES]}
            value={cardType}
            onChange={setCardType}
          />

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink">
              {cardType === 'Tài khoản NH' ? 'Số tài khoản ngân hàng' : 'Số thẻ ngân hàng'}
            </span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={23}
              value={formatCardDisplay(digits)}
              onChange={(event) =>
                setCardNumber(event.target.value.replace(/\D/g, '').slice(0, 19))
              }
              placeholder={cardType === 'Tài khoản NH' ? 'Nhập số tài khoản' : '9704 •••• •••• ••••'}
              className="h-11 rounded-xl bg-canvas px-3.5 text-[15px] font-medium tracking-wider text-ink tabular-nums placeholder:font-normal placeholder:tracking-normal placeholder:text-muted"
            />
            <span className="text-[11.5px] text-muted">
              Màn hình hội viên chỉ hiển thị 4 số cuối; thông tin đầy đủ được bảo mật để đối chiếu rút tiền.
            </span>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-ink">
              Tên chủ thẻ / tài khoản
            </span>
            <input
              type="text"
              autoCapitalize="characters"
              value={holderName}
              onChange={(event) => setHolderName(event.target.value.toUpperCase())}
              placeholder="NGUYEN VAN A"
              className="h-11 rounded-xl bg-canvas px-3.5 text-[14.5px] font-medium uppercase text-ink placeholder:font-normal placeholder:text-muted"
            />
          </label>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 pt-0.5 text-[13.5px] text-ink">
            <input
              type="checkbox"
              checked={setAsDefault}
              onChange={(event) => setSetAsDefault(event.target.checked)}
              className="size-4 accent-brand"
            />
            <span>Đặt làm thẻ thanh toán & rút tiền mặc định</span>
          </label>
        </section>

        {/* Bước 3: Đăng ký mật khẩu rút tiền (6 số) */}
        <section aria-labelledby="withdraw-pin-title" className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-mint text-brand">
              <Lock size={16} strokeWidth={1.9} aria-hidden="true" />
            </span>
            <div>
              <h2 id="withdraw-pin-title" className="text-[15px] font-semibold text-ink">
                3. Đăng ký mật khẩu rút tiền
              </h2>
              <p className="mt-0.5 text-[12.5px] leading-snug text-muted">
                {hasWithdrawPin
                  ? 'Thiết lập lại mã PIN gồm 6 chữ số để xác nhận mỗi khi rút tiền.'
                  : 'Bắt buộc đăng ký mã PIN gồm 6 chữ số để bảo vệ giao dịch rút tiền.'}
              </p>
            </div>
          </div>

          <PinInputBoxes
            id="withdraw-pin-input"
            label="Mật khẩu rút tiền mới"
            value={pin}
            onChange={setPin}
            show={showPin}
            onToggleShow={() => setShowPin((v) => !v)}
          />

          {pinWeak && (
            <p role="alert" className="text-[12px] text-amber-700">
              Không nên dùng dãy số giống nhau hoặc liên tiếp (ví dụ: 000000, 123456).
            </p>
          )}

          <PinInputBoxes
            id="withdraw-pin-confirm"
            label="Xác nhận mật khẩu rút tiền"
            value={confirmPin}
            onChange={setConfirmPin}
            show={showPin}
            onToggleShow={() => setShowPin((v) => !v)}
          />

          {confirmPin.length > 0 && (
            <p
              className={`text-[12px] font-medium ${
                pinMatches ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {pinMatches
                ? 'Mật khẩu xác nhận trùng khớp.'
                : 'Mật khẩu xác nhận chưa khớp.'}
            </p>
          )}
        </section>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="flex h-12 shrink-0 items-center justify-center rounded-full bg-brand px-4 text-[14.5px] font-semibold text-white shadow-sm transition hover:bg-brand-deep active:scale-[0.98]"
        >
          Hoàn tất liên kết thẻ
        </button>

        <p className="flex gap-2 px-1 text-[12px] leading-5 text-muted">
          <ShieldCheck size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-brand" />
          Thông tin thẻ/tài khoản ngân hàng được bảo mật để xác minh chuyển khoản rút tiền; mật khẩu rút tiền 6 số được mã hóa SHA-256 một chiều.
        </p>
      </form>
    </SubPage>
  );
}
