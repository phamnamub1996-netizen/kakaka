import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  LayoutGrid,
  LayoutList,
  PencilLine,
  Play,
  Plus,
  Power,
  PowerOff,
  QrCode,
  Search,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import type { Account } from '../../hooks/useAccount';
import type { BulkProjectUpdatePatch } from '../../lib/bulkProjectOps';
import { formatVnd } from '../../lib/format';
import { sendSystemPushNotification } from '../../lib/pwaPush';
import { playSoftNotificationChime } from '../../lib/soundAlert';
import {
  buildUserSyncSnapshot,
  syncChannelToPropertyType,
  userSyncBridge,
  type UserSyncConnectorConfig,
} from '../../services/userSyncBridge';
import type { CardTier, CskhChatImage, InvestmentProjectInput, ReferralConfig } from '../../types';
import './adminV2.css';
import { AdminAuthGate } from './AdminAuthGate';
import { BottomNav } from './BottomNav';
import { BulkProjectEditSheet } from './BulkProjectEditSheet';
import { CategoryBar } from './CategoryBar';
import { FilterSheet } from './FilterSheet';
import { ADMIN_AVATAR_URL, ADMIN_NAME, COPY } from './i18n';
import { LayerStudioModal } from './LayerStudioModal';
import { MessagesView } from './MessagesView';
import { NotificationsView } from './NotificationsView';
import { DEFAULT_PDF_TEMPLATES } from './pdfGenerator';
import {
  CarouselPropertyCard,
  FeaturedPropertyRowCard,
  ShowcasePropertyCard,
} from './PropertyCards';
import { PropertyDetailSheet } from './PropertyDetailSheet';
import { PropertyFormSheet } from './PropertyFormSheet';
import {
  QrStudioView,
  type QrStudioActionRequest,
  type QrStudioInitialIntent,
} from './QrStudioView';
import { QuickMenuSheet, type QuickBlueChecksState } from './QuickMenuSheet';
import { SettingsView } from './SettingsView';
import {
  UpcomingProjectNoticeModal,
  type UpcomingProjectNoticePayload,
} from './UpcomingProjectNoticeModal';
import type {
  AdminNotification,
  AppLanguage,
  FilterState,
  HomeLayoutMode,
  NavTab,
  PdfLetterTemplate,
  PropertyItem,
  PropertyStatus,
  ServerCronStatus,
  UserMailItem,
  UserProfileSection,
} from './types';
import {
  buildLiveAdminNotifications,
  formatCompactVnd,
  getAvatarColorForId,
  getUserInitials,
  isSystemOrSeedUser,
  mapProjectToPropertyItem,
  mapUserToConversation,
  type AdminUiLocalMeta,
} from './vinclubAdapter';

export interface AdminPortalV2Props {
  open?: boolean;
  standalone?: boolean;
  account: Account;
  serverCronStatus?: ServerCronStatus | null;
  onClose: () => void;
  onLogout?: () => void;
  onNotify: (text: string) => void;
}

const PREFS_STORAGE_KEY = 'vinclub_admin_v2_prefs_v1';

const DEFAULT_FILTERS: FilterState = {
  search: '',
  category: 'all',
  minPrice: 0,
  maxPrice: 500_000_000,
  minBeds: 0,
  status: 'all',
  sortBy: 'newest',
};

interface PersistedAdminPrefs {
  uiMeta: AdminUiLocalMeta;
  pdfTemplates: PdfLetterTemplate[];
  adminLogo: string | null;
  adminLogoScale: number;
  adminSeal: string | null;
  adminSealScale: number;
  quickBlueChecks: QuickBlueChecksState;
  readNotificationIds: string[];
  dismissedNotificationIds: string[];
  language: AppLanguage;
  layoutMode: HomeLayoutMode;
}

function loadAdminPrefs(): PersistedAdminPrefs {
  const defaults: PersistedAdminPrefs = {
    uiMeta: {
      featuredIds: [],
      savedIds: [],
      userNotes: {},
      deletedMailIds: [],
      letterMetaById: {},
    },
    pdfTemplates: DEFAULT_PDF_TEMPLATES,
    adminLogo: null,
    adminLogoScale: 100,
    adminSeal: null,
    adminSealScale: 100,
    quickBlueChecks: { slot1: false, slot2: false },
    readNotificationIds: [],
    dismissedNotificationIds: [],
    language: 'vi',
    layoutMode: 'overview',
  };
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedAdminPrefs>;
    return {
      uiMeta: {
        featuredIds: Array.isArray(parsed.uiMeta?.featuredIds)
          ? parsed.uiMeta.featuredIds
          : [],
        savedIds: Array.isArray(parsed.uiMeta?.savedIds) ? parsed.uiMeta.savedIds : [],
        userNotes:
          parsed.uiMeta?.userNotes && typeof parsed.uiMeta.userNotes === 'object'
            ? parsed.uiMeta.userNotes
            : {},
        deletedMailIds: Array.isArray(parsed.uiMeta?.deletedMailIds)
          ? parsed.uiMeta.deletedMailIds
          : [],
        letterMetaById:
          parsed.uiMeta?.letterMetaById && typeof parsed.uiMeta.letterMetaById === 'object'
            ? parsed.uiMeta.letterMetaById
            : {},
      },
      pdfTemplates:
        Array.isArray(parsed.pdfTemplates) && parsed.pdfTemplates.length > 0
          ? parsed.pdfTemplates
          : DEFAULT_PDF_TEMPLATES,
      adminLogo: typeof parsed.adminLogo === 'string' ? parsed.adminLogo : null,
      adminLogoScale:
        typeof parsed.adminLogoScale === 'number' ? parsed.adminLogoScale : 100,
      adminSeal: typeof parsed.adminSeal === 'string' ? parsed.adminSeal : null,
      adminSealScale:
        typeof parsed.adminSealScale === 'number' ? parsed.adminSealScale : 100,
      quickBlueChecks: {
        slot1: Boolean(parsed.quickBlueChecks?.slot1),
        slot2: Boolean(parsed.quickBlueChecks?.slot2),
      },
      readNotificationIds: Array.isArray(parsed.readNotificationIds)
        ? parsed.readNotificationIds
        : [],
      dismissedNotificationIds: Array.isArray(parsed.dismissedNotificationIds)
        ? parsed.dismissedNotificationIds
        : [],
      language: parsed.language === 'en' ? 'en' : 'vi',
      layoutMode: parsed.layoutMode === 'feed' ? 'feed' : 'overview',
    };
  } catch {
    return defaults;
  }
}

