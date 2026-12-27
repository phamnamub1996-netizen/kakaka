import { useRef, useState, type ChangeEvent } from 'react';
import { ChevronRight, Clock3, ImagePlus, ReceiptText, Sparkles, Trash2 } from 'lucide-react';
import { LUCKY_WHEEL_MILESTONES, getDailySpinsForTopUp } from '../../data/account';
import { formatVnd } from '../../lib/format';
import { compressProjectImage } from '../../lib/imageCompress';
import SubPage from './SubPage';

interface TopUpPageProps {
  points: number;
  pendingDepositCount?: number;
  onOpenHistory?: () => void;
  onRequestTopUp: (
    message: string,
    meta?: { amount: number; txCode: string; receiptImage?: string },
  ) => void;
  onBack: () => void;
}

const PRESET_VND = [50_000, 100_000, 200_000, 500_000, 1_000_000, 2_000_000];
const MIN_VND = 10_000;

export default function TopUpPage({
  points,
  pendingDepositCount = 0,
  onOpenHistory,
  onRequestTopUp,
  onBack,
}: TopUpPageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rawVnd, setRawVnd] = useState('50000');
  const [receiptImage, setReceiptImage] = useState<string>('');
  const [receiptInfo, setReceiptInfo] = useState<string>('');
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState('');

  const vndAmount = Number(rawVnd.replace(/\D/g, '')) || 0;
  const qualifyingSpins = getDailySpinsForTopUp(vndAmount);
  const isValid = vndAmount >= MIN_VND;

  const handleAmountInput = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 12);
    setRawVnd(digits);
    setError('');
  };

  const handleReceiptPicked = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setCompressing(true);
    setError('');
    try {
      const compressed = await compressProjectImage(file, {
        maxWidth: 1080,
        maxHeight: 1440,
        maxChars: 210_000,
      });
      setReceiptImage(compressed.dataUrl);
      setReceiptInfo(`${file.name} (${compressed.compressedSizeKb} KB)`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể nén ảnh biên lai. Vui lòng chọn ảnh khác.',
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = () => {
    if (vndAmount < MIN_VND) {
      setError(`Số tiền nạp tối thiểu ${formatVnd(MIN_VND)}.`);
      return;
    }

    const txCode = `NAP-${String(Date.now()).slice(-6)}`;
    const receiptSuffix = receiptImage ? ' (Đã đính kèm ảnh biên lai chuyển khoản)' : '';
    const message = `Tôi muốn nạp ${formatVnd(vndAmount)} · Mã yêu cầu ${txCode}${receiptSuffix}, tôi xin cam kết số tiền trên là hợp pháp.`;
    onRequestTopUp(message, {
      amount: vndAmount,
      txCode,
      receiptImage: receiptImage || undefined,
    });
  };

  return (
    <SubPage title="Nạp tiền" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-3 pb-4">
        <section className="flex items-center justify-between rounded-2xl bg-linear-to-br from-brand to-brand-deep px-4 py-3 text-white shadow-sm">
          <div>
            <p className="text-[11.5px] text-white/75">Số dư hiện tại</p>
            <p className="text-[21px] font-semibold tracking-tight tabular-nums">
              {formatVnd(points)}
            </p>
          </div>
          <p className="rounded-xl bg-white/12 px-3 py-1.5 text-[12px] font-semibold text-[#f0d394]">
            Đơn vị: VNĐ
          </p>
        </section>

        {pendingDepositCount > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-900 shadow-xs">
            <span className="flex min-w-0 items-center gap-2 font-medium">
              <Clock3 size={15} strokeWidth={2} className="shrink-0 text-amber-700" aria-hidden="true" />
              <span className="truncate">
                Có <strong>{pendingDepositCount}</strong> yêu cầu nạp đang chờ đối soát
              </span>
            </span>
            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-amber-900 underline"
              >
                <span>Lịch sử</span>
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        )}

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="topup-vnd" className="text-[14px] font-semibold text-ink">
              Số tiền nạp (VNĐ)
            </label>
            <span className="text-[11.5px] text-muted tabular-nums">
              Tối thiểu {formatVnd(MIN_VND)}
            </span>
          </div>

          <div className="mt-2 flex items-center rounded-xl bg-canvas px-3.5 ring-1 ring-brand/20 focus-within:ring-2 focus-within:ring-brand">
            <input
              id="topup-vnd"
              type="text"
              inputMode="numeric"
              value={vndAmount > 0 ? vndAmount.toLocaleString('vi-VN') : ''}
              onChange={(e) => handleAmountInput(e.target.value)}
              placeholder="0"
              className="h-12 min-w-0 flex-1 bg-transparent text-[21px] font-semibold text-ink tabular-nums outline-none placeholder:text-muted/50"
            />
            <span className="ml-2 text-[14px] font-semibold text-muted">VNĐ</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[clamp(0.74rem,3.2vw,0.8rem)]">
            <span className="text-muted">Thực nhận · Miễn phí</span>
            <span className="font-semibold text-brand tabular-nums">
              {formatVnd(vndAmount)}
              {qualifyingSpins > 0 ? ` · +${qualifyingSpins} lượt quay` : ''}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 min-[380px]:grid-cols-3">
            {PRESET_VND.map((preset) => {
              const active = vndAmount === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setRawVnd(String(preset));
                    setError('');
                  }}
                  className={`flex h-11 min-w-0 flex-col items-center justify-center rounded-xl px-1.5 transition active:scale-[0.97] ${
                    active
                      ? 'bg-brand text-white shadow-sm'
                      : 'bg-canvas text-ink ring-1 ring-brand/10 hover:bg-mint/50'
                  }`}
                >
                  <span className="max-w-full truncate text-[clamp(0.7rem,3vw,0.78rem)] font-semibold tabular-nums">
                    {preset.toLocaleString('vi-VN')} đ
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Đính kèm ảnh biên lai chuyển khoản gửi Admin đối soát */}
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink">
              <ReceiptText size={15} strokeWidth={1.9} className="text-brand" aria-hidden="true" />
              <span>Biên lai chuyển khoản (tùy chọn)</span>
            </h2>
            {receiptImage && (
              <button
                type="button"
                onClick={() => {
                  setReceiptImage('');
                  setReceiptInfo('');
                }}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-red-600"
              >
                <Trash2 size={13} />
                <span>Gỡ ảnh</span>
              </button>
            )}
          </div>
          <p className="mt-1 text-[12px] text-muted">
            Đính kèm ảnh chụp màn hình chuyển khoản để Quản trị viên đối soát và duyệt cộng tiền nhanh hơn.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleReceiptPicked(e)}
            className="hidden"
            aria-hidden="true"
          />

          {receiptImage ? (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-brand/20 bg-mint/35 p-2.5">
              <img
                src={receiptImage}
                alt="Ảnh biên lai chuyển khoản"
                className="h-16 w-16 shrink-0 rounded-lg border border-brand/15 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-ink">
                  {receiptInfo || 'Đã đính kèm biên lai'}
                </p>
                <p className="mt-0.5 text-[11.5px] text-brand">
                  Ảnh đã được nén gọn sẵn sàng gửi Admin duyệt
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-1 text-[11.5px] font-semibold text-brand underline"
                >
                  Đổi ảnh khác
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={compressing}
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand/35 bg-mint/30 text-[13px] font-semibold text-brand transition hover:bg-mint/55 active:scale-[0.98] disabled:opacity-50"
            >
              <ImagePlus size={16} strokeWidth={1.9} />
              <span>{compressing ? 'Đang nén ảnh biên lai...' : 'Tải ảnh biên lai chuyển khoản'}</span>
            </button>
          )}
        </section>

        <section className="rounded-2xl bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
              <Sparkles size={14} strokeWidth={2} className="text-brand" aria-hidden="true" />
              Thưởng vòng quay
            </h2>
            <span className="text-[11px] text-muted">Làm mới 00:00</span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {LUCKY_WHEEL_MILESTONES.map((milestone) => {
              const reached = vndAmount >= milestone.amount;
              const label =
                milestone.amount >= 1_000_000
                  ? `${milestone.amount / 1_000_000} Tr đ`
                  : `${milestone.amount / 1_000}K đ`;
              return (
                <div
                  key={milestone.amount}
                  className={`rounded-xl px-2 py-2 text-center text-[11.5px] tabular-nums ${
                    reached ? 'bg-mint text-brand font-semibold' : 'bg-canvas text-muted'
                  }`}
                >
                  <p className="font-semibold text-ink">{label}</p>
                  <p className="text-brand">{milestone.spins} lượt</p>
                </div>
              );
            })}
          </div>
        </section>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2 text-[12.5px] font-medium text-red-700">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={compressing}
          onClick={handleSubmit}
          className={`h-12 w-full rounded-full text-[14.5px] font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50 ${
            isValid ? 'bg-brand hover:bg-brand-deep' : 'bg-brand/45'
          }`}
        >
          {compressing ? 'Đang xử lý ảnh...' : `Nạp ngay · ${formatVnd(vndAmount)}`}
        </button>
      </div>
    </SubPage>
  );
}
