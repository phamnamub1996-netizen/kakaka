import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as seed from '../data/account';
import {
  DEFAULT_ADMIN_CSKH_QUICK_REPLIES,
  DEFAULT_CUSTOMER_CSKH_QUICK_REPLIES,
  DEFAULT_REFERRAL_CONFIG,
  buildDefaultProjectStatuses,
  createInitialSharedState,
  type VinClubSharedState,
} from '../data/adminSeed';
import {
  DEFAULT_PROJECTS,
  formatMinInvestmentText,
  formatProfitRateStr,
  getDefaultImageForBrand,
  parseProfitRateNum,
  resolveProjectImage,
  resolveProjectPanorama,
} from '../data/projects';
import { member as baseMember } from '../data/content.js';
import { sanitizeId } from '../lib/presence';
import {
  ADMIN_LOGIN_USERNAME,
  SUPER_ADMIN_DISPLAY_NAME,
  SUPER_ADMIN_PERMISSIONS,
  SUPER_ADMIN_ROLE,
  SUPER_ADMIN_USERNAME,
  hashAccountPassword,
  isReservedAdminUsername,
  isSuperAdminUsername,
  normalizeReferralCode,
  normalizeUsername,
  validateAdminPasswordResetInput,
  validatePasswordChangeInput,
  validateRegistrationInput,
  verifyAccountPassword,
  verifyAdminCredentials,
  type AccountAuthorityRole,
} from '../lib/passwordAuth';
import { hashWithdrawPin, verifyWithdrawPinHash } from '../lib/pinHash';
import {
  evaluateCskhAutoClear,
  markUserEnteredCskh,
  markUserLeftCskh,
  readCskhAutoClearState,
} from '../lib/cskhAutoClear';
import { recoverInterruptedCskh } from '../lib/cskhDelivery';
import {
  pullCloudState,
  pushCloudState,
} from '../lib/cloudSyncApi';
import {
  applyBulkToggleToProjects,
  applyBulkUpdateToProjects,
  validateBulkProjectPatch,
  type BulkProjectUpdatePatch,
} from '../lib/bulkProjectOps';
import {
  AUTO_CLOSE_DURATION_MS,
  buildAutoProjectNotification,
} from '../lib/projectSchedule';
import { formatDate, formatVnd, todayIso } from '../lib/format';
import { formatBalanceAlertMessage, parseBalanceAlertNotice } from '../lib/balanceAlert';
import {
  applyDailyInterestBatch,
  applyDailyInterestToUserRecord,
  computeLockedProjectBalance,
  DAILY_INTEREST_RATES,
  DAILY_INTEREST_TIER_LABELS,
  getVietnamTimeInfo,
  type DailyInterestBatchSummary,
  type SingleUserDailyInterestResult,
} from '../services/dailyInterestService';
import {
  buildContractSettlementTxId,
  computeContractSchedule,
  type ContractAutoPayoutSummary,
} from '../services/contractPayoutService';
import type {
  AdminAuditAction,
  AdminAuditLogRecord,
  AdminUserRecord,
  CardTier,
  CskhChatImage,
  CskhChatMessage,
  DirectInboxMessage,
  DirectMessageKind,
  Gift,
  InterestLogRecord,
  InvestmentProject,
  InvestmentProjectInput,
  InvestmentRecord,
  Member,
  PersonalInfo,
  PointEntry,
  ProjectNotificationEventType,
  ReferralConfig,
  SignatureData,
} from '../types';

const STORAGE_KEY = 'vinclub_shared_state_v1';
const CHANNEL_NAME = 'vinclub-realtime-v1';

const EMPTY_FALLBACK_USER: AdminUserRecord = {
  id: '',
  fullName: 'Khách VinClub',
  username: '',
  phone: '',
  passwordMask: '',
  referralCode: '',
  registeredAt: '',
  memberCode: 'VC-GUEST',
  avatarUrl: null,
  points: 0,
  availableBalance: 0,
  info: {
    birthday: '',
    gender: '',
    phone: '',
    cccd: '',
    email: '',
    address: '',
    province: '',
    occupation: '',
  },
  infoLocked: false,
  hasWithdrawPin: false,
  kyc: {
    status: 'unverified',
    frontImage: null,
    backImage: null,
    submittedAt: null,
    approvedAt: null,
  },
  cards: [],
  vouchers: [],
  history: [],
  investments: [],
  signature: null,
  signedContractIds: [],
};

function nowTimeStr(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function nowDateTimeStr(date = new Date()): string {
  return `${todayIso()} ${nowTimeStr(date)}`;
}

function makeTxCode(prefix: 'NAP' | 'RUT' | 'ADM', date = new Date()): string {
  return `${prefix}-${String(date.getTime()).slice(-6)}`;
}

function parseRegisteredAtMs(registeredAt?: string): number {
  if (!registeredAt) return 0;
  const trimmed = registeredAt.trim();
  const isoLike = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[\sT](\d{2}):(\d{2}))?/);
  if (isoLike) {
    const [, y, m, d, hh = '00', mm = '00'] = isoLike;
    const ms = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : 0;
}

function buildWelcomeNotification(uid: string, now = new Date()): DirectInboxMessage {
  return {
    id: `dm-welcome-${uid}`,
    targetUserId: uid,
    kind: 'notification',
    title: 'VinClub chào mừng bạn đã gia nhập.',
    body: 'VinClub chào mừng bạn đã gia nhập.',
    sender: 'VinClub',
    date: todayIso(),
    time: nowTimeStr(now),
    createdAt: now.getTime(),
    readByUserIds: [],
  };
}

export interface WheelSpinRecord {
  id: number;
  label: string;
  time: string;
  kind: 'points' | 'voucher' | 'miss';
}

interface LuckyWheelDailyState {
  dayKey: string;
  dailyTopUpAmount: number;
  extraSpins: number;
  spinsUsed: number;
  history: WheelSpinRecord[];
}

function getLocalDayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function msUntilNextMidnight(): number {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 50);
  return Math.max(1000, next.getTime() - now.getTime());
}

function createFreshWheelState(dayKey = getLocalDayKey()): LuckyWheelDailyState {
  return {
    dayKey,
    dailyTopUpAmount: 0,
    extraSpins: 0,
    spinsUsed: 0,
    history: [],
  };
}

function normalizeProjectRecord(project: InvestmentProject, index: number): InvestmentProject {
  const rateNum =
    typeof project.profitRateNum === 'number' &&
    Number.isFinite(project.profitRateNum) &&
    project.profitRateNum > 0
      ? project.profitRateNum
      : parseProfitRateNum(project.profitRate);
  const durationMinutes =
    typeof project.durationMinutes === 'number' &&
    Number.isFinite(project.durationMinutes) &&
    project.durationMinutes >= 1
      ? Math.round(project.durationMinutes)
      : typeof project.durationDays === 'number' &&
          Number.isFinite(project.durationDays) &&
          project.durationDays >= 1
        ? Math.round(project.durationDays)
        : 10;
  const rawDurationText = typeof project.durationText === 'string' ? project.durationText.trim() : '';
  const durationText =
    rawDurationText.length > 0 && /phút/i.test(rawDurationText)
      ? rawDurationText
      : `${durationMinutes} phút`;
  const minInvestmentRaw =
    typeof project.minInvestmentRaw === 'number' &&
    Number.isFinite(project.minInvestmentRaw) &&
    project.minInvestmentRaw > 0
      ? Math.round(project.minInvestmentRaw)
      : 20_000_000;
  const maxInvestmentRaw =
    typeof project.maxInvestmentRaw === 'number' &&
    Number.isFinite(project.maxInvestmentRaw) &&
    project.maxInvestmentRaw >= minInvestmentRaw
      ? Math.round(project.maxInvestmentRaw)
      : minInvestmentRaw * 100;

  return {
    ...project,
    profitRateNum: rateNum,
    profitRate: project.profitRate || formatProfitRateStr(rateNum),
    durationMinutes,
    durationDays: durationMinutes,
    durationText,
    minInvestmentRaw,
    minInvestmentText: project.minInvestmentText || formatMinInvestmentText(minInvestmentRaw),
    maxInvestmentRaw,
    image: resolveProjectImage(project.id, project.image, project.brand),
    panoramaImage: resolveProjectPanorama(project.id, project.panoramaImage),
    isOpen: project.isOpen !== false,
    sortOrder: typeof project.sortOrder === 'number' ? project.sortOrder : index,
    scheduledOpenAt:
      typeof project.scheduledOpenAt === 'number' && project.scheduledOpenAt > 0
        ? Math.round(project.scheduledOpenAt)
        : null,
    openedAt:
      typeof project.openedAt === 'number' && project.openedAt > 0
        ? Math.round(project.openedAt)
        : null,
    autoCloseAt:
      typeof project.autoCloseAt === 'number' && project.autoCloseAt > 0
        ? Math.round(project.autoCloseAt)
        : null,
    autoNotifyOnToggle:
      typeof project.autoNotifyOnToggle === 'boolean' ? project.autoNotifyOnToggle : false,
    lastAutoEventKey:
      typeof project.lastAutoEventKey === 'string' && project.lastAutoEventKey.length > 0
        ? project.lastAutoEventKey
        : undefined,
  };
}

