import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  Headset,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import HeroBanner from './components/HeroBanner.jsx';
import MemberCard from './components/MemberCard.jsx';
import FeatureGrid from './components/FeatureGrid.jsx';
import NewsCarousel from './components/NewsCarousel.jsx';
import BottomNav from './components/BottomNav.jsx';
import DraggableCskhFab from './components/DraggableCskhFab.jsx';
import AuthPortal from './components/AuthPortal';
import HomeSearchBar from './components/HomeSearchBar';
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
import { formatVnd } from './lib/format';
import { lazyWithRetry } from './lib/lazyWithRetry';
import {
  clearAppBadge,
  initPwaInstallCapture,
  sendSystemPushNotification,
  setAppBadge,
  syncExistingPushSubscription,
} from './lib/pwaPush';
import { playSoftNotificationChime } from './lib/soundAlert';
import { syncCloudSearchProjects } from './lib/cloudSearchApi';
import { buildProfitHistorySummary } from './services/profitHistoryService';
import { features, heroSlides, news } from './data/content.js';

const ProfilePage = lazyWithRetry(() => import('./components/ProfilePage'), 'profile-page');
const CskhPage = lazyWithRetry(() => import('./components/CskhPage'), 'cskh-page');
const WalletSheet = lazyWithRetry(() => import('./components/WalletSheet'), 'wallet-sheet');
const VinClubCard3DSheet = lazyWithRetry(() => import('./components/VinClubCard3DSheet'), 'card-3d');
const AboutPage = lazyWithRetry(() => import('./components/AboutPage'), 'about-page');
const ExclusiveOffersPage = lazyWithRetry(() => import('./components/ExclusiveOffersPage'), 'offers-page');
const LuckyWheelPage = lazyWithRetry(() => import('./components/LuckyWheelPage'), 'wheel-page');
const FundPage = lazyWithRetry(() => import('./components/FundPage'), 'fund-page');
const CardPrivilegesBookPage = lazyWithRetry(() => import('./components/CardPrivilegesBookPage'), 'privileges-book');
const InboxPage = lazyWithRetry(() => import('./components/InboxPage'), 'inbox-page');
const TopUpPage = lazyWithRetry(() => import('./components/profile/TopUpPage'), 'topup-page');
const WithdrawPage = lazyWithRetry(() => import('./components/profile/WithdrawPage'), 'withdraw-page');
const EcosystemInvestmentPage = lazyWithRetry(() => import('./components/EcosystemInvestmentPage'), 'ecosystem-page');
const VinhomesProjectsPage = lazyWithRetry(() => import('./components/VinhomesProjectsPage'), 'vinhomes-page');
const AdminAppPage = lazyWithRetry(() => import('./pages/AdminAppPage'), 'admin-app-page');
const CrystalHeartModal = lazyWithRetry(() => import('./components/CrystalHeartModal'), 'crystal-heart');

const VINCLUB_MARK = '/assets/aistudio/IMG_1947_2786c707.png';

class RouteSectionErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('Lazy route section error:', error);
  }

  handleRetry = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const dark = Boolean(this.props.dark);
      return (
        <div
          className={`fixed inset-0 z-50 flex w-full flex-col items-center justify-center gap-3 px-6 text-center font-sans ${
            dark ? 'bg-[#191930] text-white' : 'bg-canvas text-ink'
          }`}
        >
          <div
            className={`grid size-14 place-items-center rounded-2xl ${
              dark ? 'bg-amber-400/15 text-amber-300' : 'bg-amber-100 text-amber-700'
            }`}
          >
            <ShieldAlert size={26} strokeWidth={1.85} />
          </div>
          <p className="text-base font-bold">Không tải được giao diện</p>
          <p className={`max-w-xs text-xs leading-relaxed ${dark ? 'text-white/75' : 'text-muted'}`}>
            Ứng dụng vừa có bản cập nhật mới hoặc kết nối mạng tạm gián đoạn. Vui lòng bấm Thử lại.
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white shadow-sm transition active:scale-95"
            >
              <RefreshCw size={14} />
              <span>Thử lại</span>
            </button>
            {typeof this.props.onRecover === 'function' && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false });
                  this.props.onRecover();
                }}
                className={`inline-flex h-10 items-center rounded-xl border px-4 text-xs font-semibold transition active:scale-95 ${
                  dark ? 'border-white/20 text-white hover:bg-white/10' : 'border-brand/25 text-brand hover:bg-mint'
                }`}
              >
                Quay lại
              </button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AdminRouteLoadingFallback() {
  return (
    <div className="fixed inset-0 flex w-full flex-col items-center justify-center gap-3.5 bg-[#191930] px-6 text-center font-sans text-white">
      <div className="flex size-14 items-center justify-center rounded-2xl border border-white/15 bg-white/8 shadow-lg">
        <img src={VINCLUB_MARK} alt="VinClub" className="size-9 rounded-xl object-contain" />
      </div>
      <Loader2 className="size-7 animate-spin text-[#1BB97D]" aria-hidden="true" />
      <div className="space-y-1">
        <p className="text-sm font-semibold text-white">Đang mở cổng Quản trị VinClub...</p>
        <p className="text-xs text-white/65">Đồng bộ dữ liệu thời gian thực</p>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/15 active:scale-95"
      >
        <RefreshCw size={13} />
        <span>Thử lại</span>
      </button>
    </div>
  );
}

