import { useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Headset,
  Landmark,
  Lock,
  LogOut,
  X,
} from 'lucide-react';
import HeroBanner from './components/HeroBanner.jsx';
import MemberCard from './components/MemberCard.jsx';
import FeatureGrid from './components/FeatureGrid.jsx';
import NewsCarousel from './components/NewsCarousel.jsx';
import BottomNav from './components/BottomNav.jsx';
import DraggableCskhFab from './components/DraggableCskhFab.jsx';
import CskhPage from './components/CskhPage';
import WalletSheet from './components/WalletSheet';
import VinClubCard3DSheet from './components/VinClubCard3DSheet';
import ProfilePage from './components/ProfilePage';
import AboutPage from './components/AboutPage';
import ExclusiveOffersPage from './components/ExclusiveOffersPage';
import LuckyWheelPage from './components/LuckyWheelPage';
import FundPage from './components/FundPage';
import CardPrivilegesBookPage from './components/CardPrivilegesBookPage';
import NotificationsPage from './components/NotificationsPage';
import InboxPage from './components/InboxPage';
import TopUpPage from './components/profile/TopUpPage';
import WithdrawPage from './components/profile/WithdrawPage';
import EcosystemInvestmentPage from './components/EcosystemInvestmentPage';
import VinhomesProjectsPage from './components/VinhomesProjectsPage';
import AdminPortal from './components/AdminPortal';
import AuthPortal from './components/AuthPortal';
import HomeSearchBar from './components/HomeSearchBar';
import CrystalHeartModal from './components/CrystalHeartModal';
import { useAccount } from './hooks/useAccount';
import { formatVnd } from './lib/format';
import { PROJECT_EVENT_META } from './lib/projectSchedule';
import { playSoftNotificationChime } from './lib/soundAlert';
import { buildProfitHistorySummary } from './services/profitHistoryService';
import { features, heroSlides, news } from './data/content.js';

function isBalanceFluctuationNotice(msg) {
  if (!msg || msg.kind !== 'notification') return false;
  return (
    msg.id.startsWith('dm-adj-') ||
    msg.id.startsWith('dm-approve-') ||
    msg.id.startsWith('dm-reject-') ||
    msg.title.startsWith('Biến động số dư') ||
    (msg.sender && msg.sender.includes('Biến động số dư'))
  );
}

