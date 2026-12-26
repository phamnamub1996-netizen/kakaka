import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';
import { copyText } from '../lib/copyText.js';
import { formatVnd } from '../lib/format';

export interface SimulatedCardSecurityState {
  locked: boolean;
  dailyLimit: number;
  pinUpdatedAt: number | null;
}

const DEFAULT_DAILY_LIMIT = 100_000_000;
const LIMIT_PRESETS = [50_000_000, 100_000_000, 200_000_000, 500_000_000];

function storageKey(memberCode: string): string {
  return `vinclub.card3d.controls.v1.${memberCode || 'default'}`;
}

export function loadCardSecurityState(memberCode: string): SimulatedCardSecurityState {
  if (typeof window === 'undefined') {
    return { locked: false, dailyLimit: DEFAULT_DAILY_LIMIT, pinUpdatedAt: null };
  }
  try {
    const raw = window.localStorage.getItem(storageKey(memberCode));
    if (!raw) return { locked: false, dailyLimit: DEFAULT_DAILY_LIMIT, pinUpdatedAt: null };
    const parsed = JSON.parse(raw) as Partial<SimulatedCardSecurityState>;
    const dailyLimit =
      typeof parsed.dailyLimit === 'number' && parsed.dailyLimit >= 10_000_000
        ? Math.min(500_000_000, parsed.dailyLimit)
        : DEFAULT_DAILY_LIMIT;
    return {
      locked: Boolean(parsed.locked),
      dailyLimit,
      pinUpdatedAt: typeof parsed.pinUpdatedAt === 'number' ? parsed.pinUpdatedAt : null,
    };
  } catch {
    return { locked: false, dailyLimit: DEFAULT_DAILY_LIMIT, pinUpdatedAt: null };
  }
}

export function saveCardSecurityState(
  memberCode: string,
  state: SimulatedCardSecurityState,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(memberCode), JSON.stringify(state));
  } catch {
    // Bỏ qua nếu trình duyệt chặn storage
  }
}

/** Tạo bộ số thẻ & CVV giả lập ổn định theo mã hội viên (tabular-nums). */
export function getSimulatedCardCredentials(memberCode?: string | null): {
  fullNumber: string;
  maskedNumber: string;
  cvv: string;
  expiry: string;
} {
  const safeCode = String(memberCode ?? '');
  const digits = safeCode.replace(/\D/g, '');
  let seed = 7381;
  for (let i = 0; i < safeCode.length; i += 1) {
    seed = (seed * 31 + safeCode.charCodeAt(i)) % 100_000;
  }
  const mid1 = String(3200 + (seed % 6700)).padStart(4, '0');
  const mid2 = String(1400 + ((seed * 7) % 8500)).padStart(4, '0');
  const tail = (digits.slice(-4) || '5566').padStart(4, '0');
  const cvv = String(100 + ((seed * 13) % 899)).padStart(3, '0');
  return {
    fullNumber: `9704 ${mid1} ${mid2} ${tail}`,
    maskedNumber: `9704 •••• •••• ${tail}`,
    cvv,
    expiry: '12/29',
  };
}

interface Card3DControlsBarProps {
  memberCode: string;
  revealed: boolean;
  onToggleReveal: () => void;
  security: SimulatedCardSecurityState;
  onSecurityChange: (next: SimulatedCardSecurityState) => void;
  onNotify?: (text: string) => void;
}