function MemberRouteLoadingFallback() {
  return (
    <div className="fixed inset-0 z-30 flex w-full flex-col items-center justify-center gap-3 bg-canvas px-6 text-center font-sans text-ink">
      <div className="flex size-14 items-center justify-center rounded-2xl border border-brand/15 bg-white shadow-sm">
        <img src={VINCLUB_MARK} alt="VinClub" className="size-9 rounded-xl object-contain" />
      </div>
      <Loader2 className="size-6 animate-spin text-brand" aria-hidden="true" />
      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-brand-deep">Đang tải VinClub...</p>
        <p className="text-xs text-muted">Vui lòng chờ trong giây lát</p>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-xl border border-brand/20 bg-white px-4 text-xs font-semibold text-brand shadow-xs transition hover:bg-mint active:scale-95"
      >
        <RefreshCw size={13} />
        <span>Thử lại</span>
      </button>
    </div>
  );
}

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
  const [homeSearchQuery, setHomeSearchQuery] = useState('');
  const [routeMode, setRouteMode] = useState(() => getCurrentAppRoute());
  const isAdminRoute = routeMode === 'admin';
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const syncedProjectsSignatureRef = useRef('');
  useMemberSyncBridge(account, isAdminRoute);

  useEffect(() => {
    if (!account.isAuthenticated || !account.isFirebaseSyncedUser || !Array.isArray(account.projects)) {
      return;
    }
    const payload = account.projects
      .filter((p) => p && p.id && p.name)
      .map((p) => ({
        id: String(p.id),
        name: String(p.name),
        brand: p.brand ? String(p.brand) : undefined,
        location: p.location ? String(p.location) : undefined,
        scaleText: p.scaleText ? String(p.scaleText) : undefined,
        subtitle: p.description ? String(p.description).slice(0, 140) : undefined,
        rateLabel: p.profitRate ? String(p.profitRate) : undefined,
        profitRateNum: typeof p.profitRateNum === 'number' ? p.profitRateNum : undefined,
        durationText: p.durationText ? String(p.durationText) : undefined,
        durationMinutes: typeof p.durationMinutes === 'number' ? p.durationMinutes : undefined,
        minAmountLabel: p.minInvestmentText ? `${p.minInvestmentText} đ` : undefined,
        minInvestmentRaw: typeof p.minInvestmentRaw === 'number' ? p.minInvestmentRaw : undefined,
        maxInvestmentRaw: typeof p.maxInvestmentRaw === 'number' ? p.maxInvestmentRaw : undefined,
        progressPercent: typeof p.progressPercent === 'number' ? p.progressPercent : undefined,
        isOpen: typeof p.isOpen === 'boolean' ? p.isOpen : true,
      }));
    if (payload.length === 0) return;
    const signature = payload
      .map((item) => `${item.id}:${item.name}:${item.brand || ''}:${item.rateLabel || ''}:${item.isOpen}`)
      .join('|');
    if (syncedProjectsSignatureRef.current === signature) return;
    syncedProjectsSignatureRef.current = signature;
    void syncCloudSearchProjects(payload);
  }, [account.isAuthenticated, account.isFirebaseSyncedUser, account.projects]);

  const notificationsState = useVinClubNotifications({
    currentUserId: account.activeUserId,
    enabled: account.isAuthenticated && !isAdminRoute,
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

  const handleOpenNotificationItem = useCallback(
    (item) => {
      void notificationsState.markAsRead(item.id);
      setNotifOpen(false);
      notificationsState.dismissToast();
      if (item.type === 'project') {
        handleSelectNotificationProject(item);
        return;
      }
      const actionUrl = String(item?.actionUrl || '').toLowerCase();
      const combinedText = `${item?.title || ''} ${item?.content || ''}`.toLowerCase();
      if (
        actionUrl === 'kyc' ||
        combinedText.includes('cccd') ||
        combinedText.includes('kyc') ||
        combinedText.includes('định danh')
      ) {
        setHomeView(null);
        setTab('profile');
        setProfileView('kyc');
        return;
      }
      if (item.type === 'in' || item.type === 'out' || actionUrl === 'history') {
        setHomeView(null);
        setTab('profile');
        setProfileView('history');
        return;
      }
      if (actionUrl === 'privileges' || combinedText.includes('hạng thẻ')) {
        setHomeView(null);
        setTab('profile');
        setProfileView('privileges');
        return;
      }
      if (actionUrl === 'inbox') {
        setTab('home');
        setHomeView('inbox');
        return;
      }
      if (actionUrl === 'cskh') {
        setChatOpen(true);
        return;
      }
      setNotifOpen(true);
    },
    [notificationsState.markAsRead, notificationsState.dismissToast, handleSelectNotificationProject],
  );

  const prevKycStatusRef = useRef(account.kyc.status);
  const tierInitUidRef = useRef(null);
  const prevTierRef = useRef(member.tier);
  const txInitUidRef = useRef(null);
  const prevTxStatusesRef = useRef(new Map());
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
      } else if (payload.action === 'wallet') {
        setWalletOpen(true);
      } else if (payload.action === 'history') {
        setHomeView(null);
        setTab('profile');
        setProfileView('history');
      } else if (payload.action === 'kyc') {
        setHomeView(null);
        setTab('profile');
        setProfileView('kyc');
      } else if (payload.action === 'privileges') {
        setHomeView(null);
        setTab('profile');
        setProfileView('privileges');
      } else if (payload.action === 'inbox') {
        setTab('home');
        setHomeView('inbox');
      } else if (payload.action === 'notifications') {
        setNotifOpen(true);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  // Tự động đồng bộ đăng ký Web Push nền & hỗ trợ deep-link ?open=wallet|history|kyc|topup|withdraw|inbox|cskh|notifications
  useEffect(() => {
    if (!account.isAuthenticated || isAdminRoute) return undefined;
    if (account.isFirebaseSyncedUser) {
      void syncExistingPushSubscription();
    }

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const openTarget = params.get('open');
      let consumed = false;
      if (openTarget === 'notifications') {
        setNotifOpen(true);
        clearAppBadge();
        consumed = true;
      } else if (openTarget === 'cskh') {
        setChatOpen(true);
        clearAppBadge();
        consumed = true;
      } else if (openTarget === 'wallet') {
        setWalletOpen(true);
        consumed = true;
      } else if (openTarget === 'topup') {
        setTab('home');
        setHomeView('topup');
        consumed = true;
      } else if (openTarget === 'withdraw') {
        setTab('home');
        setHomeView('withdraw');
        consumed = true;
      } else if (openTarget === 'history') {
        setHomeView(null);
        setTab('profile');
        setProfileView('history');
        consumed = true;
      } else if (openTarget === 'kyc') {
        setHomeView(null);
        setTab('profile');
        setProfileView('kyc');
        consumed = true;
      } else if (openTarget === 'privileges') {
        setHomeView(null);
        setTab('profile');
        setProfileView('privileges');
        consumed = true;
      } else if (openTarget === 'inbox') {
        setTab('home');
        setHomeView('inbox');
        consumed = true;
      }
      if (consumed) {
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
    if (!account.isAuthenticated || isAdminRoute) {
      clearAppBadge();
      return;
    }
    if (notifOpen) {
      clearAppBadge();
      return;
    }
    setAppBadge(notificationsState.unreadCount + memberCskhUnread + account.unreadInboxCount);
  }, [
    account.isAuthenticated,
    isAdminRoute,
    notifOpen,
    notificationsState.unreadCount,
    memberCskhUnread,
    account.unreadInboxCount,
  ]);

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
    const currentAdminIds = new Set(adminMsgs.map((m) => m.id));
    let removedSeenCount = 0;
    for (const id of Array.from(seenAdminMsgIdsRef.current)) {
      if (!currentAdminIds.has(id)) {
        seenAdminMsgIdsRef.current.delete(id);
        removedSeenCount += 1;
      }
    }
    if (removedSeenCount > 0) {
      setMemberCskhUnread((prev) => (chatOpen ? 0 : Math.min(prev, adminMsgs.length)));
    }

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

  const pendingDepositCount = useMemo(
    () =>
      (account.history ?? []).filter(
        (entry) => (entry.kind === 'deposit' || entry.points > 0) && entry.status === 'pending',
      ).length,
    [account.history],
  );

  useEffect(() => {
    const historyList = account.history ?? [];
    if (!account.isAuthenticated || isAdminRoute) {
      txInitUidRef.current = null;
      prevTxStatusesRef.current = new Map();
      return;
    }
    if (txInitUidRef.current !== account.activeUserId) {
      txInitUidRef.current = account.activeUserId;
      prevTxStatusesRef.current = new Map(
        historyList.map((entry) => [entry.id, entry.status ?? 'completed']),
      );
      return;
    }

    const prevMap = prevTxStatusesRef.current;
    const nextMap = new Map();
    let changedMsg = null;

    for (const entry of historyList) {
      const nextStatus = entry.status ?? 'completed';
      nextMap.set(entry.id, nextStatus);
      const prevStatus = prevMap.get(entry.id);
      if (prevStatus === 'pending' && nextStatus !== 'pending') {
        const isDeposit = entry.kind === 'deposit' || entry.points > 0;
        const absAmount = Math.abs(entry.vndAmount ?? entry.points);
        if (nextStatus === 'completed') {
          changedMsg = isDeposit
            ? `Yêu cầu nạp +${formatVnd(absAmount)} đã được duyệt vào số dư.`
            : `Yêu cầu rút ${formatVnd(absAmount)} đã được phê duyệt.`;
        } else if (nextStatus === 'failed') {
          changedMsg = isDeposit
            ? `Yêu cầu nạp ${formatVnd(absAmount)} bị từ chối. Xem chi tiết tại Lịch sử.`
            : `Yêu cầu rút ${formatVnd(absAmount)} không thành công và đã hoàn lại số dư.`;
        }
      }
    }

    prevTxStatusesRef.current = nextMap;
    if (changedMsg) {
      playSoftNotificationChime();
      setToast({ id: Date.now(), text: changedMsg });
    }
  }, [account.history, account.activeUserId, account.isAuthenticated, isAdminRoute]);

  useEffect(() => {
    if (prevKycStatusRef.current === 'pending' && account.kyc.status === 'verified') {
      setToast({ id: Date.now(), text: 'Hồ sơ định danh CCCD đã được duyệt thành công' });
    } else if (prevKycStatusRef.current === 'pending' && account.kyc.status === 'unverified') {
      setToast({ id: Date.now(), text: 'Hồ sơ CCCD cần bổ sung lại. Xem lý do tại Định danh CCCD.' });
    }
    prevKycStatusRef.current = account.kyc.status;
  }, [account.kyc.status]);

  useEffect(() => {
    if (!account.isAuthenticated || isAdminRoute) {
      tierInitUidRef.current = null;
      prevTierRef.current = member.tier;
      return;
    }
    if (tierInitUidRef.current !== account.activeUserId) {
      tierInitUidRef.current = account.activeUserId;
      prevTierRef.current = member.tier;
      return;
    }
    if (prevTierRef.current !== member.tier) {
      prevTierRef.current = member.tier;
      const tierLabels = {
        member: 'Member',
        gold: 'Gold',
        platinum: 'Platinum',
        diamond: 'Diamond VIP',
      };
      const label = tierLabels[member.tier] || member.tier;
      playSoftNotificationChime();
      setToast({
        id: Date.now(),
        text: `Hạng thẻ VinClub của bạn vừa được cập nhật lên ${label}!`,
      });
    }
  }, [member.tier, account.activeUserId, account.isAuthenticated, isAdminRoute]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 2600);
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
      <RouteSectionErrorBoundary dark onRecover={handleSwitchToMemberApp}>
        <Suspense fallback={<AdminRouteLoadingFallback />}>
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
        </Suspense>
      </RouteSectionErrorBoundary>
    );
  }

  return (
    <APIProvider
      apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ''}
      language="vi"
      region="VN"
      libraries={['places', 'marker', 'routes']}
    >
      <div className="fixed inset-0 h-dvh w-full overflow-hidden bg-canvas font-sans text-ink md:bg-[#dfeef2]">
        <div className="vinclub-device-shell relative flex flex-col overflow-hidden">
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
        <div className="relative min-h-0 flex-1 w-full overflow-hidden">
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
                isOnline={account.isMemberActive}
                onAction={(label) => {
                  if (label === 'Nạp tiền') setHomeView('topup');
                  else if (label === 'Rút tiền') setHomeView('withdraw');
                }}
                onNotify={notify}
                onInspectCard={() => setCard3dOpen(true)}
              />
              <HomeSearchBar
                query={homeSearchQuery}
                onQueryChange={setHomeSearchQuery}
                projects={account.projects}
                isFirebaseSignedIn={account.isFirebaseSyncedUser}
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
                  else if (label === 'CSKH') openChat();
                }}
                onOpenCrystalHeart={() => setCrystalHeartOpen(true)}
              />
              <FeatureGrid
                features={features}
                filterQuery={homeSearchQuery}
                onClearFilter={() => setHomeSearchQuery('')}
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
            <RouteSectionErrorBoundary onRecover={() => setTab('home')}>
              <Suspense fallback={<MemberRouteLoadingFallback />}>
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
              </Suspense>
            </RouteSectionErrorBoundary>
          )}
          {((tab === 'home' && homeView === null) || (tab === 'profile' && profileView === null)) && (
            <BottomNav
              active={tab}
              onSelect={selectTab}
              onWallet={openWallet}
              walletOpen={walletOpen}
              cardTier={member.tier}
              profileBadgeCount={account.unreadInboxCount}
            />
          )}
          {/* Trang Cá nhân đã có mục CSKH riêng nên không cần nút nổi che danh sách. */}
          {tab === 'home' && homeView !== null && (
            <RouteSectionErrorBoundary onRecover={() => setHomeView(null)}>
              <Suspense fallback={<MemberRouteLoadingFallback />}>
                {homeView === 'about' && (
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
              pendingDepositCount={pendingDepositCount}
              onOpenHistory={() => {
                setHomeView(null);
                setTab('profile');
                setProfileView('history');
              }}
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
              </Suspense>
            </RouteSectionErrorBoundary>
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
            onOpen={handleOpenNotificationItem}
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
            onSelectNotification={handleOpenNotificationItem}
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
        {(chatOpen || walletOpen || card3dOpen || crystalHeartOpen) && (
          <RouteSectionErrorBoundary
            onRecover={() => {
              setChatOpen(false);
              setWalletOpen(false);
              setCard3dOpen(false);
              setCrystalHeartOpen(false);
            }}
          >
            <Suspense fallback={<MemberRouteLoadingFallback />}>
              {chatOpen && (
            <CskhPage
              open={chatOpen}
              onClose={() => setChatOpen(false)}
              initialMessage={chatPreset}
              onConsumeInitialMessage={() => setChatPreset(null)}
              liveMessages={account.cskhMessages}
              quickQuestions={account.cskhQuickReplies}
              onSendLiveMessage={({ text, images }) => account.sendCskhMessage(text, images)}
              onRetryLiveMessage={account.retryCskhMessage}
            />
          )}
          {walletOpen && (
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
              onTopUp={() => {
                setWalletOpen(false);
                setTab('home');
                setHomeView('topup');
              }}
              onWithdraw={() => {
                setWalletOpen(false);
                setTab('home');
                setHomeView('withdraw');
              }}
              onOpenHistory={() => {
                setWalletOpen(false);
                setHomeView(null);
                setTab('profile');
                setProfileView('history');
              }}
              onInspectCard={() => setCard3dOpen(true)}
              onNotify={notify}
            />
          )}

          {card3dOpen && (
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
          )}

          {crystalHeartOpen && (
            <CrystalHeartModal onClose={() => setCrystalHeartOpen(false)} />
          )}
            </Suspense>
          </RouteSectionErrorBoundary>
        )}
        </div>
        </div>
      </div>
    </APIProvider>
  );
}