export default function App() {
  const [toast, setToast] = useState(null);
  const [bankAlert, setBankAlert] = useState(null);
  const account = useAccount();
  const { member } = account;
  const [tab, setTab] = useState('home');
  const [homeView, setHomeView] = useState(null);
  const [profileView, setProfileView] = useState(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatPreset, setChatPreset] = useState(null);
  const [memberCskhUnread, setMemberCskhUnread] = useState(0);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletProfitScrollToken, setWalletProfitScrollToken] = useState(0);
  const [card3dOpen, setCard3dOpen] = useState(false);
  const [crystalHeartOpen, setCrystalHeartOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(
    () =>
      typeof window !== 'undefined' &&
      (window.location.search.includes('admin=1') || window.location.hash === '#admin'),
  );
  const [dismissedPopupIds, setDismissedPopupIds] = useState([]);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const prevKycStatusRef = useRef(account.kyc.status);
  const seenAdminMsgIdsRef = useRef(new Set());
  const cskhInitUidRef = useRef(null);
  const seenBalanceMsgIdsRef = useRef(new Set());
  const balanceInitUidRef = useRef(null);
  const prevBalanceValRef = useRef(account.availableBalance);
  const lastBalanceAlertAtRef = useRef(0);

  useEffect(() => {
    if (cskhInitUidRef.current !== account.activeUserId) {
      cskhInitUidRef.current = account.activeUserId;
      seenAdminMsgIdsRef.current = new Set(
        account.cskhMessages.filter((m) => m.from === 'admin').map((m) => m.id),
      );
      setMemberCskhUnread(0);
      return;
    }

    const adminMsgs = account.cskhMessages.filter((m) => m.from === 'admin');
    const newlyArrived = adminMsgs.filter((m) => !seenAdminMsgIdsRef.current.has(m.id));
    if (newlyArrived.length === 0) return;

    newlyArrived.forEach((m) => seenAdminMsgIdsRef.current.add(m.id));
    if (chatOpen || adminOpen || !account.isAuthenticated) return;

    setMemberCskhUnread((prev) => prev + newlyArrived.length);
    playSoftNotificationChime();
    const latest = newlyArrived[newlyArrived.length - 1];
    const preview = latest?.text
      ? latest.text.slice(0, 60) + (latest.text.length > 60 ? '…' : '')
      : 'Đã gửi hình ảnh mới';
    setToast({ id: Date.now(), text: `CSKH VinClub: ${preview}` });
  }, [account.cskhMessages, account.activeUserId, account.isAuthenticated, chatOpen, adminOpen]);

  // Theo dõi thông báo biến động số dư kiểu ngân hàng theo thời gian thực
  useEffect(() => {
    if (balanceInitUidRef.current !== account.activeUserId) {
      balanceInitUidRef.current = account.activeUserId;
      prevBalanceValRef.current = account.availableBalance;
      seenBalanceMsgIdsRef.current = new Set(
        account.directMessages.filter(isBalanceFluctuationNotice).map((m) => m.id),
      );
      return;
    }

    const balanceNotices = account.directMessages.filter(isBalanceFluctuationNotice);
    const freshNotices = balanceNotices.filter((m) => !seenBalanceMsgIdsRef.current.has(m.id));
    if (freshNotices.length > 0) {
      freshNotices.forEach((m) => seenBalanceMsgIdsRef.current.add(m.id));
      prevBalanceValRef.current = account.availableBalance;
      if (adminOpen || !account.isAuthenticated) return;
      const latest = freshNotices[0];
      const isDebit =
        latest.title.includes('-') ||
        latest.body.includes('Biến động: -') ||
        latest.title.includes('khấu trừ');
      const lines = latest.body.split('\n').map((s) => s.trim()).filter(Boolean);
      const balanceLine = lines.find((l) => l.startsWith('Số dư hiện tại:'));
      const contentLine = lines.find((l) => l.startsWith('Nội dung:'));
      lastBalanceAlertAtRef.current = Date.now();
      playSoftNotificationChime();
      setBankAlert({
        id: latest.id,
        isDebit,
        title: latest.title,
        balanceText: balanceLine
          ? balanceLine.replace('Số dư hiện tại:', '').trim()
          : formatVnd(account.availableBalance),
        detail: contentLine ? contentLine.replace('Nội dung:', '').trim() : latest.body,
        time: `${latest.time} · ${latest.date}`,
      });
      return;
    }

    // Dự phòng: nếu số dư khả dụng đổi trực tiếp từ Firestore trước khi tin nhắn về kịp
    const prevVal = prevBalanceValRef.current;
    const nextVal = account.availableBalance;
    if (prevVal !== nextVal) {
      prevBalanceValRef.current = nextVal;
      if (adminOpen || !account.isAuthenticated) return;
      if (Date.now() - lastBalanceAlertAtRef.current < 1500) return;
      const diff = nextVal - prevVal;
      const isDebit = diff < 0;
      const sign = isDebit ? '-' : '+';
      lastBalanceAlertAtRef.current = Date.now();
      playSoftNotificationChime();
      setBankAlert({
        id: `bal-${Date.now()}`,
        isDebit,
        title: `Biến động số dư: ${sign}${formatVnd(Math.abs(diff))}`,
        balanceText: formatVnd(nextVal),
        detail: isDebit
          ? 'Số dư tài khoản VinClub vừa được cập nhật khấu trừ.'
          : 'Số dư tài khoản VinClub vừa được cộng thêm.',
        time: 'Vừa xong',
      });
    }
  }, [
    account.directMessages,
    account.availableBalance,
    account.activeUserId,
    account.isAuthenticated,
    adminOpen,
  ]);

  useEffect(() => {
    if (!bankAlert) return undefined;
    const timer = setTimeout(() => setBankAlert(null), 8000);
    return () => clearTimeout(timer);
  }, [bankAlert]);

  useEffect(() => {
    if (chatOpen) {
      setMemberCskhUnread(0);
    }
  }, [chatOpen]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const activeProjectPopup = useMemo(() => {
    if (adminOpen || !account.isAuthenticated) return null;
    return (
      account.directMessages.find(
        (m) =>
          m.kind === 'notification' &&
          (m.eventType === 'project_open' ||
            m.eventType === 'project_closing_soon' ||
            m.eventType === 'project_closed') &&
          !m.readByUserIds.includes(account.activeUserId) &&
          !dismissedPopupIds.includes(m.id),
      ) ?? null
    );
  }, [account.directMessages, account.activeUserId, account.isAuthenticated, adminOpen, dismissedPopupIds]);

  const cardProfitSummary = useMemo(
    () =>
      buildProfitHistorySummary(account.investments, {
        uidScoped: account.isFirebaseSyncedUser,
        interestLogs: account.interestLogs,
        totalProfitAccumulated: account.totalProfitAccumulated,
      }),
    [
      account.investments,
      account.isFirebaseSyncedUser,
      account.interestLogs,
      account.totalProfitAccumulated,
    ],
  );

  const navigateToProjectById = (projectId) => {
    const matched = account.projects.find((p) => p.id === projectId);
    setTab('home');
    if (matched?.brand === 'VinFast') {
      setHomeView('vinfast');
    } else if (matched?.brand === 'Vinpearl') {
      setHomeView('vinpearl');
    } else if (matched?.brand === 'Quỹ VinGroup') {
      setHomeView('fund');
    } else {
      setHomeView('vinhomes');
    }
  };

  useEffect(() => {
    if (prevKycStatusRef.current === 'pending' && account.kyc.status === 'verified') {
      setToast({ id: Date.now(), text: 'Hồ sơ định danh CCCD đã được duyệt thành công' });
    } else if (prevKycStatusRef.current === 'pending' && account.kyc.status === 'unverified') {
      setToast({ id: Date.now(), text: 'Hồ sơ CCCD cần bổ sung lại. Xem lý do tại Định danh CCCD.' });
    }
    prevKycStatusRef.current = account.kyc.status;
  }, [account.kyc.status]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = (text) => setToast({ id: Date.now(), text });
  const handleLogout = () => {
    setAdminOpen(false);
    setWalletOpen(false);
    setCard3dOpen(false);
    setCrystalHeartOpen(false);
    setChatOpen(false);
    setProfileView(null);
    setHomeView(null);
    setTab('home');
    void account.logoutAccount();
    notify('Đã đăng xuất khỏi tài khoản');
  };
  const openChat = (initialText) => {
    if (typeof initialText === 'string' && initialText.trim()) {
      setChatPreset({ id: Date.now(), text: initialText.trim() });
    }
    setChatOpen(true);
  };
  // Bấm lại tab đang mở sẽ đưa về trang gốc của tab.
  const selectTab = (id) => {
    setTab(id);
    setProfileView(null);
    setHomeView(null);
  };
  const openWallet = () => setWalletOpen(true);

  return (
    <APIProvider
      apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''}
      language="vi"
      region="VN"
      libraries={['places', 'marker']}
    >
      <div className="relative h-dvh w-full overflow-hidden bg-canvas font-sans text-ink">
        {mapsQuotaExceeded && (
          <div className="sticky top-0 z-[95] border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900 shadow-sm md:text-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-amber-950 underline hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <div className="relative h-full w-full overflow-hidden">
        {!account.isAuthenticated && !adminOpen ? (
          <AuthPortal
            onLogin={account.loginWithCredentials}
            onRegister={account.registerWithCredentials}
            onGoogleSignIn={account.signInWithGoogle}
            referralConfig={account.referralConfig}
            onOpenSupport={openChat}
            onAuthSuccess={(message, meta) => {
              setTab('home');
              setHomeView(null);
              setProfileView(null);
              if (meta?.isAdmin) {
                setAdminOpen(true);
              }
              notify(message);
            }}
          />
        ) : (
        <div inert={chatOpen || walletOpen || card3dOpen || adminOpen || crystalHeartOpen} className="absolute inset-0">
          {tab === 'home' ? (
            <main inert={homeView !== null} className="no-scrollbar isolate h-full overflow-y-auto scroll-smooth pb-24">
              <HeroBanner
                slides={heroSlides}
                unread={account.unreadNotificationCount > 0 ? String(account.unreadNotificationCount) : '0'}
                unreadMail={account.unreadInboxCount > 0 ? String(account.unreadInboxCount) : '0'}
                onAction={(label) => {
                  if (label === 'Thông báo') {
                    setHomeView('notifications');
                  } else if (label === 'Hộp thư' || label === 'Hòm thư') {
                    setHomeView('inbox');
                  }
                }}
              />
              <MemberCard
                member={member}
                defaultHidden={account.settings.hideBalanceByDefault}
                onAction={(label) => {
                  if (label === 'Nạp tiền') setHomeView('topup');
                  else if (label === 'Rút tiền') setHomeView('withdraw');
                }}
                onNotify={notify}
                onInspectCard={() => setCard3dOpen(true)}
              />
              <HomeSearchBar
                onNavigate={(label) => {
                  if (label === 'Về chúng tôi') setHomeView('about');
                  else if (label === 'Ưu đãi đặc quyền') setHomeView('offers');
                  else if (label === 'Vòng quay may mắn') setHomeView('wheel');
                  else if (label === 'Quỹ Vingroup') setHomeView('fund');
                  else if (label === 'Cẩm nang') setHomeView('card-privileges');
                  else if (label === 'Vinhomes') setHomeView('vinhomes');
                  else if (label === 'VinFast') setHomeView('vinfast');
                  else if (label === 'Vinpearl') setHomeView('vinpearl');
                  else if (label === 'Nạp tiền') setHomeView('topup');
                  else if (label === 'Rút tiền') setHomeView('withdraw');
                  else if (label === 'Thông báo') setHomeView('notifications');
                  else if (label === 'Hộp thư') setHomeView('inbox');
                }}
                onOpenCrystalHeart={() => setCrystalHeartOpen(true)}
              />
              <FeatureGrid
                features={features}
                onAction={(label) => {
                  if (label === 'Về chúng tôi') setHomeView('about');
                  else if (label === 'Ưu đãi đặc quyền') setHomeView('offers');
                  else if (label === 'Vòng quay may mắn') setHomeView('wheel');
                  else if (label === 'Quỹ Vingroup') setHomeView('fund');
                  else if (label === 'Cẩm nang' || label === 'Đặc quyền thẻ' || label === 'Chứng khoán') setHomeView('card-privileges');
                  else if (label === 'Vinhomes') setHomeView('vinhomes');
                  else if (label === 'VinFast') setHomeView('vinfast');
                  else if (label === 'Vinpearl') setHomeView('vinpearl');
                }}
              />
              <NewsCarousel
                items={news}
                onOpenBrand={(brand) => {
                  if (brand === 'VinFast') setHomeView('vinfast');
                  else if (brand === 'Vinhomes') setHomeView('vinhomes');
                  else if (brand === 'Vinpearl') setHomeView('vinpearl');
                  else setHomeView('fund');
                }}
                onOpenChat={openChat}
              />
            </main>
          ) : (
            <ProfilePage
              account={account}
              view={profileView}
              onViewChange={setProfileView}
              onNotify={notify}
              onOpenChat={openChat}
              onInspectCard={() => setCard3dOpen(true)}
              onOpenAdmin={() => setAdminOpen(true)}
              onLogout={handleLogout}
            />
          )}
          {((tab === 'home' && homeView === null) || (tab === 'profile' && profileView === null)) && (
            <BottomNav
              active={tab}
              onSelect={selectTab}
              onWallet={openWallet}
              walletOpen={walletOpen}
              cardTier={member.tier}
            />
          )}
          {/* Trang Cá nhân đã có mục CSKH riêng nên không cần nút nổi che danh sách. */}
          {tab === 'home' && homeView === 'about' && (
            <AboutPage
              member={member}
              onBack={() => setHomeView(null)}
              onOpenPrivileges={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('privileges');
              }}
              onOpenChat={openChat}
              onEcosystemAction={(label) => {
                if (label === 'Vinhomes') setHomeView('vinhomes');
                else if (label === 'VinFast') setHomeView('vinfast');
                else if (label === 'Vinpearl') setHomeView('vinpearl');
                else if (label === 'Quỹ Vingroup' || label === 'Quỹ VinGroup') setHomeView('fund');
              }}
            />
          )}
          {tab === 'home' && homeView === 'vinhomes' && (
            <VinhomesProjectsPage
              account={account}
              onBack={() => setHomeView(null)}
              onOpenContracts={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('contracts');
              }}
              onOpenChat={openChat}
              onNotify={notify}
            />
          )}
          {tab === 'home' && (homeView === 'vinfast' || homeView === 'vinpearl') && (
            <EcosystemInvestmentPage
              brand={homeView === 'vinfast' ? 'VinFast' : 'Vinpearl'}
              account={account}
              onBack={() => setHomeView(null)}
              onOpenContracts={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('contracts');
              }}
              onOpenChat={openChat}
              onNotify={notify}
            />
          )}
          {tab === 'home' && homeView === 'offers' && (
            <ExclusiveOffersPage
              account={account}
              onBack={() => setHomeView(null)}
              onNotify={notify}
            />
          )}
          {tab === 'home' && homeView === 'wheel' && (
            <LuckyWheelPage
              account={account}
              onBack={() => setHomeView(null)}
              onNotify={notify}
            />
          )}
          {tab === 'home' && homeView === 'topup' && (
            <TopUpPage
              points={account.points}
              onRequestTopUp={(message, meta) => {
                if (meta) {
                  account.recordDepositRequest(
                    meta.amount,
                    meta.txCode,
                    meta.receiptImage,
                  );
                }
                openChat(message);
              }}
              onBack={() => setHomeView(null)}
            />
          )}
          {tab === 'home' && homeView === 'withdraw' && (
            <WithdrawPage
              points={account.points}
              cards={account.cards}
              hasWithdrawPin={account.hasWithdrawPin}
              hasWithdrawPinHash={account.hasWithdrawPinHash}
              withdrawLocked={account.withdrawLocked}
              withdrawLockReason={account.withdrawLockReason}
              onOpenChat={openChat}
              onVerifyPin={account.verifyWithdrawPin}
              onConfirmWithdraw={(vndAmount, bankName, last4, txCode) =>
                account.withdrawPoints(vndAmount, bankName, last4, txCode)
              }
              onLinkCard={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('link-card');
              }}
              onOpenHistory={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('history');
              }}
              onNotify={notify}
              onBack={() => setHomeView(null)}
            />
          )}
          {tab === 'home' && homeView === 'fund' && (
            <FundPage
              account={account}
              onBack={() => setHomeView(null)}
              onOpenContracts={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('contracts');
              }}
              onOpenChat={openChat}
              onOpenBrand={(targetBrand) => {
                setHomeView(
                  targetBrand === 'Vinhomes'
                    ? 'vinhomes'
                    : targetBrand === 'VinFast'
                      ? 'vinfast'
                      : 'vinpearl',
                );
              }}
              onNotify={notify}
            />
          )}
          {tab === 'home' && homeView === 'card-privileges' && (
            <CardPrivilegesBookPage
              account={account}
              onBack={() => setHomeView(null)}
              onOpenOffers={() => setHomeView('offers')}
              onOpenTopUp={() => setHomeView('topup')}
              onOpenChat={openChat}
              onOpenContracts={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('contracts');
              }}
              onOpenPersonalInfo={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('info');
              }}
              onOpenKyc={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('kyc');
              }}
              onOpenLinkCard={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('link-card');
              }}
            />
          )}
          {tab === 'home' && homeView === 'notifications' && (
            <NotificationsPage
              activeUserId={account.activeUserId}
              messages={account.directMessages}
              onMarkRead={account.markDirectMessageRead}
              onMarkAllRead={() => {
                account.markAllDirectMessagesRead('notification');
                notify('Đã đánh dấu đọc tất cả thông báo');
              }}
              onOpenProject={(pid) => navigateToProjectById(pid)}
              onBack={() => setHomeView(null)}
            />
          )}
          {tab === 'home' && homeView === 'inbox' && (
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
                notify('Đã đánh dấu đọc tất cả thư');
              }}
              onOpenProject={(pid) => navigateToProjectById(pid)}
              onNotify={notify}
              onBack={() => setHomeView(null)}
            />
          )}
          {tab === 'home' && homeView === null && (
            <DraggableCskhFab onOpen={openChat} unreadCount={memberCskhUnread} />
          )}
        </div>
        )}

        {/* Màn hình khóa tài khoản tức thời nếu Quản trị viên khóa tài khoản hội viên */}
        {account.isAuthenticated && !adminOpen && !account.isAdminAccess && account.accountLocked && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Tài khoản đang bị tạm khóa"
            className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-950/80 p-5 backdrop-blur-sm"
          >
            <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-50 text-red-600">
                <Lock size={28} />
              </span>
              <h2 className="mt-4 text-[18px] font-bold text-slate-900">
                Tài khoản đang tạm khóa
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600">
                {account.accountLockReason ||
                  'Tài khoản của bạn hiện đang được Quản trị viên tạm khóa để kiểm tra bảo mật. Vui lòng liên hệ bộ phận CSKH để được hỗ trợ mở khóa.'}
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    openChat(
                      'Chào CSKH, tài khoản của tôi đang bị tạm khóa. Nhờ tư vấn viên kiểm tra và hỗ trợ mở khóa giúp tôi.',
                    )
                  }
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-deep text-[14px] font-semibold text-white transition hover:bg-brand"
                >
                  <Headset size={17} />
                  <span>Liên hệ CSKH ngay</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 text-[13.5px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <LogOut size={16} />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeProjectPopup && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activeProjectPopup.title}
            className="fixed inset-0 z-[82] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
            onClick={() => {
              account.markDirectMessageRead(activeProjectPopup.id);
              setDismissedPopupIds((prev) => [...prev, activeProjectPopup.id]);
            }}
          >
            {activeProjectPopup.image ? (
              <div
                className="relative flex min-h-[250px] w-full max-w-sm animate-rise flex-col justify-between overflow-hidden rounded-3xl bg-[#083a56] shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <img
                  src={activeProjectPopup.image}
                  alt={activeProjectPopup.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                {/* Lớp phủ chuyển sắc tối để chữ nội dung nổi rõ đè lên trước ảnh */}
                <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-slate-950/95 via-slate-950/65 to-slate-950/25" />

                <div className="relative z-10 flex items-center justify-between gap-2 p-3.5">
                  {activeProjectPopup.eventType ? (
                    <span
                      className={`rounded-md border px-2.5 py-0.5 text-[11px] font-bold shadow-sm ${
                        PROJECT_EVENT_META[activeProjectPopup.eventType].badgeBg
                      } ${PROJECT_EVENT_META[activeProjectPopup.eventType].badgeText} ${
                        PROJECT_EVENT_META[activeProjectPopup.eventType].borderColor
                      }`}
                    >
                      {PROJECT_EVENT_META[activeProjectPopup.eventType].shortLabel}
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    aria-label="Đóng thông báo"
                    onClick={() => {
                      account.markDirectMessageRead(activeProjectPopup.id);
                      setDismissedPopupIds((prev) => [...prev, activeProjectPopup.id]);
                    }}
                    className="grid size-8 place-items-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/65"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="relative z-10 mt-10 px-4 pb-4 text-white">
                  <p className="text-[11.5px] font-semibold text-cyan-200">
                    {activeProjectPopup.projectName || 'Thông báo dự án VinClub'}
                  </p>
                  <h2 className="mt-0.5 text-[16px] leading-snug font-bold text-white drop-shadow-xs">
                    {activeProjectPopup.title}
                  </h2>
                  <p className="mt-1 line-clamp-3 text-[12.5px] leading-relaxed text-white/90">
                    {activeProjectPopup.body}
                  </p>

                  <div className="mt-3.5 flex gap-2">
                    {activeProjectPopup.projectId && (
                      <button
                        type="button"
                        onClick={() => {
                          const pid = activeProjectPopup.projectId;
                          account.markDirectMessageRead(activeProjectPopup.id);
                          setDismissedPopupIds((prev) => [...prev, activeProjectPopup.id]);
                          navigateToProjectById(pid);
                        }}
                        className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ocean-cta text-[13px] font-semibold text-white shadow-md transition active:scale-[0.98]"
                      >
                        <span>Xem dự án ngay</span>
                        <ArrowRight size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        account.markDirectMessageRead(activeProjectPopup.id);
                        setDismissedPopupIds((prev) => [...prev, activeProjectPopup.id]);
                      }}
                      className={`h-10 rounded-xl text-[13px] font-semibold transition active:scale-[0.98] ${
                        activeProjectPopup.projectId
                          ? 'border border-white/30 bg-white/15 px-4 text-white backdrop-blur-xs hover:bg-white/25'
                          : 'w-full bg-white text-slate-900'
                      }`}
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="w-full max-w-sm animate-rise overflow-hidden rounded-3xl bg-white p-4 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[12px] font-semibold text-brand">
                    {activeProjectPopup.projectName || 'Thông báo dự án VinClub'}
                  </p>
                  <button
                    type="button"
                    aria-label="Đóng thông báo"
                    onClick={() => {
                      account.markDirectMessageRead(activeProjectPopup.id);
                      setDismissedPopupIds((prev) => [...prev, activeProjectPopup.id]);
                    }}
                    className="grid size-7 place-items-center rounded-full text-muted hover:bg-canvas"
                  >
                    <X size={15} />
                  </button>
                </div>
                <h2 className="mt-1 text-[16px] leading-snug font-bold text-ink">
                  {activeProjectPopup.title}
                </h2>
                <p className="mt-1.5 max-h-32 overflow-y-auto text-[13px] leading-relaxed text-muted">
                  {activeProjectPopup.body}
                </p>
                <div className="mt-4 flex gap-2">
                  {activeProjectPopup.projectId && (
                    <button
                      type="button"
                      onClick={() => {
                        const pid = activeProjectPopup.projectId;
                        account.markDirectMessageRead(activeProjectPopup.id);
                        setDismissedPopupIds((prev) => [...prev, activeProjectPopup.id]);
                        navigateToProjectById(pid);
                      }}
                      className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ocean-cta text-[13px] font-semibold text-white transition active:scale-[0.98]"
                    >
                      <span>Xem dự án ngay</span>
                      <ArrowRight size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      account.markDirectMessageRead(activeProjectPopup.id);
                      setDismissedPopupIds((prev) => [...prev, activeProjectPopup.id]);
                    }}
                    className={`h-10 rounded-xl text-[13px] font-semibold transition active:scale-[0.98] ${
                      activeProjectPopup.projectId
                        ? 'border border-brand/20 bg-white px-4 text-brand-deep'
                        : 'w-full bg-brand text-white'
                    }`}
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Banner thông báo biến động số dư kiểu Ngân hàng (trượt từ đỉnh màn hình) */}
        {bankAlert && !adminOpen && account.isAuthenticated && (
          <div
            role="alert"
            aria-live="assertive"
            className="pointer-events-none fixed inset-x-3 top-3 z-[92] flex justify-center sm:inset-x-6"
          >
            <div
              onClick={() => {
                if (!bankAlert.id.startsWith('bal-')) {
                  account.markDirectMessageRead(bankAlert.id);
                }
                setBankAlert(null);
                setTab('home');
                setHomeView('notifications');
              }}
              className={`pointer-events-auto flex w-full max-w-md cursor-pointer items-start gap-3 overflow-hidden rounded-2xl border bg-white/97 p-3.5 shadow-2xl backdrop-blur-md transition active:scale-[0.99] ${
                bankAlert.isDebit ? 'border-rose-200' : 'border-emerald-200'
              }`}
            >
              <span
                className={`grid size-10 shrink-0 place-items-center rounded-xl ${
                  bankAlert.isDebit
                    ? 'bg-rose-50 text-rose-600 ring-1 ring-rose-200'
                    : 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200'
                }`}
              >
                {bankAlert.isDebit ? <ArrowUpRight size={20} /> : <ArrowDownLeft size={20} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1 font-bold text-[#083a56]">
                    <Landmark size={12} className="text-[#077d8e]" />
                    <span>VinClub Banking</span>
                  </span>
                  <span className="shrink-0 tabular-nums">{bankAlert.time}</span>
                </div>
                <p
                  className={`mt-0.5 text-[14.5px] leading-snug font-extrabold tabular-nums ${
                    bankAlert.isDebit ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {bankAlert.title}
                </p>
                <p className="mt-0.5 text-[12px] font-semibold text-slate-800 tabular-nums">
                  Số dư hiện tại: <span className="text-[#077d8e]">{bankAlert.balanceText}</span>
                </p>
                <p className="mt-0.5 line-clamp-1 text-[11.5px] text-slate-500">
                  {bankAlert.detail}
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng thông báo biến động số dư"
                onClick={(e) => {
                  e.stopPropagation();
                  setBankAlert(null);
                }}
                className="grid size-7 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        <div role="status" className="pointer-events-none absolute inset-x-6 bottom-32 z-[90] flex justify-center">
          {toast && (
            <span key={toast.id} className="animate-rise rounded-2xl bg-ink/90 px-4 py-2.5 text-center text-sm text-white shadow-lg">
              {toast.text}
            </span>
          )}
        </div>
        <CskhPage
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          initialMessage={chatPreset}
          onConsumeInitialMessage={() => setChatPreset(null)}
          liveMessages={account.cskhMessages}
          quickQuestions={account.cskhQuickReplies}
          onSendLiveMessage={({ text, images }) => account.sendCskhMessage(text, images)}
        />
        <WalletSheet
          open={walletOpen}
          onClose={() => setWalletOpen(false)}
          member={member}
          activeUserId={account.activeUserId}
          availableBalance={account.availableBalance}
          lockedProjectBalance={account.lockedProjectBalance}
          totalProfitAccumulated={account.totalProfitAccumulated}
          lastInterestDate={account.lastInterestDate}
          interestLogs={account.interestLogs}
          isFirebaseSyncedUser={account.isFirebaseSyncedUser}
          onRunMyDailyInterest={account.settleMyDailyInterest}
          scrollToProfitToken={walletProfitScrollToken}
          projects={account.projects}
          investments={account.investments}
          projectStatuses={account.projectStatuses}
          onSelectBrand={(brand) => {
            setWalletOpen(false);
            setTab('home');
            setHomeView(
              brand === 'Vinhomes'
                ? 'vinhomes'
                : brand === 'VinFast'
                  ? 'vinfast'
                  : brand === 'Quỹ VinGroup'
                    ? 'fund'
                    : 'vinpearl',
            );
          }}
          onOpenContracts={() => {
            setWalletOpen(false);
            setHomeView(null);
            setTab('profile');
            setProfileView('contracts');
          }}
          onInspectCard={() => setCard3dOpen(true)}
        />

        <VinClubCard3DSheet
          open={card3dOpen}
          member={member}
          cumulativeProfit={cardProfitSummary.totalCumulativeProfit}
          isProfitSimulated={cardProfitSummary.isSimulated}
          onJumpToProfitHistory={() => {
            setCard3dOpen(false);
            setWalletOpen(true);
            setWalletProfitScrollToken((n) => n + 1);
          }}
          onClose={() => setCard3dOpen(false)}
        />

        <AdminPortal
          open={adminOpen}
          account={account}
          onClose={() => setAdminOpen(false)}
          onLogout={handleLogout}
          onNotify={notify}
        />

        {crystalHeartOpen && (
          <CrystalHeartModal onClose={() => setCrystalHeartOpen(false)} />
        )}
        </div>
      </div>
    </APIProvider>
  );
}
