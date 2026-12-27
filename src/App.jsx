import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  Headset,
  Lock,
  LogOut,
  RefreshCw,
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
import InboxPage from './components/InboxPage';
import TopUpPage from './components/profile/TopUpPage';
import WithdrawPage from './components/profile/WithdrawPage';
import EcosystemInvestmentPage from './components/EcosystemInvestmentPage';
import VinhomesProjectsPage from './components/VinhomesProjectsPage';
import AdminAppPage from './pages/AdminAppPage';
import AuthPortal from './components/AuthPortal';
import HomeSearchBar from './components/HomeSearchBar';
import CrystalHeartModal from './components/CrystalHeartModal';
import {
  NotificationDropdown,
  NotificationToast,
} from './components/VinClubNotifications';
import { useAccount } from './hooks/useAccount';
import { useLiveAppSync } from './hooks/useLiveAppSync';
import { useMemberSyncBridge } from './hooks/useMemberSyncBridge';
import { useVinClubNotifications } from './hooks/useVinClubNotifications';
import {
  getCurrentAppRoute,
  isAdminMemberPreviewEnabled,
  navigateToAdminRoute,
  navigateToMemberRoute,
  normalizeAdminRouteIfNeeded,
  setAdminMemberPreviewEnabled,
  subscribeAppRoute,
} from './lib/appRoute';
import {
  clearAppBadge,
  initPwaInstallCapture,
  sendSystemPushNotification,
  syncExistingPushSubscription,
} from './lib/pwaPush';
import { playSoftNotificationChime } from './lib/soundAlert';
import { buildProfitHistorySummary } from './services/profitHistoryService';
import { features, heroSlides, news } from './data/content.js';

