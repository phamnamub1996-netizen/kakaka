import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { getPasswordStrength, sanitizeSixDigitPassword } from '../../lib/passwordAuth';
import type { KycState } from '../../types';
import PwaInstallPushBar from '../PwaInstallPushBar';
import Sheet from '../Sheet';
import SubPage from './SubPage';

export interface AppSettings {
  notifyOffers: boolean;
  notifyTransactions: boolean;
  hideBalanceByDefault: boolean;
}

interface SettingsPageProps {
  settings: AppSettings;
  kyc: KycState;
  hasWithdrawPin: boolean;
  canChangePassword?: boolean;
  onChangePassword?: (payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<{ ok: true; message: string } | { ok: false; error: string }>;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenKyc: () => void;
  onOpenWallet: () => void;
  onNotify?: (text: string) => void;
  onLogout?: () => void;
  onBack: () => void;
}

type LegalTopic = 'terms' | 'privacy' | null;

const LEGAL_COPY: Record<Exclude<LegalTopic, null>, { title: string; paragraphs: string[] }> = {
  terms: {
    title: 'Điều khoản sử dụng',
    paragraphs: [
      'Ứng dụng VinClub hỗ trợ hội viên theo dõi hạng thẻ, số dư VNĐ, kho ưu đãi và danh mục dự án trong hệ sinh thái.',
      'Mọi yêu cầu nạp tiền, rút tiền, hợp đồng đầu tư và quyền lợi hội viên được ghi nhận trực tiếp bằng đơn vị VNĐ và đồng bộ theo tài khoản của bạn.',
      'Hội viên chịu trách nhiệm bảo mật mật khẩu đăng nhập và mã PIN rút tiền cá nhân khi sử dụng ứng dụng.',
    ],
  },
  privacy: {
    title: 'Chính sách bảo mật dữ liệu',
    paragraphs: [
      'VinClub cam kết nguyên tắc An toàn – Minh bạch – Bảo mật dữ liệu cá nhân của hội viên.',
      'Thông tin cá nhân, hồ sơ định danh và dữ liệu số dư của từng tài khoản được phân quyền tách biệt theo tài khoản đã xác thực.',
      'Hệ thống không bao giờ yêu cầu mã OTP, mã CVV hay mật khẩu ngân hàng của bạn.',
    ],
  },
};

function ToggleRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[14.5px] font-medium text-ink">{label}</p>
        {description && <p className="mt-0.5 text-[12px] leading-snug text-muted">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${
          checked ? 'bg-brand' : 'bg-brand/15'
        }`}
      >
        <span
          aria-hidden="true"
          className={`block size-5.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-[22px]' : 'translate-x-[3px]'
          }`}
        />
      </button>
    </div>
  );
}

const sectionCard = 'shrink-0 rounded-2xl bg-white px-4 py-3 shadow-sm';
const inputBase =
  'h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 pr-11 text-[14px] text-ink placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20';

export default function SettingsPage({
  settings,
  kyc,
  hasWithdrawPin,
  canChangePassword = true,
  onChangePassword,
  onUpdateSettings,
  onOpenKyc,
  onOpenWallet,
  onNotify,
  onLogout,
  onBack,
}: SettingsPageProps) {
  const [legalTopic, setLegalTopic] = useState<LegalTopic>(null);
  const [passwordSheetOpen, setPasswordSheetOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const resetPasswordForm = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setPwError(null);
    setPwBusy(false);
  };

  const handleOpenPasswordSheet = () => {
    if (!canChangePassword) {
      onNotify?.('Tài khoản Google quản lý mật khẩu trực tiếp tại Google Account.');
      return;
    }
    resetPasswordForm();
    setPasswordSheetOpen(true);
  };

  const handleSubmitPasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onChangePassword || pwBusy) return;
    setPwError(null);
    setPwBusy(true);
    try {
      const res = await onChangePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (!res.ok) {
        setPwError(res.error);
        return;
      }
      setPasswordSheetOpen(false);
      resetPasswordForm();
      onNotify?.(res.message);
    } finally {
      setPwBusy(false);
    }
  };

  const newStrength = getPasswordStrength(newPassword);

  return (
    <SubPage title="Cài đặt" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-3.5 pb-4">
        {/* Cài ứng dụng lên màn hình chính & Thông báo đẩy */}
        <PwaInstallPushBar variant="settings" onNotify={onNotify} />

        {/* Thông báo & Hiển thị */}
        <section className={sectionCard}>
          <h2 className="text-[13.5px] font-bold tracking-tight text-brand-deep">
            Thông báo & Hiển thị
          </h2>
          <div className="mt-1 divide-y divide-brand/10">
            <ToggleRow
              label="Thông báo ưu đãi & tin tức"
              checked={settings.notifyOffers}
              onToggle={() => onUpdateSettings({ notifyOffers: !settings.notifyOffers })}
            />
            <ToggleRow
              label="Thông báo biến động số dư VNĐ"
              checked={settings.notifyTransactions}
              onToggle={() =>
                onUpdateSettings({ notifyTransactions: !settings.notifyTransactions })
              }
            />
            <ToggleRow
              label="Ẩn số dư mặc định"
              checked={settings.hideBalanceByDefault}
              onToggle={() =>
                onUpdateSettings({ hideBalanceByDefault: !settings.hideBalanceByDefault })
              }
            />
          </div>
        </section>

        {/* Bảo mật */}
        <section className={sectionCard}>
          <h2 className="text-[13.5px] font-bold tracking-tight text-brand-deep">
            Bảo mật
          </h2>
          <div className="mt-1 divide-y divide-brand/10">
            <button
              type="button"
              onClick={onOpenKyc}
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-[14.5px]"
            >
              <span className="flex items-center gap-2.5 text-ink">
                <ShieldCheck size={18} strokeWidth={1.8} className="text-brand" aria-hidden="true" />
                <span>Định danh & Bảo mật</span>
              </span>
              <span className="flex items-center gap-1.5 text-[13px] font-medium">
                {kyc.status === 'verified' ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <BadgeCheck
                      size={17}
                      strokeWidth={1.9}
                      className="fill-emerald-600 text-white"
                      aria-hidden="true"
                    />
                    Đã xác thực
                  </span>
                ) : kyc.status === 'pending' ? (
                  <span className="text-muted">Đang chờ duyệt</span>
                ) : (
                  <span className="text-brand">Chưa xác thực</span>
                )}
                <ChevronRight size={17} strokeWidth={1.75} className="text-muted" aria-hidden="true" />
              </span>
            </button>

            {onChangePassword && (
              <button
                type="button"
                onClick={handleOpenPasswordSheet}
                className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-[14.5px]"
              >
                <span className="flex items-center gap-2.5 text-ink">
                  <KeyRound size={18} strokeWidth={1.8} className="text-brand" aria-hidden="true" />
                  <span>Đổi mật khẩu đăng nhập</span>
                </span>
                <span className="flex items-center gap-1 text-[13px] font-medium">
                  <span className={canChangePassword ? 'text-brand' : 'text-muted'}>
                    {canChangePassword ? 'Cập nhật' : 'Google'}
                  </span>
                  <ChevronRight size={17} strokeWidth={1.75} className="text-muted" aria-hidden="true" />
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenWallet}
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-[14.5px]"
            >
              <span className="flex items-center gap-2.5 text-ink">
                <Lock size={18} strokeWidth={1.8} className="text-brand" aria-hidden="true" />
                <span>Mật khẩu rút tiền</span>
              </span>
              <span className="flex items-center gap-1 text-[13px] font-medium">
                <span className={hasWithdrawPin ? 'text-brand' : 'text-muted'}>
                  {hasWithdrawPin ? 'Đã đăng ký' : 'Chưa thiết lập'}
                </span>
                <ChevronRight size={17} strokeWidth={1.75} className="text-muted" aria-hidden="true" />
              </span>
            </button>
          </div>
        </section>

        {/* Thông tin ứng dụng */}
        <section className={sectionCard}>
          <h2 className="text-[13.5px] font-bold tracking-tight text-brand-deep">
            Thông tin ứng dụng
          </h2>
          <div className="mt-1 divide-y divide-brand/10">
            <button
              type="button"
              onClick={() => setLegalTopic('terms')}
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-[14.5px]"
            >
              <span className="flex items-center gap-2.5 text-ink">
                <FileText size={18} strokeWidth={1.8} className="text-brand" aria-hidden="true" />
                <span>Điều khoản sử dụng</span>
              </span>
              <ChevronRight size={17} strokeWidth={1.75} className="text-muted" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setLegalTopic('privacy')}
              className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-[14.5px]"
            >
              <span className="flex items-center gap-2.5 text-ink">
                <EyeOff size={18} strokeWidth={1.8} className="text-brand" aria-hidden="true" />
                <span>Chính sách bảo mật dữ liệu</span>
              </span>
              <ChevronRight size={17} strokeWidth={1.75} className="text-muted" aria-hidden="true" />
            </button>

            <div className="flex min-h-12 items-center justify-between gap-3 py-2 text-[14.5px]">
              <span className="text-ink">Phiên bản ứng dụng</span>
              <span className="text-[13px] font-medium text-muted tabular-nums">1.0.0</span>
            </div>
          </div>
        </section>

        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white text-[14.5px] font-semibold text-red-600 shadow-xs transition hover:bg-red-50 active:scale-[0.99]"
          >
            <LogOut size={18} strokeWidth={1.85} aria-hidden="true" />
            <span>Đăng xuất tài khoản</span>
          </button>
        )}
      </div>

      {passwordSheetOpen && (
        <Sheet
          title="Đổi mật khẩu đăng nhập"
          onClose={() => {
            if (!pwBusy) {
              setPasswordSheetOpen(false);
              resetPasswordForm();
            }
          }}
        >
          <form onSubmit={handleSubmitPasswordChange} className="mt-2 space-y-3.5" noValidate>
            {pwError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[12.5px] text-red-800"
              >
                <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{pwError}</span>
              </div>
            )}

            <div>
              <label htmlFor="settings-cur-pw" className="block text-[12.5px] font-semibold text-ink">
                Mật khẩu hiện tại
              </label>
              <div className="relative mt-1">
                <input
                  id="settings-cur-pw"
                  type={showCurrent ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value);
                    if (pwError) setPwError(null);
                  }}
                  placeholder="Nhập mật khẩu hiện tại"
                  className={inputBase}
                />
                <button
                  type="button"
                  aria-label={showCurrent ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
                  onClick={() => setShowCurrent((v) => !v)}
                  className="absolute top-0 right-0 grid h-11 w-10 place-items-center text-muted hover:text-ink"
                >
                  {showCurrent ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="settings-new-pw" className="block text-[12.5px] font-semibold text-ink">
                Mật khẩu mới
              </label>
              <div className="relative mt-1">
                <input
                  id="settings-new-pw"
                  type={showNew ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(sanitizeSixDigitPassword(e.target.value));
                    if (pwError) setPwError(null);
                  }}
                  placeholder="Nhập đúng 6 chữ số"
                  className={`${inputBase} tracking-[0.18em] tabular-nums`}
                />
                <button
                  type="button"
                  aria-label={showNew ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute top-0 right-0 grid h-11 w-10 place-items-center text-muted hover:text-ink"
                >
                  {showNew ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {newPassword.length > 0 && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="grid flex-1 grid-cols-3 gap-1.5">
                    {[1, 2, 3].map((step) => (
                      <span
                        key={step}
                        aria-hidden="true"
                        className={`h-1 rounded-full transition-colors ${
                          newStrength.level >= step
                            ? newStrength.level === 1
                              ? 'bg-red-500'
                              : newStrength.level === 2
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                            : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11.5px] font-medium text-muted">
                    {newPassword.length}/6 số · {newStrength.label}
                  </span>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="settings-confirm-pw" className="block text-[12.5px] font-semibold text-ink">
                Xác nhận mật khẩu mới
              </label>
              <div className="relative mt-1">
                <input
                  id="settings-confirm-pw"
                  type={showConfirm ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(sanitizeSixDigitPassword(e.target.value));
                    if (pwError) setPwError(null);
                  }}
                  placeholder="Nhập lại 6 chữ số"
                  className={`${inputBase} tracking-[0.18em] tabular-nums`}
                />
                <button
                  type="button"
                  aria-label={showConfirm ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute top-0 right-0 grid h-11 w-10 place-items-center text-muted hover:text-ink"
                >
                  {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={pwBusy}
              className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand text-[14px] font-semibold text-white transition hover:bg-brand-deep disabled:opacity-60"
            >
              {pwBusy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              <span>{pwBusy ? 'Đang cập nhật...' : 'Lưu mật khẩu mới'}</span>
            </button>
          </form>
        </Sheet>
      )}

      {legalTopic && (
        <Sheet title={LEGAL_COPY[legalTopic].title} onClose={() => setLegalTopic(null)}>
          <div className="mt-2 flex flex-col gap-3 text-[13.5px] leading-relaxed text-muted">
            {LEGAL_COPY[legalTopic].paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setLegalTopic(null)}
            className="mt-5 h-11 w-full rounded-full bg-brand text-[14px] font-semibold text-white"
          >
            Đã hiểu
          </button>
        </Sheet>
      )}
    </SubPage>
  );
}
