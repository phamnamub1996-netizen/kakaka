import { Suspense, useEffect, useState } from 'react';
import {
  BadgeCheck, Check, ChevronRight, Copy, CreditCard, Crown, FileBadge, FilePenLine, Gem, Headset, History,
  IdCard, Loader2, LogOut, Mail, Move3d, RefreshCw, Settings, ShieldCheck, Ticket, UserRound, type LucideIcon,
} from 'lucide-react';
import { getTier } from '../data/tiers.js';

const THEME_WAVE_ART = '/assets/aistudio/0B1E7CB3-9131-453B-8E4D-CC8333EAD6C7_4205455e.jpeg';
import { copyText } from '../lib/copyText.js';
import TierBadge from './TierBadge.jsx';
import { initials } from '../lib/format';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import type { Account } from '../hooks/useAccount';
import { NotificationBell } from './VinClubNotifications';

const InboxPage = lazyWithRetry(() => import('./InboxPage'), 'profile-inbox');
const ContractsPage = lazyWithRetry(() => import('./profile/ContractsPage'), 'profile-contracts');
const HistoryPage = lazyWithRetry(() => import('./profile/HistoryPage'), 'profile-history');
const KycPage = lazyWithRetry(() => import('./profile/KycPage'), 'profile-kyc');
const LinkCardPage = lazyWithRetry(() => import('./profile/LinkCardPage'), 'profile-link-card');
const PersonalInfoPage = lazyWithRetry(() => import('./profile/PersonalInfoPage'), 'profile-info');
const PrivilegesPage = lazyWithRetry(() => import('./profile/PrivilegesPage'), 'profile-privileges');
const SettingsPage = lazyWithRetry(() => import('./profile/SettingsPage'), 'profile-settings');
const SignaturePage = lazyWithRetry(() => import('./profile/SignaturePage'), 'profile-signature');
const TopUpPage = lazyWithRetry(() => import('./profile/TopUpPage'), 'profile-topup');
const VouchersPage = lazyWithRetry(() => import('./profile/VouchersPage'), 'profile-vouchers');
const WalletPage = lazyWithRetry(() => import('./profile/WalletPage'), 'profile-wallet');
const WithdrawPage = lazyWithRetry(() => import('./profile/WithdrawPage'), 'profile-withdraw');

export type ProfileView =
  | 'info'
  | 'kyc'
  | 'wallet'
  | 'link-card'
  | 'topup'
  | 'withdraw'
  | 'signature'
  | 'contracts'
  | 'inbox'
  | 'settings'
  | 'privileges'
  | 'vouchers'
  | 'history';

interface ProfilePageProps {
  account: Account;
  view: ProfileView | null;
  onViewChange: (view: ProfileView | null) => void;
  onNotify: (text: string) => void;
  onOpenChat: (initialText?: string) => void;
  onInspectCard?: () => void;
  onOpenAdmin?: () => void;
  onLogout?: () => void;
  unreadNotifications?: number;
  onOpenNotifications?: () => void;
}

interface MenuItem {
  label: string;
  icon: LucideIcon;
  onSelect?: () => void;
  completed?: boolean;
  statusText?: string;
  statusTone?: 'success' | 'warn' | 'muted';
  danger?: boolean;
}

const headerButton =
  'relative grid size-11 place-items-center rounded-full transition active:scale-95 active:bg-white/15 focus-visible:outline-white';

const STATUS_TONE_CLASS: Record<'success' | 'warn' | 'muted', string> = {
  success: 'text-emerald-700',
  warn: 'text-amber-700',
  muted: 'text-muted',
};