export default function App() {
  const [toast, setToast] = useState(null);
  const liveSync = useLiveAppSync();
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
  const [policyNoticeOpen, setPolicyNoticeOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [routeMode, setRouteMode] = useState(() => getCurrentAppRoute());
  const isAdminRoute = routeMode === 'admin';
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  useMemberSyncBridge(account, isAdminRoute);

  const notificationsState = useVinClubNotifications({
    currentUserId: account.activeUserId,
    enabled: account.isAuthenticated && !isAdminRoute,
    isFirebaseAuthenticated: account.isFirebaseSyncedUser,
    legacyDirectMessages: account.directMessages,
    onMarkLegacyRead: account.markDirectMessageRead,
    onMarkAllLegacyRead: () => account.markAllDirectMessagesRead('notification'),
  });

  const handleSelectNotificationProject = useCallback(
    (item) => {
      setNotifOpen(false);
      notificationsState.dismissToast();
      const targetId = item?.actionUrl || '';
      const matched = account.projects.find((p) => p.id === targetId);
      setTab('home');
      if (matched) {
        if (matched.brand === 'Vinhomes') setHomeView('vinhomes');
        else if (matched.brand === 'VinFast') setHomeView('vinfast');
        else if (matched.brand === 'Quỹ VinGroup') setHomeView('fund');
        else setHomeView('vinpearl');
        return;
      }
      const lowerName = `${item?.projectName || ''} ${item?.title || ''}`.toLowerCase();
      if (lowerName.includes('vinhomes')) setHomeView('vinhomes');
      else if (lowerName.includes('vinfast')) setHomeView('vinfast');
      else if (lowerName.includes('quỹ')) setHomeView('fund');
      else setHomeView('vinpearl');
    },
    [account.projects, notificationsState.dismissToast],
  );

  const prevKycStatusRef = useRef(account.kyc.status);
  const seenAdminMsgIdsRef = useRef(new Set());
  const cskhInitUidRef = useRef(null);
  const policyShownForUidRef = useRef(null);

  // Đồng bộ đường dẫn riêng biệt /admin với lịch sử trình duyệt và tự động chuyển luồng khi đăng nhập tài khoản Quản trị viên.
  useEffect(() => {
    normalizeAdminRouteIfNeeded();
    return subscribeAppRoute(setRouteMode);
  }, []);

  useEffect(() => {
    if (
      account.isAuthenticated &&
      account.isAdminAccess &&
      !isAdminRoute &&
      !isAdminMemberPreviewEnabled()
    ) {
      navigateToAdminRoute(true);
    }
  }, [account.isAuthenticated, account.isAdminAccess, isAdminRoute]);

  // Khởi tạo lắng nghe sự kiện cài app PWA toàn cục + điều hướng khi chạm vào thông báo đẩy hệ thống
  useEffect(() => {
    initPwaInstallCapture();
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
    const onSwMessage = (event) => {
      const payload = event.data;
      if (!payload || payload.type !== 'NOTIFICATION_CLICK') return;
      clearAppBadge();
      if (payload.action === 'cskh') {
        setChatOpen(true);
      } else if (payload.action === 'notifications') {
        setNotifOpen(true);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  // Tự động đồng bộ đăng ký Web Push nền & mở thẳng ngăn kéo thông báo khi bấm từ màn hình khóa
  useEffect(() => {
    if (!account.isAuthenticated || isAdminRoute) return undefined;
    if (account.isFirebaseSyncedUser) {
      void syncExistingPushSubscription();
    }

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const openTarget = params.get('open');
      if (openTarget === 'notifications') {
        setNotifOpen(true);
        clearAppBadge();
        params.delete('open');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      } else if (openTarget === 'cskh') {
        setChatOpen(true);
        clearAppBadge();
        params.delete('open');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible' && account.isFirebaseSyncedUser) {
        void syncExistingPushSubscription();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [account.isAuthenticated, account.isFirebaseSyncedUser, account.activeUserId, isAdminRoute]);

  useEffect(() => {
    if (notifOpen) {
      clearAppBadge();
    }
  }, [notifOpen]);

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
    if (isAdminRoute || !account.isAuthenticated) return;

    const latest = newlyArrived[newlyArrived.length - 1];
    const preview = latest?.text
      ? latest.text.slice(0, 80) + (latest.text.length > 80 ? '…' : '')
      : 'Đã gửi hình ảnh mới';
    const isHidden = typeof document !== 'undefined' && document.visibilityState !== 'visible';

    if (!chatOpen || isHidden) {
      void sendSystemPushNotification({
        title: 'CSKH VinClub · Tin nhắn mới',
        body: preview,
        tag: 'vinclub-cskh-msg',
        action: 'cskh',
      });
    }

    if (chatOpen) return;

    setMemberCskhUnread((prev) => prev + newlyArrived.length);
    playSoftNotificationChime();
    setToast({ id: Date.now(), text: `CSKH VinClub: ${preview}` });
  }, [account.cskhMessages, account.activeUserId, account.isAuthenticated, chatOpen, isAdminRoute]);

  useEffect(() => {
    if (chatOpen) {
      setMemberCskhUnread(0);
    }
    account.notifyCskhOpenChange(chatOpen);
  }, [chatOpen, account.notifyCskhOpenChange]);

  useEffect(() => {
    if (!chatOpen) return undefined;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        account.notifyCskhOpenChange(false);
      } else if (document.visibilityState === 'visible') {
        account.notifyCskhOpenChange(true);
      }
    };
    const onPageHide = () => account.notifyCskhOpenChange(false);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [chatOpen, account.notifyCskhOpenChange]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Mỗi khi hội viên đăng nhập vào ứng dụng, hiển thị ảnh thông báo Cập nhật chính sách
  useEffect(() => {
    if (!account.isAuthenticated) {
      policyShownForUidRef.current = null;
      setPolicyNoticeOpen(false);
      return;
    }
    if (isAdminRoute) return;
    if (policyShownForUidRef.current !== account.activeUserId) {
      policyShownForUidRef.current = account.activeUserId;
      setPolicyNoticeOpen(true);
    }
  }, [account.isAuthenticated, account.activeUserId, isAdminRoute]);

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
    setAdminMemberPreviewEnabled(false);
    setWalletOpen(false);
    setCard3dOpen(false);
    setCrystalHeartOpen(false);
    setChatOpen(false);
    setProfileView(null);
    setHomeView(null);
    setTab('home');
    void account.logoutAccount();
    navigateToMemberRoute(true);
    notify('Đã đăng xuất khỏi tài khoản');
  };
  const handleSwitchToMemberApp = () => {
    if (account.isAdminAccess) {
      setAdminMemberPreviewEnabled(true);
    }
    navigateToMemberRoute();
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

  // Tách biệt hoàn toàn Trang Quản trị viên (/admin) thành một trang độc lập, không gắn giao diện hội viên bên dưới.
  if (isAdminRoute) {
    return (
      <AdminAppPage
        account={account}
        serverCronStatus={liveSync.serverCronStatus}
        updatingVersion={liveSync.updatingVersion}
        deferredUpdateReady={liveSync.deferredUpdateReady}
        onApplyUpdateNow={liveSync.applyUpdateNow}
        toast={toast}
        onNotify={notify}
        onSwitchToMemberApp={handleSwitchToMemberApp}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <APIProvider
      apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''}
      language="vi"
      region="VN"
      libraries={['places', 'marker']}
    >
      <div className="fixed inset-0 w-full overflow-hidden bg-canvas font-sans text-ink">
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
        {!account.isRealtimeOnline && (
          <div className="sticky top-0 z-[94] border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900 shadow-xs">
            Mất kết nối mạng — mọi thay đổi sẽ tự động đồng bộ thời gian thực ngay khi kết nối lại.
          </div>
        )}
        {(liveSync.updatingVersion || liveSync.deferredUpdateReady) && (
          <div
            role="status"
            aria-live="polite"
            className="sticky top-0 z-[96] flex items-center justify-center gap-2 border-b border-emerald-200 bg-emerald-600 px-4 py-2 text-center text-xs font-semibold text-white shadow-sm"
          >
            <RefreshCw size={13} className="animate-spin" />
            <span>
              {liveSync.updatingVersion
                ? 'Đang tự động cập nhật phiên bản VinClub mới nhất...'
                : 'Đã có bản cập nhật mới — tự động áp dụng ngay khi bạn nhập xong.'}
            </span>
            {liveSync.deferredUpdateReady && !liveSync.updatingVersion && (
              <button
                type="button"
                onClick={liveSync.applyUpdateNow}
                className="rounded-lg bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-white/30"
              >
                Cập nhật ngay
              </button>
            )}
          </div>
        )}
        <div className="relative h-full w-full overflow-hidden">
        {!account.isAuthenticated ? (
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
                setAdminMemberPreviewEnabled(false);
                navigateToAdminRoute();
              } else {
                setAdminMemberPreviewEnabled(false);
              }
              notify(message);
            }}
          />
        ) : (
        <div inert={chatOpen || walletOpen || card3dOpen || crystalHeartOpen} className="absolute inset-0">
          {tab === 'home' ? (
            <main inert={homeView !== null} className="no-scrollbar isolate h-full overflow-x-hidden overflow-y-auto scroll-smooth pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
              <HeroBanner
                slides={heroSlides}
                unreadCount={notificationsState.unreadCount}
                unreadMail={account.unreadInboxCount > 0 ? String(account.unreadInboxCount) : '0'}
                isRealtimeOnline={account.isRealtimeOnline}
                onAction={(label) => {
                  if (label === 'Thông báo') {
                    setNotifOpen(true);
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
                  else if (label === 'Thông báo') setNotifOpen(true);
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
              onOpenAdmin={() => navigateToAdminRoute()}
              onLogout={handleLogout}
              unreadNotifications={notificationsState.unreadCount}
              onOpenNotifications={() => setNotifOpen(true)}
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
        {account.isAuthenticated && !account.isAdminAccess && account.accountLocked && (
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

        {policyNoticeOpen && account.isAuthenticated && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thông báo cập nhật chính sách"
            className="fixed inset-0 z-[82] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
            onClick={() => setPolicyNoticeOpen(false)}
          >
            <div
              className="relative w-full max-w-[360px] animate-rise overflow-hidden rounded-3xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={() => setPolicyNoticeOpen(false)}
                className="absolute top-3 right-3 z-20 grid size-8 place-items-center rounded-full bg-slate-900/10 text-slate-600 transition hover:bg-slate-900/20 active:scale-95"
              >
                <X size={16} />
              </button>

              <img
                src="/assets/policy-update-notice.webp"
                alt="Thông báo cập nhật chính sách VinClub"
                draggable={false}
                className="block w-full select-none object-contain"
              />

              {/* Vùng bấm phủ chính xác lên nút "Tôi đã hiểu" trên ảnh */}
              <button
                type="button"
                aria-label="Tôi đã hiểu"
                onClick={() => setPolicyNoticeOpen(false)}
                className="absolute inset-x-[4%] bottom-[2%] z-20 h-[12%] cursor-pointer rounded-xl bg-transparent transition active:bg-black/10"
              />
            </div>
          </div>
        )}

        {/* Toast Banner thả từ trên xuống real-time khi có thông báo mới */}
        {account.isAuthenticated && !isAdminRoute && (
          <NotificationToast
            notification={notificationsState.activeToast}
            projects={account.projects}
            onDismiss={notificationsState.dismissToast}
            onOpen={(item) => {
              void notificationsState.markAsRead(item.id);
              notificationsState.dismissToast();
              if (item.type === 'project') {
                handleSelectNotificationProject(item);
              } else {
                setNotifOpen(true);
              }
            }}
          />
        )}

        {/* Bảng Trung tâm Thông báo kính mờ đục trong thả từ trên xuống */}
        {account.isAuthenticated && !isAdminRoute && (
          <NotificationDropdown
            open={notifOpen}
            onClose={() => setNotifOpen(false)}
            currentUserId={account.activeUserId}
            notifications={notificationsState.notifications}
            unreadCount={notificationsState.unreadCount}
            loading={notificationsState.loading}
            projects={account.projects}
            onMarkAsRead={notificationsState.markAsRead}
            onMarkAllAsRead={notificationsState.markAllAsRead}
            onSelectProject={handleSelectNotificationProject}
            onNotify={notify}
          />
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
          onNotify={notify}
        />

        <VinClubCard3DSheet
          open={card3dOpen}
          member={member}
          availableBalance={account.availableBalance}
          cumulativeProfit={cardProfitSummary.totalCumulativeProfit}
          isProfitSimulated={cardProfitSummary.isSimulated}
          onJumpToProfitHistory={() => {
            setCard3dOpen(false);
            setWalletOpen(true);
            setWalletProfitScrollToken((n) => n + 1);
          }}
          onNotify={notify}
          onClose={() => setCard3dOpen(false)}
        />

        {crystalHeartOpen && (
          <CrystalHeartModal onClose={() => setCrystalHeartOpen(false)} />
        )}
        </div>
      </div>
    </APIProvider>
  );
}
