import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  Check,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileSignature,
  History,
  KeyRound,
  Landmark,
  Lock,
  Mail,
  Minus,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { formatVnd } from '../../lib/format';
import {
  sanitizeSixDigitPassword,
  validateAdminPasswordResetInput,
} from '../../lib/passwordAuth';
import {
  DAILY_INTEREST_RATES,
  DAILY_INTEREST_TIER_LABELS,
} from '../../services/dailyInterestService';
import type { CardTier } from '../../types';
import type {
  AppLanguage,
  ChatConversation,
  PdfLetterTemplate,
  UserMailItem,
  UserProfileSection,
} from './types';
import {
  DEFAULT_PDF_TEMPLATES,
  downloadPdfFile,
  generateValidPdfBlob,
} from './pdfGenerator';
import { formatUnmaskedBankNumber } from './vinclubAdapter';
import { LetterComposerPage } from './LetterComposerPage';
import { OfficialLetterSheet } from './OfficialLetterSheet';

interface UserProfilePageProps {
  conversation: ChatConversation;
  onBack: () => void;
  onSaveAdminNote: (conversationId: string, note: string) => void;
  onAdjustBalance: (
    userId: string,
    deltaVnd: number,
    reason: string,
  ) => Promise<void> | void;
  onToggleAccountLock: (userId: string, locked: boolean) => Promise<void> | void;
  onResetUserPassword?: (
    userId: string,
    newPassword: string,
    confirmPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteUser?: (userId: string) => Promise<boolean> | boolean;
  onToggleKyc: (userId: string, approve: boolean) => Promise<void> | void;
  onUpdateUserTier: (userId: string, tier: CardTier | 'auto') => Promise<void> | void;
  onToggleDailyInterest: (userId: string, enabled: boolean) => Promise<void> | void;
  onToggleWithdrawLock: (userId: string, locked: boolean) => Promise<void> | void;
  onApproveTx: (userId: string, entryId: string) => void;
  onRejectTx: (userId: string, entryId: string) => void;
  onSettleInvestment: (userId: string, investmentId: string) => Promise<void> | void;
  onSendUserMail: (
    conversationId: string,
    mailItem: UserMailItem,
    options: { syncToChat: boolean; requiresSignature: boolean },
  ) => Promise<void> | void;
  onDeleteUserMail?: (conversationId: string, mailId: string) => void;
  pdfTemplates?: PdfLetterTemplate[];
  onSavePdfTemplate?: (tpl: PdfLetterTemplate) => void;
  onDeletePdfTemplate?: (templateId: string) => void;
  adminLogo?: string | null;
  onUpdateAdminLogo?: (logo: string | null) => void;
  adminLogoScale?: number;
  onUpdateAdminLogoScale?: (scale: number) => void;
  adminSeal?: string | null;
  onUpdateAdminSeal?: (seal: string | null) => void;
  adminSealScale?: number;
  onUpdateAdminSealScale?: (scale: number) => void;
  initialSection?: UserProfileSection | null;
  language: AppLanguage;
}

const TIER_OPTIONS: { id: CardTier | 'auto'; label: string; rate?: string }[] = [
  { id: 'member', label: 'Member', rate: '0.2%' },
  { id: 'gold', label: 'Gold', rate: '0.4%' },
  { id: 'platinum', label: 'Platinum', rate: '0.8%' },
  { id: 'diamond', label: 'Diamond', rate: '1.2%' },
  { id: 'auto', label: 'Tự động' },
];

export function UserProfilePage({
  conversation,
  onBack,
  onSaveAdminNote,
  onAdjustBalance,
  onToggleAccountLock,
  onResetUserPassword,
  onDeleteUser,
  onToggleKyc,
  onUpdateUserTier,
  onToggleDailyInterest,
  onToggleWithdrawLock,
  onApproveTx,
  onRejectTx,
  onSettleInvestment,
  onSendUserMail,
  onDeleteUserMail,
  pdfTemplates = DEFAULT_PDF_TEMPLATES,
  onSavePdfTemplate,
  onDeletePdfTemplate,
  adminLogo,
  onUpdateAdminLogo,
  adminLogoScale = 100,
  onUpdateAdminLogoScale,
  adminSeal,
  onUpdateAdminSeal,
  adminSealScale = 100,
  onUpdateAdminSealScale,
  initialSection = null,
  language,
}: UserProfilePageProps) {
  const isVi = language === 'vi';
  const { profile, vinclubUser } = conversation;
  const bankName = profile.bankName || (isVi ? 'Chưa liên kết ngân hàng' : 'No linked bank');
  const bankAccountNumber = profile.bankAccountNumber || (isVi ? 'Chưa cập nhật' : 'Not set');
  const balance = profile.balance ?? 0;
  const accountDisabled = Boolean(profile.accountDisabled);
  const verifiedTickActive = Boolean(profile.verifiedTickActive);
  const effectiveTier: CardTier = profile.effectiveTier ?? 'member';
  const tierLabel = DAILY_INTEREST_TIER_LABELS[effectiveTier];
  const tierRate = DAILY_INTEREST_RATES[effectiveTier];
  const dailyInterestEnabled = profile.dailyInterestEnabled === true;
  const withdrawLocked = Boolean(profile.withdrawLocked);
  const kyc = vinclubUser?.kyc;
  const investments = vinclubUser?.investments ?? [];
  const linkedCards = vinclubUser?.cards ?? [];

  const [balanceActionMode, setBalanceActionMode] = useState<'add' | 'subtract' | null>(null);
  const [balanceAmountInput, setBalanceAmountInput] = useState('');
  const [balanceReasonInput, setBalanceReasonInput] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [showTierSelector, setShowTierSelector] = useState(false);
  const [showPasswordResetForm, setShowPasswordResetForm] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordResetError, setPasswordResetError] = useState<string | null>(null);
  const [passwordResetSuccess, setPasswordResetSuccess] = useState<string | null>(null);
  const [showKycImages, setShowKycImages] = useState(kyc?.status === 'pending');
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const handleGenerateRandomPassword = () => {
    const arr = new Uint32Array(1);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(arr);
    } else {
      arr[0] = Math.floor(Math.random() * 1_000_000);
    }
    const generated = String(arr[0] % 1_000_000).padStart(6, '0');
    setNewPasswordInput(generated);
    setConfirmPasswordInput(generated);
    setShowNewPassword(true);
    setPasswordResetError(null);
    setPasswordResetSuccess(null);
  };

  const handleSubmitPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onResetUserPassword || busyAction) return;
    const validation = validateAdminPasswordResetInput({
      newPassword: newPasswordInput,
      confirmPassword: confirmPasswordInput,
    });
    if (!validation.ok) {
      setPasswordResetError(validation.error ?? 'Mật khẩu mới không hợp lệ.');
      return;
    }

    setBusyAction(true);
    setPasswordResetError(null);
    setPasswordResetSuccess(null);
    try {
      const res = await onResetUserPassword(
        conversation.id,
        newPasswordInput,
        confirmPasswordInput,
      );
      if (!res.ok) {
        setPasswordResetError(res.error || 'Không thể cập nhật mật khẩu đăng nhập.');
        return;
      }
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setShowNewPassword(false);
      setPasswordResetSuccess(
        isVi
          ? 'Đã thay đổi mật khẩu đăng nhập thành công. Hội viên có thể đăng nhập bằng mật khẩu mới ngay lập tức.'
          : 'Login password updated successfully.',
      );
    } finally {
      setBusyAction(false);
    }
  };

  useEffect(() => {
    setShowPasswordResetForm(false);
    setNewPasswordInput('');
    setConfirmPasswordInput('');
    setShowNewPassword(false);
    setPasswordResetError(null);
    setPasswordResetSuccess(null);
  }, [conversation.id]);

  const formatBalanceVnd = (amount: number) =>
    `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;

  const handleToggleVerifiedTick = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await onToggleKyc(conversation.id, !verifiedTickActive);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('anhleo:user-verified-tick', {
            detail: {
              conversationId: conversation.id,
              userCode: profile.userCode,
              active: !verifiedTickActive,
            },
          }),
        );
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleApplyBalanceChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanceActionMode || busyAction) return;
    const digits = balanceAmountInput.replace(/[^\d]/g, '');
    const delta = Number(digits);
    if (!Number.isFinite(delta) || delta <= 0) return;

    const signedDelta = balanceActionMode === 'add' ? delta : -delta;
    const reason =
      balanceReasonInput.trim() ||
      (balanceActionMode === 'add'
        ? 'Quản trị viên cộng số dư VNĐ'
        : 'Quản trị viên điều chỉnh trừ số dư VNĐ');

    setBusyAction(true);
    try {
      await onAdjustBalance(conversation.id, signedDelta, reason);
      setBalanceAmountInput('');
      setBalanceReasonInput('');
      setBalanceActionMode(null);
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleAccountDisabled = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      await onToggleAccountLock(conversation.id, !accountDisabled);
    } finally {
      setBusyAction(false);
    }
  };

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [highlightedSection, setHighlightedSection] =
    useState<UserProfileSection | null>(initialSection);

  useEffect(() => {
    if (!initialSection) return;
    setHighlightedSection(initialSection);
    const frame = window.requestAnimationFrame(() => {
      const targetEl = scrollContainerRef.current?.querySelector<HTMLElement>(
        `[data-sync-hook="${initialSection}"]`,
      );
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    const timer = window.setTimeout(() => setHighlightedSection(null), 2200);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [initialSection, conversation.id]);

  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [isComposerPageOpen, setIsComposerPageOpen] = useState(false);

  const mailboxList = profile.mailbox ?? [];
  const activeTemplates =
    pdfTemplates && pdfTemplates.length > 0 ? pdfTemplates : DEFAULT_PDF_TEMPLATES;

  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewData, setPreviewData] = useState<{
    title: string;
    pdfFileName: string;
    content: string;
    sentAt: string;
    senderName: string;
    logoUrl?: string;
    logoScale?: number;
    sealUrl?: string;
    sealScale?: number;
    memberSignatureUrl?: string | null;
    memberSignedByName?: string | null;
  } | null>(null);

  const [showAdminNoteEditor, setShowAdminNoteEditor] = useState(false);
  const [noteDraft, setNoteDraft] = useState(profile.adminNote || '');
  const [noteSaved, setNoteSaved] = useState(false);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(label);
      window.setTimeout(() => setCopiedLabel(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownloadPdf = (title: string, content: string, fileName: string) => {
    const blob = generateValidPdfBlob({
      title,
      recipientName: conversation.userName,
      userPhone: conversation.userPhone,
      content,
      propertyTitle: conversation.propertyTitle,
      dateStr: new Date().toLocaleDateString('vi-VN'),
      senderName: 'Ban Quan Tri VinClub - Anh Leo',
    });
    downloadPdfFile(blob, fileName);
  };

  const handleOpenPreview = (mail: UserMailItem) => {
    setPreviewData({
      title: mail.title,
      pdfFileName: mail.pdfFileName,
      content: mail.content,
      sentAt: mail.sentAt,
      senderName: mail.senderName,
      logoUrl: mail.logoUrl || adminLogo || undefined,
      logoScale: mail.logoScale ?? adminLogoScale,
      sealUrl: mail.sealUrl || adminSeal || undefined,
      sealScale: mail.sealScale ?? adminSealScale,
      memberSignatureUrl: mail.signatureDataUrl ?? null,
      memberSignedByName: mail.signedByName ?? null,
    });
    setPreviewModalOpen(true);
  };

  const handleSaveNote = () => {
    onSaveAdminNote(conversation.id, noteDraft.trim());
    setNoteSaved(true);
    window.setTimeout(() => setNoteSaved(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex flex-col bg-[#191930] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={conversation.userName}
    >
      {/* Top Bar */}
      <header className="px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-[#20213B] border-b border-white/8 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label={isVi ? 'Quay lại' : 'Back'}
            className="w-11 h-11 rounded-2xl bg-[#2B2D4E] hover:bg-[#383A64] active:scale-95 text-white flex items-center justify-center cursor-pointer shrink-0 touch-manipulation transition-transform"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white truncate">
              {isVi ? 'Hồ sơ hội viên VinClub' : 'Registered Member Profile'}
            </h2>
            <p className="text-[11px] font-mono text-slate-400 truncate">
              {profile.userCode} {vinclubUser?.username ? `· @${vinclubUser.username}` : ''}
            </p>
          </div>
        </div>
      </header>

      {/* Scrollable Profile Content */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 pb-[max(2rem,env(safe-area-inset-bottom))] overscroll-contain"
      >
        <div className="max-w-3xl mx-auto space-y-5">
          {/* Hero User Identity */}
          <div className="rounded-[26px] bg-[#252642] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
              <div className="flex items-center gap-4 min-w-0">
                <span
                  style={{ backgroundColor: conversation.avatarColor }}
                  className={`relative w-18 h-18 sm:w-20 sm:h-20 rounded-full flex items-center justify-center text-2xl font-extrabold text-white shrink-0 transition-all duration-300 ${
                    conversation.online
                      ? 'ring-[3px] ring-emerald-400 shadow-[0_0_22px_rgba(16,185,129,0.78)]'
                      : 'ring-4 ring-white/10'
                  }`}
                >
                  {conversation.avatarUrl ? (
                    <img
                      src={conversation.avatarUrl}
                      alt={conversation.userName}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    conversation.userInitials
                  )}
                  {conversation.online && (
                    <span
                      className="absolute bottom-0.5 right-0.5 flex w-4 h-4"
                      aria-label={isVi ? 'Đang hoạt động' : 'Active now'}
                      title={isVi ? 'Đang hoạt động trên ứng dụng' : 'Active in app'}
                    >
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" />
                      <span className="relative inline-flex w-4 h-4 rounded-full bg-[#22c55e] ring-2 ring-[#252642] shadow-[0_0_10px_rgba(34,197,94,0.95)]" />
                    </span>
                  )}
                </span>

                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xl font-extrabold text-white truncate">
                      {conversation.userName}
                    </h3>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={verifiedTickActive}
                      disabled={busyAction}
                      data-user-hook="activate_verified_tick"
                      data-user-code={profile.userCode}
                      onClick={() => void handleToggleVerifiedTick()}
                      title={
                        isVi
                          ? 'Duyệt hoặc hủy xác thực KYC (Tích xanh)'
                          : 'Toggle KYC verification tick'
                      }
                      className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer touch-manipulation shrink-0 whitespace-nowrap ${
                        verifiedTickActive
                          ? 'bg-[#1BB97D] text-white shadow-md shadow-[#1BB97D]/30 border border-[#1BB97D]'
                          : 'bg-[#1D1E36] hover:bg-[#27294A] border border-[#1BB97D]/45 text-[#1BB97D]'
                      }`}
                    >
                      <BadgeCheck className="w-4 h-4 shrink-0" />
                      <span>
                        {verifiedTickActive
                          ? isVi
                            ? 'Đã xác thực KYC'
                            : 'KYC Verified'
                          : kyc?.status === 'pending'
                            ? isVi
                              ? 'Duyệt KYC ngay'
                              : 'Approve KYC'
                            : isVi
                              ? 'Bật tích xanh'
                              : 'Verify'}
                      </span>
                    </button>
                  </div>

                  <p className="text-xs text-slate-300 flex items-center gap-1.5 flex-wrap">
                    <span
                      className={
                        conversation.online
                          ? 'inline-flex items-center gap-1 font-semibold text-emerald-400'
                          : 'text-slate-400'
                      }
                    >
                      {conversation.online && (
                        <span className="inline-block w-2 h-2 rounded-full bg-[#22c55e] shadow-[0_0_6px_rgba(34,197,94,0.95)]" />
                      )}
                      {conversation.online
                        ? isVi
                          ? 'Đang hoạt động'
                          : 'Active now'
                        : isVi
                          ? 'Ngoại tuyến'
                          : 'Offline'}
                    </span>
                    <span className="text-slate-500">·</span>
                    <Crown className="w-3.5 h-3.5 text-[#FFA56B] shrink-0" />
                    <span className="font-semibold text-[#FFA56B]">
                      {tierLabel} ({tierRate}%/ngày)
                    </span>
                    <span className="text-slate-500">·</span>
                    <span
                      className={
                        profile.verified
                          ? 'text-[#1BB97D] font-semibold'
                          : kyc?.status === 'pending'
                            ? 'text-amber-300 font-semibold'
                            : 'text-slate-400'
                      }
                    >
                      {profile.verified
                        ? isVi
                          ? 'Đã định danh CCCD'
                          : 'Verified eKYC'
                        : kyc?.status === 'pending'
                          ? isVi
                            ? 'Đang chờ duyệt CCCD'
                            : 'KYC Pending'
                          : isVi
                            ? 'Chưa định danh'
                            : 'Unverified'}
                    </span>
                  </p>

                  <p
                    data-user-hook="balance"
                    data-user-code={profile.userCode}
                    className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap"
                  >
                    <span>{isVi ? 'Số dư khả dụng:' : 'Available Balance:'}</span>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#1BB97D]">
                      {formatBalanceVnd(balance)}
                    </span>
                    {(profile.lockedProjectBalance ?? 0) > 0 && (
                      <span className="text-[11px] font-mono text-[#38BDF8]">
                        (Đang đầu tư: {formatVnd(profile.lockedProjectBalance ?? 0)})
                      </span>
                    )}
                    {accountDisabled && (
                      <span className="px-2 py-0.5 rounded-lg bg-[#F46B5B]/20 text-[11px] font-semibold text-[#F46B5B]">
                        {isVi ? 'Đã khóa tài khoản' : 'Disabled'}
                      </span>
                    )}
                    {withdrawLocked && (
                      <span className="px-2 py-0.5 rounded-lg bg-[#FFA56B]/20 text-[11px] font-semibold text-[#FFA56B]">
                        {isVi ? 'Đã khóa rút tiền' : 'Withdraw Locked'}
                      </span>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* CCCD KYC Images Viewer if member uploaded front/back */}
            {(kyc?.frontImage || kyc?.backImage) && (
              <div className="pt-3 border-t border-white/8 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowKycImages((prev) => !prev)}
                    className="text-xs font-semibold text-[#38BDF8] flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {showKycImages
                        ? isVi
                          ? 'Ẩn ảnh CCCD đã gửi'
                          : 'Hide KYC Photos'
                        : isVi
                          ? 'Xem ảnh CCCD 2 mặt đã gửi'
                          : 'Inspect Submitted KYC Photos'}
                    </span>
                  </button>
                  {kyc.status === 'pending' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void onToggleKyc(conversation.id, true)}
                        className="h-7 px-3 rounded-lg bg-[#1BB97D] text-[#0E1726] text-[11px] font-bold cursor-pointer"
                      >
                        {isVi ? 'Duyệt CCCD' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void onToggleKyc(conversation.id, false)}
                        className="h-7 px-3 rounded-lg bg-[#F46B5B]/20 text-[#F46B5B] text-[11px] font-bold cursor-pointer"
                      >
                        {isVi ? 'Từ chối' : 'Reject'}
                      </button>
                    </div>
                  )}
                </div>

                {showKycImages && (
                  <div className="grid grid-cols-2 gap-2.5 animate-fade-in">
                    {kyc.frontImage && (
                      <button
                        type="button"
                        onClick={() => setZoomImageUrl(kyc.frontImage)}
                        className="rounded-xl overflow-hidden bg-[#191930] border border-white/10 text-left cursor-pointer"
                      >
                        <img
                          src={kyc.frontImage}
                          alt="CCCD mặt trước"
                          className="w-full h-28 object-cover"
                        />
                        <p className="px-2.5 py-1.5 text-[10px] text-slate-300 font-medium">
                          Mặt trước CCCD
                        </p>
                      </button>
                    )}
                    {kyc.backImage && (
                      <button
                        type="button"
                        onClick={() => setZoomImageUrl(kyc.backImage)}
                        className="rounded-xl overflow-hidden bg-[#191930] border border-white/10 text-left cursor-pointer"
                      >
                        <img
                          src={kyc.backImage}
                          alt="CCCD mặt sau"
                          className="w-full h-28 object-cover"
                        />
                        <p className="px-2.5 py-1.5 text-[10px] text-slate-300 font-medium">
                          Mặt sau CCCD
                        </p>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 4 Compact Action Buttons: Cộng, Trừ, Vô hiệu hóa, Xóa */}
          <div className="space-y-2.5">
            <div className={`grid gap-2.5 ${onDeleteUser ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
              <button
                type="button"
                data-user-hook="balance_add"
                onClick={() =>
                  setBalanceActionMode((prev) => (prev === 'add' ? null : 'add'))
                }
                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer touch-manipulation whitespace-nowrap ${
                  balanceActionMode === 'add'
                    ? 'bg-[#1BB97D] text-white shadow-md shadow-[#1BB97D]/25'
                    : 'bg-[#252642] hover:bg-[#2E3054] border border-[#1BB97D]/35 text-[#1BB97D]'
                }`}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{isVi ? 'Cộng' : 'Add'}</span>
              </button>

              <button
                type="button"
                data-user-hook="balance_subtract"
                onClick={() =>
                  setBalanceActionMode((prev) =>
                    prev === 'subtract' ? null : 'subtract',
                  )
                }
                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer touch-manipulation whitespace-nowrap ${
                  balanceActionMode === 'subtract'
                    ? 'bg-[#FFA56B] text-[#191930] shadow-md shadow-[#FFA56B]/25'
                    : 'bg-[#252642] hover:bg-[#2E3054] border border-[#FFA56B]/35 text-[#FFA56B]'
                }`}
              >
                <Minus className="w-4 h-4 shrink-0" />
                <span>{isVi ? 'Trừ' : 'Subtract'}</span>
              </button>

              <button
                type="button"
                data-user-hook="account_disable"
                aria-pressed={accountDisabled}
                disabled={busyAction}
                onClick={() => void handleToggleAccountDisabled()}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer touch-manipulation whitespace-nowrap ${
                  accountDisabled
                    ? 'bg-[#F46B5B] text-white shadow-md shadow-[#F46B5B]/25'
                    : 'bg-[#252642] hover:bg-[#2E3054] border border-[#F46B5B]/35 text-[#F46B5B]'
                }`}
              >
                <Ban className="w-4 h-4 shrink-0" />
                <span>
                  {accountDisabled
                    ? isVi
                      ? 'Đã khóa'
                      : 'Disabled'
                    : isVi
                      ? 'Vô hiệu hóa'
                      : 'Disable'}
                </span>
              </button>

              {onDeleteUser && (
                <button
                  type="button"
                  data-user-hook="account_delete"
                  disabled={busyAction}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer touch-manipulation whitespace-nowrap bg-[#F46B5B]/15 hover:bg-[#F46B5B] border border-[#F46B5B]/45 text-[#F46B5B] hover:text-white"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>{isVi ? 'Xóa tài khoản' : 'Delete User'}</span>
                </button>
              )}
            </div>

            {balanceActionMode && (
              <form
                onSubmit={(e) => void handleApplyBalanceChange(e)}
                className="rounded-2xl bg-[#252642] p-3.5 border border-white/10 space-y-2.5 animate-fade-in"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">
                    {balanceActionMode === 'add'
                      ? isVi
                        ? 'Cộng tiền VNĐ (đồng bộ tức thì & báo biến động số dư)'
                        : 'Credit VND balance (instant bank alert)'
                      : isVi
                        ? 'Trừ tiền VNĐ khỏi số dư khả dụng'
                        : 'Deduct VND from available balance'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setBalanceActionMode(null);
                      setBalanceAmountInput('');
                      setBalanceReasonInput('');
                    }}
                    aria-label="Close"
                    className="w-7 h-7 rounded-lg text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={balanceAmountInput}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^\d]/g, '');
                      setBalanceAmountInput(
                        raw ? new Intl.NumberFormat('vi-VN').format(Number(raw)) : '',
                      );
                    }}
                    placeholder={isVi ? 'Ví dụ: 5.000.000' : 'e.g. 5,000,000'}
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#191930] border border-white/10 text-sm font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
                  />
                  <button
                    type="submit"
                    disabled={busyAction}
                    className={`h-10 px-4 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
                      balanceActionMode === 'add'
                        ? 'bg-[#1BB97D] hover:bg-[#22CE8D] text-white'
                        : 'bg-[#FFA56B] hover:bg-[#FFB484] text-[#191930]'
                    }`}
                  >
                    {balanceActionMode === 'add'
                      ? isVi
                        ? 'Xác nhận cộng'
                        : 'Confirm Add'
                      : isVi
                        ? 'Xác nhận trừ'
                        : 'Confirm Subtract'}
                  </button>
                </div>

                <input
                  type="text"
                  value={balanceReasonInput}
                  onChange={(e) => setBalanceReasonInput(e.target.value)}
                  placeholder={isVi ? 'Nội dung biến động số dư (tùy chọn)...' : 'Note (optional)...'}
                  className="w-full h-9 px-3 rounded-xl bg-[#191930] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
                />

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[500_000, 1_000_000, 5_000_000, 10_000_000, 50_000_000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setBalanceAmountInput(new Intl.NumberFormat('vi-VN').format(preset))
                      }
                      className="h-7 px-2.5 rounded-lg bg-[#1D1E36] hover:bg-[#2E3054] text-[11px] font-mono tabular-nums text-slate-300 cursor-pointer"
                    >
                      {balanceActionMode === 'add' ? '+' : '-'}
                      {preset >= 1_000_000 ? `${preset / 1_000_000}tr` : `${preset / 1000}k`}
                    </button>
                  ))}
                </div>
              </form>
            )}
          </div>

          {/* Account Registration Info + 3 Wired VinClub Controls (Hạng thẻ, Lãi 09:00, Khóa rút) */}
          <div
            data-sync-hook="account"
            data-user-code={profile.userCode}
            className={`rounded-[24px] bg-[#252642] p-5 space-y-4 transition-all ${
              highlightedSection === 'account' ? 'ring-2 ring-[#584CF4]' : ''
            }`}
          >
            <h4 className="text-sm font-bold text-white">
              {isVi ? 'Thông tin tài khoản & Ngân hàng (Hiển thị đầy đủ)' : 'Registered Account Details'}
            </h4>

            <div className="divide-y divide-white/6">
              {(vinclubUser?.username || vinclubUser?.referralCode || profile.registeredAt) && (
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Clock className="w-4 h-4 text-[#7D75FF] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-400">
                        {isVi ? 'Thông tin đăng ký thành viên' : 'Registration Details'}
                      </p>
                      <p className="text-xs sm:text-sm font-semibold text-white break-words">
                        {[
                          vinclubUser?.username ? `@${vinclubUser.username}` : null,
                          vinclubUser?.referralCode ? `Mã GT: ${vinclubUser.referralCode}` : null,
                          profile.registeredAt ? `ĐK: ${profile.registeredAt}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                  {vinclubUser?.username && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(vinclubUser.username, 'username')}
                      className="min-h-[38px] px-3 rounded-xl bg-[#2E3054] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>
                        {copiedLabel === 'username'
                          ? isVi
                            ? 'Đã chép'
                            : 'Copied'
                          : isVi
                            ? 'Sao chép'
                            : 'Copy'}
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Phone className="w-4 h-4 text-[#1BB97D] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">
                      {isVi ? 'Số điện thoại' : 'Phone Number'}
                    </p>
                    <p className="text-sm font-semibold font-mono tabular-nums text-white truncate">
                      {conversation.userPhone}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(conversation.userPhone, 'phone')}
                  className="min-h-[38px] px-3 rounded-xl bg-[#2E3054] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedLabel === 'phone' ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Sao chép' : 'Copy'}</span>
                </button>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Landmark className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">
                      {isVi ? 'Tên ngân hàng' : 'Bank Name'}
                    </p>
                    <p className="text-sm font-semibold text-white truncate">
                      {bankName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(bankName, 'bank')}
                  className="min-h-[38px] px-3 rounded-xl bg-[#2E3054] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedLabel === 'bank' ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Sao chép' : 'Copy'}</span>
                </button>
              </div>

              <div className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CreditCard className="w-4 h-4 text-[#1BB97D] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">
                      {isVi ? 'Số tài khoản (hiển thị đầy đủ)' : 'Bank Account Number'}
                    </p>
                    <p className="text-sm font-semibold font-mono tabular-nums text-white break-all">
                      {bankAccountNumber}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(bankAccountNumber, 'bankAccount')}
                  className="min-h-[38px] px-3 rounded-xl bg-[#2E3054] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedLabel === 'bankAccount' ? (isVi ? 'Đã chép' : 'Copied') : isVi ? 'Sao chép' : 'Copy'}</span>
                </button>
              </div>

              {linkedCards.length > 1 && (
                <div className="py-3 space-y-2">
                  <p className="text-[11px] text-slate-400">
                    {isVi ? `Tất cả ${linkedCards.length} tài khoản ngân hàng đã liên kết` : 'All linked accounts'}
                  </p>
                  {linkedCards.map((card) => (
                    <div
                      key={card.id}
                      className="rounded-xl bg-[#1C1D35] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">
                          {card.bankFullName || card.bank}
                        </p>
                        <p className="font-mono text-[#38BDF8] tabular-nums">
                          {formatUnmaskedBankNumber(card)}
                          {card.holderName ? ` · ${card.holderName}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(card.accountNumber || card.last4, card.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#2E3054] text-[11px] text-slate-200 cursor-pointer shrink-0"
                      >
                        {copiedLabel === card.id ? 'Đã chép' : 'Chép'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 4 Wired VinClub Member Action Buttons: Hạng thẻ, Lãi 09:00, Khóa rút, Đổi mật khẩu */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowTierSelector((prev) => !prev);
                  setShowPasswordResetForm(false);
                }}
                className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation ${
                  showTierSelector
                    ? 'bg-[#584CF4] border-[#584CF4] text-white'
                    : 'bg-[#1D1E36] hover:bg-[#28294A] border-[#FFA56B]/35 text-[#FFA56B]'
                }`}
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tierLabel}</span>
              </button>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void onToggleDailyInterest(conversation.id, !dailyInterestEnabled)}
                className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation ${
                  dailyInterestEnabled
                    ? 'bg-[#1BB97D]/20 border-[#1BB97D]/45 text-[#1BB97D]'
                    : 'bg-[#1D1E36] hover:bg-[#28294A] border-white/15 text-slate-400'
                }`}
              >
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {dailyInterestEnabled ? 'Lãi: Bật' : 'Lãi: Tắt'}
                </span>
              </button>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void onToggleWithdrawLock(conversation.id, !withdrawLocked)}
                className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation ${
                  withdrawLocked
                    ? 'bg-[#F46B5B]/20 border-[#F46B5B]/50 text-[#F46B5B]'
                    : 'bg-[#1D1E36] hover:bg-[#28294A] border-white/15 text-slate-200'
                }`}
              >
                {withdrawLocked ? (
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 shrink-0 text-[#1BB97D]" />
                )}
                <span className="truncate">
                  {withdrawLocked ? 'Rút: Khóa' : 'Rút: Mở'}
                </span>
              </button>

              {onResetUserPassword && (
                <button
                  type="button"
                  data-user-hook="reset_password"
                  disabled={busyAction}
                  onClick={() => {
                    setShowPasswordResetForm((prev) => !prev);
                    setShowTierSelector(false);
                    setPasswordResetError(null);
                    setPasswordResetSuccess(null);
                  }}
                  className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation ${
                    showPasswordResetForm
                      ? 'bg-[#584CF4] border-[#584CF4] text-white'
                      : 'bg-[#1D1E36] hover:bg-[#28294A] border-[#38BDF8]/40 text-[#38BDF8]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {isVi ? 'Đổi mật khẩu' : 'Password'}
                  </span>
                </button>
              )}
            </div>

            {showTierSelector && (
              <div className="rounded-2xl bg-[#1D1E36] border border-white/10 p-3 space-y-2 animate-fade-in">
                <p className="text-[11px] font-semibold text-slate-300">
                  {isVi
                    ? 'Chọn hạng thẻ (hệ thống tự động cộng lãi 09:00 theo đúng hạng)'
                    : 'Assign member tier (auto-applies 09:00 interest rate)'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {TIER_OPTIONS.map((opt) => {
                    const isCurrent =
                      opt.id === 'auto'
                        ? !profile.tierLockedByAdmin
                        : profile.tierLockedByAdmin && effectiveTier === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          void onUpdateUserTier(conversation.id, opt.id);
                          setShowTierSelector(false);
                        }}
                        className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-[#584CF4] text-white'
                            : 'bg-[#252642] text-slate-300 hover:bg-[#313358]'
                        }`}
                      >
                        {opt.label}
                        {opt.rate ? ` · ${opt.rate}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {showPasswordResetForm && onResetUserPassword && (
              <form
                onSubmit={(e) => void handleSubmitPasswordReset(e)}
                className="rounded-2xl bg-[#1D1E36] border border-[#38BDF8]/30 p-3.5 space-y-2.5 animate-fade-in"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <KeyRound className="w-4 h-4 text-[#38BDF8] shrink-0" />
                    <p className="text-xs font-bold text-white truncate">
                      {isVi
                        ? 'Đặt lại mật khẩu đăng nhập (6 chữ số)'
                        : 'Reset Member Login Password (6 digits)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPasswordResetForm(false);
                      setNewPasswordInput('');
                      setConfirmPasswordInput('');
                      setPasswordResetError(null);
                      setPasswordResetSuccess(null);
                    }}
                    aria-label="Close"
                    className="w-7 h-7 rounded-lg text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="new-password"
                      value={newPasswordInput}
                      onChange={(e) => {
                        setNewPasswordInput(sanitizeSixDigitPassword(e.target.value));
                        setPasswordResetError(null);
                        setPasswordResetSuccess(null);
                      }}
                      placeholder={isVi ? 'Mật khẩu mới (6 số)' : 'New 6-digit password'}
                      className="w-full h-10 pl-3 pr-9 rounded-xl bg-[#191930] border border-white/10 text-sm font-mono tracking-widest text-white placeholder:text-slate-500 placeholder:tracking-normal focus:outline-none focus:border-[#38BDF8]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="new-password"
                    value={confirmPasswordInput}
                    onChange={(e) => {
                      setConfirmPasswordInput(sanitizeSixDigitPassword(e.target.value));
                      setPasswordResetError(null);
                      setPasswordResetSuccess(null);
                    }}
                    placeholder={isVi ? 'Nhập lại mật khẩu mới' : 'Confirm 6-digit password'}
                    className="w-full h-10 px-3 rounded-xl bg-[#191930] border border-white/10 text-sm font-mono tracking-widest text-white placeholder:text-slate-500 placeholder:tracking-normal focus:outline-none focus:border-[#38BDF8]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleGenerateRandomPassword}
                      className="h-8 px-2.5 rounded-lg bg-[#252642] hover:bg-[#313358] text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
                      <span>{isVi ? 'Tạo ngẫu nhiên' : 'Random'}</span>
                    </button>
                    {newPasswordInput.length === 6 && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(newPasswordInput, 'newPassword')}
                        className="h-8 px-2.5 rounded-lg bg-[#252642] hover:bg-[#313358] text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>
                          {copiedLabel === 'newPassword'
                            ? isVi
                              ? 'Đã chép'
                              : 'Copied'
                            : isVi
                              ? 'Chép mật khẩu'
                              : 'Copy'}
                        </span>
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={busyAction || newPasswordInput.length !== 6 || confirmPasswordInput.length !== 6}
                    className="h-9 px-4 rounded-xl bg-[#38BDF8] hover:bg-[#56C9FA] text-[#0E1726] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isVi ? 'Lưu mật khẩu mới' : 'Save New Password'}
                  </button>
                </div>

                {passwordResetError && (
                  <p className="text-[11px] font-medium text-[#F46B5B]">
                    {passwordResetError}
                  </p>
                )}
                {passwordResetSuccess && (
                  <p className="text-[11px] font-medium text-[#1BB97D]">
                    {passwordResetSuccess}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* LỊCH SỬ (History, Pending Deposits/Withdrawals & Minute Contracts) */}
          <div
            data-sync-hook="history"
            data-user-code={profile.userCode}
            className={`rounded-[24px] bg-[#252642] p-5 space-y-4 transition-all ${
              highlightedSection === 'history' ? 'ring-2 ring-[#584CF4]' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-[#5D52FF]" />
                <h4 className="text-sm font-bold text-white">
                  {isVi ? 'Lịch sử giao dịch & Hợp đồng' : 'Transaction & Contract History'}
                </h4>
              </div>
              <span className="text-[11px] text-slate-400 font-medium">
                {profile.historyEntries?.length ?? 0} {isVi ? 'giao dịch' : 'records'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="rounded-xl bg-[#20213B] p-2.5 border border-white/5">
                <p className="text-[10px] text-slate-400">
                  {isVi ? 'Ngày đăng ký' : 'Registered date'}
                </p>
                <p className="text-xs font-semibold text-white font-mono mt-0.5 truncate">
                  {profile.registeredAt || '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#20213B] p-2.5 border border-white/5">
                <p className="text-[10px] text-slate-400">
                  {isVi ? 'Hợp đồng đầu tư' : 'Contracts'}
                </p>
                <p className="text-xs font-semibold text-[#1BB97D] font-mono mt-0.5">
                  {investments.length} {isVi ? 'gói' : 'items'}
                </p>
              </div>
              <div className="rounded-xl bg-[#20213B] p-2.5 border border-white/5">
                <p className="text-[10px] text-slate-400">
                  {isVi ? 'Tổng lợi nhuận' : 'Cumulative profit'}
                </p>
                <p className="text-xs font-semibold text-[#38BDF8] font-mono mt-0.5 truncate">
                  {formatVnd(profile.totalProfitAccumulated ?? 0)}
                </p>
              </div>
              <div className="rounded-xl bg-[#20213B] p-2.5 border border-white/5">
                <p className="text-[10px] text-slate-400">
                  {isVi ? 'Thẻ ngân hàng' : 'Linked banks'}
                </p>
                <p className="text-xs font-semibold text-[#FFA56B] font-mono mt-0.5">
                  {linkedCards.length} {isVi ? 'thẻ' : 'cards'}
                </p>
              </div>
            </div>

            {/* Active Investment Contracts (Minute-Based Maturity + Manual Settle) */}
            {investments.length > 0 && (
              <div className="space-y-2 border-t border-white/8 pt-3">
                <p className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>{isVi ? 'Hợp đồng đầu tư (Kỳ hạn phút)' : 'Investment Contracts'}</span>
                </p>
                <div className="space-y-2">
                  {investments.slice(0, 6).map((inv) => {
                    const isCompleted = inv.status === 'completed';
                    return (
                      <div
                        key={inv.id}
                        className="rounded-2xl bg-[#1C1D35] border border-white/8 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs font-bold text-white truncate">
                              {inv.projectName}
                            </p>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isCompleted
                                  ? 'bg-[#1BB97D]/20 text-[#1BB97D]'
                                  : 'bg-[#38BDF8]/20 text-[#38BDF8]'
                              }`}
                            >
                              {isCompleted ? 'Đã tất toán' : `Đang chạy · ${inv.durationText}`}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                            Vốn {formatVnd(inv.amount)} · Lãi +{formatVnd(inv.expectedProfit)} · Đáo hạn {inv.maturityDate}
                          </p>
                        </div>
                        {!isCompleted && (
                          <button
                            type="button"
                            onClick={() => void onSettleInvestment(conversation.id, inv.id)}
                            className="h-8 px-3 rounded-xl bg-[#1BB97D] hover:bg-[#22CE8D] text-[#0E1726] text-xs font-bold shrink-0 cursor-pointer"
                          >
                            {isVi ? 'Tất toán ngay' : 'Settle Now'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Transaction History with 1-tap Approve / Reject for Pending Deposit/Withdraw */}
            {profile.historyEntries && profile.historyEntries.length > 0 ? (
              <div className="divide-y divide-white/6 border-t border-white/6 pt-2">
                {profile.historyEntries.slice(0, 15).map((entry) => {
                  const tx = entry.txMeta;
                  const isPending = tx?.status === 'pending';
                  return (
                    <div
                      key={entry.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-slate-100 truncate">{entry.title}</p>
                          {isPending && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                              Chờ duyệt
                            </span>
                          )}
                        </div>
                        {entry.detail && (
                          <p className="text-[11px] text-slate-400 mt-0.5 break-words">
                            {entry.detail}
                          </p>
                        )}
                        {tx?.receiptImage && (
                          <button
                            type="button"
                            onClick={() => setZoomImageUrl(tx.receiptImage || null)}
                            className="mt-1 text-[11px] text-[#38BDF8] hover:underline cursor-pointer"
                          >
                            Xem ảnh biên lai chuyển khoản
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        {isPending && tx ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onApproveTx(tx.userId, tx.entryId)}
                              className="h-8 px-3 rounded-xl bg-[#1BB97D] hover:bg-[#22CE8D] text-[#0E1726] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Duyệt</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRejectTx(tx.userId, tx.entryId)}
                              className="h-8 px-3 rounded-xl bg-[#F46B5B]/20 hover:bg-[#F46B5B]/30 text-[#F46B5B] text-[11px] font-bold cursor-pointer"
                            >
                              Từ chối
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                            {entry.timestamp}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 text-center py-4 border-t border-white/6">
                {isVi ? 'Hội viên chưa phát sinh giao dịch nào.' : 'No transactions yet.'}
              </p>
            )}
          </div>

          {/* HÒM THƯ & HỢP ĐỒNG KÝ ĐIỆN TỬ (Mailbox) */}
          <div
            data-sync-hook="mailbox"
            data-user-code={profile.userCode}
            className={`rounded-[24px] bg-[#252642] p-5 space-y-4 transition-all ${
              highlightedSection === 'mailbox' ? 'ring-2 ring-[#584CF4]' : ''
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#584CF4]/20 border border-[#584CF4]/30 flex items-center justify-center text-[#584CF4] shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-white">
                      {isVi ? 'Hòm thư & Hợp đồng ký' : 'Mailbox & Contracts'}
                    </h4>
                    <span className="px-2 py-0.5 rounded-full bg-[#584CF4]/20 border border-[#584CF4]/40 text-[#A5B4FC] text-[10px] font-bold">
                      {mailboxList.length} {isVi ? 'văn bản' : 'documents'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {isVi
                      ? 'Gửi văn bản Quốc huy Trống đồng & hợp đồng yêu cầu hội viên ký trực tiếp'
                      : 'Official Dong Son documents & e-signable contracts'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsComposerPageOpen(true)}
                className="min-h-[40px] px-4 rounded-xl bg-[#584CF4] hover:bg-[#685CFF] active:scale-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation shadow-lg shadow-[#584CF4]/30 transition-all shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{isVi ? 'Soạn thư / Hợp đồng' : 'Compose New'}</span>
              </button>
            </div>

            <div className="space-y-3 pt-1">
              {mailboxList.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#1C1D35] border border-dashed border-white/10 text-center space-y-2.5">
                  <Mail className="w-8 h-8 text-slate-500 mx-auto stroke-1" />
                  <p className="text-xs text-slate-300 font-medium">
                    {isVi
                      ? 'Hòm thư của hội viên này chưa có văn bản nào'
                      : 'No letters sent to this user yet'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsComposerPageOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#584CF4] hover:bg-[#685CFF] text-white text-xs font-bold cursor-pointer transition-all shadow-md shadow-[#584CF4]/25"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Mở trang soạn thư ngay' : 'Open Compose Page'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {mailboxList.map((mail) => (
                    <div
                      key={mail.id}
                      className="p-3.5 rounded-2xl bg-[#1C1D35] border border-white/8 space-y-2.5 transition-colors hover:border-white/15"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h6 className="text-xs font-bold text-white truncate">
                              {mail.title}
                            </h6>
                            {mail.requiresSignature && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 shrink-0 ${
                                  mail.contractStatus === 'signed'
                                    ? 'bg-[#1BB97D]/20 text-[#1BB97D]'
                                    : 'bg-amber-500/20 text-amber-300'
                                }`}
                              >
                                <FileSignature className="w-3 h-3" />
                                <span>
                                  {mail.contractStatus === 'signed' ? 'Đã ký điện tử' : 'Chờ ký HĐ'}
                                </span>
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full bg-[#584CF4]/20 text-[#A5B4FC] text-[10px] font-semibold shrink-0">
                              {mail.status === 'read'
                                ? isVi
                                  ? 'Đã đọc'
                                  : 'Read'
                                : isVi
                                  ? 'Đã gửi'
                                  : 'Delivered'}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <Clock className="w-3 h-3 text-slate-500" />
                            <span>{mail.sentAt}</span>
                            <span>•</span>
                            <span className="text-slate-300 font-medium">{mail.senderName}</span>
                          </p>
                        </div>

                        {onDeleteUserMail && (
                          <button
                            type="button"
                            onClick={() => onDeleteUserMail(conversation.id, mail.id)}
                            aria-label={isVi ? 'Ẩn thư này khỏi danh sách Admin' : 'Hide letter'}
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-400/10 flex items-center justify-center cursor-pointer transition-colors self-end sm:self-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {mail.content && (
                        <p className="text-xs text-slate-300 line-clamp-2 bg-[#20213B] p-2 rounded-xl border border-white/5">
                          {mail.content}
                        </p>
                      )}

                      <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-white/6">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 text-[10px] font-mono font-bold shrink-0">
                            .PDF
                          </span>
                          <span className="text-xs font-mono text-slate-200 truncate">
                            {mail.pdfFileName}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                          <button
                            type="button"
                            onClick={() => handleOpenPreview(mail)}
                            className="min-h-[30px] px-2.5 rounded-lg bg-[#2E3054] hover:bg-[#3A3D6A] text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer touch-manipulation transition-colors"
                          >
                            <Eye className="w-3 h-3 text-[#38BDF8]" />
                            <span>{isVi ? 'Xem văn bản' : 'View'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadPdf(mail.title, mail.content, mail.pdfFileName)
                            }
                            className="min-h-[30px] px-2.5 rounded-lg bg-[#2E3054] hover:bg-[#3A3D6A] text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer touch-manipulation transition-colors"
                          >
                            <Download className="w-3 h-3 text-[#1BB97D]" />
                            <span>{isVi ? 'Tải về' : 'Download'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Admin Note Accordion */}
            <div className="border-t border-white/8 pt-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowAdminNoteEditor((prev) => !prev)}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{isVi ? 'Ghi chú nội bộ quản trị viên' : 'Admin internal note'}</span>
                  <span className="text-[10px] text-[#584CF4]">
                    ({showAdminNoteEditor ? (isVi ? 'Đóng' : 'Close') : isVi ? 'Mở' : 'Open'})
                  </span>
                </button>
                {noteSaved && (
                  <span className="text-xs font-semibold text-[#1BB97D]">
                    {isVi ? 'Đã lưu' : 'Saved'}
                  </span>
                )}
              </div>

              {showAdminNoteEditor && (
                <div className="mt-2.5 space-y-2.5 animate-fade-in">
                  <textarea
                    rows={2}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder={
                      isVi
                        ? 'Ghi chú riêng về hội viên này (chỉ Admin nhìn thấy)...'
                        : 'Internal admin notes...'
                    }
                    className="w-full p-3 rounded-xl bg-[#191930] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-[#584CF4]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveNote}
                    className="min-h-[36px] px-4 rounded-xl bg-[#2E3054] hover:bg-[#3A3D6A] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    {isVi ? 'Lưu ghi chú' : 'Save note'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* FULL-PAGE LETTER COMPOSER */}
      {isComposerPageOpen && (
        <LetterComposerPage
          conversation={conversation}
          onBack={() => setIsComposerPageOpen(false)}
          onSendMail={async (newMail, options) => {
            await onSendUserMail(conversation.id, newMail, options);
          }}
          pdfTemplates={activeTemplates}
          onSavePdfTemplate={onSavePdfTemplate}
          onDeletePdfTemplate={onDeletePdfTemplate}
          adminLogo={adminLogo}
          onUpdateAdminLogo={onUpdateAdminLogo}
          adminLogoScale={adminLogoScale}
          onUpdateAdminLogoScale={onUpdateAdminLogoScale}
          adminSeal={adminSeal}
          onUpdateAdminSeal={onUpdateAdminSeal}
          adminSealScale={adminSealScale}
          onUpdateAdminSealScale={onUpdateAdminSealScale}
          language={language}
        />
      )}

      {/* OFFICIAL LETTER PREVIEW MODAL */}
      {previewModalOpen && previewData && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-5 bg-black/85 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={previewData.title}
        >
          <div className="w-full max-w-[820px] bg-[#141526] text-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[95dvh] border border-white/10 animate-scale-up">
            <div className="px-4 sm:px-5 py-3 bg-[#191930] text-white flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
              <p className="text-xs sm:text-sm font-bold truncate">
                {previewData.pdfFileName}
              </p>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isVi ? 'In' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadPdf(
                      previewData.title,
                      previewData.content,
                      previewData.pdfFileName,
                    )
                  }
                  className="h-8 px-3 rounded-lg bg-[#584CF4] hover:bg-[#685CFF] text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Tải .pdf' : 'Download'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModalOpen(false)}
                  aria-label="Close preview"
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-5 bg-[#0E0F1D] overscroll-contain">
              <OfficialLetterSheet
                title={previewData.title}
                content={previewData.content}
                recipientName={conversation.userName}
                userPhone={conversation.userPhone}
                propertyTitle={conversation.propertyTitle}
                bankName={bankName}
                userCode={profile.userCode}
                sentAt={previewData.sentAt}
                logoUrl={previewData.logoUrl || adminLogo}
                logoScale={previewData.logoScale ?? adminLogoScale}
                sealUrl={previewData.sealUrl || adminSeal}
                sealScale={previewData.sealScale ?? adminSealScale}
                memberSignatureUrl={previewData.memberSignatureUrl}
                memberSignedByName={previewData.memberSignedByName}
                language={language}
              />
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom Lightbox (KYC / Receipt) */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-[80] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImageUrl(null)}
            aria-label="Close image"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomImageUrl}
            alt="Zoomed preview"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85dvh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      {/* Permanent Delete User Confirmation Modal */}
      {confirmDeleteOpen && onDeleteUser && (
        <div
          className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={isVi ? 'Xác nhận xóa người dùng' : 'Confirm delete user'}
          onClick={() => {
            if (!busyAction) setConfirmDeleteOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[24px] bg-[#21223B] border border-[#F46B5B]/35 p-5 space-y-4 shadow-2xl animate-scale-up"
          >
            <div className="flex items-start gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#F46B5B]/20 text-[#F46B5B] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white">
                  {isVi ? 'Xóa vĩnh viễn người dùng?' : 'Permanently delete user?'}
                </h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {isVi
                    ? `Tài khoản ${conversation.userName} (${profile.userCode}) cùng lịch sử chat và thông báo riêng sẽ bị xóa khỏi ứng dụng.`
                    : `Account ${conversation.userName} (${profile.userCode}) and its chat history will be removed from the app.`}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#191930] border border-white/8 px-3.5 py-2.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{isVi ? 'Hội viên' : 'Member'}</span>
                <span className="font-semibold text-white truncate">{conversation.userName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{isVi ? 'Số điện thoại' : 'Phone'}</span>
                <span className="font-mono text-slate-200">{conversation.userPhone}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{isVi ? 'Số dư hiện tại' : 'Balance'}</span>
                <span className="font-mono font-bold text-[#1BB97D]">
                  {formatBalanceVnd(balance)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setConfirmDeleteOpen(false)}
                className="min-h-[44px] rounded-xl bg-[#2B2D4E] hover:bg-[#383B66] text-xs font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    const ok = await onDeleteUser(conversation.id);
                    if (ok) {
                      setConfirmDeleteOpen(false);
                      onBack();
                    }
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="min-h-[44px] rounded-xl bg-[#F46B5B] hover:bg-[#FF7D6E] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {busyAction
                  ? isVi
                    ? 'Đang xóa...'
                    : 'Deleting...'
                  : isVi
                    ? 'Xác nhận xóa'
                    : 'Delete User'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