function slugifyProjectId(brand: string, name: string): string {
  const ascii = `${brand}-${name}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = String(Date.now()).slice(-6);
  return sanitizeId(`${ascii || 'goi-du-an'}-${suffix}`, 'proj');
}

function normalizeState(raw: unknown): VinClubSharedState {
  const fallback = createInitialSharedState();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<VinClubSharedState>;
  if (obj.currency !== 'VND') return fallback;
  const deletedUserIds = Array.isArray(obj.deletedUserIds)
    ? Array.from(
        new Set(
          obj.deletedUserIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0),
        ),
      ).slice(-500)
    : [];
  const deletedUserSet = new Set(deletedUserIds);
  const rawUsers = Array.isArray(obj.users)
    ? obj.users.filter((u) => u && typeof u.id === 'string' && !deletedUserSet.has(u.id))
    : fallback.users.filter((u) => !deletedUserSet.has(u.id));
  const users = rawUsers.map((u) => {
    const safePoints =
      typeof u.points === 'number' && Number.isFinite(u.points)
        ? Math.max(0, Math.floor(u.points))
        : typeof u.availableBalance === 'number' && Number.isFinite(u.availableBalance)
          ? Math.max(0, Math.floor(u.availableBalance))
          : 0;
    return {
      ...u,
      points: safePoints,
      availableBalance: safePoints,
      dailyInterestEnabled: u.dailyInterestEnabled === true,
      interestLogs: Array.isArray(u.interestLogs) ? u.interestLogs : [],
    };
  });
  const activeExists = users.some((u) => u.id === obj.activeUserId);

  const projectsInitialized = Boolean(obj.projectsInitialized);
  const hasStoredProjects = Array.isArray(obj.projects) && (obj.projects.length > 0 || projectsInitialized);
  const rawProjects = hasStoredProjects ? (obj.projects as InvestmentProject[]) : fallback.projects;
  const rawStatuses =
    obj.projectStatuses && typeof obj.projectStatuses === 'object' ? obj.projectStatuses : {};

  let projects = rawProjects.map((p, idx) => {
    const normalized = normalizeProjectRecord(p, idx);
    const syncedOpen =
      !projectsInitialized && typeof rawStatuses[normalized.id] === 'boolean'
        ? rawStatuses[normalized.id]
        : normalized.isOpen !== false;
    return { ...normalized, isOpen: syncedOpen };
  });

  const fundPackagesSeeded = Boolean(obj.fundPackagesSeeded);
  if (!fundPackagesSeeded && !projects.some((p) => p.brand === 'Quỹ VinGroup')) {
    const existingIds = new Set(projects.map((p) => p.id));
    const missingFund = DEFAULT_PROJECTS.filter(
      (p) => p.brand === 'Quỹ VinGroup' && !existingIds.has(p.id),
    ).map((p, i) => {
      const norm = normalizeProjectRecord(p, projects.length + i);
      return { ...norm, isOpen: norm.isOpen !== false };
    });
    projects = [...projects, ...missingFund];
  }

  const projectStatuses: Record<string, boolean> = {
    ...(projectsInitialized ? {} : buildDefaultProjectStatuses(projects)),
    ...rawStatuses,
  };
  projects.forEach((p) => {
    projectStatuses[p.id] = p.isOpen !== false;
  });

  const sanitizeReplies = (list: unknown, defaults: string[]) => {
    if (!Array.isArray(list)) return [...defaults];
    const cleaned = list
      .filter((x): x is string => typeof x === 'string')
      .map((x) => x.trim().slice(0, 240))
      .filter((x) => x.length > 0);
    return cleaned.length > 0 ? cleaned : [...defaults];
  };

  const rawRef = obj.referralConfig;
  const normalizedRefCodes = Array.isArray(rawRef?.codes)
    ? Array.from(
        new Set(
          rawRef.codes
            .filter((x): x is string => typeof x === 'string')
            .map((x) => x.trim().toUpperCase().slice(0, 40))
            .filter((x) => x.length > 0),
        ),
      ).slice(0, 20)
    : [];
  const referralConfig: ReferralConfig = {
    codes:
      normalizedRefCodes.length > 0 ? normalizedRefCodes : [...DEFAULT_REFERRAL_CONFIG.codes],
    required: typeof rawRef?.required === 'boolean' ? rawRef.required : DEFAULT_REFERRAL_CONFIG.required,
  };

  return {
    currency: 'VND',
    fundPackagesSeeded: true,
    activeUserId: activeExists && obj.activeUserId ? obj.activeUserId : (users[0]?.id ?? ''),
    users,
    deletedUserIds,
    projects,
    projectsInitialized,
    projectStatuses,
    cskhMessages: Array.isArray(obj.cskhMessages) ? obj.cskhMessages : fallback.cskhMessages,
    cskhUnreadByAdmin:
      obj.cskhUnreadByAdmin && typeof obj.cskhUnreadByAdmin === 'object'
        ? obj.cskhUnreadByAdmin
        : fallback.cskhUnreadByAdmin,
    cskhClearedAt:
      obj.cskhClearedAt && typeof obj.cskhClearedAt === 'object'
        ? obj.cskhClearedAt
        : {},
    deletedCskhMessageIds: Array.isArray(obj.deletedCskhMessageIds)
      ? obj.deletedCskhMessageIds.filter((x): x is string => typeof x === 'string').slice(-500)
      : [],
    customerCskhQuickReplies: sanitizeReplies(
      obj.customerCskhQuickReplies,
      DEFAULT_CUSTOMER_CSKH_QUICK_REPLIES,
    ),
    adminCskhQuickReplies: sanitizeReplies(
      obj.adminCskhQuickReplies,
      DEFAULT_ADMIN_CSKH_QUICK_REPLIES,
    ),
    referralConfig,
    adminAuditLogs: Array.isArray(obj.adminAuditLogs) ? obj.adminAuditLogs.slice(0, 120) : [],
    directMessages: Array.isArray(obj.directMessages) ? obj.directMessages : fallback.directMessages,
    adminPrefs:
      obj.adminPrefs && typeof obj.adminPrefs === 'object'
        ? (obj.adminPrefs as Record<string, unknown>)
        : null,
    userSettingsById:
      obj.userSettingsById && typeof obj.userSettingsById === 'object'
        ? obj.userSettingsById
        : {},
    wheelStateByUserId:
      obj.wheelStateByUserId && typeof obj.wheelStateByUserId === 'object'
        ? obj.wheelStateByUserId
        : {},
  };
}

function loadSharedState(): VinClubSharedState {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      const initial = createInitialSharedState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(saved) as Partial<VinClubSharedState>;
    if (!parsed || parsed.currency !== 'VND') {
      const initial = createInitialSharedState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const restored = normalizeState(parsed);
    return { ...restored, cskhMessages: recoverInterruptedCskh(restored.cskhMessages) };
  } catch {
    return createInitialSharedState();
  }
}

const ADMIN_LOCAL_SESSION_KEY = 'vinclub.admin.local_session.v1';
const SUPER_ADMIN_SESSION_KEY = 'vinclub.super_admin.session.v1';

function readPersistedAdminSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const rawSuper = window.sessionStorage.getItem(SUPER_ADMIN_SESSION_KEY);
    if (rawSuper) {
      const parsed = JSON.parse(rawSuper) as { role?: string; username?: string };
      if (parsed.role === SUPER_ADMIN_ROLE && isSuperAdminUsername(parsed.username ?? '')) {
        return true;
      }
    }
    return window.sessionStorage.getItem(ADMIN_LOCAL_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistedAdminSession(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.sessionStorage.setItem(ADMIN_LOCAL_SESSION_KEY, '1');
      window.sessionStorage.setItem(
        SUPER_ADMIN_SESSION_KEY,
        JSON.stringify({
          role: SUPER_ADMIN_ROLE,
          username: SUPER_ADMIN_USERNAME,
          grantedAt: Date.now(),
        }),
      );
    } else {
      window.sessionStorage.removeItem(ADMIN_LOCAL_SESSION_KEY);
      window.sessionStorage.removeItem(SUPER_ADMIN_SESSION_KEY);
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

/** Trạng thái tài khoản & hệ thống dùng chung, đồng bộ thời gian thực đa thiết bị (Supabase Cloud + BroadcastChannel + localStorage). */
export function useAccount() {
  const [shared, setShared] = useState<VinClubSharedState>(() => loadSharedState());
  const sharedRef = useRef<VinClubSharedState>(shared);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const cloudRevisionRef = useRef<number>(0);
  const cloudPushTimerRef = useRef<number | null>(null);
  const cloudPushInFlightRef = useRef<Promise<void> | null>(null);
  const cloudDirtyRef = useRef<boolean>(false);

  const [isAuthenticated, setIsAuthenticated] = useState(() => readPersistedAdminSession());
  const [isLocalAdminSession, setIsLocalAdminSession] = useState(() =>
    readPersistedAdminSession(),
  );
  const isLocalAdminSessionRef = useRef<boolean>(isLocalAdminSession);
  useEffect(() => {
    isLocalAdminSessionRef.current = isLocalAdminSession;
  }, [isLocalAdminSession]);

  const [, setFocusedAdminUserId] = useState<string | null>(null);
  const processedProjectEventsRef = useRef<Set<string>>(new Set());
  const autoInterestCheckedRef = useRef<Set<string>>(new Set());

  const [settings, setSettings] = useState({
    notifyOffers: true,
    notifyTransactions: true,
    hideBalanceByDefault: false,
  });
  const [wheelState, setWheelState] = useState<LuckyWheelDailyState>(() => createFreshWheelState());

  const persistLocalSnapshot = useCallback((next: VinClubSharedState, broadcastLocal = true) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      try {
        const slim: VinClubSharedState = {
          ...next,
          cskhMessages: next.cskhMessages.slice(-40).map((m) => ({
            ...m,
            images: m.images
              ?.map((img) => ({
                ...img,
                url: img.url.length > 60_000 ? '' : img.url,
              }))
              .filter((img) => img.url.length > 0),
          })),
          users: next.users.map((u) => ({
            ...u,
            history: u.history.slice(0, 40).map((h) => ({
              ...h,
              receiptImage:
                h.receiptImage && h.receiptImage.length > 60_000 ? undefined : h.receiptImage,
            })),
          })),
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
      } catch {
        // Bỏ qua nếu trình duyệt khóa bộ nhớ cục bộ
      }
    }
    if (broadcastLocal) {
      try {
        channelRef.current?.postMessage({ type: 'SYNC_STATE', state: next });
      } catch {
        // Bỏ qua nếu kênh đã đóng
      }
    }
  }, []);

  const applyRemoteSnapshot = useCallback(
    (rawState: unknown, nextRevision?: number, persistToLocal = true) => {
      const incoming = normalizeState(rawState);
      const currentTabUid = sharedRef.current.activeUserId;
      const keepActiveId =
        currentTabUid && incoming.users.some((u) => u.id === currentTabUid)
          ? currentTabUid
          : incoming.activeUserId;
      const merged =
        keepActiveId === incoming.activeUserId
          ? incoming
          : { ...incoming, activeUserId: keepActiveId };
      sharedRef.current = merged;
      setShared(merged);
      if (typeof nextRevision === 'number' && nextRevision > 0) {
        cloudRevisionRef.current = Math.max(cloudRevisionRef.current, nextRevision);
      }
      if (persistToLocal) {
        persistLocalSnapshot(merged, true);
      }
    },
    [persistLocalSnapshot],
  );

  const pullLatestCloudStateNow = useCallback(
    async (forceFull = false): Promise<boolean> => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
      const since = forceFull ? 0 : cloudRevisionRef.current;
      const res = await pullCloudState(since);
      if (!res.ok) return false;
      if (res.changed && res.state && typeof res.revision === 'number' && res.revision > 0) {
        applyRemoteSnapshot(res.state, res.revision, true);
        return true;
      }
      if (typeof res.revision === 'number' && res.revision > cloudRevisionRef.current) {
        cloudRevisionRef.current = res.revision;
      }
      return false;
    },
    [applyRemoteSnapshot],
  );

  const flushCloudPushNow = useCallback(async (): Promise<boolean> => {
    if (cloudPushTimerRef.current !== null) {
      window.clearTimeout(cloudPushTimerRef.current);
      cloudPushTimerRef.current = null;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      cloudDirtyRef.current = true;
      return false;
    }
    if (cloudPushInFlightRef.current) {
      cloudDirtyRef.current = true;
      await cloudPushInFlightRef.current;
    }
    let pushed = false;
    const run = async () => {
      cloudDirtyRef.current = false;
      const res = await pushCloudState(
        sharedRef.current,
        cloudRevisionRef.current,
        isLocalAdminSessionRef.current,
      );
      if (res.ok && typeof res.revision === 'number') {
        pushed = true;
        cloudRevisionRef.current = Math.max(cloudRevisionRef.current, res.revision);
        if (res.state) {
          applyRemoteSnapshot(res.state, res.revision, true);
        }
      } else {
        cloudDirtyRef.current = true;
      }
    };
    const p = run().finally(() => {
      cloudPushInFlightRef.current = null;
    });
    cloudPushInFlightRef.current = p;
    await p;
    return pushed;
  }, [applyRemoteSnapshot]);

  const scheduleCloudPush = useCallback(() => {
    cloudDirtyRef.current = true;
    if (typeof window === 'undefined') return;
    if (cloudPushTimerRef.current !== null) {
      window.clearTimeout(cloudPushTimerRef.current);
    }
    cloudPushTimerRef.current = window.setTimeout(() => {
      cloudPushTimerRef.current = null;
      void flushCloudPushNow();
    }, 180);
  }, [flushCloudPushNow]);

  const syncActivityToCloud = useCallback(
    (_event?: unknown) => {
      void flushCloudPushNow();
    },
    [flushCloudPushNow],
  );

  // Đồng bộ liên tab theo thời gian thực qua BroadcastChannel & storage event + đồng bộ đa thiết bị qua Supabase Cloud
  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (event) => {
        if (event.data?.type === 'SYNC_STATE' && event.data.state) {
          applyRemoteSnapshot(event.data.state, undefined, false);
        }
      };
      channelRef.current = bc;
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        applyRemoteSnapshot(JSON.parse(event.newValue), undefined, false);
      } catch {
        // Bỏ qua dữ liệu không hợp lệ
      }
    };

    window.addEventListener('storage', onStorage);

    // 1. Khởi tạo đồng bộ đám mây ngay khi mở app trên bất kỳ thiết bị nào
    let cancelled = false;
    void (async () => {
      const res = await pullCloudState(0);
      if (cancelled) return;
      if (res.ok && res.changed && res.state && (res.revision ?? 0) > 0) {
        applyRemoteSnapshot(res.state, res.revision, true);
      } else if (res.ok && (!res.state || (res.revision ?? 0) === 0)) {
        // Lần đầu tiên khởi tạo đám mây -> đẩy trạng thái mặc định lên
        await flushCloudPushNow();
      }
    })();

    // 2. Polling nhẹ 1.5 giây khi tab đang mở (chỉ tải dữ liệu khi revision thay đổi)
    const pollTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (cloudDirtyRef.current) {
        void flushCloudPushNow();
        return;
      }
      void pullLatestCloudStateNow(false);
    }, 1_500);

    // 3. Kéo ngay lập tức khi quay lại app trên điện thoại hoặc vừa có mạng trở lại
    const onWake = () => {
      if (document.visibilityState === 'hidden') return;
      if (cloudDirtyRef.current) {
        void flushCloudPushNow();
      } else {
        void pullLatestCloudStateNow(false);
      }
    };
    window.addEventListener('focus', onWake);
    window.addEventListener('online', onWake);
    document.addEventListener('visibilitychange', onWake);

    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
      if (cloudPushTimerRef.current !== null) {
        window.clearTimeout(cloudPushTimerRef.current);
        cloudPushTimerRef.current = null;
      }
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onWake);
      window.removeEventListener('online', onWake);
      document.removeEventListener('visibilitychange', onWake);
      bc?.close();
      channelRef.current = null;
    };
  }, [applyRemoteSnapshot, flushCloudPushNow, pullLatestCloudStateNow]);

  // Đồng bộ cài đặt cá nhân của hội viên hiện tại từ dữ liệu đám mây khi đổi thiết bị
  useEffect(() => {
    const uid = shared.activeUserId;
    const synced = uid ? shared.userSettingsById?.[uid] : undefined;
    if (!synced) return;
    setSettings((prev) =>
      prev.notifyOffers === synced.notifyOffers &&
      prev.notifyTransactions === synced.notifyTransactions &&
      prev.hideBalanceByDefault === synced.hideBalanceByDefault
        ? prev
        : { ...synced },
    );
  }, [shared.activeUserId, shared.userSettingsById]);

  const commitShared = useCallback(
    (updater: (prev: VinClubSharedState) => VinClubSharedState) => {
      const next = normalizeState(updater(sharedRef.current));
      sharedRef.current = next;
      setShared(next);
      persistLocalSnapshot(next, true);
      scheduleCloudPush();
    },
    [persistLocalSnapshot, scheduleCloudPush],
  );

  const recordAdminAudit = useCallback(
    (payload: {
      action: AdminAuditAction | string;
      targetUserId?: string | null;
      targetLabel?: string | null;
      summary: string;
    }) => {
      const now = Date.now();
      const record: AdminAuditLogRecord = {
        id: `audit-${now}-${Math.random().toString(36).slice(2, 6)}`,
        action: payload.action,
        actorName: SUPER_ADMIN_DISPLAY_NAME,
        actorEmail: `${SUPER_ADMIN_USERNAME}@superadmin.vinclub`,
        targetUserId: payload.targetUserId ?? null,
        targetLabel: payload.targetLabel ?? null,
        summary: payload.summary.slice(0, 500),
        timestamp: now,
      };
      commitShared((prev) => ({
        ...prev,
        adminAuditLogs: [record, ...prev.adminAuditLogs].slice(0, 120),
      }));
    },
    [commitShared],
  );

  const updateActiveUser = useCallback(
    (updater: (user: AdminUserRecord) => AdminUserRecord) => {
      commitShared((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === prev.activeUserId ? updater(u) : u)),
      }));
    },
    [commitShared],
  );

  const activeUser = useMemo(
    () =>
      shared.users.find((u) => u.id === shared.activeUserId) ??
      shared.users[0] ??
      EMPTY_FALLBACK_USER,
    [shared.users, shared.activeUserId],
  );

  // Đảm bảo mỗi người dùng (đặc biệt tài khoản đăng ký mới) luôn có trạng thái vòng quay riêng bắt đầu từ 0.
  useEffect(() => {
    setWheelState(createFreshWheelState());
  }, [shared.activeUserId]);

  const recoverFailedCskhMessage = useCallback(
    (uid: string, messageId: string, from: CskhChatMessage['from']) => {
      const failed = sharedRef.current.cskhMessages.find(
        (m) =>
          m.id === messageId && m.userId === uid && m.from === from && m.delivery === 'failed',
      );
      if (!failed) return;
      const now = new Date();
      const clearFloor = from === 'user' ? readCskhAutoClearState(uid).clearedBeforeMs : 0;
      const msgTimestamp = Math.max(now.getTime(), clearFloor + 1);
      const next: CskhChatMessage = {
        ...failed,
        timestamp: msgTimestamp,
        timeLabel: nowTimeStr(now),
        delivery: undefined,
      };
      commitShared((prev) => ({
        ...prev,
        cskhMessages: [...prev.cskhMessages.filter((m) => m.id !== messageId), next],
      }));
    },
    [commitShared],
  );

  const refreshWheelState = useCallback(async () => {
    const today = getLocalDayKey();
    setWheelState((prev) => (prev.dayKey === today ? prev : createFreshWheelState(today)));
  }, []);

  // Tự động làm mới vòng quay may mắn sau 00:00 hàng ngày (theo giờ địa phương).
  useEffect(() => {
    const syncDay = () => {
      const today = getLocalDayKey();
      setWheelState((prev) => (prev.dayKey === today ? prev : createFreshWheelState(today)));
    };
    const timer = window.setTimeout(() => {
      syncDay();
    }, msUntilNextMidnight());
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncDay();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [wheelState.dayKey]);

  // Động cơ tự động theo dõi lịch hẹn mở dự án và tự động đóng sau 30 phút (dựa trên UTC epoch ms).
  const hasTimedProjects = useMemo(
    () =>
      shared.projects.some(
        (p) =>
          (typeof p.scheduledOpenAt === 'number' && p.scheduledOpenAt > 0) ||
          (p.isOpen !== false && typeof p.autoCloseAt === 'number' && p.autoCloseAt > 0),
      ),
    [shared.projects],
  );

  useEffect(() => {
    if (!hasTimedProjects) return undefined;

    const processDueTransitions = () => {
      const now = Date.now();
      const currentProjects = sharedRef.current.projects;
      const toOpen: Array<{
        project: InvestmentProject;
        openedAt: number;
        autoCloseAt: number;
        eventKey: string;
      }> = [];
      const toClose: Array<{
        project: InvestmentProject;
        closedAt: number;
        openedAt: number | null;
        eventKey: string;
      }> = [];

      for (const project of currentProjects) {
        const sched =
          typeof project.scheduledOpenAt === 'number' && project.scheduledOpenAt > 0
            ? project.scheduledOpenAt
            : null;
        const autoClose =
          typeof project.autoCloseAt === 'number' && project.autoCloseAt > 0
            ? project.autoCloseAt
            : null;

        if (sched !== null && now >= sched) {
          const targetAutoClose = sched + AUTO_CLOSE_DURATION_MS;
          if (now < targetAutoClose) {
            const eventKey = `open_${project.id}_${Math.floor(sched / 1000)}`;
            if (!processedProjectEventsRef.current.has(eventKey)) {
              processedProjectEventsRef.current.add(eventKey);
              toOpen.push({
                project,
                openedAt: sched,
                autoCloseAt: targetAutoClose,
                eventKey,
              });
            }
          } else {
            const eventKey = `close_${project.id}_${Math.floor(targetAutoClose / 1000)}`;
            if (!processedProjectEventsRef.current.has(eventKey)) {
              processedProjectEventsRef.current.add(eventKey);
              toClose.push({
                project,
                closedAt: targetAutoClose,
                openedAt: sched,
                eventKey,
              });
            }
          }
          continue;
        }

        if (project.isOpen !== false && autoClose !== null && now >= autoClose) {
          const eventKey = `close_${project.id}_${Math.floor(autoClose / 1000)}`;
          if (!processedProjectEventsRef.current.has(eventKey)) {
            processedProjectEventsRef.current.add(eventKey);
            toClose.push({
              project,
              closedAt: autoClose,
              openedAt: project.openedAt ?? null,
              eventKey,
            });
          }
        }
      }

      if (toOpen.length === 0 && toClose.length === 0) return;

      const openMap = new Map(toOpen.map((item) => [item.project.id, item]));
      const closeMap = new Map(toClose.map((item) => [item.project.id, item]));

      commitShared((prev) => {
        const nextStatuses = { ...prev.projectStatuses };
        const nextProjects = prev.projects.map((p) => {
          const openItem = openMap.get(p.id);
          if (openItem) {
            nextStatuses[p.id] = true;
            return {
              ...p,
              isOpen: true,
              scheduledOpenAt: null,
              openedAt: openItem.openedAt,
              autoCloseAt: openItem.autoCloseAt,
              lastAutoEventKey: openItem.eventKey,
            };
          }
          const closeItem = closeMap.get(p.id);
          if (closeItem) {
            nextStatuses[p.id] = false;
            return {
              ...p,
              isOpen: false,
              scheduledOpenAt: null,
              openedAt: closeItem.openedAt,
              autoCloseAt: null,
              lastAutoEventKey: closeItem.eventKey,
            };
          }
          return p;
        });

        return {
          ...prev,
          projectsInitialized: true,
          projects: nextProjects,
          projectStatuses: nextStatuses,
        };
      });
    };

    processDueTransitions();
    const timer = window.setInterval(processDueTransitions, 1000);
    return () => window.clearInterval(timer);
  }, [hasTimedProjects, commitShared]);

  const [isRealtimeOnline, setIsRealtimeOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  const [isPageVisible, setIsPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );
  const [cskhClearedBeforeMs, setCskhClearedBeforeMs] = useState<number>(() =>
    readCskhAutoClearState(activeUser.id).clearedBeforeMs,
  );
  const cskhChatOpenRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onOnline = () => setIsRealtimeOnline(true);
    const onOffline = () => setIsRealtimeOnline(false);
    const onVisibility = () => setIsPageVisible(document.visibilityState === 'visible');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Kiểm tra mốc xóa 1 chiều tin nhắn CSKH phía người dùng (sau 10 phút rời khung chat)
  useEffect(() => {
    const uid = activeUser.id;
    const checkNow = () => {
      const { state } = evaluateCskhAutoClear(uid);
      setCskhClearedBeforeMs(state.clearedBeforeMs);
    };
    checkNow();
    const timer = window.setInterval(() => {
      if (!cskhChatOpenRef.current) {
        checkNow();
      }
    }, 15_000);
    const onStorage = (event: StorageEvent) => {
      if (event.key === `vinclub_cskh_user_clear_v1_${uid}`) {
        setCskhClearedBeforeMs(readCskhAutoClearState(uid).clearedBeforeMs);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', onStorage);
    };
  }, [activeUser.id]);

  const notifyCskhOpenChange = useCallback(
    (isOpen: boolean) => {
      const uid = activeUser.id;
      const wasOpen = cskhChatOpenRef.current;
      cskhChatOpenRef.current = isOpen;
      if (isOpen) {
        const { state } = markUserEnteredCskh(uid);
        setCskhClearedBeforeMs(state.clearedBeforeMs);
      } else if (wasOpen) {
        const next = markUserLeftCskh(uid);
        setCskhClearedBeforeMs(next.clearedBeforeMs);
      }
    },
    [activeUser.id],
  );

  const userDirectMessages = useMemo(() => {
    const regMs = parseRegisteredAtMs(activeUser.registeredAt);
    const isSeedDemoUser = activeUser.id === 'u-nam' || activeUser.id === 'u-linh' || activeUser.id === 'u-hung';
    return shared.directMessages.filter((m) => {
      if (m.targetUserId === activeUser.id) return true;
      if (m.targetUserId !== 'all') return false;
      if (!isSeedDemoUser && m.id.startsWith('dm-seed-')) return false;
      // Chỉ hiển thị thông báo chung phát sinh TỪ SAU thời điểm hội viên đăng ký
      if (!isSeedDemoUser && regMs > 0 && m.createdAt < regMs - 60_000) return false;
      return true;
    });
  }, [shared.directMessages, activeUser.id, activeUser.registeredAt]);

  const unreadNotificationCount = useMemo(
    () =>
      userDirectMessages.filter(
        (m) => m.kind === 'notification' && !m.readByUserIds.includes(activeUser.id),
      ).length,
    [userDirectMessages, activeUser.id],
  );

  const unreadInboxCount = useMemo(
    () =>
      userDirectMessages.filter(
        (m) => m.kind === 'inbox' && !m.readByUserIds.includes(activeUser.id),
      ).length,
    [userDirectMessages, activeUser.id],
  );

  const totalUnreadDirect = unreadNotificationCount + unreadInboxCount;

  // Phía người dùng: tự động ẩn (xóa 1 chiều) mọi tin nhắn CSKH cũ nếu đã rời khung chat quá 10 phút.
  // Phía Quản trị viên (admin.cskhMessages) vẫn giữ nguyên 100% lịch sử.
  const userCskhMessages = useMemo(
    () =>
      shared.cskhMessages.filter(
        (m) =>
          m.userId === activeUser.id &&
          m.timestamp > cskhClearedBeforeMs &&
          !(m.from === 'admin' && m.delivery),
      ),
    [shared.cskhMessages, activeUser.id, cskhClearedBeforeMs],
  );

  const {
    points: _points,
    avatarUrl: _avatarUrl,
    unread: _unread,
    tier: _tier,
    name: _name,
    memberCode: _mc,
    ...profile
  } = baseMember;

  const availableBalance = Math.max(0, Math.floor(activeUser.points));
  const lockedProjectBalance = useMemo(() => {
    const computed = computeLockedProjectBalance(activeUser.investments);
    if (computed > 0) return computed;
    return typeof activeUser.lockedProjectBalance === 'number' &&
      Number.isFinite(activeUser.lockedProjectBalance)
      ? Math.max(0, Math.floor(activeUser.lockedProjectBalance))
      : 0;
  }, [activeUser.investments, activeUser.lockedProjectBalance]);

  const interestLogs = useMemo(
    () => activeUser.interestLogs ?? [],
    [activeUser.interestLogs],
  );

  const totalProfitAccumulated = useMemo(() => {
    const paidFromLogs = interestLogs
      .filter((l) => l.status === 'paid')
      .reduce((sum, l) => sum + l.amount, 0);
    const stored =
      typeof activeUser.totalProfitAccumulated === 'number' &&
      Number.isFinite(activeUser.totalProfitAccumulated)
        ? Math.max(0, Math.floor(activeUser.totalProfitAccumulated))
        : 0;
    return Math.max(stored, paidFromLogs);
  }, [activeUser.totalProfitAccumulated, interestLogs]);

  const lastInterestDate = activeUser.lastInterestDate ?? interestLogs[0]?.date ?? null;

  // Đồng bộ trạng thái hoạt động trực tuyến (sáng đèn avatar) theo thời gian thực khi hội viên mở ứng dụng
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (!isAuthenticated || !activeUser.id || activeUser.accountLocked) return undefined;
    if (window.location.pathname.startsWith('/admin')) return undefined;

    const uid = activeUser.id;

    const publishPresence = (online: boolean) => {
      const now = Date.now();
      commitShared((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === uid ? { ...u, isOnline: online, lastActiveAt: now } : u,
        ),
      }));
    };

    const initiallyActive =
      document.visibilityState === 'visible' && (typeof navigator === 'undefined' || navigator.onLine);
    publishPresence(initiallyActive);

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        publishPresence(true);
      }
    }, 120_000);

    const handleVisibility = () => {
      const active = document.visibilityState === 'visible' && navigator.onLine;
      publishPresence(active);
    };
    const handleOnline = () => {
      if (document.visibilityState === 'visible') {
        publishPresence(true);
      }
    };
    const handleOffline = () => publishPresence(false);
    const handlePageHide = () => publishPresence(false);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('pagehide', handlePageHide);
      publishPresence(false);
    };
  }, [isAuthenticated, activeUser.id, activeUser.accountLocked, commitShared]);

  // Tự động kiểm tra tại/sau 09:00 sáng (Asia/Ho_Chi_Minh) cho hội viên được Admin bật tính lãi 09:00
  // (kiểm tra ngay khi vào app và mỗi 60 giây để tự động cộng ngay khi đồng hồ điểm 09:00).
  useEffect(() => {
    if (!isAuthenticated || !activeUser.id) return undefined;
    if (activeUser.dailyInterestEnabled !== true) return undefined;
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
      return undefined;
    }

    const uid = activeUser.id;
    const runCheck = () => {
      const now = new Date();
      const vn = getVietnamTimeInfo(now);
      if (!vn.isAfterCutoff) return;
      const current = sharedRef.current.users.find((u) => u.id === uid);
      if (!current || current.dailyInterestEnabled !== true) return;
      if (current.points <= 0 || current.lastInterestDate === vn.dateKey) return;

      const checkKey = `${uid}_${vn.dateKey}`;
      if (autoInterestCheckedRef.current.has(checkKey)) return;
      autoInterestCheckedRef.current.add(checkKey);

      commitShared((prev) => {
        const addedNotices: DirectInboxMessage[] = [];
        let changed = false;
        const nextUsers = prev.users.map((u) => {
          if (u.id !== uid) return u;
          const outcome = applyDailyInterestToUserRecord(u, {
            now,
            dateKey: vn.dateKey,
            triggeredBy: 'member_sync',
            forceBeforeCutoff: false,
          });
          if (outcome.changed) changed = true;
          if (outcome.notice) addedNotices.push(outcome.notice);
          return outcome.user;
        });
        if (!changed) return prev;
        return {
          ...prev,
          users: nextUsers,
          directMessages:
            addedNotices.length > 0
              ? [...addedNotices, ...prev.directMessages]
              : prev.directMessages,
        };
      });
    };

    runCheck();
    const timer = window.setInterval(runCheck, 60_000);
    return () => window.clearInterval(timer);
  }, [
    isAuthenticated,
    activeUser.id,
    activeUser.dailyInterestEnabled,
    availableBalance,
    lastInterestDate,
    commitShared,
  ]);

  // Admin: tự động chốt lãi 09:00 sáng (Asia/Ho_Chi_Minh) cho toàn bộ hội viên đang bật công tắc tính lãi.
  useEffect(() => {
    if (!isLocalAdminSession) return undefined;

    const runAdminScheduledInterest = () => {
      const now = new Date();
      const vn = getVietnamTimeInfo(now);
      if (!vn.isAfterCutoff) return;

      const hasPending = sharedRef.current.users.some(
        (u) =>
          u.dailyInterestEnabled === true &&
          u.points > 0 &&
          u.lastInterestDate !== vn.dateKey,
      );
      if (!hasPending) return;

      commitShared((prev) => {
        const outcome = applyDailyInterestBatch(prev.users, {
          now,
          dateKey: vn.dateKey,
          triggeredBy: 'cron',
          forceBeforeCutoff: false,
        });
        if (!outcome.changed) return prev;
        return {
          ...prev,
          users: outcome.users,
          directMessages:
            outcome.notices.length > 0
              ? [...outcome.notices, ...prev.directMessages]
              : prev.directMessages,
        };
      });
    };

    runAdminScheduledInterest();
    const timer = window.setInterval(runAdminScheduledInterest, 60_000);
    return () => window.clearInterval(timer);
  }, [isLocalAdminSession, shared.users, commitShared]);

  // Tự động tính toán và hoàn trả gốc + lãi đúng theo bản hợp đồng khi đến ngày đáo hạn (GMT+7).
  const settleMaturedContractsLocal = useCallback(
    (onlyUserId?: string): { settledCount: number; totalPrincipal: number; totalProfit: number } => {
      const now = new Date();
      const vn = getVietnamTimeInfo(now);
      let settledCount = 0;
      let totalPrincipal = 0;
      let totalProfit = 0;

      commitShared((prev) => {
        let changed = false;
        const addedNotices: DirectInboxMessage[] = [];

        const nextUsers = prev.users.map((u) => {
          if (onlyUserId && u.id !== onlyUserId) return u;

          const existingTxIds = new Set(u.history.map((h) => h.id));
          let userChanged = false;
          let nextPoints = u.points;
          let nextTotalProfit = Math.max(0, Math.floor(u.totalProfitAccumulated ?? 0));
          const addedEntries: PointEntry[] = [];

          const nextInvestments = u.investments.map((inv) => {
            if (inv.status !== 'active') return inv;
            const schedule = computeContractSchedule(inv, now);
            if (!schedule.isMatured) return inv;

            const txId = buildContractSettlementTxId(inv.id);
            if (existingTxIds.has(txId)) return inv;

            userChanged = true;
            changed = true;
            settledCount += 1;
            totalPrincipal += schedule.principal;
            totalProfit += schedule.expectedProfit;
            nextPoints += schedule.totalMaturityPayout;
            nextTotalProfit += schedule.expectedProfit;

            addedEntries.push({
              id: txId,
              txCode: inv.contractCode,
              kind: 'other',
              status: 'completed',
              title: `Tự động trả gốc & lãi hợp đồng ${inv.contractCode}`,
              date: vn.dateKey,
              time: vn.timeLabel,
              points: schedule.totalMaturityPayout,
              vndAmount: schedule.totalMaturityPayout,
              channel: `${inv.brand} · ${inv.projectName}`,
              note: `Trả đúng hợp đồng (${inv.profitRateStr}): gốc ${formatVnd(schedule.principal)} + lãi ${formatVnd(schedule.expectedProfit)} = +${formatVnd(schedule.totalMaturityPayout)}`,
            });

            const autoSms = formatBalanceAlertMessage({
              fullName: u.fullName,
              cards: u.cards,
              phone: u.phone,
              memberCode: u.memberCode,
              userId: u.id,
              deltaVnd: schedule.totalMaturityPayout,
              newBalanceVnd: nextPoints,
              date: now,
              refAction: 'VINCLUB chuyen tien',
              seedKey: inv.contractCode || inv.id,
            });
            addedNotices.push({
              id: `dm-auto-${inv.id}`,
              kind: 'notification',
              targetUserId: u.id,
              targetUserName: u.fullName,
              title: autoSms.title,
              body: autoSms.body,
              sender: 'VinClub · Biến động số dư',
              createdAt: now.getTime(),
              date: vn.dateKey,
              time: vn.timeLabel,
              readByUserIds: [],
            });

            return {
              ...inv,
              status: 'completed' as const,
              reconciliationStatus: 'reconciled' as const,
              settledAt: now.getTime(),
            };
          });

          if (!userChanged) return u;
          const nextLocked = computeLockedProjectBalance(nextInvestments);
          return {
            ...u,
            points: nextPoints,
            availableBalance: nextPoints,
            lockedProjectBalance: nextLocked,
            totalProfitAccumulated: nextTotalProfit,
            history: [...addedEntries, ...u.history],
            investments: nextInvestments,
          };
        });

        if (!changed) return prev;
        return {
          ...prev,
          users: nextUsers,
          directMessages: [...addedNotices, ...prev.directMessages],
        };
      });

      return { settledCount, totalPrincipal, totalProfit };
    },
    [commitShared],
  );

  useEffect(() => {
    const runAutoContractSettlements = () => {
      if (isLocalAdminSession) {
        settleMaturedContractsLocal();
        return;
      }
      if (!isAuthenticated) return;
      const currentUid = sharedRef.current.activeUserId;
      if (currentUid) {
        settleMaturedContractsLocal(currentUid);
      }
    };

    runAutoContractSettlements();
    const timer = window.setInterval(runAutoContractSettlements, 10_000);
    return () => window.clearInterval(timer);
  }, [
    isAuthenticated,
    isLocalAdminSession,
    activeUser.id,
    activeUser.investments,
    shared.users,
    settleMaturedContractsLocal,
  ]);

  const effectiveTier: CardTier =
    activeUser.tierLockedByAdmin && activeUser.tier
      ? activeUser.tier
      : seed.getTierForPoints(availableBalance);

  const member: Member = {
    ...profile,
    memberCode: activeUser.memberCode,
    name: activeUser.fullName,
    avatarUrl: activeUser.avatarUrl,
    tier: effectiveTier,
    balance: formatVnd(availableBalance),
    vouchers: activeUser.vouchers.reduce((sum, v) => sum + v.quantity, 0),
    unread: totalUnreadDirect > 0 ? String(totalUnreadDirect) : '0',
  };

  const milestoneSpins = seed.getDailySpinsForTopUp(wheelState.dailyTopUpAmount);
  const availableSpins = Math.max(0, milestoneSpins + wheelState.extraSpins - wheelState.spinsUsed);
  const luckyWheel = {
    dayKey: wheelState.dayKey,
    dailyTopUpAmount: wheelState.dailyTopUpAmount,
    milestoneSpins,
    extraSpins: wheelState.extraSpins,
    spinsUsed: wheelState.spinsUsed,
    availableSpins,
    history: wheelState.history,
  };

  const settleMyDailyInterest = async (): Promise<SingleUserDailyInterestResult> => {
    const now = new Date();
    const vn = getVietnamTimeInfo(now);
    const uid = activeUser.id;
    let captured: SingleUserDailyInterestResult | null = null;

    commitShared((prev) => {
      const addedNotices: DirectInboxMessage[] = [];
      let changed = false;
      const nextUsers = prev.users.map((u) => {
        if (u.id !== uid) return u;
        const outcome = applyDailyInterestToUserRecord(u, {
          now,
          dateKey: vn.dateKey,
          triggeredBy: 'member_sync',
          forceBeforeCutoff: false,
        });
        captured = outcome.result;
        if (outcome.changed) changed = true;
        if (outcome.notice) addedNotices.push(outcome.notice);
        return outcome.user;
      });
      if (!changed) return prev;
      return {
        ...prev,
        users: nextUsers,
        directMessages:
          addedNotices.length > 0
            ? [...addedNotices, ...prev.directMessages]
            : prev.directMessages,
      };
    });

    return (
      captured ?? {
        uid,
        dateKey: vn.dateKey,
        idempotencyKey: `${uid}_${vn.dateKey}`,
        status: 'skipped',
        baseBalance: availableBalance,
        rate: 0,
        amount: 0,
        reason: 'Không tìm thấy hồ sơ hội viên.',
      }
    );
  };

  const isSuperAdmin = isLocalAdminSession;
  const isAdminAccess = isSuperAdmin;
  const adminRole: AccountAuthorityRole = isSuperAdmin ? SUPER_ADMIN_ROLE : 'member';
  const adminUsername = isSuperAdmin ? SUPER_ADMIN_USERNAME : null;
  const canChangePassword = Boolean(activeUser.passwordHash);

  return {
    authReady: true,
    firebaseUser: null,
    isAuthenticated,
    isFirebaseAdmin: false,
    isLocalAdminSession,
    isSuperAdmin,
    isAdminAccess,
    adminRole,
    adminUsername,
    superAdminPermissions: isSuperAdmin ? SUPER_ADMIN_PERMISSIONS : [],
    canChangePassword,
    isFirebaseSyncedUser: false,
    signInWithGoogle: async () => undefined,
    signOutFirebase: async () => undefined,
    logoutAccount: async () => {
      const uid = activeUser.id;
      const now = Date.now();
      if (uid) {
        commitShared((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === uid ? { ...u, isOnline: false, lastActiveAt: now } : u,
          ),
        }));
      }
      writePersistedAdminSession(false);
      setIsAuthenticated(false);
      setIsLocalAdminSession(false);
      setWheelState(createFreshWheelState());
    },

    activeUserId: activeUser.id,
    isMemberActive: isAuthenticated && isRealtimeOnline && isPageVisible && !activeUser.accountLocked,
    member,
    tierLockedByAdmin: Boolean(activeUser.tierLockedByAdmin),
    accountLocked: Boolean(activeUser.accountLocked),
    accountLockReason: activeUser.accountLockReason ?? null,
    withdrawLocked: Boolean(activeUser.withdrawLocked),
    withdrawLockReason: activeUser.withdrawLockReason ?? null,
    info: activeUser.info,
    infoLocked: activeUser.infoLocked,
    cards: activeUser.cards,
    hasWithdrawPin: activeUser.hasWithdrawPin,
    hasWithdrawPinHash: Boolean(activeUser.withdrawPinHash && activeUser.withdrawPinHash.length === 64),
    verifyWithdrawPin: (pin: string) => verifyWithdrawPinHash(pin, activeUser.withdrawPinHash),
    kyc: activeUser.kyc,
    signature: activeUser.signature,
    signedContractIds: activeUser.signedContractIds,
    notificationsRead: unreadNotificationCount === 0,
    settings,
    luckyWheel,
    points: availableBalance,
    availableBalance,
    lockedProjectBalance,
    totalProfitAccumulated,
    lastInterestDate,
    interestLogs,
    settleMyDailyInterest,
    vouchers: activeUser.vouchers,
    history: activeUser.history,
    investments: activeUser.investments,
    projects: shared.projects,
    projectStatuses: shared.projectStatuses,
    cskhMessages: userCskhMessages,
    cskhQuickReplies: shared.customerCskhQuickReplies,
    notifyCskhOpenChange,
    isRealtimeOnline,
    referralConfig: shared.referralConfig,
    directMessages: userDirectMessages,
    unreadNotificationCount,
    unreadInboxCount,

    signInboxContract: async (
      messageId: string,
      signatureDataUrl: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const uid = sharedRef.current.activeUserId;
      const currentUser = sharedRef.current.users.find((u) => u.id === uid);
      const targetMsg = sharedRef.current.directMessages.find((m) => m.id === messageId);
      if (!currentUser || !targetMsg) {
        return { ok: false, error: 'Không tìm thấy văn bản hợp đồng trong hòm thư.' };
      }
      if (currentUser.accountLocked) {
        return { ok: false, error: 'Tài khoản đang bị tạm khóa, không thể ký hợp đồng.' };
      }
      if (!targetMsg.requiresSignature) {
        return { ok: false, error: 'Thư này không yêu cầu ký điện tử.' };
      }
      if (targetMsg.contractStatus === 'signed') {
        return { ok: true };
      }
      const cleanSig = signatureDataUrl.trim();
      if (!cleanSig || cleanSig.length > 180_000) {
        return { ok: false, error: 'Chữ ký điện tử chưa hợp lệ hoặc quá lớn.' };
      }
      const signedAt = Date.now();
      const contractRefId = targetMsg.contractCode || targetMsg.id;

      commitShared((prev) => ({
        ...prev,
        directMessages: prev.directMessages.map((m) =>
          m.id === messageId
            ? {
                ...m,
                contractStatus: 'signed' as const,
                signedAt,
                signedByUserId: uid,
                signedByName: currentUser.fullName,
                signatureDataUrl: cleanSig,
                readByUserIds: m.readByUserIds.includes(uid)
                  ? m.readByUserIds
                  : [...m.readByUserIds, uid],
              }
            : m,
        ),
        users: prev.users.map((u) =>
          u.id === uid
            ? {
                ...u,
                signedContractIds: u.signedContractIds.includes(contractRefId)
                  ? u.signedContractIds
                  : [...u.signedContractIds, contractRefId],
              }
            : u,
        ),
      }));
      return { ok: true };
    },

    refreshWheelState,
    buyWheelSpin: async (): Promise<{ ok: boolean; error?: string }> => {
      const uid = sharedRef.current.activeUserId;
      const user = sharedRef.current.users.find((u) => u.id === uid);
      if (!user || user.accountLocked) {
        return { ok: false, error: 'Tài khoản đang bị tạm khóa.' };
      }
      if (user.points < 200_000) {
        return { ok: false, error: 'Cần tối thiểu 200.000 đ để đổi thêm lượt quay.' };
      }
      updateActiveUser((u) => {
        const nextPoints = u.points - 200_000;
        const entry: PointEntry = {
          id: `tieu-${Date.now()}`,
          title: 'Đổi thêm lượt Vòng quay may mắn',
          date: todayIso(),
          time: nowTimeStr(),
          points: -200_000,
          kind: 'other',
          status: 'completed',
          vndAmount: 200_000,
        };
        return {
          ...u,
          points: nextPoints,
          history: [entry, ...u.history],
        };
      });
      setWheelState((prev) => {
        const today = getLocalDayKey();
        const base = prev.dayKey === today ? prev : createFreshWheelState(today);
        return { ...base, extraSpins: base.extraSpins + 1 };
      });
      return { ok: true };
    },
    performServerWheelSpin: async (): Promise<
      | { ok: true; prizeIndex: number; syncAfterAnimation: () => void }
      | { ok: false; error: string }
    > => ({ ok: false, error: "LOCAL_MODE" }),
    consumeWheelSpin: () =>
      setWheelState((prev) => {
        const today = getLocalDayKey();
        const base = prev.dayKey === today ? prev : createFreshWheelState(today);
        const total = seed.getDailySpinsForTopUp(base.dailyTopUpAmount) + base.extraSpins;
        if (base.spinsUsed >= total) return base;
        return { ...base, spinsUsed: base.spinsUsed + 1 };
      }),
    addExtraWheelSpin: () =>
      setWheelState((prev) => {
        const today = getLocalDayKey();
        const base = prev.dayKey === today ? prev : createFreshWheelState(today);
        return { ...base, extraSpins: base.extraSpins + 1 };
      }),
    addWheelHistory: (record: WheelSpinRecord) => {
      setWheelState((prev) => {
        const today = getLocalDayKey();
        const base = prev.dayKey === today ? prev : createFreshWheelState(today);
        return { ...base, history: [record, ...base.history] };
      });
      const uid = sharedRef.current.activeUserId;
      const u = sharedRef.current.users.find((item) => item.id === uid);
      syncActivityToCloud({
        type: 'wheel_spin',
        userId: u?.id ?? uid,
        userName: u?.fullName,
        username: u?.username,
        phone: u?.phone,
        memberCode: u?.memberCode,
        extra: record.label,
      });
    },
    recordDailyTopUpAmount: (amount: number) =>
      setWheelState((prev) => {
        const today = getLocalDayKey();
        const base = prev.dayKey === today ? prev : createFreshWheelState(today);
        return { ...base, dailyTopUpAmount: base.dailyTopUpAmount + Math.max(0, amount) };
      }),
    updateSettings: (patch: Partial<typeof settings>) => {
      const uid = sharedRef.current.activeUserId;
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (uid) {
          commitShared((s) => ({
            ...s,
            userSettingsById: {
              ...(s.userSettingsById ?? {}),
              [uid]: next,
            },
          }));
        }
        return next;
      });
    },

    signContract: (id: string) => {
      const box: { current: string[] | null } = { current: null };
      const uid = sharedRef.current.activeUserId;
      updateActiveUser((u) => {
        const nextSigned = u.signedContractIds.includes(id)
          ? u.signedContractIds
          : [...u.signedContractIds, id];
        box.current = nextSigned;
        return { ...u, signedContractIds: nextSigned };
      });
      const u = sharedRef.current.users.find((item) => item.id === uid);
      syncActivityToCloud({
        type: 'sign_contract',
        userId: u?.id ?? uid,
        userName: u?.fullName,
        username: u?.username,
        phone: u?.phone,
        memberCode: u?.memberCode,
        refId: id,
        txCode: id,
      });
    },

    markDirectMessageRead: (messageId: string) => {
      const uid = sharedRef.current.activeUserId;
      commitShared((prev) => ({
        ...prev,
        directMessages: prev.directMessages.map((m) =>
          m.id === messageId && !m.readByUserIds.includes(prev.activeUserId)
            ? { ...m, readByUserIds: [...m.readByUserIds, prev.activeUserId] }
            : m,
        ),
      }));
    },

    markAllDirectMessagesRead: (kind?: DirectMessageKind) => {
      const uid = sharedRef.current.activeUserId;
      const toMark: string[] = [];
      commitShared((prev) => ({
        ...prev,
        directMessages: prev.directMessages.map((m) => {
          const matchesTarget = m.targetUserId === 'all' || m.targetUserId === prev.activeUserId;
          const matchesKind = !kind || m.kind === kind;
          if (matchesTarget && matchesKind && !m.readByUserIds.includes(prev.activeUserId)) {
            toMark.push(m.id);
            return { ...m, readByUserIds: [...m.readByUserIds, prev.activeUserId] };
          }
          return m;
        }),
      }));
    },

    markAllNotificationsRead: () => {
      const uid = sharedRef.current.activeUserId;
      const toMark: string[] = [];
      commitShared((prev) => ({
        ...prev,
        directMessages: prev.directMessages.map((m) => {
          const matchesTarget = m.targetUserId === 'all' || m.targetUserId === prev.activeUserId;
          if (matchesTarget && !m.readByUserIds.includes(prev.activeUserId)) {
            toMark.push(m.id);
            return { ...m, readByUserIds: [...m.readByUserIds, prev.activeUserId] };
          }
          return m;
        }),
      }));
    },

    saveSignature: (data: SignatureData) =>
      updateActiveUser((u) => ({ ...u, signature: data })),

    clearSignature: () =>
      updateActiveUser((u) => ({ ...u, signature: null })),

    submitKyc: (images: { frontImage: string; backImage: string }) => {
      const uid = sharedRef.current.activeUserId;
      const submittedAt = Date.now();
      updateActiveUser((u) => ({
        ...u,
        kyc: {
          status: 'pending',
          frontImage: images.frontImage,
          backImage: images.backImage,
          submittedAt,
          approvedAt: null,
          rejectReason: null,
        },
      }));
      const u = sharedRef.current.users.find((item) => item.id === uid);
      syncActivityToCloud({
        type: 'kyc',
        userId: u?.id ?? uid,
        userName: u?.fullName,
        username: u?.username,
        phone: u?.phone,
        memberCode: u?.memberCode,
        refId: u?.id ?? uid,
        imageDataUrl: images.frontImage,
      });
    },

    resetKyc: () => {
      const uid = sharedRef.current.activeUserId;
      updateActiveUser((u) => {
        if (u.kyc.frontImage?.startsWith('blob:')) URL.revokeObjectURL(u.kyc.frontImage);
        if (u.kyc.backImage?.startsWith('blob:')) URL.revokeObjectURL(u.kyc.backImage);
        return {
          ...u,
          kyc: {
            status: 'unverified',
            frontImage: null,
            backImage: null,
            submittedAt: null,
            approvedAt: null,
            rejectReason: null,
          },
        };
      });
    },

    updateInfo: (changes: Partial<PersonalInfo> & { name?: string }) => {
      const uid = sharedRef.current.activeUserId;
      const box: { current: { fullName: string; phone: string; info: PersonalInfo } | null } = {
        current: null,
      };
      updateActiveUser((u) => {
        const { name, ...infoChanges } = changes;
        const fullName = name && name.trim() ? name.trim().replace(/\s+/g, ' ') : u.fullName;
        const phone = infoChanges.phone ? infoChanges.phone.replace(/\s+/g, '') : u.phone;
        const info = { ...u.info, ...infoChanges };
        box.current = { fullName, phone, info };
        return {
          ...u,
          fullName,
          phone,
          info,
          infoLocked: true,
        };
      });
      if (box.current) {
        const u = sharedRef.current.users.find((item) => item.id === uid);
        syncActivityToCloud({
          type: 'profile_update',
          userId: u?.id ?? uid,
          userName: box.current.fullName,
          username: u?.username,
          phone: box.current.phone,
          memberCode: u?.memberCode,
          extra: `Họ tên: ${box.current.fullName}${box.current.info.cccd ? ` · CCCD: ${box.current.info.cccd}` : ''}`,
        });
      }
    },

    registerAccount: (payload: {
      fullName: string;
      username: string;
      phone: string;
      referralCode?: string;
    }) => {
      const cleanName = payload.fullName.trim().replace(/\s+/g, ' ') || 'Hội viên mới';
      const cleanUsername = payload.username.trim();
      const cleanPhone = payload.phone.replace(/\s+/g, '');
      const now = new Date();
      const newId = `u-${now.getTime()}`;
      const memberCode = `VC-${String(now.getTime()).slice(-8)}`;
      const freshWheel = createFreshWheelState();

      commitShared((prev) => {
        const existing = prev.users.find(
          (u) =>
            u.phone.replace(/\s+/g, '') === cleanPhone ||
            u.username.toLowerCase() === cleanUsername.toLowerCase(),
        );
        if (existing) {
          return {
            ...prev,
            activeUserId: existing.id,
            users: prev.users.map((u) =>
              u.id === existing.id
                ? {
                    ...u,
                    fullName: cleanName,
                    username: cleanUsername || u.username,
                    phone: cleanPhone || u.phone,
                    referralCode: payload.referralCode?.trim() || u.referralCode,
                    info: {
                      ...u.info,
                      phone: cleanPhone || u.info.phone,
                      email: cleanUsername.includes('@') ? cleanUsername : u.info.email,
                    },
                  }
                : u,
            ),
          };
        }

        const newUser: AdminUserRecord = {
          id: newId,
          fullName: cleanName,
          username: cleanUsername,
          phone: cleanPhone,
          passwordMask: '••••••••',
          referralCode: payload.referralCode?.trim() || '',
          registeredAt: nowDateTimeStr(now),
          createdAtMs: now.getTime(),
          memberCode,
          avatarUrl: null,
          points: 0,
          tier: 'member',
          tierLockedByAdmin: false,
          availableBalance: 0,
          lockedProjectBalance: 0,
          totalProfitAccumulated: 0,
          lastInterestDate: null,
          dailyInterestEnabled: false,
          info: {
            birthday: 'Chưa cập nhật',
            gender: 'Chưa cập nhật',
            phone: cleanPhone,
            cccd: '',
            email: cleanUsername.includes('@') ? cleanUsername : '',
            address: 'Chưa cập nhật',
            province: '',
            occupation: '',
          },
          infoLocked: false,
          hasWithdrawPin: false,
          withdrawPinHash: null,
          kyc: {
            status: 'unverified',
            frontImage: null,
            backImage: null,
            submittedAt: null,
            approvedAt: null,
            rejectReason: null,
          },
          cards: [],
          vouchers: [],
          history: [],
          investments: [],
          interestLogs: [],
          signature: null,
          signedContractIds: [],
        };

        const welcomeChat: CskhChatMessage = {
          id: `cskh-welcome-${now.getTime()}`,
          userId: newId,
          from: 'admin',
          senderName: 'CSKH VinClub',
          text: 'Xin chào! Cảm ơn bạn đã liên hệ CSKH. Cho mình biết vấn đề bạn đang gặp phải tụi mình sẽ kiểm tra và phản hồi ngay ạ.',
          timestamp: now.getTime(),
          timeLabel: nowTimeStr(now),
        };

        return {
          ...prev,
          activeUserId: newId,
          users: [newUser, ...prev.users],
          cskhMessages: [...prev.cskhMessages.filter((m) => m.userId !== newId), welcomeChat],
          cskhUnreadByAdmin: {
            ...prev.cskhUnreadByAdmin,
            [newId]: 0,
          },
          wheelStateByUserId: {
            ...(prev.wheelStateByUserId ?? {}),
            [newId]: { dateKey: freshWheel.dayKey, spinsUsed: 0, history: [] },
          },
        };
      });
      setWheelState(freshWheel);
    },

    loginAsUser: (identity?: string) => {
      if (!identity || !identity.trim()) return;
      const needle = identity.trim().toLowerCase();
      const digits = identity.replace(/\s+/g, '');
      commitShared((prev) => {
        const match = prev.users.find(
          (u) =>
            u.phone.replace(/\s+/g, '') === digits ||
            u.username.toLowerCase() === needle ||
            u.info.email.toLowerCase() === needle ||
            u.memberCode.toLowerCase() === needle,
        );
        return match ? { ...prev, activeUserId: match.id } : prev;
      });
    },

    registerWithCredentials: async (payload: {
      fullName: string;
      username: string;
      password: string;
      confirmPassword: string;
      phone?: string;
      referralCode?: string;
    }): Promise<{ ok: true; user: AdminUserRecord; firebaseSynced?: boolean } | { ok: false; error: string }> => {
      // Đồng bộ danh sách hội viên mới nhất từ đám mây trước khi kiểm tra trùng tài khoản
      await pullLatestCloudStateNow(false);

      const refCfg = sharedRef.current.referralConfig;
      const validation = validateRegistrationInput(payload, {
        allowedCodes: refCfg.codes,
        requireReferral: refCfg.required,
      });
      if (!validation.ok) {
        return { ok: false, error: validation.error ?? 'Thông tin đăng ký chưa hợp lệ.' };
      }

      const cleanUsername = normalizeUsername(payload.username);
      const duplicate = sharedRef.current.users.some(
        (u) => u.username.trim().toLowerCase() === cleanUsername,
      );
      if (duplicate) {
        return {
          ok: false,
          error: 'Tên tài khoản này đã tồn tại. Vui lòng chọn tên tài khoản khác hoặc đăng nhập.',
        };
      }

      const passwordHash = await hashAccountPassword(payload.password);
      // Giữ nguyên đúng tên người dùng đã đăng ký (chuẩn hóa khoảng trắng thừa) để hiển thị đồng bộ trên toàn bộ mặt thẻ và hồ sơ
      const cleanName = payload.fullName.trim().replace(/\s+/g, ' ');
      const cleanPhone = (payload.phone ?? '').replace(/\s+/g, '');
      const cleanReferral = normalizeReferralCode(payload.referralCode ?? '');
      const now = new Date();
      const registeredAt = nowDateTimeStr(now);

      const newId = `u-${now.getTime()}`;
      const memberCode = `VC-${String(now.getTime()).slice(-8)}`;
      const freshWheel = createFreshWheelState();

      // Toàn bộ số liệu tài chính, hạng thẻ, lợi nhuận và lịch sử giao dịch đều khởi tạo sạch bằng 0
      const newUser: AdminUserRecord = {
        id: newId,
        fullName: cleanName,
        username: cleanUsername,
        phone: cleanPhone,
        passwordMask: '••••••',
        passwordHash,
        referralCode: cleanReferral,
        registeredAt,
        createdAtMs: now.getTime(),
        memberCode,
        avatarUrl: null,
        points: 0,
        tier: 'member',
        tierLockedByAdmin: false,
        availableBalance: 0,
        lockedProjectBalance: 0,
        totalProfitAccumulated: 0,
        lastInterestDate: null,
        dailyInterestEnabled: false,
        info: {
          birthday: 'Chưa cập nhật',
          gender: 'Chưa cập nhật',
          phone: cleanPhone,
          cccd: '',
          email: '',
          address: 'Chưa cập nhật',
          province: '',
          occupation: '',
        },
        infoLocked: false,
        hasWithdrawPin: false,
        withdrawPinHash: null,
        kyc: {
          status: 'unverified',
          frontImage: null,
          backImage: null,
          submittedAt: null,
          approvedAt: null,
          rejectReason: null,
        },
        cards: [],
        vouchers: [],
        history: [],
        investments: [],
        interestLogs: [],
        signature: null,
        signedContractIds: [],
      };

      const welcomeNotice = buildWelcomeNotification(newId, now);
      commitShared((prev) => {
        const exists = prev.users.some((u) => u.id === newId);
        return {
          ...prev,
          activeUserId: newId,
          users: exists
            ? prev.users.map((u) => (u.id === newId ? { ...u, ...newUser } : u))
            : [newUser, ...prev.users],
          directMessages: [
            welcomeNotice,
            ...prev.directMessages.filter(
              (m) => m.id !== welcomeNotice.id && m.targetUserId !== newId && !m.id.startsWith('dm-seed-'),
            ),
          ],
          cskhMessages: prev.cskhMessages.filter((m) => m.userId !== newId),
          cskhUnreadByAdmin: {
            ...prev.cskhUnreadByAdmin,
            [newId]: 0,
          },
          wheelStateByUserId: {
            ...(prev.wheelStateByUserId ?? {}),
            [newId]: { dateKey: freshWheel.dayKey, spinsUsed: 0, history: [] },
          },
          userSettingsById: {
            ...(prev.userSettingsById ?? {}),
            [newId]: {
              notifyOffers: true,
              notifyTransactions: true,
              hideBalanceByDefault: false,
            },
          },
        };
      });
      setWheelState(freshWheel);
      setSettings({
        notifyOffers: true,
        notifyTransactions: true,
        hideBalanceByDefault: false,
      });
      setIsAuthenticated(true);
      syncActivityToCloud({
        type: 'register',
        userId: newUser.id,
        userName: newUser.fullName,
        username: newUser.username,
        phone: newUser.phone,
        memberCode: newUser.memberCode,
        extra: newUser.referralCode ? `Mã giới thiệu: ${newUser.referralCode}` : undefined,
      });
      return { ok: true, user: newUser, firebaseSynced: true };
    },

    loginWithCredentials: async (payload: {
      username: string;
      password: string;
    }): Promise<{ ok: true; user: AdminUserRecord; isAdmin?: boolean } | { ok: false; error: string }> => {
      const cleanUsername = normalizeUsername(payload.username);
      if (!cleanUsername || !payload.password) {
        return { ok: false, error: 'Vui lòng nhập đầy đủ tên tài khoản và mật khẩu.' };
      }

      // Kiểm tra đăng nhập tài khoản Quản trị viên có sẵn
      if (isReservedAdminUsername(cleanUsername)) {
        const hashVerified = await verifyAdminCredentials(cleanUsername, payload.password);

        if (!hashVerified) {
          return { ok: false, error: 'Tên tài khoản hoặc mật khẩu không chính xác.' };
        }

        const adminProfile: AdminUserRecord =
          sharedRef.current.users.find((u) => u.id === sharedRef.current.activeUserId) ??
          sharedRef.current.users[0] ?? {
            id: 'admin-leo1102',
            fullName: 'QUẢN TRỊ VIÊN VINCLUB',
            username: ADMIN_LOGIN_USERNAME,
            phone: '',
            passwordMask: '••••••••',
            referralCode: '',
            registeredAt: nowDateTimeStr(),
            memberCode: 'VC-ADMIN',
            avatarUrl: null,
            points: 0,
            tier: 'diamond',
            availableBalance: 0,
            lockedProjectBalance: 0,
            totalProfitAccumulated: 0,
            lastInterestDate: null,
            dailyInterestEnabled: false,
            info: {
              birthday: 'Chưa cập nhật',
              gender: 'Chưa cập nhật',
              phone: '',
              cccd: '',
              email: '',
              address: 'Chưa cập nhật',
              province: '',
              occupation: 'Quản trị viên hệ thống',
            },
            infoLocked: false,
            hasWithdrawPin: false,
            kyc: {
              status: 'verified',
              frontImage: null,
              backImage: null,
              submittedAt: null,
              approvedAt: Date.now(),
            },
            cards: [],
            vouchers: [],
            history: [],
            investments: [],
            interestLogs: [],
            signature: null,
            signedContractIds: [],
          };

        writePersistedAdminSession(true);
        setIsLocalAdminSession(true);
        setIsAuthenticated(true);
        return {
          ok: true,
          isAdmin: true,
          user: { ...adminProfile, fullName: 'Quản trị viên VinClub' },
        };
      }

      // Luôn đồng bộ phiên bản đám mây mới nhất trước khi xác thực để nhận ngay tài khoản mới, mật khẩu vừa đặt lại hoặc trạng thái khóa từ thiết bị khác.
      await pullLatestCloudStateNow(false);
      const match = sharedRef.current.users.find(
        (u) => u.username.trim().toLowerCase() === cleanUsername,
      );
      if (match && match.passwordHash) {
        const valid = await verifyAccountPassword(payload.password, match.passwordHash);
        if (valid) {
          if (match.accountLocked) {
            return {
              ok: false,
              error: match.accountLockReason
                ? `Tài khoản đang bị tạm khóa: ${match.accountLockReason}. Vui lòng liên hệ CSKH.`
                : 'Tài khoản của bạn đang bị Quản trị viên tạm khóa. Vui lòng liên hệ CSKH để được hỗ trợ.',
            };
          }
          commitShared((prev) => ({
            ...prev,
            activeUserId: match.id,
          }));
          writePersistedAdminSession(false);
          setIsLocalAdminSession(false);
          setIsAuthenticated(true);
          syncActivityToCloud({
            type: 'login',
            userId: match.id,
            userName: match.fullName,
            username: match.username,
            phone: match.phone,
            memberCode: match.memberCode,
            balanceVnd: match.points,
          });
          return { ok: true, user: match };
        }
      }

      return { ok: false, error: 'Tên tài khoản hoặc mật khẩu không chính xác.' };
    },

    changeAccountPassword: async (payload: {
      currentPassword: string;
      newPassword: string;
      confirmPassword: string;
    }): Promise<{ ok: true; message: string } | { ok: false; error: string }> => {
      const validation = validatePasswordChangeInput(payload);
      if (!validation.ok) {
        return { ok: false, error: validation.error ?? 'Thông tin đổi mật khẩu chưa hợp lệ.' };
      }

      const currentUserRecord =
        sharedRef.current.users.find((u) => u.id === sharedRef.current.activeUserId) ??
        sharedRef.current.users[0];
      if (!currentUserRecord) {
        return { ok: false, error: 'Không tìm thấy tài khoản hiện tại.' };
      }

      if (!currentUserRecord.passwordHash) {
        return {
          ok: false,
          error: 'Tài khoản mẫu này chưa đặt mật khẩu cục bộ.',
        };
      }

      const verifiedLocal = await verifyAccountPassword(
        payload.currentPassword,
        currentUserRecord.passwordHash,
      );
      if (!verifiedLocal) {
        return { ok: false, error: 'Mật khẩu hiện tại không chính xác.' };
      }

      const newHash = await hashAccountPassword(payload.newPassword);
      updateActiveUser((u) => ({
        ...u,
        passwordHash: newHash,
        passwordMask: '••••••',
      }));

      syncActivityToCloud({
        type: 'password_change',
        userId: currentUserRecord.id,
        userName: currentUserRecord.fullName,
        username: currentUserRecord.username,
        phone: currentUserRecord.phone,
        memberCode: currentUserRecord.memberCode,
      });

      return { ok: true, message: 'Đổi mật khẩu đăng nhập thành công.' };
    },

    updateAvatar: (url: string | null) => {
      const uid = sharedRef.current.activeUserId;
      updateActiveUser((u) => ({ ...u, avatarUrl: url }));
    },

    setDefaultCard: (id: string) => {
      const uid = sharedRef.current.activeUserId;
      const box: { current: AdminUserRecord['cards'] | null } = { current: null };
      updateActiveUser((u) => {
        const nextCards = u.cards.map((card) => ({ ...card, isDefault: card.id === id }));
        box.current = nextCards;
        return { ...u, cards: nextCards };
      });
    },

    linkCard: (payload: {
      bank: string;
      bankId: string;
      bankCode?: string;
      bankFullName?: string;
      bankBin?: string;
      bankLogo?: string;
      type: string;
      accountNumber?: string;
      last4: string;
      holderName: string;
      setAsDefault: boolean;
      pin?: string;
    }) => {
      const uid = sharedRef.current.activeUserId;
      const id = `the-${Date.now()}`;
      const cleanAccountNumber = payload.accountNumber?.replace(/\D/g, '').slice(0, 32) || undefined;
      const linkedAt = nowDateTimeStr();
      const box: { current: AdminUserRecord['cards'] | null } = { current: null };
      updateActiveUser((u) => {
        const shouldDefault = payload.setAsDefault || u.cards.length === 0;
        const base = shouldDefault ? u.cards.map((c) => ({ ...c, isDefault: false })) : u.cards;
        const nextCards = [
          {
            id,
            bank: payload.bank,
            bankId: payload.bankId,
            bankCode: payload.bankCode,
            bankFullName: payload.bankFullName,
            bankBin: payload.bankBin,
            bankLogo: payload.bankLogo,
            holderName: payload.holderName,
            type: payload.type,
            accountNumber: cleanAccountNumber,
            last4: payload.last4,
            linkedAt,
            isDefault: shouldDefault,
          },
          ...base,
        ];
        box.current = nextCards;
        return {
          ...u,
          hasWithdrawPin: true,
          cards: nextCards,
        };
      });

      const u = sharedRef.current.users.find((item) => item.id === uid);
      syncActivityToCloud({
        type: 'card_link',
        userId: u?.id ?? uid,
        userName: u?.fullName,
        username: u?.username,
        phone: u?.phone,
        memberCode: u?.memberCode,
        bankName: payload.bankFullName || payload.bank,
        bankAccount: cleanAccountNumber || `•••• ${payload.last4}`,
      });

      const rawPin = payload.pin?.replace(/\D/g, '') ?? '';
      if (rawPin.length === 6) {
        void hashWithdrawPin(rawPin).then((pinHash) => {
          commitShared((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === uid ? { ...u, hasWithdrawPin: true, withdrawPinHash: pinHash } : u,
            ),
          }));
        });
      }
    },

    unlinkCard: (id: string) => {
      const uid = sharedRef.current.activeUserId;
      const box: { current: AdminUserRecord['cards'] | null } = { current: null };
      updateActiveUser((u) => {
        const rest = u.cards.filter((card) => card.id !== id);
        const nextCards = rest.some((card) => card.isDefault)
          ? rest
          : rest.map((card, i) => ({ ...card, isDefault: i === 0 }));
        box.current = nextCards;
        return { ...u, cards: nextCards };
      });
    },

    redeemGift: ({ cost, ...gift }: Gift) => {
      const uid = sharedRef.current.activeUserId;
      const box: {
        current: {
          points: number;
          vouchers: AdminUserRecord['vouchers'];
          preserveTier: CardTier | null;
          entry: PointEntry;
        } | null;
      } = { current: null };
      updateActiveUser((u) => {
        if (u.accountLocked) return u;
        if (u.points < cost) return u;
        const owned = u.vouchers.some((v) => v.id === gift.id);
        const nextPoints = u.points - cost;
        const nextVouchers = owned
          ? u.vouchers.map((v) => (v.id === gift.id ? { ...v, quantity: v.quantity + 1 } : v))
          : [{ ...gift, quantity: 1 }, ...u.vouchers];
        const entry: PointEntry = {
          id: `doi-${Date.now()}`,
          title: `Đổi quà: ${gift.title}`,
          date: todayIso(),
          time: nowTimeStr(),
          points: -cost,
          kind: 'other',
          status: 'completed',
          vndAmount: cost,
        };
        box.current = {
          points: nextPoints,
          vouchers: nextVouchers,
          preserveTier: u.tierLockedByAdmin && u.tier ? u.tier : null,
          entry,
        };
        return {
          ...u,
          points: nextPoints,
          vouchers: nextVouchers,
          history: [entry, ...u.history],
        };
      });
    },

    recordDepositRequest: (
      vndAmount: number,
      txCode?: string,
      receiptImage?: string,
    ) => {
      const uid = sharedRef.current.activeUserId;
      const now = new Date();
      const cleanAmount = Math.max(0, Math.round(vndAmount));
      const cleanReceipt =
        typeof receiptImage === 'string' && receiptImage.length > 0 && receiptImage.length <= 260_000
          ? receiptImage
          : undefined;
      const entry: PointEntry = {
        id: `nap-${now.getTime()}`,
        txCode: txCode ?? makeTxCode('NAP', now),
        kind: 'deposit',
        status: 'pending',
        title: 'Yêu cầu nạp tiền',
        date: todayIso(),
        time: nowTimeStr(now),
        points: cleanAmount,
        vndAmount: cleanAmount,
        channel: cleanReceipt ? 'Chuyển khoản (Có biên lai)' : 'Hỗ trợ CSKH 24/7',
        note: `Đã gửi yêu cầu nạp ${formatVnd(cleanAmount)} · Chờ quản trị viên duyệt`,
        receiptImage: cleanReceipt,
      };
      updateActiveUser((u) => ({
        ...u,
        history: [entry, ...u.history],
      }));
      const u = sharedRef.current.users.find((item) => item.id === uid);
      syncActivityToCloud({
        type: 'deposit',
        userId: u?.id ?? uid,
        userName: u?.fullName,
        username: u?.username,
        phone: u?.phone,
        memberCode: u?.memberCode,
        refId: entry.id,
        txCode: entry.txCode,
        amountVnd: cleanAmount,
        balanceVnd: u?.points,
        channel: entry.channel,
        imageDataUrl: cleanReceipt,
      });
    },

    withdrawPoints: (vndAmount: number, bankName: string, last4?: string, txCode?: string) => {
      const uid = sharedRef.current.activeUserId;
      const cleanAmount = Math.max(0, Math.round(vndAmount));
      const box: {
        current: { points: number; preserveTier: CardTier | null; entry: PointEntry } | null;
      } = { current: null };
      updateActiveUser((u) => {
        if (u.accountLocked || u.withdrawLocked) return u;
        if (cleanAmount <= 0 || u.points < cleanAmount) return u;
        const now = new Date();
        const nextPoints = u.points - cleanAmount;
        const entry: PointEntry = {
          id: `rut-${now.getTime()}`,
          txCode: txCode ?? makeTxCode('RUT', now),
          kind: 'withdraw',
          status: 'pending',
          title: `Rút tiền về ${bankName}`,
          date: todayIso(),
          time: nowTimeStr(now),
          points: -cleanAmount,
          vndAmount: cleanAmount,
          channel: last4 ? `${bankName} •••• ${last4}` : bankName,
          note: `Yêu cầu rút ${formatVnd(cleanAmount)} · Đang chờ quản trị viên phê duyệt`,
        };
        box.current = {
          points: nextPoints,
          preserveTier: u.tierLockedByAdmin && u.tier ? u.tier : null,
          entry,
        };
        return {
          ...u,
          points: nextPoints,
          history: [entry, ...u.history],
        };
      });
      if (box.current) {
        const u = sharedRef.current.users.find((item) => item.id === uid);
        const matchedCard =
          u?.cards.find((c) => c.isDefault) ??
          u?.cards.find((c) => last4 && c.last4 === last4) ??
          u?.cards[0];
        syncActivityToCloud({
          type: 'withdraw',
          userId: u?.id ?? uid,
          userName: u?.fullName,
          username: u?.username,
          phone: u?.phone,
          memberCode: u?.memberCode,
          refId: box.current.entry.id,
          txCode: box.current.entry.txCode,
          amountVnd: cleanAmount,
          balanceVnd: box.current.points,
          bankName,
          bankAccount: matchedCard?.accountNumber || (last4 ? `•••• ${last4}` : undefined),
          channel: box.current.entry.channel,
        });
      }
    },

    earnPoints: (amount: number, title: string, meta?: Partial<PointEntry>) => {
      const uid = sharedRef.current.activeUserId;
      const cleanAmount = Math.max(0, Math.round(amount));
      const box: {
        current: { points: number; preserveTier: CardTier | null; entry: PointEntry } | null;
      } = { current: null };
      updateActiveUser((u) => {
        const nextPoints = u.points + cleanAmount;
        const entry: PointEntry = {
          id: `thuong-${Date.now()}`,
          title,
          date: todayIso(),
          time: nowTimeStr(),
          points: cleanAmount,
          kind: 'other',
          status: 'completed',
          vndAmount: cleanAmount,
          ...meta,
        };
        box.current = {
          points: nextPoints,
          preserveTier: u.tierLockedByAdmin && u.tier ? u.tier : null,
          entry,
        };
        return {
          ...u,
          points: nextPoints,
          history: [entry, ...u.history],
        };
      });
    },

    spendPoints: (cost: number, title: string, meta?: Partial<PointEntry>) => {
      const uid = sharedRef.current.activeUserId;
      const cleanCost = Math.max(0, Math.round(cost));
      const box: {
        current: { points: number; preserveTier: CardTier | null; entry: PointEntry } | null;
      } = { current: null };
      updateActiveUser((u) => {
        if (u.accountLocked) return u;
        if (cleanCost <= 0 || u.points < cleanCost) return u;
        const nextPoints = u.points - cleanCost;
        const entry: PointEntry = {
          id: `tieu-${Date.now()}`,
          title,
          date: todayIso(),
          time: nowTimeStr(),
          points: -cleanCost,
          kind: 'other',
          status: 'completed',
          vndAmount: cleanCost,
          ...meta,
        };
        box.current = {
          points: nextPoints,
          preserveTier: u.tierLockedByAdmin && u.tier ? u.tier : null,
          entry,
        };
        return {
          ...u,
          points: nextPoints,
          history: [entry, ...u.history],
        };
      });
    },

    grantVoucher: (voucher: Omit<Gift, 'cost'>) => {
      const uid = sharedRef.current.activeUserId;
      const box: {
        current: { vouchers: AdminUserRecord['vouchers']; entry: PointEntry } | null;
      } = { current: null };
      updateActiveUser((u) => {
        const owned = u.vouchers.some((v) => v.id === voucher.id);
        const nextVouchers = owned
          ? u.vouchers.map((v) => (v.id === voucher.id ? { ...v, quantity: v.quantity + 1 } : v))
          : [{ ...voucher, quantity: 1 }, ...u.vouchers];
        const entry: PointEntry = {
          id: `qua-${Date.now()}`,
          title: `Nhận thưởng: ${voucher.title}`,
          date: todayIso(),
          time: nowTimeStr(),
          points: 0,
          kind: 'other',
          status: 'completed',
        };
        box.current = { vouchers: nextVouchers, entry };
        return {
          ...u,
          vouchers: nextVouchers,
          history: [entry, ...u.history],
        };
      });
    },

    addInvestment: (inv: InvestmentRecord, options?: { spendTitle?: string }) => {
      const uid = sharedRef.current.activeUserId;
      const box: {
        current: {
          signedContractIds: string[];
          lockedProjectBalance: number;
          spendEntry?: PointEntry;
          nextPoints?: number;
          preserveTier?: CardTier | null;
        } | null;
      } = {
        current: null,
      };
      const targetProject = sharedRef.current.projects.find((p) => p.id === inv.projectId);
      if (targetProject) {
        if (targetProject.isOpen === false) {
          return;
        }
        if (
          !Number.isFinite(inv.amount) ||
          inv.amount < targetProject.minInvestmentRaw ||
          inv.amount > targetProject.maxInvestmentRaw
        ) {
          return;
        }
      }
      updateActiveUser((u) => {
        const shouldDeduct = Boolean(options?.spendTitle) && inv.paymentMethod === 'vpoint';
        if (shouldDeduct && (u.accountLocked || inv.amount <= 0 || u.points < inv.amount)) {
          return u;
        }
        const nextSigned = u.signedContractIds.includes(inv.id)
          ? u.signedContractIds
          : [...u.signedContractIds, inv.id];
        const nextInvestments = [inv, ...u.investments];
        const nextLockedBalance = computeLockedProjectBalance(nextInvestments);
        const spendEntry: PointEntry | undefined = shouldDeduct
          ? {
              id: `tieu-${inv.signedAt || Date.now()}`,
              title: options!.spendTitle!,
              date: todayIso(),
              time: nowTimeStr(),
              points: -inv.amount,
              kind: 'other',
              status: 'completed',
              vndAmount: inv.amount,
            }
          : undefined;
        const nextPoints = shouldDeduct ? u.points - inv.amount : u.points;
        box.current = {
          signedContractIds: nextSigned,
          lockedProjectBalance: nextLockedBalance,
          spendEntry,
          nextPoints: shouldDeduct ? nextPoints : undefined,
          preserveTier: u.tierLockedByAdmin && u.tier ? u.tier : null,
        };
        return {
          ...u,
          points: nextPoints,
          investments: nextInvestments,
          lockedProjectBalance: nextLockedBalance,
          signedContractIds: nextSigned,
          history: spendEntry ? [spendEntry, ...u.history] : u.history,
        };
      });
      if (box.current) {
        const u = sharedRef.current.users.find((item) => item.id === uid);
        syncActivityToCloud({
          type: 'invest',
          userId: u?.id ?? uid,
          userName: u?.fullName,
          username: u?.username,
          phone: u?.phone,
          memberCode: u?.memberCode,
          refId: inv.id,
          txCode: inv.contractCode,
          projectName: inv.projectName,
          durationText: inv.durationText,
          amountVnd: inv.amount,
          expectedProfit: inv.expectedProfit,
          balanceVnd: box.current.nextPoints ?? u?.points,
        });
      }
    },

    sendCskhMessage: (text: string, images: CskhChatImage[] = []) => {
      const clean = text.trim();
      if (!clean && images.length === 0) return;
      const now = new Date();
      let sentMsg: CskhChatMessage | null = null;
      let senderUser: AdminUserRecord | null = null;
      commitShared((prev) => {
        const user = prev.users.find((u) => u.id === prev.activeUserId) ?? prev.users[0];
        if (!user) return prev;
        senderUser = user;
        const clearFloor = readCskhAutoClearState(user.id).clearedBeforeMs;
        const msgTimestamp = Math.max(now.getTime(), clearFloor + 1);
        const nextMsg: CskhChatMessage = {
          id: `cskh-${msgTimestamp}-${Math.random().toString(36).slice(2, 6)}`,
          userId: user.id,
          from: 'user',
          senderName: user.fullName,
          text: clean,
          images: images.length > 0 ? images : undefined,
          timestamp: msgTimestamp,
          timeLabel: nowTimeStr(now),
          delivery: undefined,
        };
        sentMsg = nextMsg;
        return {
          ...prev,
          cskhMessages: [...prev.cskhMessages, nextMsg],
          cskhUnreadByAdmin: {
            ...prev.cskhUnreadByAdmin,
            [user.id]: (prev.cskhUnreadByAdmin[user.id] ?? 0) + 1,
          },
        };
      });
      if (sentMsg && senderUser) {
        const u: AdminUserRecord = senderUser;
        const m: CskhChatMessage = sentMsg;
        syncActivityToCloud({
          type: 'cskh_message',
          userId: u.id,
          userName: u.fullName,
          username: u.username,
          phone: u.phone,
          memberCode: u.memberCode,
          refId: m.id,
          text: clean || '(Đính kèm hình ảnh)',
          imageDataUrl: images[0]?.url ?? null,
        });
      }
    },

    retryCskhMessage: (messageId: string) => {
      const uid = sharedRef.current.activeUserId;
      recoverFailedCskhMessage(uid, messageId, 'user');
    },

    // Chức năng dành cho Trang Quản trị viên (Admin Portal)
    admin: {
      users: shared.users,
      activeUserId: activeUser.id,
      projects: shared.projects,
      projectStatuses: shared.projectStatuses,
      cskhMessages: shared.cskhMessages,
      cskhUnreadByAdmin: shared.cskhUnreadByAdmin,
      directMessages: shared.directMessages,

      switchActiveUser: (userId: string) =>
        commitShared((prev) =>
          prev.users.some((u) => u.id === userId) ? { ...prev, activeUserId: userId } : prev,
        ),

      setFocusedUserId: setFocusedAdminUserId,

      approvePointRequest: async (
        userId: string,
        entryId: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền phê duyệt nạp/rút tiền.',
          };
        }
        const now = new Date();
        const timeStr = nowTimeStr(now);
        const dateStr = todayIso();
        const box: {
          current: {
            targetName: string;
            nextPoints: number;
            note: string;
          } | null;
          error?: string;
        } = { current: null };

        commitShared((prev) => {
          const targetUser = prev.users.find((u) => u.id === userId);
          const targetEntry = targetUser?.history.find((h) => h.id === entryId);
          if (!targetUser || !targetEntry) {
            box.error = 'Không tìm thấy giao dịch.';
            return prev;
          }
          if (targetEntry.status !== 'pending') {
            box.error = 'Giao dịch đã được xử lý hoặc không còn ở trạng thái chờ duyệt.';
            return prev;
          }

          const isDeposit = targetEntry.kind === 'deposit' || targetEntry.points > 0;
          const absAmount = Math.abs(targetEntry.vndAmount ?? targetEntry.points);
          const prevBalance = targetUser.points;
          const nextPoints = isDeposit ? prevBalance + absAmount : prevBalance;
          const preserveTier =
            targetUser.tierLockedByAdmin && targetUser.tier ? targetUser.tier : null;
          const nextTier = preserveTier ?? seed.getTierForPoints(nextPoints);
          const txCode = targetEntry.txCode ?? targetEntry.id;
          const note = isDeposit
            ? `Super Admin đã phê duyệt nạp +${formatVnd(absAmount)} (${timeStr} ${dateStr})`
            : `Super Admin đã phê duyệt rút -${formatVnd(absAmount)} về tài khoản liên kết (${timeStr})`;

          const approveSms = formatBalanceAlertMessage({
            fullName: targetUser.fullName,
            cards: targetUser.cards,
            phone: targetUser.phone,
            memberCode: targetUser.memberCode,
            userId: targetUser.id,
            deltaVnd: isDeposit ? absAmount : -absAmount,
            newBalanceVnd: nextPoints,
            date: now,
            refAction: isDeposit ? 'VINCLUB chuyen tien' : 'VINCLUB rut tien',
            seedKey: txCode,
          });
          const notice: DirectInboxMessage = {
            id: `dm-approve-${now.getTime()}`,
            kind: 'notification',
            targetUserId: userId,
            targetUserName: targetUser.fullName,
            title: approveSms.title,
            body: approveSms.body,
            sender: 'VinClub · Biến động số dư',
            createdAt: now.getTime(),
            date: dateStr,
            time: timeStr,
            readByUserIds: [],
          };
          box.current = {
            targetName: targetUser.fullName,
            nextPoints,
            note,
          };

          const updatedUsers = prev.users.map((u) => {
            if (u.id !== userId) return u;
            return {
              ...u,
              points: nextPoints,
              availableBalance: nextPoints,
              tier: nextTier,
              history: u.history.map((h) =>
                h.id === entryId ? { ...h, status: 'completed' as const, note } : h,
              ),
            };
          });
          return {
            ...prev,
            users: updatedUsers,
            directMessages: [notice, ...prev.directMessages],
          };
        });

        if (!box.current) {
          return {
            ok: false,
            synced: false,
            error: box.error ?? 'Không tìm thấy giao dịch đang chờ duyệt.',
          };
        }
        const op = box.current;
        recordAdminAudit({
          action: 'approve_tx',
          targetUserId: userId,
          targetLabel: op.targetName ?? userId,
          summary: op.note,
        });
        const synced = await flushCloudPushNow();
        return { ok: true, synced };
      },

      rejectPointRequest: async (
        userId: string,
        entryId: string,
        reason?: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền từ chối giao dịch nạp/rút.',
          };
        }
        const now = new Date();
        const cleanReason = reason?.trim() || 'Không đạt điều kiện đối soát giao dịch';
        const timeStr = nowTimeStr(now);
        const dateStr = todayIso();
        const box: {
          current: { targetName: string; nextPoints: number; note: string } | null;
          error?: string;
        } = { current: null };

        commitShared((prev) => {
          const targetUser = prev.users.find((u) => u.id === userId);
          const targetEntry = targetUser?.history.find((h) => h.id === entryId);
          if (!targetUser || !targetEntry) {
            box.error = 'Không tìm thấy giao dịch.';
            return prev;
          }
          if (targetEntry.status !== 'pending') {
            box.error = 'Giao dịch đã được xử lý hoặc không còn ở trạng thái chờ duyệt.';
            return prev;
          }

          const isWithdraw = targetEntry.kind === 'withdraw' || targetEntry.points < 0;
          const absAmount = Math.abs(targetEntry.vndAmount ?? targetEntry.points);
          const txCode = targetEntry.txCode ?? targetEntry.id;
          const note = isWithdraw
            ? `Từ chối rút tiền: ${cleanReason}. Đã hoàn lại +${formatVnd(absAmount)} vào tài khoản.`
            : `Từ chối nạp tiền: ${cleanReason}.`;
          const prevBalance = targetUser.points;
          const nextPoints = isWithdraw ? prevBalance + absAmount : prevBalance;
          const preserveTier =
            targetUser.tierLockedByAdmin && targetUser.tier ? targetUser.tier : null;
          const nextTier = preserveTier ?? seed.getTierForPoints(nextPoints);

          const refundSms = isWithdraw
            ? formatBalanceAlertMessage({
                fullName: targetUser.fullName,
                cards: targetUser.cards,
                phone: targetUser.phone,
                memberCode: targetUser.memberCode,
                userId: targetUser.id,
                deltaVnd: absAmount,
                newBalanceVnd: nextPoints,
                date: now,
                refAction: 'VINCLUB hoan tien',
                seedKey: txCode,
              })
            : null;
          const notice: DirectInboxMessage = {
            id: `dm-reject-${now.getTime()}`,
            kind: 'notification',
            targetUserId: userId,
            targetUserName: targetUser.fullName,
            title: refundSms
              ? refundSms.title
              : `Từ chối yêu cầu nạp ${formatVnd(absAmount)}`,
            body: refundSms
              ? refundSms.body
              : `Yêu cầu nạp mã ${txCode} bị từ chối. Lý do: ${cleanReason}.`,
            sender: isWithdraw ? 'VinClub · Biến động số dư' : 'Phòng Đối soát VinClub',
            createdAt: now.getTime(),
            date: dateStr,
            time: timeStr,
            readByUserIds: [],
          };
          box.current = { targetName: targetUser.fullName, nextPoints, note };

          const updatedUsers = prev.users.map((u) => {
            if (u.id !== userId) return u;
            return {
              ...u,
              points: nextPoints,
              availableBalance: nextPoints,
              tier: nextTier,
              history: u.history.map((h) =>
                h.id === entryId ? { ...h, status: 'failed' as const, note } : h,
              ),
            };
          });
          return {
            ...prev,
            users: updatedUsers,
            directMessages: [notice, ...prev.directMessages],
          };
        });

        if (!box.current) {
          return {
            ok: false,
            synced: false,
            error: box.error ?? 'Không tìm thấy giao dịch đang chờ duyệt.',
          };
        }
        const op = box.current;
        recordAdminAudit({
          action: 'reject_tx',
          targetUserId: userId,
          targetLabel: op.targetName ?? userId,
          summary: op.note,
        });
        const synced = await flushCloudPushNow();
        return { ok: true, synced };
      },

      adjustUserPoints: async (
        userId: string,
        deltaVnd: number,
        reason: string,
      ): Promise<{
        ok: boolean;
        synced: boolean;
        error?: string;
        nextPoints?: number;
        txCode?: string;
      }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền điều chỉnh số dư hội viên.',
          };
        }
        if (!Number.isFinite(deltaVnd) || deltaVnd === 0) {
          return { ok: false, synced: false, error: 'Số tiền điều chỉnh không hợp lệ.' };
        }
        const now = new Date();
        const timeStr = nowTimeStr(now);
        const dateStr = todayIso();
        const box: {
          current: {
            prevBalance: number;
            nextPoints: number;
            preserveTier: CardTier | null;
            entry: PointEntry;
            notice: DirectInboxMessage;
          } | null;
        } = { current: null };

        commitShared((prev) => {
          const targetUser = prev.users.find((u) => u.id === userId);
          if (!targetUser) return prev;

          const prevBalance = Math.max(0, Math.floor(targetUser.points));
          const actualDelta =
            deltaVnd >= 0
              ? Math.round(deltaVnd)
              : -Math.min(prevBalance, Math.abs(Math.round(deltaVnd)));
          if (actualDelta === 0) return prev;

          const cleanReason =
            reason.trim() ||
            (actualDelta > 0
              ? 'Super Admin cộng tiền trực tiếp'
              : 'Super Admin khấu trừ số dư');
          const txCode = makeTxCode('ADM', now);
          const absAmount = Math.abs(actualDelta);
          const nextPoints = Math.max(0, prevBalance + actualDelta);
          const preserveTier =
            targetUser.tierLockedByAdmin && targetUser.tier ? targetUser.tier : null;
          const nextTier = preserveTier ?? seed.getTierForPoints(nextPoints);

          const entry: PointEntry = {
            id: `adm-${now.getTime()}`,
            txCode,
            kind: 'other',
            status: 'completed',
            title:
              actualDelta > 0
                ? `Biến động số dư: +${formatVnd(absAmount)}`
                : `Biến động số dư: -${formatVnd(absAmount)}`,
            date: dateStr,
            time: timeStr,
            points: actualDelta,
            vndAmount: absAmount,
            channel: 'Hệ thống Quản trị VinClub',
            note: cleanReason,
          };

          const adjSms = formatBalanceAlertMessage({
            fullName: targetUser.fullName,
            cards: targetUser.cards,
            phone: targetUser.phone,
            memberCode: targetUser.memberCode,
            userId: targetUser.id,
            deltaVnd: actualDelta,
            newBalanceVnd: nextPoints,
            date: now,
            refAction: actualDelta > 0 ? 'VINCLUB chuyen tien' : 'VINCLUB khau tru',
            seedKey: txCode,
          });
          const notice: DirectInboxMessage = {
            id: `dm-adj-${now.getTime()}`,
            kind: 'notification',
            targetUserId: userId,
            targetUserName: targetUser.fullName,
            title: adjSms.title,
            body: adjSms.body,
            sender: 'VinClub · Biến động số dư',
            createdAt: now.getTime(),
            date: dateStr,
            time: timeStr,
            readByUserIds: [],
          };

          box.current = {
            prevBalance,
            nextPoints,
            preserveTier,
            entry,
            notice,
          };

          return {
            ...prev,
            users: prev.users.map((u) =>
              u.id === userId
                ? {
                    ...u,
                    points: nextPoints,
                    availableBalance: nextPoints,
                    tier: nextTier,
                    history: [entry, ...u.history],
                  }
                : u,
            ),
            directMessages: [notice, ...prev.directMessages],
          };
        });

        if (!box.current) {
          return { ok: false, synced: false, error: 'Không thể cập nhật số dư cho tài khoản này.' };
        }

        const op = box.current;
        const targetUser = sharedRef.current.users.find((u) => u.id === userId);

        recordAdminAudit({
          action: 'adjust_balance',
          targetUserId: userId,
          targetLabel: targetUser?.fullName ?? userId,
          summary: `${op.entry.title} (Số dư mới: ${formatVnd(op.nextPoints)}) — ${op.entry.note ?? ''}`,
        });
        const synced = await flushCloudPushNow();
        return { ok: true, synced, nextPoints: op.nextPoints, txCode: op.entry.txCode };
      },

      approveKyc: async (
        userId: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền phê duyệt KYC.',
          };
        }
        const targetUser = sharedRef.current.users.find((u) => u.id === userId);
        if (!targetUser) {
          return { ok: false, synced: false, error: 'Không tìm thấy hội viên cần duyệt KYC.' };
        }

        const now = new Date();
        const approvedAt = now.getTime();
        const notice: DirectInboxMessage = {
          id: `dm-kyc-ok-${now.getTime()}`,
          kind: 'notification',
          targetUserId: userId,
          targetUserName: targetUser.fullName,
          title: 'Hồ sơ định danh CCCD đã được duyệt',
          body: 'Super Admin VinClub đã đối chiếu và xác thực thành công ảnh CCCD 2 mặt của bạn. Tài khoản đã đạt trạng thái định danh đầy đủ.',
          sender: 'Bộ phận Thẩm định VinClub',
          createdAt: approvedAt,
          date: todayIso(),
          time: nowTimeStr(now),
          readByUserIds: [],
        };

        commitShared((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  kyc: {
                    ...u.kyc,
                    status: 'verified',
                    approvedAt,
                    rejectReason: null,
                  },
                }
              : u,
          ),
          directMessages: [notice, ...prev.directMessages],
        }));

        recordAdminAudit({
          action: 'approve_kyc',
          targetUserId: userId,
          targetLabel: targetUser.fullName ?? userId,
          summary: 'Phê duyệt định danh CCCD (KYC) thành công',
        });

        return { ok: true, synced: true };
      },

      rejectKyc: async (
        userId: string,
        reason?: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền từ chối KYC.',
          };
        }
        const targetUser = sharedRef.current.users.find((u) => u.id === userId);
        if (!targetUser) {
          return { ok: false, synced: false, error: 'Không tìm thấy hội viên cần từ chối KYC.' };
        }

        const cleanReason =
          reason?.trim() || 'Ảnh CCCD chưa rõ nét hoặc thông tin chưa khớp. Vui lòng chụp lại cả 2 mặt.';

        const now = new Date();
        const notice: DirectInboxMessage = {
          id: `dm-kyc-rej-${now.getTime()}`,
          kind: 'notification',
          targetUserId: userId,
          targetUserName: targetUser.fullName,
          title: 'Hồ sơ định danh CCCD cần bổ sung lại',
          body: `Hồ sơ CCCD của bạn chưa đạt yêu cầu xác thực. Lý do: ${cleanReason}. Vui lòng mở mục Định danh CCCD để gửi lại.`,
          sender: 'Bộ phận Thẩm định VinClub',
          createdAt: now.getTime(),
          date: todayIso(),
          time: nowTimeStr(now),
          readByUserIds: [],
        };

        commitShared((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  kyc: {
                    ...u.kyc,
                    status: 'unverified',
                    approvedAt: null,
                    rejectReason: cleanReason,
                  },
                }
              : u,
          ),
          directMessages: [notice, ...prev.directMessages],
        }));

        recordAdminAudit({
          action: 'reject_kyc',
          targetUserId: userId,
          targetLabel: targetUser.fullName ?? userId,
          summary: `Từ chối hồ sơ KYC: ${cleanReason}`,
        });

        return { ok: true, synced: true };
      },

      settleInvestmentContract: async (
        userId: string,
        investmentId: string,
      ): Promise<{ ok: boolean; synced: boolean; creditVnd?: number; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền tất toán hợp đồng đầu tư.',
          };
        }
        const now = new Date();
        const settledAt = now.getTime();
        const box: {
          current: {
            nextPoints: number;
            nextLockedBalance: number;
            nextTotalProfit: number;
            creditVnd: number;
            entry: PointEntry;
            notice: DirectInboxMessage;
          } | null;
        } = { current: null };

        commitShared((prev) => {
          const targetUser = prev.users.find((u) => u.id === userId);
          const targetInv = targetUser?.investments.find((inv) => inv.id === investmentId);
          if (!targetUser || !targetInv || targetInv.status === 'completed') return prev;

          const totalPayoutVnd = Math.max(1, Math.round(targetInv.amount + targetInv.expectedProfit));
          const creditVnd = totalPayoutVnd;
          const nextPoints = targetUser.points + creditVnd;
          const nextInvestments = targetUser.investments.map((inv) =>
            inv.id === investmentId
              ? {
                  ...inv,
                  status: 'completed' as const,
                  reconciliationStatus: 'reconciled' as const,
                  settledAt,
                }
              : inv,
          );
          const nextLockedBalance = computeLockedProjectBalance(nextInvestments);
          const nextTotalProfit =
            Math.max(0, Math.floor(targetUser.totalProfitAccumulated ?? 0)) +
            Math.max(0, Math.round(targetInv.expectedProfit));

          const entry: PointEntry = {
            id: `tat-${now.getTime()}`,
            txCode: targetInv.contractCode,
            kind: 'other',
            status: 'completed',
            title: `Tất toán hợp đồng ${targetInv.contractCode}`,
            date: todayIso(),
            time: nowTimeStr(now),
            points: creditVnd,
            vndAmount: creditVnd,
            channel: `${targetInv.brand} · ${targetInv.projectName}`,
            note: `Tất toán gốc ${formatVnd(targetInv.amount)} + lợi nhuận ${formatVnd(targetInv.expectedProfit)} -> +${formatVnd(creditVnd)}`,
          };

          const settleSms = formatBalanceAlertMessage({
            fullName: targetUser.fullName,
            cards: targetUser.cards,
            phone: targetUser.phone,
            memberCode: targetUser.memberCode,
            userId: targetUser.id,
            deltaVnd: creditVnd,
            newBalanceVnd: nextPoints,
            date: now,
            refAction: 'VINCLUB chuyen tien',
            seedKey: targetInv.contractCode || targetInv.id,
          });
          const notice: DirectInboxMessage = {
            id: `dm-settle-${now.getTime()}`,
            kind: 'notification',
            targetUserId: userId,
            targetUserName: targetUser.fullName,
            title: settleSms.title,
            body: settleSms.body,
            sender: 'VinClub · Biến động số dư',
            createdAt: now.getTime(),
            date: todayIso(),
            time: nowTimeStr(now),
            readByUserIds: [],
          };

          box.current = {
            nextPoints,
            nextLockedBalance,
            nextTotalProfit,
            creditVnd,
            entry,
            notice,
          };

          return {
            ...prev,
            users: prev.users.map((u) => {
              if (u.id !== userId) return u;
              return {
                ...u,
                points: nextPoints,
                availableBalance: nextPoints,
                lockedProjectBalance: nextLockedBalance,
                totalProfitAccumulated: nextTotalProfit,
                history: [entry, ...u.history],
                investments: nextInvestments,
              };
            }),
            directMessages: [notice, ...prev.directMessages],
          };
        });

        if (!box.current) {
          return {
            ok: false,
            synced: false,
            error: 'Hợp đồng không tồn tại hoặc đã được tất toán trước đó.',
          };
        }

        const op = box.current;
        recordAdminAudit({
          action: 'settle_contract',
          targetUserId: userId,
          targetLabel: op.notice.targetUserName ?? userId,
          summary: `${op.entry.title} (+${formatVnd(op.creditVnd)})`,
        });
        return { ok: true, synced: true, creditVnd: op.creditVnd };
      },

      runAutoContractPayouts: async (): Promise<{
        ok: boolean;
        summary?: ContractAutoPayoutSummary;
        error?: string;
      }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền chạy quét tất toán hợp đồng.',
          };
        }
        try {
          const vn = getVietnamTimeInfo();
          const localRes = settleMaturedContractsLocal();
          const activeCount = sharedRef.current.users.reduce(
            (sum, u) => sum + u.investments.filter((i) => i.status === 'active').length,
            0,
          );
          return {
            ok: true,
            summary: {
              executedAt: Date.now(),
              dateKey: vn.dateKey,
              checkedCount: activeCount + localRes.settledCount,
              settledCount: localRes.settledCount,
              alreadySettledCount: 0,
              notMaturedCount: activeCount,
              failedCount: 0,
              totalPrincipalReturned: localRes.totalPrincipal,
              totalProfitPaid: localRes.totalProfit,
              totalPayout: localRes.totalPrincipal + localRes.totalProfit,
              results: [],
            },
          };
        } catch (error) {
          return {
            ok: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể kiểm tra trả lãi hợp đồng đến hạn.',
          };
        }
      },

      toggleProjectStatus: async (
        projectId: string,
        isOpen: boolean,
        options?: { autoNotify?: boolean },
      ): Promise<{ ok: boolean; synced: boolean; error?: string; autoCloseAt?: number | null }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền mở/đóng dự án.',
          };
        }
        const target = sharedRef.current.projects.find((p) => p.id === projectId);
        const nowMs = Date.now();
        const openedAt = isOpen ? nowMs : target?.openedAt ?? null;
        const autoCloseAt = isOpen ? nowMs + AUTO_CLOSE_DURATION_MS : null;
        const eventKey = isOpen ? `open_${projectId}_${Math.floor(nowMs / 1000)}` : null;

        if (eventKey) {
          processedProjectEventsRef.current.add(eventKey);
        }

        // Không tự động gửi thông báo khi mở/đóng dự án; Quản trị viên chủ động gửi thông báo dự án sắp mở theo mẫu banner.
        void options;

        commitShared((prev) => ({
          ...prev,
          projectsInitialized: true,
          projects: prev.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  isOpen,
                  scheduledOpenAt: null,
                  openedAt,
                  autoCloseAt,
                  lastAutoEventKey: eventKey ?? p.lastAutoEventKey,
                }
              : p,
          ),
          projectStatuses: {
            ...prev.projectStatuses,
            [projectId]: isOpen,
          },
        }));
        return { ok: true, synced: true, autoCloseAt };
      },

      scheduleProjectOpen: async (
        projectId: string,
        scheduledOpenAt: number,
        autoNotifyOnToggle = false,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền hẹn giờ mở dự án.',
          };
        }
        const target = sharedRef.current.projects.find((p) => p.id === projectId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy gói dự án để hẹn giờ.' };
        }
        const cleanEpoch = Math.round(scheduledOpenAt);
        if (!Number.isFinite(cleanEpoch) || cleanEpoch <= Date.now() + 5_000) {
          return {
            ok: false,
            synced: false,
            error: 'Thời điểm hẹn mở phải lớn hơn thời gian hiện tại ít nhất 10 giây.',
          };
        }

        commitShared((prev) => ({
          ...prev,
          projectsInitialized: true,
          projects: prev.projects.map((p) =>
            p.id === projectId
              ? {
                  ...p,
                  isOpen: false,
                  scheduledOpenAt: cleanEpoch,
                  autoCloseAt: null,
                  autoNotifyOnToggle,
                }
              : p,
          ),
          projectStatuses: {
            ...prev.projectStatuses,
            [projectId]: false,
          },
        }));
        return { ok: true, synced: true };
      },

      cancelProjectSchedule: async (
        projectId: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền hủy lịch dự án.',
          };
        }
        const target = sharedRef.current.projects.find((p) => p.id === projectId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy gói dự án.' };
        }

        commitShared((prev) => ({
          ...prev,
          projectsInitialized: true,
          projects: prev.projects.map((p) =>
            p.id === projectId ? { ...p, scheduledOpenAt: null } : p,
          ),
        }));
        return { ok: true, synced: true };
      },

      setProjectAutoNotify: async (
        projectId: string,
        enabled: boolean,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền cài đặt thông báo dự án.',
          };
        }
        const target = sharedRef.current.projects.find((p) => p.id === projectId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy gói dự án.' };
        }

        commitShared((prev) => ({
          ...prev,
          projectsInitialized: true,
          projects: prev.projects.map((p) =>
            p.id === projectId ? { ...p, autoNotifyOnToggle: enabled } : p,
          ),
        }));
        return { ok: true, synced: true };
      },

      createProject: async (
        input: InvestmentProjectInput,
      ): Promise<{ ok: boolean; project?: InvestmentProject; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền tạo gói dự án mới.',
          };
        }
        const name = input.name.trim();
        const location = input.location.trim();
        const scaleText = input.scaleText.trim();
        const profitRateNum = Number(input.profitRateNum);
        const durationMinutes = Math.round(
          Number(input.durationMinutes ?? input.durationDays),
        );
        const minInvestmentRaw = Math.round(Number(input.minInvestmentRaw));
        const maxInvestmentRaw =
          input.maxInvestmentRaw && Number(input.maxInvestmentRaw) > 0
            ? Math.round(Number(input.maxInvestmentRaw))
            : Math.max(minInvestmentRaw * 100, minInvestmentRaw);

        if (!name) return { ok: false, synced: false, error: 'Vui lòng nhập tên dự án.' };
        if (!location) return { ok: false, synced: false, error: 'Vui lòng nhập khu vực/địa điểm.' };
        if (!scaleText) return { ok: false, synced: false, error: 'Vui lòng nhập quy mô dự án.' };
        if (!Number.isFinite(profitRateNum) || profitRateNum <= 0 || profitRateNum > 1000) {
          return { ok: false, synced: false, error: 'Lợi nhuận/lãi suất (%) phải lớn hơn 0.' };
        }
        if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 525_600) {
          return { ok: false, synced: false, error: 'Kỳ hạn (phút) phải từ 1 đến 525.600 phút.' };
        }
        if (!Number.isFinite(minInvestmentRaw) || minInvestmentRaw <= 0) {
          return { ok: false, synced: false, error: 'Số tiền đầu tư tối thiểu phải lớn hơn 0.' };
        }
        if (maxInvestmentRaw < minInvestmentRaw) {
          return {
            ok: false,
            synced: false,
            error: 'Số tiền đầu tư tối đa phải lớn hơn hoặc bằng số tiền tối thiểu.',
          };
        }

        const existingMaxSort = sharedRef.current.projects.reduce(
          (max, p) => Math.max(max, p.sortOrder ?? 0),
          -1,
        );
        const newProject: InvestmentProject = {
          id: slugifyProjectId(input.brand, name),
          brand: input.brand,
          name,
          location,
          scaleText,
          image: input.image?.trim() || getDefaultImageForBrand(input.brand),
          panoramaImage: input.panoramaImage?.trim() || undefined,
          badge:
            input.badge?.trim() ||
            `${input.isOpen ? 'ĐANG MỞ ĐẦU TƯ' : 'TẠM ĐÓNG'} • ${input.brand.toUpperCase()}`,
          profitRate: formatProfitRateStr(profitRateNum),
          profitRateNum: Math.round(profitRateNum * 100) / 100,
          durationText: `${durationMinutes} phút`,
          durationMinutes,
          durationDays: durationMinutes,
          minInvestmentText: formatMinInvestmentText(minInvestmentRaw),
          minInvestmentRaw,
          maxInvestmentRaw,
          projectValuation:
            input.projectValuation?.trim() || 'Theo hồ sơ phê duyệt hệ sinh thái VinGroup',
          paymentTerms:
            input.paymentTerms?.trim() ||
            'Thanh toán gốc và lợi nhuận toàn kỳ trực tiếp về tài khoản đối soát',
          description: input.description.trim(),
          progressPercent: Math.max(
            1,
            Math.min(100, Math.round(Number(input.progressPercent) || 35)),
          ),
          isOpen: Boolean(input.isOpen),
          sortOrder: existingMaxSort + 1,
          openedAt: input.isOpen ? Date.now() : null,
          autoCloseAt: input.isOpen ? Date.now() + AUTO_CLOSE_DURATION_MS : null,
          scheduledOpenAt: null,
          autoNotifyOnToggle: false,
        };

        commitShared((prev) => ({
          ...prev,
          projectsInitialized: true,
          projects: [...prev.projects, newProject],
          projectStatuses: {
            ...prev.projectStatuses,
            [newProject.id]: newProject.isOpen !== false,
          },
        }));
        return { ok: true, project: newProject, synced: true };
      },

      updateProject: async (
        projectId: string,
        input: InvestmentProjectInput,
      ): Promise<{ ok: boolean; project?: InvestmentProject; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền chỉnh sửa gói dự án.',
          };
        }
        const existing = sharedRef.current.projects.find((p) => p.id === projectId);
        if (!existing) {
          return { ok: false, synced: false, error: 'Không tìm thấy gói dự án cần cập nhật.' };
        }

        const name = input.name.trim();
        const location = input.location.trim();
        const scaleText = input.scaleText.trim();
        const profitRateNum = Number(input.profitRateNum);
        const durationMinutes = Math.round(
          Number(input.durationMinutes ?? input.durationDays),
        );
        const minInvestmentRaw = Math.round(Number(input.minInvestmentRaw));
        const maxInvestmentRaw =
          input.maxInvestmentRaw && Number(input.maxInvestmentRaw) > 0
            ? Math.round(Number(input.maxInvestmentRaw))
            : Math.max(minInvestmentRaw * 100, minInvestmentRaw);

        if (!name) return { ok: false, synced: false, error: 'Vui lòng nhập tên dự án.' };
        if (!location) return { ok: false, synced: false, error: 'Vui lòng nhập khu vực/địa điểm.' };
        if (!scaleText) return { ok: false, synced: false, error: 'Vui lòng nhập quy mô dự án.' };
        if (!Number.isFinite(profitRateNum) || profitRateNum <= 0 || profitRateNum > 1000) {
          return { ok: false, synced: false, error: 'Lợi nhuận/lãi suất (%) phải lớn hơn 0.' };
        }
        if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 525_600) {
          return { ok: false, synced: false, error: 'Kỳ hạn (phút) phải từ 1 đến 525.600 phút.' };
        }
        if (!Number.isFinite(minInvestmentRaw) || minInvestmentRaw <= 0) {
          return { ok: false, synced: false, error: 'Số tiền đầu tư tối thiểu phải lớn hơn 0.' };
        }
        if (maxInvestmentRaw < minInvestmentRaw) {
          return {
            ok: false,
            synced: false,
            error: 'Số tiền đầu tư tối đa phải lớn hơn hoặc bằng số tiền tối thiểu.',
          };
        }

        const nowMs = Date.now();
        const wasEffectivelyClosed =
          existing.isOpen === false ||
          (typeof existing.autoCloseAt === 'number' &&
            existing.autoCloseAt > 0 &&
            existing.autoCloseAt <= nowMs);
        const prevMinutes = Math.max(
          1,
          Math.round(existing.durationMinutes ?? existing.durationDays ?? 10),
        );
        const syncedPaymentTerms = input.paymentTerms?.trim()
          ? input.paymentTerms.trim()
          : prevMinutes !== durationMinutes && existing.paymentTerms
            ? existing.paymentTerms.replace(
                new RegExp(`\\b${prevMinutes}\\s*phút\\b`, 'gi'),
                `${durationMinutes} phút`,
              )
            : existing.paymentTerms;
        const resolvedBadge = input.badge?.trim()
          ? input.badge.trim()
          : existing.badge
            ? input.isOpen
              ? existing.badge.replace(/^TẠM ĐÓNG\b/i, 'ĐANG MỞ ĐẦU TƯ')
              : existing.badge.replace(/^ĐANG MỞ ĐẦU TƯ\b/i, 'TẠM ĐÓNG')
            : `${input.isOpen ? 'ĐANG MỞ ĐẦU TƯ' : 'TẠM ĐÓNG'} • ${input.brand.toUpperCase()}`;

        const updated: InvestmentProject = {
          ...existing,
          brand: input.brand,
          name,
          location,
          scaleText,
          image: input.image?.trim() || existing.image || getDefaultImageForBrand(input.brand),
          panoramaImage:
            input.panoramaImage !== undefined
              ? input.panoramaImage.trim() || undefined
              : existing.panoramaImage,
          badge: resolvedBadge,
          profitRate: formatProfitRateStr(profitRateNum),
          profitRateNum: Math.round(profitRateNum * 100) / 100,
          durationText: `${durationMinutes} phút`,
          durationMinutes,
          durationDays: durationMinutes,
          minInvestmentText: formatMinInvestmentText(minInvestmentRaw),
          minInvestmentRaw,
          maxInvestmentRaw,
          projectValuation: input.projectValuation?.trim() || existing.projectValuation,
          paymentTerms: syncedPaymentTerms,
          description: input.description.trim(),
          progressPercent: Math.max(
            1,
            Math.min(100, Math.round(Number(input.progressPercent) || existing.progressPercent)),
          ),
          isOpen: Boolean(input.isOpen),
          openedAt:
            input.isOpen && wasEffectivelyClosed ? nowMs : existing.openedAt ?? null,
          autoCloseAt:
            input.isOpen && wasEffectivelyClosed
              ? nowMs + AUTO_CLOSE_DURATION_MS
              : input.isOpen
                ? existing.autoCloseAt ?? null
                : null,
          scheduledOpenAt: input.isOpen ? null : existing.scheduledOpenAt ?? null,
        };

        commitShared((prev) => ({
          ...prev,
          projectsInitialized: true,
          projects: prev.projects.map((p) => (p.id === projectId ? updated : p)),
          projectStatuses: {
            ...prev.projectStatuses,
            [projectId]: updated.isOpen !== false,
          },
        }));
        return { ok: true, project: updated, synced: true };
      },

      updateProjectImages: async (
        projectId: string,
        images: { image?: string; panoramaImage?: string | null },
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền cập nhật ảnh dự án.',
          };
        }
        const existing = sharedRef.current.projects.find((p) => p.id === projectId);
        if (!existing) {
          return { ok: false, synced: false, error: 'Không tìm thấy gói dự án để thay ảnh.' };
        }

        commitShared((prev) => ({
          ...prev,
          projectsInitialized: true,
          projects: prev.projects.map((p) => {
            if (p.id !== projectId) return p;
            return {
              ...p,
              image: images.image ?? p.image,
              panoramaImage:
                images.panoramaImage === null
                  ? undefined
                  : images.panoramaImage !== undefined
                    ? images.panoramaImage
                    : p.panoramaImage,
            };
          }),
        }));
        return { ok: true, synced: true };
      },

      deleteProject: async (
        projectId: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền xóa gói dự án.',
          };
        }
        commitShared((prev) => {
          const nextStatuses = { ...prev.projectStatuses };
          delete nextStatuses[projectId];
          return {
            ...prev,
            projectsInitialized: true,
            projects: prev.projects.filter((p) => p.id !== projectId),
            projectStatuses: nextStatuses,
          };
        });
        return { ok: true, synced: true };
      },

      bulkToggleProjects: async (
        projectIds: string[],
        isOpen: boolean,
      ): Promise<{ ok: boolean; synced: boolean; updatedCount: number; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            updatedCount: 0,
            error: 'Chỉ Super Admin (leo1102) mới có quyền bật/tắt dự án hàng loạt.',
          };
        }
        const cleanIds = Array.from(new Set(projectIds.filter(Boolean)));
        if (cleanIds.length === 0) {
          return {
            ok: false,
            synced: false,
            updatedCount: 0,
            error: 'Vui lòng chọn ít nhất 1 dự án để thao tác.',
          };
        }
        const nowMs = Date.now();
        let updatedCount = 0;
        commitShared((prev) => {
          const applied = applyBulkToggleToProjects(
            prev.projects,
            prev.projectStatuses,
            cleanIds,
            isOpen,
            nowMs,
          );
          updatedCount = applied.updatedCount;
          return {
            ...prev,
            projectsInitialized: true,
            projects: applied.projects,
            projectStatuses: applied.projectStatuses,
          };
        });
        recordAdminAudit({
          action: 'project_update',
          summary: isOpen
            ? `Mở đầu tư hàng loạt ${updatedCount} gói dự án`
            : `Tạm đóng hàng loạt ${updatedCount} gói dự án`,
        });
        return { ok: true, synced: true, updatedCount };
      },

      bulkUpdateProjects: async (
        projectIds: string[],
        patch: BulkProjectUpdatePatch,
      ): Promise<{ ok: boolean; synced: boolean; updatedCount: number; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            updatedCount: 0,
            error: 'Chỉ Super Admin (leo1102) mới có quyền sửa thông tin dự án hàng loạt.',
          };
        }
        const cleanIds = Array.from(new Set(projectIds.filter(Boolean)));
        if (cleanIds.length === 0) {
          return {
            ok: false,
            synced: false,
            updatedCount: 0,
            error: 'Vui lòng chọn ít nhất 1 dự án để chỉnh sửa hàng loạt.',
          };
        }
        const validation = validateBulkProjectPatch(patch);
        if (!validation.ok) {
          return {
            ok: false,
            synced: false,
            updatedCount: 0,
            error: validation.error ?? 'Thông tin chỉnh sửa hàng loạt chưa hợp lệ.',
          };
        }
        const nowMs = Date.now();
        let updatedCount = 0;
        commitShared((prev) => {
          const applied = applyBulkUpdateToProjects(
            prev.projects,
            prev.projectStatuses,
            cleanIds,
            patch,
            nowMs,
          );
          updatedCount = applied.updatedCount;
          return {
            ...prev,
            projectsInitialized: true,
            projects: applied.projects,
            projectStatuses: applied.projectStatuses,
          };
        });
        const changedFields = [
          patch.isOpen !== undefined ? (patch.isOpen ? 'Mở dự án' : 'Đóng dự án') : null,
          patch.profitRateNum !== undefined ? `Lãi suất ${patch.profitRateNum}%` : null,
          patch.durationMinutes !== undefined ? `Kỳ hạn ${patch.durationMinutes} phút` : null,
          patch.minInvestmentRaw !== undefined
            ? `Tối thiểu ${formatVnd(patch.minInvestmentRaw)}`
            : null,
          patch.maxInvestmentRaw !== undefined
            ? `Tối đa ${formatVnd(patch.maxInvestmentRaw)}`
            : null,
          patch.progressPercent !== undefined ? `Tiến độ ${patch.progressPercent}%` : null,
          patch.location?.trim() ? `Khu vực: ${patch.location.trim()}` : null,
          patch.projectValuation?.trim() ? 'Định giá dự án' : null,
          patch.paymentTerms?.trim() ? 'Điều khoản thanh toán' : null,
        ].filter(Boolean);
        recordAdminAudit({
          action: 'project_update',
          summary: `Cập nhật hàng loạt ${updatedCount} dự án (${changedFields.join(', ')})`,
        });
        return { ok: true, synced: true, updatedCount };
      },

      sendAdminCskhReply: (userId: string, text: string, images: CskhChatImage[] = []) => {
        if (!isSuperAdmin) return;
        const clean = text.trim();
        if (!clean && images.length === 0) return;
        const now = new Date();
        const reply: CskhChatMessage = {
          id: `cskh-adm-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
          userId,
          from: 'admin',
          senderName: 'CSKH VinClub (Super Admin)',
          text: clean,
          images: images.length > 0 ? images : undefined,
          timestamp: now.getTime(),
          timeLabel: nowTimeStr(now),
          delivery: undefined,
        };
        commitShared((prev) => ({
          ...prev,
          cskhMessages: [...prev.cskhMessages, reply],
          cskhUnreadByAdmin: {
            ...prev.cskhUnreadByAdmin,
            [userId]: 0,
          },
        }));
      },

      receiveExternalCskhMessage: (
        userId: string,
        text: string,
        images: CskhChatImage[] = [],
        senderName?: string,
      ) => {
        const clean = text.trim();
        if (!userId || (!clean && images.length === 0)) return;
        const now = new Date();
        commitShared((prev) => {
          const targetUser = prev.users.find((u) => u.id === userId);
          const duplicate = prev.cskhMessages.some(
            (m) =>
              m.userId === userId &&
              m.from === 'user' &&
              m.text === clean &&
              Math.abs(m.timestamp - now.getTime()) < 3000,
          );
          if (duplicate) return prev;
          const incoming: CskhChatMessage = {
            id: `cskh-ext-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
            userId,
            from: 'user',
            senderName: senderName?.trim() || targetUser?.fullName || 'Hội viên VinClub',
            text: clean,
            images: images.length > 0 ? images : undefined,
            timestamp: now.getTime(),
            timeLabel: nowTimeStr(now),
            delivery: undefined,
          };
          return {
            ...prev,
            cskhMessages: [...prev.cskhMessages, incoming],
            cskhUnreadByAdmin: {
              ...prev.cskhUnreadByAdmin,
              [userId]: (prev.cskhUnreadByAdmin[userId] ?? 0) + 1,
            },
          };
        });
      },

      retryAdminCskhReply: (userId: string, messageId: string) => {
        if (!isSuperAdmin) return;
        recoverFailedCskhMessage(userId, messageId, 'admin');
      },

      deleteAdminCskhMessage: async (
        userId: string,
        messageId: string,
      ): Promise<{ ok: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return { ok: false, error: 'Chỉ Super Admin (leo1102) mới có quyền xóa tin nhắn CSKH.' };
        }
        if (!userId || !messageId) return { ok: false, error: 'Thiếu thông tin tin nhắn.' };
        commitShared((prev) => {
          const remaining = prev.cskhMessages.filter(
            (m) => !(m.userId === userId && m.id === messageId),
          );
          const remainingUserCount = remaining.filter(
            (m) => m.userId === userId && m.from === 'user',
          ).length;
          const prevUnread = prev.cskhUnreadByAdmin[userId] ?? 0;
          const nextDeletedIds = Array.from(
            new Set([...(prev.deletedCskhMessageIds ?? []), messageId]),
          ).slice(-500);
          return {
            ...prev,
            cskhMessages: remaining,
            deletedCskhMessageIds: nextDeletedIds,
            cskhUnreadByAdmin: {
              ...prev.cskhUnreadByAdmin,
              [userId]: Math.min(prevUnread, remainingUserCount),
            },
          };
        });
        return { ok: true };
      },

      clearAdminCskhThread: async (
        userId: string,
      ): Promise<{ ok: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return { ok: false, error: 'Chỉ Super Admin (leo1102) mới có quyền xóa hội thoại CSKH.' };
        }
        if (!userId) return { ok: false, error: 'Thiếu mã hội viên.' };
        const nowMs = Date.now();
        commitShared((prev) => ({
          ...prev,
          cskhMessages: prev.cskhMessages.filter((m) => m.userId !== userId),
          cskhClearedAt: {
            ...(prev.cskhClearedAt ?? {}),
            [userId]: nowMs,
          },
          cskhUnreadByAdmin: {
            ...prev.cskhUnreadByAdmin,
            [userId]: 0,
          },
        }));
        return { ok: true };
      },

      markAdminThreadRead: (userId: string) =>
        commitShared((prev) => ({
          ...prev,
          cskhUnreadByAdmin: {
            ...prev.cskhUnreadByAdmin,
            [userId]: 0,
          },
        })),

      customerCskhQuickReplies: shared.customerCskhQuickReplies,
      adminCskhQuickReplies: shared.adminCskhQuickReplies,
      referralConfig: shared.referralConfig,
      auditLogs: shared.adminAuditLogs,
      adminPrefs: shared.adminPrefs ?? null,

      updateAdminPrefs: (nextPrefs: Record<string, unknown>) => {
        if (!isSuperAdmin) return;
        commitShared((prev) => ({
          ...prev,
          adminPrefs: {
            ...nextPrefs,
            updatedAt: Date.now(),
          },
        }));
      },

      updateCustomerCskhQuickReplies: (items: string[]) => {
        if (!isSuperAdmin) return;
        const cleaned = items
          .map((item) => item.trim().slice(0, 120))
          .filter((item) => item.length > 0)
          .slice(0, 12);
        const nextCustomer =
          cleaned.length > 0 ? cleaned : [...DEFAULT_CUSTOMER_CSKH_QUICK_REPLIES];
        commitShared((prev) => ({
          ...prev,
          customerCskhQuickReplies: nextCustomer,
        }));
        recordAdminAudit({
          action: 'quick_replies_update',
          summary: `Cập nhật ${nextCustomer.length} tin nhắn gợi ý phía khách hàng`,
        });
      },

      updateAdminCskhQuickReplies: (items: string[]) => {
        if (!isSuperAdmin) return;
        const cleaned = items
          .map((item) => item.trim().slice(0, 240))
          .filter((item) => item.length > 0)
          .slice(0, 12);
        const nextAdmin =
          cleaned.length > 0 ? cleaned : [...DEFAULT_ADMIN_CSKH_QUICK_REPLIES];
        commitShared((prev) => ({
          ...prev,
          adminCskhQuickReplies: nextAdmin,
        }));
        recordAdminAudit({
          action: 'quick_replies_update',
          summary: `Cập nhật ${nextAdmin.length} câu trả lời nhanh của Admin`,
        });
      },

      resetCskhQuickReplies: (target: 'customer' | 'admin') => {
        if (!isSuperAdmin) return;
        const nextCustomer =
          target === 'customer'
            ? [...DEFAULT_CUSTOMER_CSKH_QUICK_REPLIES]
            : sharedRef.current.customerCskhQuickReplies;
        const nextAdmin =
          target === 'admin'
            ? [...DEFAULT_ADMIN_CSKH_QUICK_REPLIES]
            : sharedRef.current.adminCskhQuickReplies;
        commitShared((prev) => ({
          ...prev,
          customerCskhQuickReplies: nextCustomer,
          adminCskhQuickReplies: nextAdmin,
        }));
        recordAdminAudit({
          action: 'quick_replies_update',
          summary: `Khôi phục mặc định tin nhắn nhanh (${target === 'customer' ? 'Khách hàng' : 'Admin'})`,
        });
      },

      updateReferralConfig: async (
        nextConfig: ReferralConfig,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền cấu hình mã giới thiệu.',
          };
        }
        const cleanedCodes = Array.from(
          new Set(
            nextConfig.codes
              .map((c) => normalizeReferralCode(c).slice(0, 40))
              .filter((c) => c.length > 0),
          ),
        ).slice(0, 20);
        if (cleanedCodes.length === 0) {
          return { ok: false, synced: false, error: 'Cần ít nhất 1 mã giới thiệu hợp lệ.' };
        }
        const normalized: ReferralConfig = {
          codes: cleanedCodes,
          required: Boolean(nextConfig.required),
        };
        commitShared((prev) => ({
          ...prev,
          referralConfig: normalized,
        }));
        recordAdminAudit({
          action: 'referral_config_update',
          summary: `Cập nhật mã giới thiệu (${normalized.codes.join(', ')}) · ${
            normalized.required ? 'Bắt buộc' : 'Tùy chọn'
          }`,
        });
        return { ok: true, synced: false };
      },

      sendOneWayMessage: async (payload: {
        kind: DirectMessageKind;
        targetUserId: 'all' | string;
        title: string;
        body: string;
        sender?: string;
        image?: string;
        eventType?: ProjectNotificationEventType;
        projectId?: string;
        projectName?: string;
        requiresSignature?: boolean;
        contractCode?: string;
        idPrefix?: string;
      }): Promise<{ ok: boolean; synced: boolean; error?: string; message?: DirectInboxMessage }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền gửi thông báo/hòm thư hệ thống.',
          };
        }
        const now = new Date();
        const title = payload.title.trim();
        const body = payload.body.trim();
        if (!title || !body) {
          return { ok: false, synced: false, error: 'Vui lòng nhập đầy đủ tiêu đề và nội dung.' };
        }
        const isContract = Boolean(payload.requiresSignature && payload.kind === 'inbox');
        if (isContract && payload.targetUserId === 'all') {
          return {
            ok: false,
            synced: false,
            error: 'Bản hợp đồng cần ký điện tử phải chọn cụ thể 1 hội viên nhận.',
          };
        }
        const resolvedContractCode = isContract
          ? (payload.contractCode?.trim() || `HD-${todayIso().replace(/-/g, '')}-${String(now.getTime()).slice(-4)}`)
          : undefined;
        let created: DirectInboxMessage | null = null;
        commitShared((prev) => {
          const targetUser =
            payload.targetUserId === 'all'
              ? null
              : prev.users.find((u) => u.id === payload.targetUserId);
          const cleanPrefix = (payload.idPrefix || 'dm').replace(/[^a-zA-Z0-9_-]/g, '') || 'dm';
          const msg: DirectInboxMessage = {
            id: `${cleanPrefix}-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: payload.kind,
            targetUserId: payload.targetUserId,
            targetUserName: targetUser ? targetUser.fullName : 'Toàn bộ hội viên',
            title,
            body,
            sender: payload.sender?.trim() || 'Ban Quản trị VinClub',
            createdAt: now.getTime(),
            date: todayIso(),
            time: nowTimeStr(now),
            readByUserIds: [],
            image:
              payload.image && payload.image.trim().length > 0 && payload.image.length <= 320_000
                ? payload.image.trim()
                : undefined,
            eventType: payload.eventType,
            projectId: payload.projectId,
            projectName: payload.projectName,
            requiresSignature: isContract,
            contractCode: resolvedContractCode,
            contractStatus: isContract ? 'pending_signature' : undefined,
          };
          created = msg;
          return {
            ...prev,
            directMessages: [msg, ...prev.directMessages],
          };
        });
        if (created) {
          const createdMsg: DirectInboxMessage = created;
          recordAdminAudit({
            action: 'broadcast_message',
            targetUserId: payload.targetUserId === 'all' ? null : payload.targetUserId,
            targetLabel: createdMsg.targetUserName ?? 'Toàn bộ hội viên',
            summary: isContract
              ? `Gửi Hợp đồng cần ký (${resolvedContractCode}): "${title}"`
              : `Gửi ${payload.kind === 'inbox' ? 'Hòm thư' : 'Thông báo'}: "${title}"`,
          });
        }
        return { ok: true, synced: false, message: created ?? undefined };
      },

      updateUserTier: async (
        userId: string,
        nextTierSelection: CardTier | 'auto',
      ): Promise<{
        ok: boolean;
        synced: boolean;
        tier?: CardTier;
        tierLockedByAdmin?: boolean;
        error?: string;
      }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền thay đổi hạng thẻ hội viên.',
          };
        }
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy tài khoản hội viên.' };
        }

        const isAuto = nextTierSelection === 'auto';
        const resolvedTier: CardTier = isAuto
          ? seed.getTierForPoints(target.points)
          : nextTierSelection;
        const tierLockedByAdmin = !isAuto;
        const rate = DAILY_INTEREST_RATES[resolvedTier];
        const tierLabel = DAILY_INTEREST_TIER_LABELS[resolvedTier];

        const now = new Date();
        const notice: DirectInboxMessage = {
          id: `dm-tier-${now.getTime()}`,
          kind: 'notification',
          targetUserId: userId,
          targetUserName: target.fullName,
          title: `Cập nhật hạng thẻ: ${tierLabel} (${rate}%/ngày)`,
          body: isAuto
            ? `Hạng thẻ của bạn được chuyển về chế độ tự động theo số dư hiện tại (${tierLabel} · lãi suất 09:00 là ${rate}%/ngày).`
            : `Quản trị viên đã cập nhật hạng thẻ của bạn lên ${tierLabel}. Hệ thống tự động áp dụng đúng mức lãi suất 09:00 của hạng ${tierLabel} (${rate}%/ngày trên số dư khả dụng).`,
          sender: 'Ban Quản trị VinClub',
          createdAt: now.getTime(),
          date: todayIso(),
          time: nowTimeStr(now),
          readByUserIds: [],
        };

        commitShared((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === userId ? { ...u, tier: resolvedTier, tierLockedByAdmin } : u,
          ),
          directMessages: [notice, ...prev.directMessages],
        }));

        recordAdminAudit({
          action: 'update_tier',
          targetUserId: userId,
          targetLabel: target.fullName,
          summary: isAuto
            ? `Chuyển hạng thẻ về tự động (${tierLabel} · ${rate}%/ngày)`
            : `Đổi hạng thẻ thành ${tierLabel} (lãi suất ${rate}%/ngày)`,
        });

        return {
          ok: true,
          synced: true,
          tier: resolvedTier,
          tierLockedByAdmin,
        };
      },

      setUserAccountLock: async (
        userId: string,
        locked: boolean,
        reason?: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền khóa/mở khóa tài khoản.',
          };
        }
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy tài khoản hội viên.' };
        }
        if (
          locked &&
          (isSuperAdminUsername(target.username ?? '') ||
            target.id === `admin-${SUPER_ADMIN_USERNAME}`)
        ) {
          return {
            ok: false,
            synced: false,
            error: 'Không thể khóa tài khoản Super Admin tối cao (leo1102).',
          };
        }
        const cleanReason = locked
          ? reason?.trim() || 'Tài khoản đang được tạm khóa bởi Super Admin để rà soát bảo mật.'
          : null;

        commitShared((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === userId
              ? { ...u, accountLocked: locked, accountLockReason: cleanReason }
              : u,
          ),
        }));

        recordAdminAudit({
          action: 'toggle_account_lock',
          targetUserId: userId,
          targetLabel: target.fullName,
          summary: locked
            ? `Khóa tài khoản hội viên${cleanReason ? ` — Lý do: ${cleanReason}` : ''}`
            : 'Mở khóa tài khoản hội viên',
        });

        return { ok: true, synced: true };
      },

      resetUserPassword: async (
        userId: string,
        newPassword: string,
        confirmPassword?: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền thay đổi mật khẩu đăng nhập của người dùng.',
          };
        }
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy tài khoản người dùng.' };
        }
        if (
          isSuperAdminUsername(target.username ?? '') ||
          target.id === `admin-${SUPER_ADMIN_USERNAME}`
        ) {
          return {
            ok: false,
            synced: false,
            error: 'Không thể đặt lại mật khẩu tài khoản Super Admin tối cao tại đây.',
          };
        }

        const validation = validateAdminPasswordResetInput({
          newPassword,
          confirmPassword: confirmPassword ?? newPassword,
        });
        if (!validation.ok) {
          return {
            ok: false,
            synced: false,
            error: validation.error ?? 'Mật khẩu mới không hợp lệ.',
          };
        }

        const newHash = await hashAccountPassword(newPassword);
        const now = new Date();
        const notice: DirectInboxMessage = {
          id: `dm-pwreset-${now.getTime()}`,
          kind: 'notification',
          targetUserId: userId,
          targetUserName: target.fullName,
          title: 'Mật khẩu đăng nhập đã được cập nhật',
          body: 'Quản trị viên VinClub đã thay đổi mật khẩu đăng nhập cho tài khoản của bạn. Vui lòng sử dụng mật khẩu mới được cấp để đăng nhập và đổi lại mật khẩu trong mục Cài đặt nếu cần.',
          sender: 'Ban Quản trị VinClub',
          createdAt: now.getTime(),
          date: todayIso(),
          time: nowTimeStr(now),
          readByUserIds: [],
        };

        commitShared((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  passwordHash: newHash,
                  passwordMask: '••••••',
                }
              : u,
          ),
          directMessages: [notice, ...prev.directMessages],
        }));

        recordAdminAudit({
          action: 'reset_user_password',
          targetUserId: userId,
          targetLabel: target.fullName,
          summary: `Đặt lại mật khẩu đăng nhập cho hội viên ${target.fullName} (@${target.username})`,
        });

        return { ok: true, synced: true };
      },

      deleteUser: async (
        userId: string,
      ): Promise<{ ok: boolean; synced: boolean; deletedName?: string; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền xóa tài khoản người dùng.',
          };
        }
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy tài khoản người dùng.' };
        }
        if (
          isSuperAdminUsername(target.username ?? '') ||
          target.id === `admin-${SUPER_ADMIN_USERNAME}`
        ) {
          return {
            ok: false,
            synced: false,
            error: 'Không thể xóa tài khoản Super Admin tối cao (leo1102).',
          };
        }

        commitShared((prev) => {
          const remainingUsers = prev.users.filter((u) => u.id !== userId);
          const nextUnread = { ...prev.cskhUnreadByAdmin };
          delete nextUnread[userId];
          const nextDeleted = Array.from(new Set([...(prev.deletedUserIds ?? []), userId])).slice(
            -500,
          );
          return {
            ...prev,
            activeUserId:
              prev.activeUserId === userId ? (remainingUsers[0]?.id ?? '') : prev.activeUserId,
            users: remainingUsers,
            deletedUserIds: nextDeleted,
            cskhMessages: prev.cskhMessages.filter((m) => m.userId !== userId),
            cskhUnreadByAdmin: nextUnread,
            directMessages: prev.directMessages.filter((m) => m.targetUserId !== userId),
          };
        });

        recordAdminAudit({
          action: 'delete_user',
          targetUserId: userId,
          targetLabel: target.fullName,
          summary: `Xóa vĩnh viễn người dùng ${target.fullName} (${target.memberCode}${target.phone ? ` · ${target.phone}` : ''})`,
        });

        return { ok: true, synced: true, deletedName: target.fullName };
      },

      setUserWithdrawLock: async (
        userId: string,
        locked: boolean,
        reason?: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            synced: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền khóa/mở khóa rút tiền.',
          };
        }
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy tài khoản hội viên.' };
        }
        if (
          locked &&
          (isSuperAdminUsername(target.username ?? '') ||
            target.id === `admin-${SUPER_ADMIN_USERNAME}`)
        ) {
          return {
            ok: false,
            synced: false,
            error: 'Không thể khóa rút tiền của tài khoản Super Admin tối cao (leo1102).',
          };
        }
        const cleanReason = locked
          ? reason?.trim() || 'Tính năng rút tiền đang tạm khóa để kiểm tra đối soát. Vui lòng liên hệ CSKH.'
          : null;
        const now = new Date();
        const notice: DirectInboxMessage = {
          id: `dm-wdlock-${now.getTime()}`,
          kind: 'notification',
          targetUserId: userId,
          targetUserName: target.fullName,
          title: locked ? 'Tạm khóa tính năng rút tiền VNĐ' : 'Đã mở lại tính năng rút tiền VNĐ',
          body: locked
            ? `Quản trị viên đã tạm khóa tính năng rút tiền trên tài khoản của bạn. Lý do: ${cleanReason}`
            : 'Tính năng rút tiền VNĐ trên tài khoản của bạn đã được mở lại bình thường.',
          sender: 'Ban Quản trị VinClub',
          createdAt: now.getTime(),
          date: todayIso(),
          time: nowTimeStr(now),
          readByUserIds: [],
        };

        commitShared((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === userId
              ? { ...u, withdrawLocked: locked, withdrawLockReason: cleanReason }
              : u,
          ),
          directMessages: [notice, ...prev.directMessages],
        }));

        recordAdminAudit({
          action: 'toggle_withdraw_lock',
          targetUserId: userId,
          targetLabel: target.fullName,
          summary: locked
            ? `Khóa tính năng rút tiền${cleanReason ? ` — Lý do: ${cleanReason}` : ''}`
            : 'Mở khóa tính năng rút tiền',
        });

        return { ok: true, synced: true };
      },

      toggleUserDailyInterest: async (
        userId: string,
        enabled: boolean,
      ): Promise<{ ok: boolean; synced?: boolean; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            error: 'Chỉ Super Admin (leo1102) mới có quyền bật/tắt tính lãi tự động.',
          };
        }
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, error: 'Không tìm thấy tài khoản hội viên.' };
        }

        const now = new Date();
        const vn = getVietnamTimeInfo(now);

        commitShared((prev) => {
          const addedNotices: DirectInboxMessage[] = [];
          const nextUsers = prev.users.map((u) => {
            if (u.id !== userId) return u;
            const updated: AdminUserRecord = { ...u, dailyInterestEnabled: enabled };
            if (
              enabled &&
              vn.isAfterCutoff &&
              updated.points > 0 &&
              updated.lastInterestDate !== vn.dateKey
            ) {
              const outcome = applyDailyInterestToUserRecord(updated, {
                now,
                dateKey: vn.dateKey,
                triggeredBy: 'admin',
                forceBeforeCutoff: false,
              });
              if (outcome.notice) addedNotices.push(outcome.notice);
              return outcome.user;
            }
            return updated;
          });
          return {
            ...prev,
            users: nextUsers,
            directMessages:
              addedNotices.length > 0
                ? [...addedNotices, ...prev.directMessages]
                : prev.directMessages,
          };
        });

        recordAdminAudit({
          action: 'toggle_interest',
          targetUserId: userId,
          targetLabel: target.fullName,
          summary: enabled
            ? 'Bật tự động tính lãi 09:00 hàng ngày'
            : 'Tắt tự động tính lãi 09:00 hàng ngày',
        });

        return { ok: true, synced: true };
      },

      runDailyInterestBatch: async (options?: {
        dateKey?: string;
        forceBeforeCutoff?: boolean;
      }): Promise<{ ok: boolean; summary?: DailyInterestBatchSummary; error?: string }> => {
        if (!isSuperAdmin) {
          return {
            ok: false,
            error: 'Chỉ Super Admin (leo1102) đã đăng nhập mới có quyền chạy chốt lãi toàn hệ thống.',
          };
        }
        try {
          let batchSummary: DailyInterestBatchSummary | null = null;
          commitShared((prev) => {
            const outcome = applyDailyInterestBatch(prev.users, {
              dateKey: options?.dateKey,
              triggeredBy: 'admin',
              forceBeforeCutoff: options?.forceBeforeCutoff ?? true,
            });
            batchSummary = outcome.summary;
            if (!outcome.changed) return prev;
            return {
              ...prev,
              users: outcome.users,
              directMessages:
                outcome.notices.length > 0
                  ? [...outcome.notices, ...prev.directMessages]
                  : prev.directMessages,
            };
          });

          const summary: DailyInterestBatchSummary =
            batchSummary ??
            applyDailyInterestBatch(sharedRef.current.users, {
              dateKey: options?.dateKey,
              triggeredBy: 'admin',
              forceBeforeCutoff: options?.forceBeforeCutoff ?? true,
            }).summary;

          recordAdminAudit({
            action: 'run_interest_batch',
            summary: `Chốt lãi ${summary.dateKey}: cộng lãi ${summary.creditedCount}/${summary.totalUsers} tài khoản (+${formatVnd(summary.totalInterestPaid)})`,
          });
          return { ok: true, summary };
        } catch (error) {
          return {
            ok: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể chạy chốt lãi hàng ngày.',
          };
        }
      },
    },
  };
}

export type Account = ReturnType<typeof useAccount>;