export default function Card3DControlsBar({
  memberCode,
  revealed,
  onToggleReveal,
  security,
  onSecurityChange,
  onNotify,
}: Card3DControlsBarProps) {
  const [copied, setCopied] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [localMsg, setLocalMsg] = useState('');

  const creds = getSimulatedCardCredentials(memberCode);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!localMsg) return undefined;
    const timer = window.setTimeout(() => setLocalMsg(''), 2600);
    return () => window.clearTimeout(timer);
  }, [localMsg]);

  const feedback = (text: string) => {
    setLocalMsg(text);
    onNotify?.(text);
  };

  const handleCopyNumber = async () => {
    const ok = await copyText(creds.fullNumber.replace(/\s+/g, ''));
    setCopied(ok);
    feedback(
      ok
        ? `Đã sao chép số thẻ ${creds.fullNumber}`
        : 'Không sao chép được số thẻ. Vui lòng thử lại.',
    );
  };

  const handleToggleLock = () => {
    const next: SimulatedCardSecurityState = { ...security, locked: !security.locked };
    onSecurityChange(next);
    feedback(next.locked ? 'Đã tạm khóa thẻ VinClub 3D' : 'Đã mở khóa thẻ VinClub 3D');
  };

  const handleLimitChange = (nextLimit: number) => {
    const clamped = Math.max(10_000_000, Math.min(500_000_000, nextLimit));
    onSecurityChange({ ...security, dailyLimit: clamped });
  };

  const handlePinSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanPin = pinDraft.replace(/\D/g, '');
    const cleanConfirm = pinConfirm.replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      setPinError('Mã PIN thẻ cần đúng 6 chữ số.');
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setPinError('Mã PIN nhập lại chưa trùng khớp.');
      return;
    }
    setPinError('');
    setPinDraft('');
    setPinConfirm('');
    onSecurityChange({ ...security, pinUpdatedAt: Date.now() });
    feedback('Đã cập nhật mã PIN thẻ (mô phỏng) thành công');
  };

  return (
    <div className="mx-auto w-full max-w-[380px] space-y-2">
      {/* Hàng 4 nút tiện ích thẻ chuẩn chạm >= 44px cho mobile 320px–430px */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          aria-pressed={revealed}
          onClick={onToggleReveal}
          className={`flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center text-[clamp(0.62rem,2.7vw,0.72rem)] font-semibold shadow-xs ring-1 transition active:scale-95 ${
            revealed
              ? 'bg-brand-deep text-white ring-brand-deep'
              : 'bg-white text-brand-deep ring-brand/15 hover:bg-mint/35'
          }`}
        >
          {revealed ? <EyeOff size={15} className="shrink-0" /> : <Eye size={15} className="shrink-0" />}
          <span className="w-full truncate">{revealed ? 'Ẩn số' : 'Hiện số'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopyNumber()}
          className="flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl bg-white px-1 py-1.5 text-center text-[clamp(0.62rem,2.7vw,0.72rem)] font-semibold text-brand-deep shadow-xs ring-1 ring-brand/15 transition hover:bg-mint/35 active:scale-95"
        >
          {copied ? (
            <Check size={15} className="shrink-0 text-emerald-600" />
          ) : (
            <Copy size={15} className="shrink-0 text-brand" />
          )}
          <span className="w-full truncate">{copied ? 'Đã chép' : 'Copy số'}</span>
        </button>

        <button
          type="button"
          aria-pressed={security.locked}
          onClick={handleToggleLock}
          className={`flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center text-[clamp(0.62rem,2.7vw,0.72rem)] font-semibold shadow-xs ring-1 transition active:scale-95 ${
            security.locked
              ? 'bg-rose-600 text-white ring-rose-600'
              : 'bg-white text-brand-deep ring-brand/15 hover:bg-mint/35'
          }`}
        >
          {security.locked ? (
            <Unlock size={15} className="shrink-0" />
          ) : (
            <Lock size={15} className="shrink-0 text-rose-600" />
          )}
          <span className="w-full truncate">{security.locked ? 'Mở khóa' : 'Khóa thẻ'}</span>
        </button>

        <button
          type="button"
          aria-expanded={panelOpen}
          onClick={() => setPanelOpen((prev) => !prev)}
          className={`flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-center text-[clamp(0.62rem,2.7vw,0.72rem)] font-semibold shadow-xs ring-1 transition active:scale-95 ${
            panelOpen
              ? 'bg-brand text-white ring-brand'
              : 'bg-white text-brand-deep ring-brand/15 hover:bg-mint/35'
          }`}
        >
          <SlidersHorizontal size={15} className="shrink-0" />
          <span className="w-full truncate">PIN/Hạn mức</span>
        </button>
      </div>

      {/* Dòng tóm tắt trạng thái thẻ & hạn mức hiện tại (tabular-nums) */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl bg-white/90 px-3 py-2 text-[11.5px] ring-1 ring-brand/10 tabular-nums">
        <span className="inline-flex items-center gap-1 font-medium text-muted">
          <ShieldCheck
            size={13.5}
            className={security.locked ? 'text-rose-600' : 'text-emerald-600'}
          />
          <span>
            {security.locked ? 'Thẻ đang tạm khóa' : 'Thẻ đang hoạt động'} · CVV:{' '}
            <strong className="font-mono text-ink">{revealed ? creds.cvv : '•••'}</strong>
          </span>
        </span>
        <span className="font-semibold text-brand-deep">
          Hạn mức: {formatVnd(security.dailyLimit)}/ngày
        </span>
      </div>

      {localMsg && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl bg-emerald-50 px-3 py-1.5 text-center text-[11.5px] font-medium text-emerald-800 ring-1 ring-emerald-200"
        >
          {localMsg}
        </p>
      )}

      {/* Ngăn mở rộng: Chỉnh hạn mức ngày & Đổi PIN thẻ 6 số (dữ liệu mô phỏng) */}
      {panelOpen && (
        <div className="space-y-3 rounded-2xl border border-brand/15 bg-white p-3.5 shadow-sm">
          <div>
            <div className="flex items-center justify-between gap-2 text-[12.5px]">
              <span className="font-semibold text-brand-deep">Hạn mức chi tiêu / ngày</span>
              <span className="font-bold text-brand tabular-nums">
                {formatVnd(security.dailyLimit)}
              </span>
            </div>
            <input
              type="range"
              min={10_000_000}
              max={500_000_000}
              step={10_000_000}
              value={security.dailyLimit}
              onChange={(e) => handleLimitChange(Number(e.target.value))}
              aria-label="Điều chỉnh hạn mức chi tiêu theo ngày"
              className="mt-2 h-2 w-full cursor-pointer accent-brand"
            />
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {LIMIT_PRESETS.map((preset) => {
                const active = security.dailyLimit === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleLimitChange(preset)}
                    className={`min-h-[34px] rounded-lg px-1 text-[11px] font-semibold tabular-nums transition ${
                      active
                        ? 'bg-brand-deep text-white'
                        : 'bg-canvas text-ink hover:bg-mint/50'
                    }`}
                  >
                    {preset / 1_000_000} Tr
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-2 border-t border-brand/10 pt-3">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-brand-deep">
              <KeyRound size={14} className="text-brand" />
              <span>Đổi mã PIN thẻ (6 số · mô phỏng)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinDraft}
                onChange={(e) => {
                  setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setPinError('');
                }}
                placeholder="PIN mới (6 số)"
                aria-label="Nhập mã PIN thẻ mới 6 số"
                className="h-10 min-w-0 rounded-xl border border-brand/20 bg-canvas/60 px-2.5 text-[13px] tracking-[0.16em] text-ink tabular-nums focus:border-brand focus:bg-white focus:outline-none"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinConfirm}
                onChange={(e) => {
                  setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setPinError('');
                }}
                placeholder="Nhập lại PIN"
                aria-label="Nhập lại mã PIN thẻ mới"
                className="h-10 min-w-0 rounded-xl border border-brand/20 bg-canvas/60 px-2.5 text-[13px] tracking-[0.16em] text-ink tabular-nums focus:border-brand focus:bg-white focus:outline-none"
              />
            </div>
            {pinError && (
              <p role="alert" className="text-[11.5px] font-medium text-rose-600">
                {pinError}
              </p>
            )}
            <button
              type="submit"
              className="flex min-h-[40px] w-full items-center justify-center rounded-xl bg-brand-deep px-3 text-[12.5px] font-semibold text-white transition hover:bg-brand active:scale-[0.98]"
            >
              Lưu mã PIN &amp; Hạn mức
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