function MenuSection({ title, items }: { title: string; items: MenuItem[] }) {
  return (
    <section className="rounded-2xl bg-white px-3 pt-3 pb-1 shadow-sm">
      <h2 className="text-[13.5px] font-bold tracking-tight text-brand-deep">{title}</h2>
      <ul className="divide-y divide-brand/10">
        {items.map(({ label, icon: Icon, onSelect, completed, statusText, statusTone = 'muted', danger }) => (
          <li key={label} className="min-w-0">
            <button
              type="button"
              onClick={onSelect}
              className={`flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-lg py-1 text-left text-[clamp(0.84rem,3.7vw,0.9375rem)] transition-colors active:bg-mint sm:gap-3 ${
                danger ? 'text-red-600' : ''
              }`}
            >
              <Icon size={19} strokeWidth={1.75} className={`shrink-0 ${danger ? '' : 'text-brand'}`} />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              {statusText && (
                <span className={`shrink-0 text-[12px] font-semibold ${STATUS_TONE_CLASS[statusTone]}`}>
                  {statusText}
                </span>
              )}
              {completed && (
                <BadgeCheck
                  size={19}
                  strokeWidth={1.9}
                  role="img"
                  aria-label="Đã hoàn thành"
                  className="shrink-0 fill-emerald-600 text-white"
                />
              )}
              {!danger && <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-brand" />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ProfilePage({
  account,
  view,
  onViewChange,
  onNotify,
  onOpenChat,
  onInspectCard,
  onOpenAdmin,
  onLogout,
  unreadNotifications = 0,
  onOpenNotifications,
}: ProfilePageProps) {
  const { member } = account;
  const tier = getTier(member.tier);
  const [copied, setCopied] = useState(false);
  const [kycReturnView, setKycReturnView] = useState<ProfileView | null>(null);

  const pendingDepositCount = (account.history ?? []).filter(
    (entry) => (entry.kind === 'deposit' || entry.points > 0) && entry.status === 'pending',
  ).length;

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    const ok = await copyText(member.memberCode);
    setCopied(ok);
    onNotify(ok ? 'Đã sao chép mã thành viên' : 'Không sao chép được. Hãy cho phép truy cập bộ nhớ tạm.');
  };

  const stats = [
    { label: 'Số dư khả dụng', value: member.balance },
    { label: 'Ưu đãi của tôi', value: `${member.vouchers} voucher` },
    { label: 'Hạng thành viên', value: tier.status },
  ];

  const kycStatusLabel =
    account.kyc.status === 'verified'
      ? 'Đã xác thực'
      : account.kyc.status === 'pending'
        ? 'Chờ duyệt'
        : 'Chưa xác thực';
  const kycStatusTone: 'success' | 'warn' | 'muted' =
    account.kyc.status === 'verified'
      ? 'success'
      : account.kyc.status === 'pending'
        ? 'warn'
        : 'muted';

  const sections: { title: string; items: MenuItem[] }[] = [
    {
      title: 'Quản lý tài khoản',
      items: [
        {
          label: 'Thông tin cá nhân',
          icon: UserRound,
          completed: account.infoLocked || account.kyc.status === 'verified',
          onSelect: () => onViewChange('info'),
        },
        {
          label: 'Định danh CCCD (KYC)',
          icon: IdCard,
          completed: account.kyc.status === 'verified',
          statusText: kycStatusLabel,
          statusTone: kycStatusTone,
          onSelect: () => {
            setKycReturnView(null);
            onViewChange('kyc');
          },
        },
        {
          label: 'Ví & Thẻ ngân hàng liên kết',
          icon: CreditCard,
          completed: account.hasWithdrawPin,
          onSelect: () => onViewChange('wallet'),
        },
        {
          label: 'Chữ ký điện tử',
          icon: FilePenLine,
          completed: Boolean(account.signature),
          onSelect: () => onViewChange('signature'),
        },
        { label: 'Hợp đồng dự án', icon: FileBadge, onSelect: () => onViewChange('contracts') },
      ],
    },
    {
      title: 'Quyền lợi & Ưu đãi',
      items: [
        { label: `Ưu đãi đặc quyền ${tier.label}`, icon: Crown, onSelect: () => onViewChange('privileges') },
        { label: 'Kho Voucher & Đổi quà', icon: Ticket, onSelect: () => onViewChange('vouchers') },
        { label: 'Lịch sử giao dịch VNĐ', icon: History, onSelect: () => onViewChange('history') },
      ],
    },
    {
      title: 'Hỗ trợ & Cài đặt',
      items: [
        {
          label:
            account.unreadInboxCount > 0
              ? `Hòm thư VinClub (${account.unreadInboxCount} mới)`
              : 'Hòm thư VinClub',
          icon: Mail,
          onSelect: () => onViewChange('inbox'),
        },
        { label: 'Trung tâm trợ giúp & CSKH 24/7', icon: Headset, onSelect: onOpenChat },
        ...(account.isAdminAccess && onOpenAdmin
          ? [{ label: 'Mở trang Quản trị viên', icon: ShieldCheck, onSelect: onOpenAdmin }]
          : []),
        ...(onLogout
          ? [{ label: 'Đăng xuất tài khoản', icon: LogOut, danger: true, onSelect: onLogout }]
          : []),
      ],
    },
  ];

  const back = () => onViewChange(null);

  return (
    <>
      <main inert={view !== null} className="no-scrollbar h-full overflow-x-hidden overflow-y-auto scroll-smooth pb-24">
        <div className="relative overflow-hidden bg-ocean-gradient px-3.5 pt-[calc(env(safe-area-inset-top,0px)+1rem)] pb-12 text-white sm:px-4">
          <img src={THEME_WAVE_ART} alt="" draggable={false} className="absolute inset-0 size-full object-cover object-center opacity-90" />
          <div className="absolute inset-0 bg-linear-to-b from-[#083a56]/60 via-[#06697f]/30 to-[#0bb8c4]/20" />

          <header className="relative mx-auto flex h-12 w-full max-w-4xl items-center justify-end sm:px-2">
            <h1 className="pointer-events-none absolute inset-x-20 truncate text-center text-[clamp(1rem,4.5vw,1.125rem)] font-semibold">
              Cá nhân
            </h1>
            <div className="flex shrink-0 items-center">
              <button type="button" aria-label="Cài đặt" onClick={() => onViewChange('settings')} className={headerButton}>
                <Settings size={22} strokeWidth={1.75} />
              </button>
              {onOpenNotifications && (
                <NotificationBell
                  variant="header"
                  unreadCount={unreadNotifications}
                  onClick={onOpenNotifications}
                />
              )}
            </div>
          </header>

          <section
            aria-label="Thẻ hội viên"
            onClick={() => onInspectCard?.()}
            className={`relative mx-auto mt-3 flex min-h-[192px] w-full max-w-lg flex-col justify-between overflow-hidden rounded-2xl p-3.5 shadow-lg shadow-black/25 sm:min-h-[216px] sm:p-5 ${
              onInspectCard ? 'cursor-pointer' : ''
            }`}
            style={{ color: tier.ink, backgroundColor: tier.scrim }}
          >
            <img src={tier.art} alt="" draggable={false} className="absolute inset-0 size-full object-cover object-right" />
            {/* Lớp phủ cùng tông thẻ, đậm ở phía chữ để chữ đọc rõ khi chạm cánh chim. */}
            <div
              className="absolute inset-0 rounded-2xl"
              style={{
                background: `linear-gradient(12deg, ${tier.scrim}e6, ${tier.scrim}b3 38%, transparent 62%)`,
                boxShadow: `inset 0 0 0 1px ${tier.rim}`,
              }}
            />

            <div className="relative flex items-start justify-between gap-2">
              <span
                className={`relative grid size-14 shrink-0 place-items-center rounded-full bg-[#eef4f8] text-lg font-semibold text-brand-deep transition-all duration-300 sm:size-15 sm:text-xl ${
                  account.isMemberActive
                    ? 'ring-[2.5px] ring-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.75)]'
                    : 'ring-2 ring-white/80'
                }`}
              >
                {member.avatarUrl ? (
                  <img src={member.avatarUrl} alt="" className="size-full rounded-full object-cover" />
                ) : (
                  initials(member.name)
                )}
                {account.isMemberActive && (
                  <span
                    aria-label="Đang hoạt động"
                    className="pointer-events-none absolute -top-0.5 -right-0.5 flex size-3.5"
                  >
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-80" />
                    <span className="relative inline-flex size-3.5 rounded-full bg-[#22c55e] ring-2 ring-white shadow-[0_0_8px_rgba(34,197,94,0.95)]" />
                  </span>
                )}
                <BadgeCheck
                  size={20}
                  strokeWidth={1.75}
                  role="img"
                  aria-label="Đã xác thực"
                  className="absolute -right-1 -bottom-0.5 fill-[#0891b2] text-white"
                />
              </span>

              {onInspectCard && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onInspectCard();
                  }}
                  aria-label="Mở thẻ VinClub 3D tương tác"
                  className="flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-black/20 px-2.5 text-[11.5px] font-semibold whitespace-nowrap text-white backdrop-blur-xs transition hover:bg-black/30 active:scale-95"
                >
                  <Move3d size={14} strokeWidth={1.9} className="shrink-0" aria-hidden="true" />
                  <span>Xem 3D</span>
                </button>
              )}
            </div>

            <div className="relative min-w-0">
              <p className="truncate text-[clamp(1rem,4.4vw,1.125rem)] leading-7 font-semibold">{member.name}</p>
              <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[clamp(0.75rem,3.3vw,0.84rem)] font-medium">
                {member.tier === 'diamond' ? (
                  <Gem size={15} strokeWidth={1.75} aria-hidden="true" className="shrink-0 fill-[#38bdf8] text-[#d5f3ff]" />
                ) : (
                  <span className="shrink-0"><TierBadge tier={member.tier} /></span>
                )}
                <span className="truncate">{tier.title}</span>
              </p>
              <p className="-mb-2 flex flex-wrap items-center gap-x-1 text-[clamp(0.74rem,3.2vw,0.82rem)]">
                <span>Mã thành viên:</span>
                <span className="font-semibold tabular-nums">{member.memberCode}</span>
                <button
                  type="button"
                  aria-label="Sao chép mã thành viên"
                  onClick={(event) => {
                    event.stopPropagation();
                    handleCopy();
                  }}
                  className="grid size-8 shrink-0 place-items-center rounded-full transition active:scale-90 focus-visible:-outline-offset-4 focus-visible:outline-current"
                >
                  {copied ? <Check size={15} strokeWidth={1.75} /> : <Copy size={15} strokeWidth={1.75} />}
                </button>
              </p>
            </div>
          </section>
        </div>

        <div className="relative -mt-7 rounded-t-[28px] bg-canvas px-3.5 pt-3 sm:px-6 sm:pt-5">
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 sm:gap-4">
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
              {stats.map(({ label, value }, idx) => (
                <div
                  key={label}
                  className={`min-w-0 rounded-xl bg-white px-3 py-2.5 shadow-sm sm:px-4 sm:py-3.5 ${
                    idx === 0 ? 'col-span-2 sm:col-span-1' : ''
                  }`}
                >
                  <dt className="truncate text-[clamp(0.68rem,3vw,0.78rem)] text-muted">{label}</dt>
                  <dd className="mt-0.5 truncate text-[clamp(0.9rem,4vw,1.0625rem)] font-semibold tracking-tight tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4">
              {sections.map((section) => (
                <MenuSection key={section.title} {...section} />
              ))}
            </div>
          </div>
        </div>
      </main>

      {view !== null && (
      <Suspense
        fallback={
          <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-canvas px-6 text-center text-ink">
            <div className="flex size-12 items-center justify-center rounded-2xl border border-brand/15 bg-white shadow-sm">
              <img src="/assets/aistudio/IMG_1947_2786c707.png" alt="VinClub" className="size-8 rounded-lg object-contain" />
            </div>
            <Loader2 className="size-6 animate-spin text-brand" aria-hidden="true" />
            <p className="text-xs font-semibold text-brand-deep">Đang tải trang VinClub...</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-brand/20 bg-white px-4 text-xs font-semibold text-brand shadow-xs transition hover:bg-mint active:scale-95"
            >
              <RefreshCw size={13} />
              <span>Thử lại</span>
            </button>
          </div>
        }
      >
      {view === 'info' && (
        <PersonalInfoPage
          member={member}
          info={account.info}
          infoLocked={account.infoLocked}
          hasWithdrawPin={account.hasWithdrawPin}
          kyc={account.kyc}
          onSave={account.updateInfo}
          onAvatarChange={account.updateAvatar}
          onOpenWallet={() => onViewChange('wallet')}
          onOpenKyc={() => {
            setKycReturnView('info');
            onViewChange('kyc');
          }}
          onNotify={onNotify}
          onOpenChat={onOpenChat}
          onBack={back}
          isOnline={account.isMemberActive}
        />
      )}
      {view === 'kyc' && (
        <KycPage
          kyc={account.kyc}
          onSubmit={account.submitKyc}
          onReset={account.resetKyc}
          onNotify={onNotify}
          onBack={() => onViewChange(kycReturnView)}
        />
      )}
      {view === 'wallet' && (
        <WalletPage
          member={member}
          cards={account.cards}
          hasWithdrawPin={account.hasWithdrawPin}
          onSetDefault={account.setDefaultCard}
          onUnlink={account.unlinkCard}
          onLinkCard={() => onViewChange('link-card')}
          onTopUp={() => onViewChange('topup')}
          onWithdraw={() => onViewChange('withdraw')}
          onOpenHistory={() => onViewChange('history')}
          onNotify={onNotify}
          onBack={back}
        />
      )}
      {view === 'topup' && (
        <TopUpPage
          points={account.points}
          pendingDepositCount={pendingDepositCount}
          onOpenHistory={() => onViewChange('history')}
          onRequestTopUp={(message, meta) => {
            if (meta) {
              account.recordDepositRequest(
                meta.amount,
                meta.txCode,
                meta.receiptImage,
              );
            }
            onOpenChat(message);
          }}
          onBack={() => onViewChange('wallet')}
        />
      )}
      {view === 'withdraw' && (
        <WithdrawPage
          points={account.points}
          cards={account.cards}
          hasWithdrawPin={account.hasWithdrawPin}
          hasWithdrawPinHash={account.hasWithdrawPinHash}
          withdrawLocked={account.withdrawLocked}
          withdrawLockReason={account.withdrawLockReason}
          onOpenChat={onOpenChat}
          onVerifyPin={account.verifyWithdrawPin}
          onConfirmWithdraw={(vndAmount, bankName, last4, txCode) =>
            account.withdrawPoints(vndAmount, bankName, last4, txCode)
          }
          onLinkCard={() => onViewChange('link-card')}
          onOpenHistory={() => onViewChange('history')}
          onNotify={onNotify}
          onBack={() => onViewChange('wallet')}
        />
      )}
      {view === 'link-card' && (
        <LinkCardPage
          defaultHolderName={member.name}
          hasWithdrawPin={account.hasWithdrawPin}
          onSubmit={(payload) => {
            account.linkCard(payload);
            onNotify(`Đã liên kết ${payload.bank} •••• ${payload.last4} và đăng ký mật khẩu rút tiền`);
            onViewChange('wallet');
          }}
          onBack={() => onViewChange('wallet')}
        />
      )}
      {view === 'signature' && (
        <SignaturePage
          member={member}
          signature={account.signature}
          onSave={account.saveSignature}
          onClear={account.clearSignature}
          onNotify={onNotify}
          onBack={back}
        />
      )}
      {view === 'contracts' && (
        <ContractsPage
          member={member}
          info={account.info}
          kycStatus={account.kyc.status}
          cards={account.cards}
          signature={account.signature}
          signedIds={account.signedContractIds}
          investments={account.investments}
          onSign={account.signContract}
          onOpenSignature={() => onViewChange('signature')}
          onNotify={onNotify}
          onBack={back}
        />
      )}
      {view === 'inbox' && (
        <InboxPage
          activeUserId={account.activeUserId}
          memberName={member.name}
          messages={account.directMessages}
          savedSignature={account.signature}
          onSaveSignature={account.saveSignature}
          onSignContract={account.signInboxContract}
          onMarkRead={account.markDirectMessageRead}
          onMarkAllRead={() => {
            account.markAllDirectMessagesRead('inbox');
            onNotify('Đã đánh dấu đọc tất cả thư');
          }}
          onNotify={onNotify}
          onBack={back}
        />
      )}
      {view === 'settings' && (
        <SettingsPage
          settings={account.settings}
          kyc={account.kyc}
          hasWithdrawPin={account.hasWithdrawPin}
          canChangePassword={account.canChangePassword}
          onChangePassword={account.changeAccountPassword}
          onUpdateSettings={account.updateSettings}
          onOpenKyc={() => onViewChange('info')}
          onOpenWallet={() => onViewChange('wallet')}
          onNotify={onNotify}
          onLogout={onLogout}
          onBack={back}
        />
      )}
      {view === 'privileges' && <PrivilegesPage member={member} onBack={back} />}
      {view === 'vouchers' && (
        <VouchersPage vouchers={account.vouchers} points={account.points} onRedeem={account.redeemGift} onNotify={onNotify} onBack={back} />
      )}
      {view === 'history' && (
        <HistoryPage
          history={account.history}
          points={account.points}
          onOpenChat={onOpenChat}
          onNotify={onNotify}
          onBack={back}
        />
      )}
      </Suspense>
      )}
    </>
  );
}