export default function AdminPortalV2({
  open = true,
  account,
  serverCronStatus,
  onClose,
  onLogout,
  onNotify,
}: AdminPortalV2Props) {
  const { admin } = account;
  const initialPrefs = useMemo(() => loadAdminPrefs(), []);

  const [uiMeta, setUiMeta] = useState<AdminUiLocalMeta>(initialPrefs.uiMeta);
  const [pdfTemplates, setPdfTemplates] = useState<PdfLetterTemplate[]>(
    initialPrefs.pdfTemplates,
  );
  const [adminLogo, setAdminLogo] = useState<string | null>(initialPrefs.adminLogo);
  const [adminLogoScale, setAdminLogoScale] = useState<number>(initialPrefs.adminLogoScale);
  const [adminSeal, setAdminSeal] = useState<string | null>(initialPrefs.adminSeal);
  const [adminSealScale, setAdminSealScale] = useState<number>(initialPrefs.adminSealScale);
  const [quickBlueChecks, setQuickBlueChecks] = useState<QuickBlueChecksState>(
    initialPrefs.quickBlueChecks,
  );
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(
    initialPrefs.readNotificationIds,
  );
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState<string[]>(
    initialPrefs.dismissedNotificationIds,
  );
  const [externalNotifications, setExternalNotifications] = useState<AdminNotification[]>([]);
  const [syncConfig, setSyncConfig] = useState<UserSyncConnectorConfig>(() =>
    userSyncBridge.getConfig(),
  );
  const [language, setLanguage] = useState<AppLanguage>(initialPrefs.language);
  const [layoutMode, setLayoutMode] = useState<HomeLayoutMode>(initialPrefs.layoutMode);

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [showAllExpanded, setShowAllExpanded] = useState(false);

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [profileNavRequest, setProfileNavRequest] = useState<{
    conversationId: string;
    section?: UserProfileSection;
    nonce: number;
  } | null>(null);

  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [editingProperty, setEditingProperty] = useState<PropertyItem | null>(null);
  const [formSheetOpen, setFormSheetOpen] = useState(false);
  const [layerStudioOpen, setLayerStudioOpen] = useState(false);
  const [studioProperty, setStudioProperty] = useState<PropertyItem | null>(null);
  const [upcomingNoticeOpen, setUpcomingNoticeOpen] = useState(false);
  const [upcomingNoticeProperty, setUpcomingNoticeProperty] = useState<PropertyItem | null>(null);
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [interestBusy, setInterestBusy] = useState(false);
  const [qrActionRequest, setQrActionRequest] = useState<QrStudioActionRequest | null>(null);
  const [presenceTick, setPresenceTick] = useState(() => Date.now());
  const mainScrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setPresenceTick(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    admin.setFocusedUserId(activeConversationId);
    return () => {
      admin.setFocusedUserId(null);
    };
  }, [activeConversationId, admin.setFocusedUserId]);

  const lastAppliedCloudPrefsTsRef = useRef<number>(0);
  const skipNextCloudPrefsPushRef = useRef<boolean>(false);

  // Nhận tự động ghi chú hội viên, logo, con dấu, mẫu văn bản PDF, ngôn ngữ & bố cục khi Admin đổi thiết bị
  useEffect(() => {
    const remote = admin.adminPrefs as (Partial<PersistedAdminPrefs> & { updatedAt?: number }) | null;
    if (!remote || typeof remote !== 'object') return;
    const ts = typeof remote.updatedAt === 'number' ? remote.updatedAt : 0;
    if (ts <= 0 || ts <= lastAppliedCloudPrefsTsRef.current) return;
    lastAppliedCloudPrefsTsRef.current = ts;
    skipNextCloudPrefsPushRef.current = true;

    if (remote.uiMeta && typeof remote.uiMeta === 'object') {
      setUiMeta((prev) => ({
        featuredIds: Array.isArray(remote.uiMeta?.featuredIds)
          ? remote.uiMeta.featuredIds
          : prev.featuredIds,
        savedIds: Array.isArray(remote.uiMeta?.savedIds) ? remote.uiMeta.savedIds : prev.savedIds,
        userNotes:
          remote.uiMeta?.userNotes && typeof remote.uiMeta.userNotes === 'object'
            ? remote.uiMeta.userNotes
            : prev.userNotes,
        deletedMailIds: Array.isArray(remote.uiMeta?.deletedMailIds)
          ? remote.uiMeta.deletedMailIds
          : prev.deletedMailIds,
        letterMetaById:
          remote.uiMeta?.letterMetaById && typeof remote.uiMeta.letterMetaById === 'object'
            ? remote.uiMeta.letterMetaById
            : prev.letterMetaById,
      }));
    }
    if (Array.isArray(remote.pdfTemplates) && remote.pdfTemplates.length > 0) {
      setPdfTemplates(remote.pdfTemplates);
    }
    if (remote.adminLogo !== undefined) {
      setAdminLogo(typeof remote.adminLogo === 'string' ? remote.adminLogo : null);
    }
    if (typeof remote.adminLogoScale === 'number') {
      setAdminLogoScale(remote.adminLogoScale);
    }
    if (remote.adminSeal !== undefined) {
      setAdminSeal(typeof remote.adminSeal === 'string' ? remote.adminSeal : null);
    }
    if (typeof remote.adminSealScale === 'number') {
      setAdminSealScale(remote.adminSealScale);
    }
    if (remote.quickBlueChecks && typeof remote.quickBlueChecks === 'object') {
      setQuickBlueChecks({
        slot1: Boolean(remote.quickBlueChecks.slot1),
        slot2: Boolean(remote.quickBlueChecks.slot2),
      });
    }
    if (Array.isArray(remote.readNotificationIds)) {
      setReadNotificationIds(remote.readNotificationIds);
    }
    if (Array.isArray(remote.dismissedNotificationIds)) {
      setDismissedNotificationIds(remote.dismissedNotificationIds);
    }
    if (remote.language === 'vi' || remote.language === 'en') {
      setLanguage(remote.language);
    }
    if (remote.layoutMode === 'overview' || remote.layoutMode === 'feed') {
      setLayoutMode(remote.layoutMode);
    }
  }, [admin.adminPrefs]);

  // Persist local UI preferences & push lên đám mây để đồng bộ khi Admin đổi thiết bị
  useEffect(() => {
    const payload: PersistedAdminPrefs = {
      uiMeta,
      pdfTemplates,
      adminLogo,
      adminLogoScale,
      adminSeal,
      adminSealScale,
      quickBlueChecks,
      readNotificationIds: readNotificationIds.slice(-200),
      dismissedNotificationIds: dismissedNotificationIds.slice(-200),
      language,
      layoutMode,
    };
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
    if (skipNextCloudPrefsPushRef.current) {
      skipNextCloudPrefsPushRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const nextTs = Date.now();
      lastAppliedCloudPrefsTsRef.current = nextTs;
      admin.updateAdminPrefs({
        ...payload,
        adminLogo:
          payload.adminLogo && payload.adminLogo.length <= 240_000 ? payload.adminLogo : null,
        adminSeal:
          payload.adminSeal && payload.adminSeal.length <= 240_000 ? payload.adminSeal : null,
        updatedAt: nextTs,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    uiMeta,
    pdfTemplates,
    adminLogo,
    adminLogoScale,
    adminSeal,
    adminSealScale,
    quickBlueChecks,
    readNotificationIds,
    dismissedNotificationIds,
    language,
    layoutMode,
  ]);

  // Live mapped Properties from account.admin.projects
  const properties = useMemo<PropertyItem[]>(
    () =>
      admin.projects.map((proj, index) =>
        mapProjectToPropertyItem(proj, admin.users, uiMeta, index),
      ),
    [admin.projects, admin.users, uiMeta],
  );

  // Live mapped Conversations from account.admin.users + CSKH + DirectMessages
  const conversations = useMemo(
    () =>
      admin.users
        .map((user) =>
          mapUserToConversation(
            user,
            admin.cskhMessages,
            admin.directMessages,
            admin.cskhUnreadByAdmin[user.id] ?? 0,
            uiMeta,
            readNotificationIds,
            presenceTick,
          ),
        )
        .sort((a, b) => {
          const aNew = a.isNewMember ? 1 : 0;
          const bNew = b.isNewMember ? 1 : 0;
          if (aNew !== bNew) return bNew - aNew;
          if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
          const aPending =
            a.vinclubUser?.history.some((h) => h.status === 'pending') ||
            a.vinclubUser?.kyc.status === 'pending'
              ? 1
              : 0;
          const bPending =
            b.vinclubUser?.history.some((h) => h.status === 'pending') ||
            b.vinclubUser?.kyc.status === 'pending'
              ? 1
              : 0;
          if (aPending !== bPending) return bPending - aPending;
          return (b.lastActivityTs ?? 0) - (a.lastActivityTs ?? 0);
        }),
    [
      admin.users,
      admin.cskhMessages,
      admin.directMessages,
      admin.cskhUnreadByAdmin,
      uiMeta,
      readNotificationIds,
      presenceTick,
    ],
  );

  // Live mapped Notifications
  const notifications = useMemo(
    () =>
      buildLiveAdminNotifications({
        users: admin.users,
        cskhMessages: admin.cskhMessages,
        cskhUnreadByAdmin: admin.cskhUnreadByAdmin,
        auditLogs: admin.auditLogs,
        readIds: readNotificationIds,
        dismissedIds: dismissedNotificationIds,
        externalNotifications,
        nowMs: presenceTick,
      }),
    [
      admin.users,
      admin.cskhMessages,
      admin.cskhUnreadByAdmin,
      admin.auditLogs,
      readNotificationIds,
      dismissedNotificationIds,
      externalNotifications,
      presenceTick,
    ],
  );

  const selectedProperty = useMemo(
    () =>
      selectedPropertyId
        ? properties.find((p) => p.id === selectedPropertyId) ?? null
        : null,
    [properties, selectedPropertyId],
  );

  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const propertiesRef = useRef(properties);
  propertiesRef.current = properties;
  const notificationsRef = useRef(notifications);
  notificationsRef.current = notifications;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  // Chime when new pending requests or CSKH messages arrive
  const totalUnreadCskh = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );
  const pendingActionCount = useMemo(() => {
    let count = 0;
    for (const u of admin.users) {
      count += u.history.filter((h) => h.status === 'pending').length;
      if (u.kyc.status === 'pending') count += 1;
    }
    return count;
  }, [admin.users]);

  const prevAlertTotalRef = useRef<number | null>(null);
  useEffect(() => {
    const current = totalUnreadCskh + pendingActionCount;
    if (prevAlertTotalRef.current !== null && current > prevAlertTotalRef.current) {
      playSoftNotificationChime();
    }
    prevAlertTotalRef.current = current;
  }, [totalUnreadCskh, pendingActionCount]);

  // Phát hiện thành viên mới đăng ký theo thời gian thực -> rung chuông, thông báo toast, PWA Push & đồng bộ bridge
  const seenUserIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!account.isAdminAccess) return;

    if (seenUserIdsRef.current === null) {
      seenUserIdsRef.current = new Set(admin.users.map((u) => u.id));
      return;
    }

    const newlyRegistered = admin.users.filter(
      (u) => !seenUserIdsRef.current!.has(u.id) && !isSystemOrSeedUser(u),
    );
    admin.users.forEach((u) => seenUserIdsRef.current!.add(u.id));

    if (newlyRegistered.length === 0) return;

    playSoftNotificationChime();
    for (const u of newlyRegistered) {
      const displayName = u.fullName || u.username || 'Thành viên mới';
      const detailParts = [
        u.username ? `@${u.username}` : null,
        u.phone ? `SĐT ${u.phone}` : null,
        u.memberCode ? `Mã HV ${u.memberCode}` : null,
        u.referralCode ? `Mã GT ${u.referralCode}` : null,
      ].filter(Boolean);

      onNotifyRef.current(
        `Thành viên mới đăng ký: ${displayName}${u.phone ? ` (${u.phone})` : ''} — đã chuyển vào mục Hội viên & Tin nhắn`,
      );

      void sendSystemPushNotification({
        title: `Thành viên mới đăng ký: ${displayName}`,
        body:
          detailParts.join(' · ') ||
          'Thông tin thành viên mới đã được chuyển trực tiếp vào mục Hội viên & Tin nhắn.',
        tag: `reg-user-${u.id}`,
        url: '/admin',
        action: 'notifications',
      });

      userSyncBridge.emitNotificationSynced({
        id: `reg-user-${u.id}`,
        type: 'account_registered',
        userName: displayName,
        userInitials: getUserInitials(displayName),
        avatarColor: getAvatarColorForId(u.id),
        title: `Thành viên mới đăng ký: ${displayName}`,
        preview: detailParts.join(' · '),
        timestamp: u.registeredAt || 'Vừa đăng ký',
        createdAt: u.createdAtMs || Date.now(),
        read: false,
        target: {
          kind: 'user_profile',
          conversationId: u.id,
          section: 'account',
        },
        newMemberUserId: u.id,
      });
    }
  }, [account.isAdminAccess, admin.users]);

  // Register live 2-way ANH_LEO_USER_SYNC_V1 bridge providers & inbound handlers
  useEffect(() => {
    if (!account.isAdminAccess) return undefined;

    userSyncBridge.setSnapshotProvider((userCodeOrPhone) => {
      const list = conversationsRef.current;
      if (!userCodeOrPhone) {
        return list.map(buildUserSyncSnapshot);
      }
      const key = userCodeOrPhone.trim().toLowerCase();
      const matched = list.find(
        (c) =>
          c.profile.userCode.toLowerCase() === key ||
          c.id.toLowerCase() === key ||
          c.userPhone.replace(/\s+/g, '') === key.replace(/\s+/g, ''),
      );
      return matched ? buildUserSyncSnapshot(matched) : null;
    });

    userSyncBridge.setCatalogSnapshotProvider((channel) => {
      const all = propertiesRef.current;
      if (!channel) return all;
      const targetType = syncChannelToPropertyType(channel);
      return all.filter((item) => item.category === targetType);
    });

    userSyncBridge.setNotificationsSnapshotProvider(() => notificationsRef.current);

    const unsubscribe = userSyncBridge.subscribeInbound((event) => {
      const nowTime = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });

      if (event.type === 'user:sync:request_snapshot') {
        const lookup = event.userCode || event.payload?.userPhone;
        const result = userSyncBridge.getSnapshot(lookup);
        if (Array.isArray(result)) {
          result.forEach((snap) => userSyncBridge.emitSnapshot(snap));
        } else if (result) {
          userSyncBridge.emitSnapshot(result);
        }
        userSyncBridge.emitCatalogSnapshot(propertiesRef.current, 'all');
        userSyncBridge.emitNotificationsSnapshot(notificationsRef.current);
        return;
      }

      if (event.type === 'user:catalog:request_snapshot') {
        const requestedChannel = event.payload?.category;
        const items = userSyncBridge.getCatalogSnapshot(requestedChannel);
        userSyncBridge.emitCatalogSnapshot(items, requestedChannel ?? 'all');
        return;
      }

      if (event.type === 'user:notifications:request_snapshot') {
        userSyncBridge.emitNotificationsSnapshot(notificationsRef.current);
        return;
      }

      if (event.type === 'user:chat:message_sent' && event.originApp !== 'vinclub-member') {
        const p = event.payload;
        const key = (event.userCode || '').trim().toLowerCase();
        const cleanPhone = (p.userPhone || '').replace(/\s+/g, '');
        const matchedConv = conversationsRef.current.find(
          (c) =>
            (key && c.profile.userCode.toLowerCase() === key) ||
            (cleanPhone && c.userPhone.replace(/\s+/g, '') === cleanPhone),
        );
        if (matchedConv && (p.text || p.imageUrl)) {
          const images: CskhChatImage[] = p.imageUrl
            ? [{ id: `ext-img-${Date.now()}`, url: p.imageUrl, name: 'photo.jpg' }]
            : [];
          admin.receiveExternalCskhMessage(matchedConv.id, p.text || '', images, p.userName);
          playSoftNotificationChime();
          onNotifyRef.current(`Tin nhắn CSKH mới từ ${matchedConv.userName}`);
        }
        return;
      }

      if (event.type === 'user:account:upsert' && event.originApp !== 'vinclub-member') {
        const p = event.payload;
        const displayName = (p.userName || p.userCode || 'Thành viên mới').trim();
        const key = (p.userCode || '').trim().toLowerCase();
        const matchedConv = conversationsRef.current.find(
          (c) =>
            (key && c.profile.userCode.toLowerCase() === key) ||
            (p.userPhone && c.userPhone.replace(/\s+/g, '') === p.userPhone.replace(/\s+/g, '')),
        );
        const extAlert: AdminNotification = {
          id: `ext-reg-${p.userCode || Date.now()}`,
          type: 'account_registered',
          userName: displayName,
          userInitials: getUserInitials(displayName),
          avatarColor: getAvatarColorForId(p.userCode || displayName),
          title: `Thành viên mới đăng ký: ${displayName}`,
          preview: [
            p.userPhone ? `SĐT: ${p.userPhone}` : null,
            p.userCode ? `Mã HV: ${p.userCode}` : null,
            p.bankName ? `${p.bankName}${p.bankAccountNumber ? ` · ${p.bankAccountNumber}` : ''}` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          timestamp: p.registeredAt || nowTime,
          createdAt: Date.now() + 2_500_000,
          read: false,
          target: {
            kind: 'user_profile',
            conversationId: matchedConv?.id ?? conversationsRef.current[0]?.id ?? '',
            section: 'account',
          },
          newMemberUserId: matchedConv?.id,
        };
        playSoftNotificationChime();
        onNotifyRef.current(`Thành viên mới đăng ký: ${displayName}`);
        setExternalNotifications((prev) => [
          extAlert,
          ...prev.filter((item) => item.id !== extAlert.id),
        ].slice(0, 20));
        return;
      }

      if (event.type === 'user:catalog:item_interaction') {
        const { propertyId, propertyTitle, action, userName, detail } = event.payload;
        const matchedProp = propertiesRef.current.find(
          (p) =>
            (propertyId && p.id === propertyId) ||
            p.title.toLowerCase() === propertyTitle.toLowerCase(),
        );
        const actionLabels: Record<typeof action, string> = {
          viewed: 'vừa xem',
          saved: 'đã lưu',
          inquired: 'quan tâm',
          booked: 'tham gia gói',
        };
        const extAlert: AdminNotification = {
          id: `ext-int-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          type: 'property_interest',
          userName,
          userInitials: userName.slice(0, 2).toUpperCase(),
          avatarColor: '#38BDF8',
          title: `${userName} ${actionLabels[action]} ${propertyTitle}`,
          preview: detail || `Tương tác từ ứng dụng hội viên với ${propertyTitle}`,
          timestamp: nowTime,
          createdAt: Date.now(),
          read: false,
          target: matchedProp
            ? { kind: 'property', propertyId: matchedProp.id }
            : {
                kind: 'chat',
                conversationId: conversationsRef.current[0]?.id ?? '',
              },
        };
        setExternalNotifications((prev) => [extAlert, ...prev].slice(0, 20));
        return;
      }

      if (event.type === 'user:notification:push') {
        const extAlert: AdminNotification = {
          id: `ext-notif-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          ...event.payload,
          timestamp: event.payload.timestamp || nowTime,
          createdAt: Date.now(),
          read: Boolean(event.payload.read),
        };
        setExternalNotifications((prev) => [extAlert, ...prev].slice(0, 20));
      }
    });

    return () => {
      unsubscribe();
      userSyncBridge.setSnapshotProvider(null);
      userSyncBridge.setCatalogSnapshotProvider(null);
      userSyncBridge.setNotificationsSnapshotProvider(null);
    };
  }, [account.isAdminAccess]);

  const handleConsumeProfileRequest = useCallback(() => {
    setProfileNavRequest(null);
  }, []);

  const handleConsumeQrActionRequest = useCallback(() => {
    setQrActionRequest(null);
  }, []);

  const handleOpenQrStudio = useCallback((intent?: QrStudioInitialIntent) => {
    setActiveTab('qr');
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    if (intent) {
      setQrActionRequest({ intent, nonce: Date.now() });
    }
  }, []);

  if (!open) return null;

  if (!account.isAdminAccess) {
    return <AdminAuthGate account={account} onClose={onClose} onNotify={onNotify} />;
  }

  const t = COPY[language];
  const isVi = language === 'vi';

  const totalWalletBalance = admin.users.reduce((sum, u) => sum + (u.points || 0), 0);
  const openPackagesCount = properties.filter((p) => p.status === 'active').length;
  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;
  const newMembersCount = conversations.filter((c) => c.isNewMember).length;

  const hasActiveAdvancedFilters =
    filters.maxPrice < 500_000_000 ||
    filters.minBeds > 0 ||
    filters.status !== 'all' ||
    filters.sortBy !== 'newest';

  const filteredProperties = properties
    .filter((item) => {
      if (filters.category !== 'all' && item.category !== filters.category) return false;
      if (filters.status !== 'all' && item.status !== filters.status) return false;
      if (filters.maxPrice < 500_000_000 && item.price > filters.maxPrice) return false;
      if (filters.minBeds > 0 && item.beds < filters.minBeds) return false;
      const q = filters.search.trim().toLowerCase();
      if (q) {
        const brand = (item.vinclub?.brand || '').toLowerCase();
        const match =
          item.title.toLowerCase().includes(q) ||
          item.address.toLowerCase().includes(q) ||
          brand.includes(q) ||
          item.notes.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (filters.sortBy === 'price_asc') return a.price - b.price;
      if (filters.sortBy === 'price_desc') return b.price - a.price;
      if (filters.sortBy === 'sqft_desc') return b.beds - a.beds;
      return 0;
    });

  const featuredProperties = filteredProperties.filter((item) => item.featured);

  const validSelectedProjectIds = selectedProjectIds.filter((id) =>
    properties.some((p) => p.id === id),
  );
  const selectedProjectIdSet = new Set(validSelectedProjectIds);
  const bulkTargetIds =
    validSelectedProjectIds.length > 0
      ? validSelectedProjectIds
      : filteredProperties.map((p) => p.id);
  const allFilteredSelected =
    filteredProperties.length > 0 &&
    filteredProperties.every((p) => selectedProjectIdSet.has(p.id));

  const toggleSelectProjectId = (id: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleToggleSelectAllFiltered = () => {
    const filteredIds = filteredProperties.map((p) => p.id);
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredIds);
      setSelectedProjectIds((prev) => prev.filter((id) => !filteredSet.has(id)));
      return;
    }
    setSelectedProjectIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const handleToggleBulkSelectMode = () => {
    setBulkSelectMode((prev) => {
      if (prev) setSelectedProjectIds([]);
      return !prev;
    });
  };

  const handleBulkToggleProjects = async (isOpen: boolean) => {
    if (bulkBusy || bulkTargetIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await admin.bulkToggleProjects(bulkTargetIds, isOpen);
      if (!res.ok) {
        onNotify(res.error || 'Không thể bật/tắt dự án hàng loạt.');
        return;
      }
      onNotify(
        isVi
          ? `Đã ${isOpen ? 'mở bán' : 'tạm đóng'} hàng loạt ${res.updatedCount} dự án & đồng bộ tức thời`
          : `${isOpen ? 'Opened' : 'Closed'} ${res.updatedCount} projects & synced`,
      );
      if (bulkSelectMode) {
        setSelectedProjectIds([]);
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkUpdateProjects = async (
    projectIds: string[],
    patch: BulkProjectUpdatePatch,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (bulkBusy) return { ok: false, error: 'Đang xử lý yêu cầu khác.' };
    setBulkBusy(true);
    try {
      const res = await admin.bulkUpdateProjects(projectIds, patch);
      if (!res.ok) {
        onNotify(res.error || 'Không thể sửa dự án hàng loạt.');
        return { ok: false, error: res.error };
      }
      onNotify(
        isVi
          ? `Đã cập nhật hàng loạt thông tin cho ${res.updatedCount} dự án & đồng bộ tức thời`
          : `Updated ${res.updatedCount} projects & synced`,
      );
      if (bulkSelectMode) {
        setSelectedProjectIds([]);
      }
      return { ok: true };
    } finally {
      setBulkBusy(false);
    }
  };

  // Project CRUD Handlers wired to account.admin + ANH_LEO_USER_SYNC_V1
  const handleToggleSave = (id: string) => {
    setUiMeta((prev) => ({
      ...prev,
      savedIds: prev.savedIds.includes(id)
        ? prev.savedIds.filter((x) => x !== id)
        : [...prev.savedIds, id],
    }));
  };

  const handleToggleFeatured = (id: string) => {
    setUiMeta((prev) => {
      const current =
        prev.featuredIds.length > 0
          ? prev.featuredIds
          : properties.filter((p) => p.featured).map((p) => p.id);
      const next = current.includes(id)
        ? current.filter((x) => x !== id)
        : [...current, id];
      return { ...prev, featuredIds: next };
    });
  };

  const handleSaveProperty = async (
    payload: InvestmentProjectInput,
    options: { existingId?: string; featured: boolean },
  ) => {
    const res = options.existingId
      ? await admin.updateProject(options.existingId, payload)
      : await admin.createProject(payload);

    if (!res.ok) {
      throw new Error(res.error || 'Không thể lưu gói dự án.');
    }

    if (res.project) {
      const projId = res.project.id;
      setUiMeta((prev) => {
        const base =
          prev.featuredIds.length > 0
            ? prev.featuredIds
            : properties.filter((p) => p.featured).map((p) => p.id);
        const nextFeatured = options.featured
          ? Array.from(new Set([...base, projId]))
          : base.filter((x) => x !== projId);
        return { ...prev, featuredIds: nextFeatured };
      });
      const mapped = mapProjectToPropertyItem(res.project, admin.users, uiMeta, 0);
      userSyncBridge.emitCatalogItemUpserted(mapped);
    }

    onNotify(
      options.existingId
        ? res.synced
          ? 'Đã lưu số liệu dự án & đồng bộ trực tiếp tới ứng dụng hội viên'
          : 'Đã lưu cục bộ (kết nối Google Admin để đồng bộ lên máy hội viên)'
        : res.synced
          ? 'Đã tạo gói dự án mới & đồng bộ trực tiếp tới ứng dụng hội viên'
          : 'Đã tạo gói dự án cục bộ (kết nối Google Admin để đồng bộ lên máy hội viên)',
    );
  };

  const handleChangeStatus = async (id: string, status: PropertyStatus) => {
    const nextOpen = status === 'active' || status === 'rented';
    const res = await admin.toggleProjectStatus(id, nextOpen, { autoNotify: false });
    if (!res.ok) {
      onNotify(res.error || 'Không thể đổi trạng thái gói dự án.');
      return;
    }
    const target = properties.find((p) => p.id === id);
    if (target) {
      userSyncBridge.emitCatalogItemUpserted({ ...target, status });
    }
    onNotify(nextOpen ? 'Đã mở gói đầu tư' : 'Đã tạm đóng gói đầu tư');
  };

  const handleScheduleOpen = async (id: string, scheduledEpochMs: number) => {
    const res = await admin.scheduleProjectOpen(id, scheduledEpochMs, false);
    if (!res.ok) {
      onNotify(res.error || 'Không thể lưu lịch hẹn mở dự án.');
      return;
    }
    onNotify('Đã đặt lịch hẹn tự động mở dự án');
  };

  const handleCancelSchedule = async (id: string) => {
    const res = await admin.cancelProjectSchedule(id);
    if (!res.ok) {
      onNotify(res.error || 'Không thể hủy lịch hẹn.');
      return;
    }
    onNotify('Đã hủy lịch hẹn mở dự án');
  };

  const handleOpenUpcomingNoticeModal = (prop: PropertyItem | null) => {
    setUpcomingNoticeProperty(prop);
    setUpcomingNoticeOpen(true);
  };

  const handleSendUpcomingProjectNotice = async (payload: UpcomingProjectNoticePayload) => {
    const title = `${payload.headline} · ${payload.openTimeText}`.slice(0, 155);
    const descParts = [
      payload.subtitle,
      `Lợi nhuận kỳ: ${payload.profitValue} · Kỳ hạn: ${payload.durationValue} · Tối thiểu: ${payload.minValue}`,
      payload.extraNote,
    ].filter(Boolean);
    const body = descParts.join('\n');

    const res = await admin.sendOneWayMessage({
      kind: 'notification',
      idPrefix: 'dm-upcoming',
      targetUserId: payload.targetUserId,
      eventType: 'project_open',
      projectId: payload.projectId,
      projectName: payload.projectName,
      image: payload.bannerDataUrl,
      title,
      body,
      sender: 'Ban Quản trị Dự án VinClub',
    });

    if (!res.ok) {
      throw new Error(res.error || 'Không thể gửi thông báo dự án sắp mở.');
    }

    onNotify(
      payload.targetUserId === 'all'
        ? `Đã gửi thông báo banner "${payload.headline}" tới toàn bộ hội viên`
        : `Đã gửi thông báo banner "${payload.headline}" tới hội viên đã chọn`,
    );
  };

  const handleDeleteProperty = async (id: string) => {
    const target = properties.find((p) => p.id === id);
    const res = await admin.deleteProject(id);
    if (!res.ok) {
      onNotify(res.error || 'Không thể xóa dự án.');
      return;
    }
    setSelectedPropertyId(null);
    if (target) {
      userSyncBridge.emitCatalogItemDeleted(id, target.category);
    }
    onNotify('Đã xóa gói dự án khỏi hệ thống');
  };

  // Member, Chat, Balance, KYC, Tier, Locks, Deposits/Withdrawals, Mailbox Handlers
  const handleSelectConversation = (id: string) => {
    setActiveConversationId(id);
    admin.markAdminThreadRead(id);
    const regNotifId = `reg-user-${id}`;
    setReadNotificationIds((prev) => (prev.includes(regNotifId) ? prev : [...prev, regNotifId]));
    const conv = conversations.find((c) => c.id === id);
    if (conv) {
      userSyncBridge.emitChatRead(conv.profile.userCode, id);
    }
  };

  const handleSendMessage = (
    conversationId: string,
    payload: { text?: string; imageUrl?: string },
  ) => {
    const images: CskhChatImage[] = payload.imageUrl
      ? [{ id: `adm-img-${Date.now()}`, url: payload.imageUrl, name: 'photo.jpg' }]
      : [];
    admin.sendAdminCskhReply(conversationId, payload.text || '', images);
    const conv = conversations.find((c) => c.id === conversationId);
    if (conv) {
      userSyncBridge.emitChatMessage(conv.profile.userCode, conversationId, {
        id: `m-adm-${Date.now()}`,
        sender: 'admin',
        text: payload.text,
        imageUrl: payload.imageUrl,
        timestamp: new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    }
  };

  const handleDeleteChatMessage = async (conversationId: string, messageId: string) => {
    const res = await admin.deleteAdminCskhMessage(conversationId, messageId);
    if (!res.ok) {
      onNotify(res.error || 'Không thể xóa tin nhắn. Vui lòng thử lại.');
      return;
    }
    onNotify('Đã xóa tin nhắn và đồng bộ tới hội viên');
  };

  const handleClearChatThread = async (conversationId: string) => {
    const res = await admin.clearAdminCskhThread(conversationId);
    if (!res.ok) {
      onNotify(res.error || 'Không thể xóa toàn bộ cuộc trò chuyện.');
      return;
    }
    onNotify('Đã xóa toàn bộ cuộc trò chuyện và đồng bộ tới hội viên');
  };

  const handleAdjustBalance = async (
    userId: string,
    deltaVnd: number,
    reason: string,
  ) => {
    const res = await admin.adjustUserPoints(userId, deltaVnd, reason);
    if (!res.ok) {
      onNotify(res.error || 'Không thể điều chỉnh số dư.');
      return;
    }
    const conv = conversations.find((c) => c.id === userId);
    if (conv) {
      const nextBal = res.nextPoints ?? (conv.profile.balance ?? 0) + deltaVnd;
      userSyncBridge.emitAccountSynced(userId, {
        userCode: conv.profile.userCode,
        userName: conv.userName,
        userPhone: conv.userPhone,
        balance: nextBal,
        bankName: conv.profile.bankName,
        bankAccountNumber: conv.profile.bankAccountNumber,
      });
      userSyncBridge.emitHistorySynced(userId, {
        userCode: conv.profile.userCode,
        entry: {
          id: `hist-bal-${Date.now()}`,
          type: 'account_updated',
          title: deltaVnd > 0 ? 'Cộng số dư VNĐ' : 'Trừ số dư VNĐ',
          detail: `${deltaVnd > 0 ? '+' : '-'}${formatVnd(Math.abs(deltaVnd))} → ${formatVnd(nextBal)}`,
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        },
      });
    }
    onNotify(
      `${deltaVnd > 0 ? 'Đã cộng' : 'Đã trừ'} ${formatVnd(Math.abs(deltaVnd))}${
        res.synced
          ? ' & đã đồng bộ Supabase'
          : ' · lưu trên thiết bị này, đang chờ đồng bộ Supabase'
      }`,
    );
  };

  const handleToggleAccountLock = async (userId: string, locked: boolean) => {
    const res = await admin.setUserAccountLock(userId, locked);
    if (!res.ok) {
      onNotify(res.error || 'Không thể đổi trạng thái khóa tài khoản.');
      return;
    }
    const conv = conversations.find((c) => c.id === userId);
    if (conv) {
      userSyncBridge.emitAccountSynced(userId, {
        userCode: conv.profile.userCode,
        userName: conv.userName,
        userPhone: conv.userPhone,
        accountDisabled: locked,
      });
    }
    onNotify(locked ? 'Đã vô hiệu hóa (khóa) tài khoản hội viên' : 'Đã mở khóa tài khoản hội viên');
  };

  const handleResetUserPassword = async (
    userId: string,
    newPassword: string,
    confirmPassword: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await admin.resetUserPassword(userId, newPassword, confirmPassword);
    if (!res.ok) {
      onNotify(res.error || 'Không thể thay đổi mật khẩu đăng nhập của hội viên.');
      return { ok: false, error: res.error };
    }
    const conv = conversations.find((c) => c.id === userId);
    onNotify(
      `Đã cập nhật mật khẩu đăng nhập mới cho ${conv?.userName || userId}`,
    );
    return { ok: true };
  };

  const handleDeleteUser = async (userId: string): Promise<boolean> => {
    const res = await admin.deleteUser(userId);
    if (!res.ok) {
      onNotify(res.error || 'Không thể xóa người dùng.');
      return false;
    }
    if (activeConversationId === userId) {
      setActiveConversationId(null);
    }
    if (profileNavRequest?.conversationId === userId) {
      setProfileNavRequest(null);
    }
    seenUserIdsRef.current?.delete(userId);
    setUiMeta((prev) => {
      if (!(userId in prev.userNotes)) return prev;
      const nextNotes = { ...prev.userNotes };
      delete nextNotes[userId];
      return { ...prev, userNotes: nextNotes };
    });
    setExternalNotifications((prev) =>
      prev.filter(
        (n) =>
          n.newMemberUserId !== userId &&
          !('conversationId' in n.target && n.target.conversationId === userId),
      ),
    );
    onNotify(
      `Đã xóa người dùng "${res.deletedName || userId}" khỏi ứng dụng${
        res.synced ? ' & đồng bộ tức thì' : ''
      }`,
    );
    return true;
  };

  const handleToggleKyc = async (userId: string, approve: boolean) => {
    const res = approve
      ? await admin.approveKyc(userId)
      : await admin.rejectKyc(userId, 'Quản trị viên yêu cầu xác thực lại hồ sơ CCCD.');
    if (!res.ok) {
      onNotify(res.error || 'Không thể cập nhật trạng thái KYC.');
      return;
    }
    const conv = conversations.find((c) => c.id === userId);
    if (conv) {
      userSyncBridge.emitAccountSynced(userId, {
        userCode: conv.profile.userCode,
        userName: conv.userName,
        userPhone: conv.userPhone,
        verified: approve,
        verifiedTickActive: approve,
      });
    }
    onNotify(approve ? 'Đã phê duyệt định danh KYC (Tích xanh)' : 'Đã chuyển KYC về chưa xác thực');
  };

  const handleUpdateUserTier = async (userId: string, tier: CardTier | 'auto') => {
    const res = await admin.updateUserTier(userId, tier);
    if (!res.ok) {
      onNotify(res.error || 'Không thể cập nhật hạng thẻ.');
      return;
    }
    const conv = conversations.find((c) => c.id === userId);
    if (conv) {
      userSyncBridge.emitAccountSynced(userId, {
        userCode: conv.profile.userCode,
        userName: conv.userName,
        userPhone: conv.userPhone,
        tier: res.tier ?? (tier === 'auto' ? undefined : tier),
        tierLockedByAdmin: res.tierLockedByAdmin ?? tier !== 'auto',
      });
    }
    onNotify(
      tier === 'auto'
        ? `Đã chuyển hạng thẻ sang tự động theo số dư${res.synced ? ' & đồng bộ hội viên' : ''}`
        : `Đã cập nhật hạng thẻ lên ${tier.toUpperCase()} & áp dụng lãi 09:00${res.synced ? ' (đã đồng bộ)' : ''}`,
    );
  };

  const handleToggleDailyInterest = async (userId: string, enabled: boolean) => {
    const res = await admin.toggleUserDailyInterest(userId, enabled);
    if (!res.ok) {
      onNotify(res.error || 'Không thể cập nhật trạng thái lãi 09:00.');
      return;
    }
    onNotify(enabled ? 'Đã bật tự động cộng lãi 09:00 cho hội viên' : 'Đã tắt tính lãi 09:00 cho hội viên');
  };

  const handleToggleWithdrawLock = async (userId: string, locked: boolean) => {
    const res = await admin.setUserWithdrawLock(userId, locked);
    if (!res.ok) {
      onNotify(res.error || 'Không thể cập nhật khóa rút tiền.');
      return;
    }
    onNotify(locked ? 'Đã khóa tính năng rút tiền của hội viên' : 'Đã mở khóa tính năng rút tiền');
  };

  const handleApproveTx = async (userId: string, entryId: string) => {
    const res = await admin.approvePointRequest(userId, entryId);
    if (!res.ok) {
      onNotify(res.error || 'Không thể phê duyệt giao dịch.');
      return;
    }
    onNotify(
      res.synced
        ? 'Đã phê duyệt giao dịch nạp/rút và đồng bộ số dư lên Supabase.'
        : 'Đã phê duyệt trên thiết bị này; Supabase chưa đồng bộ, ứng dụng sẽ thử lại.',
    );
  };

  const handleRejectTx = async (userId: string, entryId: string) => {
    const res = await admin.rejectPointRequest(userId, entryId);
    if (!res.ok) {
      onNotify(res.error || 'Không thể từ chối giao dịch.');
      return;
    }
    onNotify(
      res.synced
        ? 'Đã từ chối giao dịch, hoàn tiền nếu cần và đồng bộ lên Supabase.'
        : 'Đã từ chối trên thiết bị này; Supabase chưa đồng bộ, ứng dụng sẽ thử lại.',
    );
  };

  const handleSettleInvestment = async (userId: string, investmentId: string) => {
    const res = await admin.settleInvestmentContract(userId, investmentId);
    if (!res.ok) {
      onNotify(res.error || 'Không thể tất toán hợp đồng.');
      return;
    }
    onNotify(
      `Đã tất toán hợp đồng${res.creditVnd ? ` (+${formatVnd(res.creditVnd)} về ví)` : ''}`,
    );
  };

  const handleSendUserMail = async (
    conversationId: string,
    mailItem: UserMailItem,
    options: { syncToChat: boolean; requiresSignature: boolean },
  ) => {
    const res = await admin.sendOneWayMessage({
      kind: 'inbox',
      targetUserId: conversationId,
      title: mailItem.title,
      body: mailItem.content,
      sender: mailItem.senderName || 'Ban Quản trị VinClub · Anh Leo',
      requiresSignature: options.requiresSignature,
    });
    if (!res.ok) {
      throw new Error(res.error || 'Không thể gửi văn bản tới Hòm thư.');
    }
    const createdId = res.message?.id || mailItem.id;
    setUiMeta((prev) => ({
      ...prev,
      letterMetaById: {
        ...prev.letterMetaById,
        [createdId]: {
          pdfFileName: mailItem.pdfFileName,
          fileSize: mailItem.fileSize,
          logoUrl: mailItem.logoUrl,
          logoScale: mailItem.logoScale,
          sealUrl: mailItem.sealUrl,
          sealScale: mailItem.sealScale,
          templateId: mailItem.templateId,
        },
      },
    }));

    if (options.syncToChat) {
      const chatNotice = options.requiresSignature
        ? `📄 Ban Quản trị VinClub đã gửi Hợp đồng cần ký điện tử "${mailItem.title}" vào Hòm thư của bạn. Vui lòng mở mục Hòm thư để xem và ký trực tiếp.`
        : `📄 Ban Quản trị VinClub đã gửi văn bản "${mailItem.title}" (${mailItem.pdfFileName}) vào Hòm thư của bạn.`;
      admin.sendAdminCskhReply(conversationId, chatNotice);
    }

    const conv = conversations.find((c) => c.id === conversationId);
    if (conv) {
      userSyncBridge.emitMailboxLetterSent(conv.profile.userCode, conversationId, {
        ...mailItem,
        id: createdId,
        requiresSignature: options.requiresSignature,
        contractCode: res.message?.contractCode,
        contractStatus: res.message?.contractStatus,
      });
    }

    onNotify(
      options.requiresSignature
        ? 'Đã gửi Hợp đồng cần ký điện tử vào Hòm thư hội viên'
        : 'Đã gửi văn bản vào Hòm thư hội viên theo thời gian thực',
    );
  };

  const handleDeleteUserMail = (conversationId: string, mailId: string) => {
    setUiMeta((prev) => ({
      ...prev,
      deletedMailIds: Array.from(new Set([...prev.deletedMailIds, mailId])),
    }));
    const conv = conversations.find((c) => c.id === conversationId);
    if (conv) {
      userSyncBridge.emitMailboxLetterDeleted(conv.profile.userCode, conversationId, mailId);
    }
    onNotify('Đã ẩn văn bản khỏi danh sách quản trị');
  };

  const handleSendBroadcastNotice = async (payload: {
    targetUserId: 'all' | string;
    kind: 'notification' | 'inbox';
    title: string;
    body: string;
  }) => {
    const res = await admin.sendOneWayMessage({
      kind: payload.kind,
      targetUserId: payload.targetUserId,
      title: payload.title,
      body: payload.body,
      sender: 'Ban Quản trị VinClub · Anh Leo',
    });
    if (!res.ok) {
      onNotify(res.error || 'Không thể gửi thông báo.');
      return;
    }
    onNotify(
      payload.targetUserId === 'all'
        ? 'Đã phát thông báo tới toàn bộ hội viên'
        : 'Đã gửi thông báo tới hội viên',
    );
  };

  const handleSelectNotification = (notif: AdminNotification) => {
    setReadNotificationIds((prev) => (prev.includes(notif.id) ? prev : [...prev, notif.id]));

    if (notif.target.kind === 'chat') {
      setActiveTab('messages');
      handleSelectConversation(notif.target.conversationId);
      setProfileNavRequest(null);
      return;
    }
    if (notif.target.kind === 'user_profile') {
      setActiveTab('messages');
      handleSelectConversation(notif.target.conversationId);
      setProfileNavRequest({
        conversationId: notif.target.conversationId,
        section: notif.target.section ?? 'account',
        nonce: Date.now(),
      });
      return;
    }
    if (notif.target.kind === 'property') {
      setActiveTab('home');
      setSelectedPropertyId(notif.target.propertyId);
    }
  };

  const handleOpenNewMemberChat = (userId: string, notifId: string) => {
    const regId = `reg-user-${userId}`;
    setReadNotificationIds((prev) => {
      const next = new Set(prev);
      next.add(notifId);
      next.add(regId);
      return Array.from(next);
    });
    setActiveTab('messages');
    setProfileNavRequest(null);
    handleSelectConversation(userId);
  };

  const handleMarkAllNotificationsRead = () => {
    setReadNotificationIds((prev) =>
      Array.from(new Set([...prev, ...notifications.map((n) => n.id)])),
    );
    for (const c of conversations) {
      if (c.unreadCount > 0) admin.markAdminThreadRead(c.id);
    }
    onNotify(isVi ? 'Đã đánh dấu đọc tất cả thông báo' : 'All notifications marked read');
  };

  const handleClearReadNotifications = () => {
    const readIdsNow = notifications.filter((n) => n.read && !n.pendingTx && !n.pendingKyc).map((n) => n.id);
    setDismissedNotificationIds((prev) => Array.from(new Set([...prev, ...readIdsNow])));
    onNotify(isVi ? 'Đã dọn thông báo đã đọc' : 'Cleared read notifications');
  };

  const handleRunDailyInterest = async () => {
    if (interestBusy) return;
    setInterestBusy(true);
    try {
      const res = await admin.runDailyInterestBatch({ forceBeforeCutoff: true });
      if (!res.ok) {
        onNotify(res.error || 'Không thể chốt lãi 09:00.');
        return;
      }
      const s = res.summary;
      onNotify(
        s
          ? `Chốt lãi ${s.dateKey}: cộng lãi ${s.creditedCount} tài khoản (+${formatVnd(s.totalInterestPaid)})`
          : 'Đã chạy chốt lãi 09:00 thành công',
      );
    } finally {
      setInterestBusy(false);
    }
  };

  const handleRunContractPayouts = async () => {
    const res = await admin.runAutoContractPayouts();
    if (!res.ok) {
      onNotify(res.error || 'Không thể kiểm tra hợp đồng đáo hạn.');
      return;
    }
    const count = res.summary?.settledCount ?? 0;
    onNotify(
      count > 0
        ? `Đã tất toán tự động ${count} hợp đồng đáo hạn`
        : 'Hiện chưa có hợp đồng nào quá hạn chưa tất toán',
    );
  };

  const handleUpdateReferralConfig = async (next: ReferralConfig) => {
    const res = await admin.updateReferralConfig(next);
    if (!res.ok) {
      onNotify(res.error || 'Không thể cập nhật mã giới thiệu.');
      return;
    }
    onNotify('Đã lưu cấu hình mã giới thiệu');
  };

  const handleConnectGoogleAdmin = async () => {
    onNotify('Hệ thống đang đồng bộ trực tiếp không cần Firebase.');
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'TenDuAn',
      'ThuongHieu',
      'VonToiThieu_VND',
      'LoiNhuan_Pct',
      'KyHan_Phut',
      'TrangThai',
      'DiaDiem',
    ];
    const rows = properties.map((p) => [
      p.id,
      `"${p.title.replace(/"/g, '""')}"`,
      `"${(p.vinclub?.brand || p.category).replace(/"/g, '""')}"`,
      p.price,
      p.beds,
      p.vinclub?.durationMinutes ?? p.sqft,
      t.statuses[p.status],
      `"${p.address.replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vinclub-projects-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify(isVi ? 'Đã tải xuống báo cáo CSV' : 'CSV portfolio exported');
  };

  const openAddForm = () => {
    setEditingProperty(null);
    setFormSheetOpen(true);
  };

  const openEditForm = (property: PropertyItem) => {
    setSelectedPropertyId(null);
    setEditingProperty(property);
    setFormSheetOpen(true);
  };

  const openStudioFor = (property: PropertyItem | null) => {
    setSelectedPropertyId(null);
    setStudioProperty(property ?? properties[0] ?? null);
    setLayerStudioOpen(true);
  };

  return (
    <div className="admin-v2-root h-full w-full flex flex-col lg:flex-row overflow-hidden">
      <BottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'messages') {
            setActiveConversationId(null);
          }
        }}
        onOpenQuickMenu={() => setQuickMenuOpen(true)}
        onAddProperty={openAddForm}
        onOpenLayerStudio={() => openStudioFor(null)}
        unreadCount={totalUnreadCskh + newMembersCount}
        unreadNotificationsCount={unreadNotificationsCount}
        language={language}
      />

      {/* Main Scrollable Workspace */}
      <main ref={mainScrollRef} className="flex-1 min-w-0 overflow-y-auto overscroll-contain pb-28 lg:pb-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] sm:pt-7 space-y-6">
          {/* Top Greeting Header (hidden on dedicated QR page for clean sub-page focus) */}
          {activeTab !== 'qr' && (
            <header className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-300/90">{t.greeting}</p>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate">
                  {ADMIN_NAME}
                </h1>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenQrStudio()}
                  title={t.nav.qr}
                  aria-label={t.nav.qr}
                  className="w-11 h-11 rounded-2xl bg-[#252642] hover:bg-[#313358] active:scale-95 text-[#7D74FF] hover:text-white border border-white/10 inline-flex items-center justify-center transition-all cursor-pointer touch-manipulation shrink-0"
                >
                  <QrCode className="w-5 h-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={openAddForm}
                  className="hidden sm:inline-flex lg:hidden min-h-[44px] px-4 rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] text-white text-xs font-semibold items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addProperty}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  aria-label="Admin Profile & Settings"
                  className="w-12 h-12 rounded-full overflow-hidden ring-2 ring-white/15 hover:ring-[#584CF4] transition-all cursor-pointer touch-manipulation shrink-0"
                >
                  <img
                    src={ADMIN_AVATAR_URL}
                    alt={ADMIN_NAME}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              </div>
            </header>
          )}

          {/* DEDICATED QR SCANNER & CARD STUDIO PAGE */}
          {activeTab === 'qr' && (
            <QrStudioView
              language={language}
              conversations={conversations}
              onBack={() => setActiveTab('home')}
              onOpenChat={(conversationId) => {
                setActiveTab('messages');
                handleSelectConversation(conversationId);
              }}
              onSendMessage={handleSendMessage}
              onNotify={onNotify}
              actionRequest={qrActionRequest}
              onConsumeActionRequest={handleConsumeQrActionRequest}
            />
          )}

          {/* Live Admin KPI Strip */}
          {activeTab === 'home' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('messages')}
                className="rounded-[20px] bg-[#252642]/85 hover:bg-[#2C2E50] px-4 py-3 text-left transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-400 truncate">{t.kpiTotal}</p>
                <p className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                  {conversations.length}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('messages')}
                className="rounded-[20px] bg-[#252642]/85 hover:bg-[#2C2E50] px-4 py-3 text-left transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-400 truncate">{t.kpiValue}</p>
                <p className="text-lg font-bold text-[#7D74FF] font-mono tabular-nums mt-0.5 truncate">
                  {formatCompactVnd(totalWalletBalance)}
                </p>
              </button>
              <div className="rounded-[20px] bg-[#252642]/85 px-4 py-3">
                <p className="text-xs text-slate-400 truncate">{t.kpiActive}</p>
                <p className="text-lg font-bold text-[#1BB97D] font-mono tabular-nums mt-0.5">
                  {openPackagesCount}/{properties.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                className="rounded-[20px] bg-[#252642]/85 hover:bg-[#2C2E50] px-4 py-3 text-left transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-400 truncate">{t.kpiInquiries}</p>
                <p className="text-lg font-bold text-[#F46B5B] font-mono tabular-nums mt-0.5">
                  {unreadNotificationsCount}
                </p>
              </button>
            </div>
          )}

          {/* HOME TAB */}
          {activeTab === 'home' && (
            <div className="space-y-6">
              {/* Search + Filters Row */}
              <div className="flex items-center gap-3">
                <div className="flex-1 min-w-0 h-[52px] rounded-[16px] bg-[#272846] px-4 flex items-center gap-3 focus-within:ring-2 focus-within:ring-[#584CF4]">
                  <Search className="w-5 h-5 text-[#5D52FF] shrink-0" />
                  <span className="w-px h-5 bg-white/15 shrink-0" aria-hidden="true" />
                  <input
                    type="search"
                    value={filters.search}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, search: e.target.value }))
                    }
                    placeholder={t.searchPlaceholder}
                    aria-label={t.searchPlaceholder}
                    className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  {filters.search && (
                    <button
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, search: '' }))}
                      aria-label="Clear search"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setFilterSheetOpen(true)}
                  className="h-[52px] px-4 sm:px-5 rounded-[16px] bg-[#584CF4] hover:bg-[#665BFF] active:scale-95 text-white text-sm font-semibold flex items-center gap-2.5 transition-all cursor-pointer shrink-0 whitespace-nowrap shadow-lg shadow-[#584CF4]/30 touch-manipulation relative"
                >
                  <span className="w-6 h-6 rounded-full bg-white/25 flex items-center justify-center">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-white" />
                  </span>
                  <span>{t.filters}</span>
                  {hasActiveAdvancedFilters && (
                    <span
                      className="w-2 h-2 rounded-full bg-[#F46B5B]"
                      aria-label="Active filters"
                    />
                  )}
                </button>
              </div>

              {/* Category Bar (4 VinClub Brand Channels) */}
              <CategoryBar
                selectedCategory={filters.category}
                onSelectCategory={(category) =>
                  setFilters((prev) => ({ ...prev, category }))
                }
                layoutMode={layoutMode}
                language={language}
              />

              {/* Bulk Operations Toolbar: Bật/tắt & Sửa thông tin dự án hàng loạt */}
              {filteredProperties.length > 0 && (
                <div className="rounded-[20px] bg-[#252642] border border-white/8 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleBulkSelectMode}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors cursor-pointer touch-manipulation ${
                          bulkSelectMode
                            ? 'bg-[#584CF4] border-[#584CF4] text-white shadow-md shadow-[#584CF4]/30'
                            : 'bg-[#191930] border-white/10 text-slate-200 hover:bg-[#2B2D4E]'
                        }`}
                      >
                        {bulkSelectMode ? (
                          <CheckSquare className="w-3.5 h-3.5" />
                        ) : (
                          <Square className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {bulkSelectMode
                            ? isVi
                              ? 'Thoát chọn nhiều'
                              : 'Exit select'
                            : isVi
                              ? 'Chọn nhiều dự án'
                              : 'Select multiple'}
                        </span>
                      </button>

                      {bulkSelectMode && (
                        <button
                          type="button"
                          onClick={handleToggleSelectAllFiltered}
                          className="min-h-[36px] px-3 rounded-xl text-xs font-semibold bg-[#191930] border border-[#38BDF8]/30 text-[#38BDF8] hover:bg-[#38BDF8]/15 transition-colors cursor-pointer touch-manipulation"
                        >
                          {allFilteredSelected
                            ? isVi
                              ? 'Bỏ chọn tất cả'
                              : 'Deselect all'
                            : isVi
                              ? `Chọn tất cả (${filteredProperties.length})`
                              : `Select all (${filteredProperties.length})`}
                        </button>
                      )}
                    </div>

                    <span className="text-[11px] font-medium text-slate-300/85 tabular-nums">
                      {validSelectedProjectIds.length > 0
                        ? isVi
                          ? `Đã chọn ${validSelectedProjectIds.length}/${filteredProperties.length} dự án`
                          : `Selected ${validSelectedProjectIds.length}/${filteredProperties.length}`
                        : isVi
                          ? `Áp dụng nhanh cho ${bulkTargetIds.length} dự án đang hiển thị`
                          : `Applies to ${bulkTargetIds.length} visible projects`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={bulkBusy || bulkTargetIds.length === 0}
                      onClick={() => void handleBulkToggleProjects(true)}
                      className="min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 bg-[#1BB97D]/15 border border-[#1BB97D]/40 text-[#1BB97D] hover:bg-[#1BB97D] hover:text-[#0B1726] disabled:opacity-50 transition-colors cursor-pointer touch-manipulation"
                    >
                      <Power className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {isVi
                          ? `Bật dự án hàng loạt (${bulkTargetIds.length})`
                          : `Open bulk (${bulkTargetIds.length})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={bulkBusy || bulkTargetIds.length === 0}
                      onClick={() => void handleBulkToggleProjects(false)}
                      className="min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 bg-[#F46B5B]/15 border border-[#F46B5B]/40 text-[#F46B5B] hover:bg-[#F46B5B] hover:text-white disabled:opacity-50 transition-colors cursor-pointer touch-manipulation"
                    >
                      <PowerOff className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {isVi
                          ? `Tắt dự án hàng loạt (${bulkTargetIds.length})`
                          : `Close bulk (${bulkTargetIds.length})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={bulkBusy || bulkTargetIds.length === 0}
                      onClick={() => setBulkEditOpen(true)}
                      className="min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 bg-[#584CF4] hover:bg-[#665BFF] text-white shadow-md shadow-[#584CF4]/25 disabled:opacity-50 transition-colors cursor-pointer touch-manipulation"
                    >
                      <PencilLine className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {isVi
                          ? `Sửa dự án hàng loạt (${bulkTargetIds.length})`
                          : `Bulk edit (${bulkTargetIds.length})`}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Empty State */}
              {filteredProperties.length === 0 ? (
                <div className="rounded-[24px] bg-[#252642] p-8 text-center space-y-3">
                  <p className="text-base font-bold text-white">{t.emptyTitle}</p>
                  <p className="text-xs text-slate-400">{t.emptyHint}</p>
                  <button
                    type="button"
                    onClick={() => setFilters(DEFAULT_FILTERS)}
                    className="min-h-[44px] px-5 rounded-2xl bg-[#584CF4] text-white text-xs font-semibold cursor-pointer"
                  >
                    {t.resetFilters}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-lg sm:text-xl font-bold text-white">
                      {t.allProperty}
                    </h2>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center p-1 rounded-xl bg-[#252642]">
                        <button
                          type="button"
                          onClick={() => setLayoutMode('overview')}
                          aria-label={t.layoutOverview}
                          title={t.layoutOverview}
                          className={`w-9 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                            layoutMode === 'overview'
                              ? 'bg-[#584CF4] text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <LayoutGrid className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setLayoutMode('feed')}
                          aria-label={t.layoutFeed}
                          title={t.layoutFeed}
                          className={`w-9 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                            layoutMode === 'feed'
                              ? 'bg-[#584CF4] text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <LayoutList className="w-4 h-4" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowAllExpanded((prev) => !prev)}
                        className="min-h-[40px] flex items-center gap-1.5 text-sm font-semibold text-[#1BB97D] hover:text-[#2BE09B] cursor-pointer whitespace-nowrap"
                      >
                        <span>{showAllExpanded ? t.showLess : t.seeAll}</span>
                        <Play className="w-2.5 h-2.5 fill-current" />
                      </button>
                    </div>
                  </div>

                  {/* Layout 1: Horizontal Carousel + Featured Row Stack */}
                  {layoutMode === 'overview' && !showAllExpanded && (
                    <>
                      <div className="flex lg:grid lg:grid-cols-3 gap-4 overflow-x-auto lg:overflow-visible snap-x snap-mandatory no-scrollbar -mx-4 px-4 lg:mx-0 lg:px-0 touch-pan-x">
                        {filteredProperties.map((item) => (
                          <CarouselPropertyCard
                            key={item.id}
                            property={item}
                            language={language}
                            onSelect={(p) => setSelectedPropertyId(p.id)}
                            onToggleSave={handleToggleSave}
                            selectionMode={bulkSelectMode}
                            selected={selectedProjectIdSet.has(item.id)}
                            onToggleSelect={toggleSelectProjectId}
                          />
                        ))}
                      </div>

                      <div className="space-y-3.5 pt-1">
                        <div className="flex items-center justify-between">
                          <h2 className="text-lg sm:text-xl font-bold text-white">
                            {t.featuredProperty}
                          </h2>
                          <span className="text-xs font-mono tabular-nums text-slate-400">
                            {featuredProperties.length} {isVi ? 'mục' : 'items'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {(featuredProperties.length > 0
                            ? featuredProperties
                            : filteredProperties.slice(0, 2)
                          ).map((item) => (
                            <FeaturedPropertyRowCard
                              key={item.id}
                              property={item}
                              language={language}
                              onSelect={(p) => setSelectedPropertyId(p.id)}
                              onToggleSave={handleToggleSave}
                              selectionMode={bulkSelectMode}
                              selected={selectedProjectIdSet.has(item.id)}
                              onToggleSelect={toggleSelectProjectId}
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Layout 2 / Expanded: Large Showcase Feed Cards */}
                  {(layoutMode === 'feed' || showAllExpanded) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {filteredProperties.map((item) => (
                        <ShowcasePropertyCard
                          key={item.id}
                          property={item}
                          language={language}
                          onSelect={(p) => setSelectedPropertyId(p.id)}
                          onToggleSave={handleToggleSave}
                          selectionMode={bulkSelectMode}
                          selected={selectedProjectIdSet.has(item.id)}
                          onToggleSelect={toggleSelectProjectId}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onSelectNotification={handleSelectNotification}
              onOpenNewMemberChat={handleOpenNewMemberChat}
              onApproveTx={handleApproveTx}
              onRejectTx={handleRejectTx}
              onOpenUpcomingNotice={() => handleOpenUpcomingNoticeModal(null)}
              onMarkAllRead={handleMarkAllNotificationsRead}
              onClearRead={handleClearReadNotifications}
              language={language}
            />
          )}

          {/* MESSAGES / MEMBERS TAB */}
          {activeTab === 'messages' && (
            <MessagesView
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectConversation={handleSelectConversation}
              onBackToList={() => setActiveConversationId(null)}
              onSendMessage={handleSendMessage}
              onRetryMessage={admin.retryAdminCskhReply}
              onDeleteMessage={handleDeleteChatMessage}
              onClearConversation={handleClearChatThread}
              quickTemplates={admin.adminCskhQuickReplies}
              onUpdateQuickTemplates={(next) => {
                admin.updateAdminCskhQuickReplies(next);
                onNotify('Đã lưu & đồng bộ mẫu trả lời nhanh của Admin');
              }}
              customerQuickTemplates={admin.customerCskhQuickReplies}
              onUpdateCustomerQuickTemplates={(next) => {
                admin.updateCustomerCskhQuickReplies(next);
                onNotify('Đã lưu & đồng bộ tin nhắn gợi ý phía hội viên');
              }}
              onSaveUserAdminNote={(userId, note) =>
                setUiMeta((prev) => ({
                  ...prev,
                  userNotes: { ...prev.userNotes, [userId]: note },
                }))
              }
              onAdjustBalance={handleAdjustBalance}
              onToggleAccountLock={handleToggleAccountLock}
              onResetUserPassword={handleResetUserPassword}
              onDeleteUser={handleDeleteUser}
              onToggleKyc={handleToggleKyc}
              onUpdateUserTier={handleUpdateUserTier}
              onToggleDailyInterest={handleToggleDailyInterest}
              onToggleWithdrawLock={handleToggleWithdrawLock}
              onApproveTx={handleApproveTx}
              onRejectTx={handleRejectTx}
              onSettleInvestment={handleSettleInvestment}
              onSendUserMail={handleSendUserMail}
              onDeleteUserMail={handleDeleteUserMail}
              onSendBroadcastNotice={handleSendBroadcastNotice}
              pdfTemplates={pdfTemplates}
              onSavePdfTemplate={(tpl) => {
                setPdfTemplates((prev) => [
                  tpl,
                  ...prev.filter((item) => item.id !== tpl.id),
                ]);
                onNotify('Đã lưu mẫu văn bản thành công');
              }}
              onDeletePdfTemplate={(id) => {
                setPdfTemplates((prev) => prev.filter((item) => item.id !== id));
                onNotify('Đã xóa mẫu văn bản');
              }}
              adminLogo={adminLogo}
              onUpdateAdminLogo={(logo) => {
                setAdminLogo(logo);
                onNotify(logo ? 'Đã cập nhật logo văn bản chính thức' : 'Đã đặt lại logo mặc định');
              }}
              adminLogoScale={adminLogoScale}
              onUpdateAdminLogoScale={setAdminLogoScale}
              adminSeal={adminSeal}
              onUpdateAdminSeal={(seal) => {
                setAdminSeal(seal);
                onNotify(seal ? 'Đã cập nhật con dấu (kèm chữ ký)' : 'Đã đặt lại con dấu');
              }}
              adminSealScale={adminSealScale}
              onUpdateAdminSealScale={setAdminSealScale}
              openProfileRequest={profileNavRequest}
              onConsumeProfileRequest={handleConsumeProfileRequest}
              language={language}
            />
          )}

          {/* SETTINGS TAB */}
          {activeTab === 'settings' && (
            <SettingsView
              language={language}
              onChangeLanguage={setLanguage}
              layoutMode={layoutMode}
              onChangeLayoutMode={setLayoutMode}
              totalMembers={conversations.length}
              totalProjects={properties.length}
              totalWalletBalance={totalWalletBalance}
              syncConfig={syncConfig}
              onUpdateSyncConfig={(next) => {
                setSyncConfig(next);
                userSyncBridge.updateConfig(next);
              }}
              referralConfig={admin.referralConfig}
              onUpdateReferralConfig={handleUpdateReferralConfig}
              serverCronStatus={serverCronStatus}
              onRunDailyInterest={handleRunDailyInterest}
              interestBusy={interestBusy}
              isFirebaseAdmin={account.isFirebaseAdmin}
              onConnectGoogleAdmin={handleConnectGoogleAdmin}
              onSwitchToMemberApp={onClose}
              onLogout={onLogout}
            />
          )}
        </div>
      </main>

      {/* Sheets & Modals */}
      <FilterSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        language={language}
      />

      <PropertyDetailSheet
        property={selectedProperty}
        onClose={() => setSelectedPropertyId(null)}
        onEdit={openEditForm}
        onDelete={(id) => void handleDeleteProperty(id)}
        onToggleFeatured={handleToggleFeatured}
        onToggleSave={handleToggleSave}
        onChangeStatus={(id, st) => void handleChangeStatus(id, st)}
        onScheduleOpen={(id, ms) => void handleScheduleOpen(id, ms)}
        onCancelSchedule={(id) => void handleCancelSchedule(id)}
        onBroadcastProjectNotice={(p) => handleOpenUpcomingNoticeModal(p)}
        onOpenLayerStudio={(p) => openStudioFor(p)}
        language={language}
      />

      <PropertyFormSheet
        open={formSheetOpen}
        initialProperty={editingProperty}
        onClose={() => setFormSheetOpen(false)}
        onSave={handleSaveProperty}
        isFirebaseAdmin={account.isFirebaseAdmin}
        onConnectGoogleAdmin={handleConnectGoogleAdmin}
        language={language}
      />

      <QuickMenuSheet
        open={quickMenuOpen}
        onClose={() => setQuickMenuOpen(false)}
        layoutMode={layoutMode}
        onToggleLayout={setLayoutMode}
        onAddProperty={openAddForm}
        onOpenQrStudio={() => handleOpenQrStudio()}
        onOpenLayerStudio={() => openStudioFor(null)}
        onExportCsv={handleExportCsv}
        onRunDailyInterest={() => void handleRunDailyInterest()}
        onRunContractPayouts={() => void handleRunContractPayouts()}
        interestBusy={interestBusy}
        blueChecks={quickBlueChecks}
        onToggleBlueCheck={(slot) => {
          setQuickBlueChecks((prev) => {
            const nextEnabled = !prev[slot];
            const hookId = slot === 'slot1' ? 'blue_check_1' : 'blue_check_2';
            userSyncBridge.emitQuickToggleChanged(hookId, nextEnabled);
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('anhleo:quick-blue-check', {
                  detail: { slot: hookId, enabled: nextEnabled },
                }),
              );
            }
            return { ...prev, [slot]: nextEnabled };
          });
        }}
        language={language}
      />

      <LayerStudioModal
        open={layerStudioOpen}
        onClose={() => setLayerStudioOpen(false)}
        property={studioProperty}
        language={language}
      />

      <UpcomingProjectNoticeModal
        open={upcomingNoticeOpen}
        initialProperty={upcomingNoticeProperty}
        properties={properties}
        conversations={conversations}
        onClose={() => setUpcomingNoticeOpen(false)}
        onSend={handleSendUpcomingProjectNotice}
        language={language}
      />

      <BulkProjectEditSheet
        open={bulkEditOpen}
        properties={properties}
        initialSelectedIds={bulkTargetIds}
        language={language}
        busy={bulkBusy}
        onClose={() => setBulkEditOpen(false)}
        onSubmit={handleBulkUpdateProjects}
      />
    </div>
  );
}
