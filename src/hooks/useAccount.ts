import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_UID,
  OperationType,
  auth,
  changeFirebaseUserPassword,
  db,
  extractUsernameFromFirebaseEmail,
  handleFirestoreError,
  isFirebaseMemberSyncEligible,
  registerWithFirebaseUsername,
  signInWithFirebaseUsername,
  signInWithGoogle as firebaseSignInWithGoogle,
  signOutFirebase as firebaseSignOut,
} from '../firebase';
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
import {
  adminAuditLogsCollection,
  adminDeleteUserDoc,
  adminSetUserAccountLockDoc,
  adminSetUserDailyInterestDoc,
  adminSetUserWithdrawLockDoc,
  adminUpdateKycDoc,
  adminUpdateUserTierDoc,
  checkIsAdminDoc,
  checkProjectsSeedInitialized,
  clearCskhConversationDocs,
  createAdminAuditLogDoc,
  createCskhMessageDoc,
  createDirectMessageDoc,
  createInvestmentAtomicBatch,
  createPointTransactionDoc,
  createProjectDoc,
  cskhQuickRepliesDocRef,
  deleteCskhMessageDoc,
  deleteProjectDoc,
  ensureFirebaseUserProfile,
  firestoreDocToAdminAuditLog,
  firestoreDocToAdminUser,
  firestoreDocToCskhMessage,
  firestoreDocToDirectMessage,
  firestoreDocToInterestLog,
  firestoreDocToInvestment,
  firestoreDocToPointEntry,
  firestoreDocToProject,
  firestoreDocToQuickRepliesConfig,
  firestoreDocToReferralConfig,
  markDirectMessageReadDoc,
  projectsCollection,
  redeemGiftAtomicBatch,
  referralConfigDocRef,
  sanitizeId,
  seedDefaultProjectsOnceIfEmpty,
  seedFundProjectsOnceIfMissing,
  settleInvestmentContractDoc,
  signInboxContractDoc,
  syncUserProfileFields,
  syncUserWalletFields,
  toggleProjectOpenDoc,
  updatePointTransactionStatusDoc,
  updateProjectDoc,
  updateProjectImagesDoc,
  updateProjectScheduleDoc,
  upsertCskhQuickRepliesConfigDoc,
  upsertReferralConfigDoc,
  userCskhCollection,
  userInterestLogsCollection,
  userInvestmentsCollection,
  userTransactionsCollection,
  withdrawPointsAtomicBatch,
} from '../lib/firestoreSync';
import {
  ServerOpsError,
  approveKycViaServer,
  approvePointRequestViaServer,
  buyServerWheelSpin,
  fetchServerWheelState,
  rejectKycViaServer,
  rejectPointRequestViaServer,
  spinServerWheel,
  updateUserTierViaServer,
} from '../lib/serverOpsApi';
import {
  ADMIN_LOGIN_USERNAME,
  hashAccountPassword,
  isReservedAdminUsername,
  normalizeReferralCode,
  normalizeUsername,
  validatePasswordChangeInput,
  validateRegistrationInput,
  verifyAccountPassword,
  verifyAdminCredentials,
} from '../lib/passwordAuth';
import { hashWithdrawPin, verifyWithdrawPinHash } from '../lib/pinHash';
import {
  evaluateCskhAutoClear,
  markUserEnteredCskh,
  markUserLeftCskh,
  readCskhAutoClearState,
} from '../lib/cskhAutoClear';
import {
  markCskhDelivery,
  mergeRemoteCskhThread,
  recoverInterruptedCskh,
} from '../lib/cskhDelivery';
import {
  AUTO_CLOSE_DURATION_MS,
  buildAutoProjectNotification,
} from '../lib/projectSchedule';
import { formatDate, formatVnd, todayIso } from '../lib/format';
import { formatBalanceAlertMessage, parseBalanceAlertNotice } from '../lib/balanceAlert';
import { createRealtimeNotificationDoc, syncUserPresence } from '../lib/firestoreSync';
import { dispatchServerWebPush } from '../lib/pwaPush';
import {
  calculateDailyInterestForAllUsers,
  calculateDailyInterestForUser,
  computeLockedProjectBalance,
  DAILY_INTEREST_RATES,
  DAILY_INTEREST_TIER_LABELS,
  getVietnamTimeInfo,
  type DailyInterestBatchSummary,
  type SingleUserDailyInterestResult,
} from '../services/dailyInterestService';
import {
  autoSettleMaturedContractsForUsers,
  buildContractSettlementTxId,
  computeContractSchedule,
  settleMaturedContractInFirestore,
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

function snapDocToCskhMessage(d: QueryDocumentSnapshot): CskhChatMessage {
  return {
    ...firestoreDocToCskhMessage(d.id, d.data() as Record<string, unknown>),
    delivery: d.metadata.hasPendingWrites ? 'sending' : undefined,
  };
}

function removedDocIds(snap: QuerySnapshot): Set<string> {
  return new Set(
    snap
      .docChanges()
      .filter((c) => c.type === 'removed')
      .map((c) => c.doc.id),
  );
}

const ADMIN_LOCAL_SESSION_KEY = 'vinclub.admin.local_session.v1';

function readPersistedAdminSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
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
    } else {
      window.sessionStorage.removeItem(ADMIN_LOCAL_SESSION_KEY);
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

/** Trạng thái tài khoản & hệ thống dùng chung, đồng bộ thời gian thực qua Firebase Firestore + BroadcastChannel. */
export function useAccount() {
  const [shared, setShared] = useState<VinClubSharedState>(() => loadSharedState());
  const sharedRef = useRef<VinClubSharedState>(shared);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(() => readPersistedAdminSession());
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [isLocalAdminSession, setIsLocalAdminSession] = useState(() =>
    readPersistedAdminSession(),
  );
  const [remoteUserIds, setRemoteUserIds] = useState<string[]>([]);
  const [focusedAdminUserId, setFocusedAdminUserId] = useState<string | null>(null);
  const remoteUserIdsRef = useRef<Set<string>>(new Set());
  const remoteDirectMsgIdsRef = useRef<Set<string>>(new Set());
  const processedProjectEventsRef = useRef<Set<string>>(new Set());
  const autoInterestCheckedRef = useRef<Set<string>>(new Set());
  const autoContractSettledRef = useRef<Set<string>>(new Set());
  const pendingRegistrationMetaRef = useRef<{
    username: string;
    fullName: string;
    phone: string;
    referralCode: string;
  } | null>(null);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);

  const [settings, setSettings] = useState({
    notifyOffers: true,
    notifyTransactions: true,
    hideBalanceByDefault: false,
  });
  const [wheelState, setWheelState] = useState<LuckyWheelDailyState>(() => createFreshWheelState());

  const UNSYNCED_PROFILE_KEY = 'vinclub_unsynced_profile_uids_v1';

  const readUnsyncedProfileUids = useCallback((): Set<string> => {
    try {
      const raw = window.localStorage.getItem(UNSYNCED_PROFILE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? new Set(parsed.filter((x): x is string => typeof x === 'string'))
        : new Set();
    } catch {
      return new Set();
    }
  }, []);

  const markProfileSyncState = useCallback(
    (uid: string, unsynced: boolean) => {
      const next = readUnsyncedProfileUids();
      if (unsynced) next.add(uid);
      else next.delete(uid);
      try {
        window.localStorage.setItem(UNSYNCED_PROFILE_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // Bỏ qua nếu trình duyệt chặn lưu trữ
      }
    },
    [readUnsyncedProfileUids],
  );

  const runFirestoreAsync = useCallback(
    (task: () => Promise<void>, fallbackProfileUid?: string) => {
      void task()
        .then(() => {
          if (fallbackProfileUid) {
            markProfileSyncState(fallbackProfileUid, false);
          }
        })
        .catch((error: unknown) => {
          if (fallbackProfileUid) {
            markProfileSyncState(fallbackProfileUid, true);
          }
          console.warn('Firestore background sync failed (kept local state):', error);
        });
    },
    [markProfileSyncState],
  );

  const firebaseUserRef = useRef<User | null>(firebaseUser);
  useEffect(() => {
    firebaseUserRef.current = firebaseUser;
  }, [firebaseUser]);

  // Đồng bộ liên tab theo thời gian thực qua BroadcastChannel & storage event.
  // Luôn giữ nguyên activeUserId của tab hiện tại để tab Admin không ghi đè người dùng đang mở ở tab Hội viên.
  useEffect(() => {
    const applyCrossTabState = (rawState: unknown) => {
      const incoming = normalizeState(rawState);
      const currentTabUid = firebaseUserRef.current?.uid ?? sharedRef.current.activeUserId;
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
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(CHANNEL_NAME);
      bc.onmessage = (event) => {
        if (event.data?.type === 'SYNC_STATE' && event.data.state) {
          applyCrossTabState(event.data.state);
        }
      };
      channelRef.current = bc;
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        applyCrossTabState(JSON.parse(event.newValue));
      } catch {
        // Bỏ qua dữ liệu không hợp lệ
      }
    };

    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      bc?.close();
      channelRef.current = null;
    };
  }, []);

  const commitShared = useCallback((updater: (prev: VinClubSharedState) => VinClubSharedState) => {
    const next = normalizeState(updater(sharedRef.current));
    sharedRef.current = next;
    setShared(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      try {
        // Fallback gọn nhẹ khi có nhiều ảnh lớn để không bao giờ mất dữ liệu cơ bản sau khi tải lại
        const slim: VinClubSharedState = {
          ...next,
          cskhMessages: next.cskhMessages.slice(-40).map((m) => ({
            ...m,
            images: m.images?.map((img) => ({
              ...img,
              url: img.url.length > 60_000 ? '' : img.url,
            })).filter((img) => img.url.length > 0),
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
    try {
      channelRef.current?.postMessage({ type: 'SYNC_STATE', state: next });
    } catch {
      // Bỏ qua nếu kênh đã đóng
    }
  }, []);

  // Theo dõi trạng thái xác thực Firebase Auth và khởi tạo hồ sơ hội viên trên Firestore.
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      if (!user) {
        remoteUserIdsRef.current.clear();
        remoteDirectMsgIdsRef.current.clear();
        setRemoteUserIds([]);
        setFirebaseUser(null);
        setIsFirebaseAdmin(false);
        setAuthReady(true);
        return;
      }

      const isBootstrapAdmin = Boolean(
        user.uid === BOOTSTRAP_ADMIN_UID ||
          (user.emailVerified &&
            user.email &&
            user.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()),
      );
      const hasAdminDoc = await checkIsAdminDoc(user.uid);
      if (cancelled) return;
      const adminFlag = isBootstrapAdmin || hasAdminDoc;
      const syncEligible = isFirebaseMemberSyncEligible(user);
      const cleanUsernameFromEmail = extractUsernameFromFirebaseEmail(user.email);
      const pendingMeta =
        pendingRegistrationMetaRef.current &&
        pendingRegistrationMetaRef.current.username === cleanUsernameFromEmail
          ? pendingRegistrationMetaRef.current
          : null;

      if (syncEligible) {
        try {
          await ensureFirebaseUserProfile({
            uid: user.uid,
            displayName: pendingMeta?.fullName ?? user.displayName,
            email: user.email,
            photoURL: user.photoURL,
            registeredAt: nowDateTimeStr(),
            username: pendingMeta?.username ?? cleanUsernameFromEmail,
            phone: pendingMeta?.phone,
            referralCode: pendingMeta?.referralCode,
          });
          if (pendingMeta) {
            pendingRegistrationMetaRef.current = null;
          }
        } catch (error) {
          // Giữ phiên hoạt động bằng hồ sơ cục bộ nếu Firestore tạm từ chối tạo hồ sơ mới
          console.warn('Unable to ensure remote Firestore profile (continuing with local session):', error);
        }
      }
      if (cancelled) return;

      remoteUserIdsRef.current.add(user.uid);
      setRemoteUserIds(Array.from(remoteUserIdsRef.current));

      // Đảm bảo tài khoản Firebase vừa đăng nhập trở thành activeUser ngay lập tức.
      commitShared((prev) => {
        const exists = prev.users.some((u) => u.id === user.uid);
        if (exists) {
          return { ...prev, activeUserId: user.uid };
        }
        const rawEmail = user.email ?? '';
        const isSynthetic = rawEmail.toLowerCase().endsWith('@member.vinclub.app');
        const storedEmail = isSynthetic ? '' : rawEmail;
        const cleanUsername = cleanUsernameFromEmail || user.uid;
        const fullName = (
          pendingMeta?.fullName ||
          user.displayName?.trim() ||
          cleanUsername ||
          'HỘI VIÊN VINCLUB'
        ).toUpperCase();
        const placeholder: AdminUserRecord = {
          id: user.uid,
          fullName,
          username: cleanUsername,
          phone: pendingMeta?.phone ?? '',
          passwordMask: '••••••',
          referralCode: pendingMeta?.referralCode ?? '',
          registeredAt: nowDateTimeStr(),
          createdAtMs: Date.now(),
          memberCode: sanitizeId(`VC-${user.uid.slice(0, 8).toUpperCase()}`, 'VC-USER').slice(0, 32),
          avatarUrl: user.photoURL ?? null,
          points: 0,
          tier: 'member',
          availableBalance: 0,
          lockedProjectBalance: 0,
          totalProfitAccumulated: 0,
          lastInterestDate: null,
          dailyInterestEnabled: false,
          info: {
            birthday: 'Chưa cập nhật',
            gender: 'Chưa cập nhật',
            phone: pendingMeta?.phone ?? '',
            cccd: '',
            email: storedEmail,
            address: 'Chưa cập nhật',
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
          interestLogs: [],
          signature: null,
          signedContractIds: [],
        };
        return {
          ...prev,
          activeUserId: user.uid,
          users: [placeholder, ...prev.users],
        };
      });

      setFirebaseUser(user);
      setIsAuthenticated(true);
      setIsFirebaseAdmin(adminFlag);
      if (user.uid === BOOTSTRAP_ADMIN_UID || isReservedAdminUsername(cleanUsernameFromEmail)) {
        writePersistedAdminSession(true);
        setIsLocalAdminSession(true);
      }
      setAuthReady(true);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [commitShared]);

  // Đăng ký lắng nghe Firestore thời gian thực (chỉ chạy sau khi authReady && firebaseUser != null).
  useEffect(() => {
    if (!authReady || !firebaseUser) return undefined;
    const uid = firebaseUser.uid;
    const unsubs: Unsubscribe[] = [];

    const onSnapError = (op: OperationType, path: string) => (err: unknown) => {
      console.warn(`Firestore listener error (${op} ${path}):`, err);
    };

    // 1. Hồ sơ thành viên hiện tại
    let hadOwnProfileDoc = false;
    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (!snap.exists()) {
            if (hadOwnProfileDoc && !isFirebaseAdmin) {
              hadOwnProfileDoc = false;
              remoteUserIdsRef.current.delete(uid);
              commitShared((prev) => ({
                ...prev,
                users: prev.users.filter((u) => u.id !== uid),
                cskhMessages: prev.cskhMessages.filter((m) => m.userId !== uid),
              }));
              setIsAuthenticated(false);
              void firebaseSignOut().catch(() => undefined);
            }
            return;
          }
          hadOwnProfileDoc = true;
          const data = snap.data() as Record<string, unknown>;
          remoteUserIdsRef.current.add(uid);
          const hasUnsyncedLocal = readUnsyncedProfileUids().has(uid);
          commitShared((prev) => {
            const existing = prev.users.find((u) => u.id === uid);
            const mapped = firestoreDocToAdminUser(uid, data, existing);
            const merged: AdminUserRecord =
              hasUnsyncedLocal && existing
                ? {
                    ...mapped,
                    fullName: existing.fullName || mapped.fullName,
                    phone: existing.phone || mapped.phone,
                    referralCode: existing.referralCode || mapped.referralCode,
                    avatarUrl: existing.avatarUrl ?? mapped.avatarUrl,
                    info: existing.info,
                    infoLocked: existing.infoLocked || mapped.infoLocked,
                    cards: existing.cards.length > 0 ? existing.cards : mapped.cards,
                    hasWithdrawPin: existing.hasWithdrawPin || mapped.hasWithdrawPin,
                    withdrawPinHash: existing.withdrawPinHash ?? mapped.withdrawPinHash,
                    signedContractIds: Array.from(
                      new Set([...mapped.signedContractIds, ...existing.signedContractIds]),
                    ),
                    kyc:
                      mapped.kyc.status === 'verified'
                        ? mapped.kyc
                        : existing.kyc.status === 'pending'
                          ? existing.kyc
                          : mapped.kyc,
                  }
                : mapped;
            const users = existing
              ? prev.users.map((u) => (u.id === uid ? merged : u))
              : [merged, ...prev.users];
            return { ...prev, users };
          });
        },
        onSnapError(OperationType.GET, `users/${uid}`),
      ),
    );

    // 2. Lịch sử giao dịch VNĐ
    unsubs.push(
      onSnapshot(
        query(userTransactionsCollection(uid), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          const remoteHistory = snap.docs.map((d) =>
            firestoreDocToPointEntry(d.id, d.data() as Record<string, unknown>),
          );
          commitShared((prev) => ({
            ...prev,
            users: prev.users.map((u) => (u.id === uid ? { ...u, history: remoteHistory } : u)),
          }));
        },
        onSnapError(OperationType.LIST, `users/${uid}/transactions`),
      ),
    );

    // 3. Danh mục hợp đồng đầu tư
    unsubs.push(
      onSnapshot(
        query(userInvestmentsCollection(uid), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          const remoteInvestments = snap.docs.map((d) =>
            firestoreDocToInvestment(d.id, d.data() as Record<string, unknown>),
          );
          const lockedBalance = computeLockedProjectBalance(remoteInvestments);
          commitShared((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === uid
                ? {
                    ...u,
                    investments: remoteInvestments,
                    lockedProjectBalance: lockedBalance,
                  }
                : u,
            ),
          }));
        },
        onSnapError(OperationType.LIST, `users/${uid}/investments`),
      ),
    );

    // 3b. Nhật ký chốt lãi hàng ngày lúc 09:00 (Asia/Ho_Chi_Minh)
    unsubs.push(
      onSnapshot(
        query(userInterestLogsCollection(uid), orderBy('createdAt', 'desc'), limit(60)),
        (snap) => {
          const remoteLogs: InterestLogRecord[] = snap.docs.map((d) =>
            firestoreDocToInterestLog(d.id, d.data() as Record<string, unknown>, uid),
          );
          commitShared((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === uid ? { ...u, interestLogs: remoteLogs } : u,
            ),
          }));
        },
        onSnapError(OperationType.LIST, `users/${uid}/interest_logs`),
      ),
    );

    // 4. Tin nhắn CSKH trực tuyến của thành viên (luôn lấy 50 tin MỚI NHẤT rồi sắp xếp tăng dần để hiển thị)
    unsubs.push(
      onSnapshot(
        query(userCskhCollection(uid), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          const remoteMsgs = snap.docs.map(snapDocToCskhMessage);
          const removedIds = removedDocIds(snap);
          commitShared((prev) => ({
            ...prev,
            cskhMessages: mergeRemoteCskhThread(prev.cskhMessages, uid, remoteMsgs, removedIds),
          }));
        },
        onSnapError(OperationType.LIST, `users/${uid}/cskhMessages`),
      ),
    );

    // 4b. Tin nhắn gợi ý CSKH dùng chung (đồng bộ từ Admin sang tất cả thiết bị)
    unsubs.push(
      onSnapshot(
        cskhQuickRepliesDocRef(),
        (snap) => {
          if (!snap.exists()) return;
          const parsed = firestoreDocToQuickRepliesConfig(snap.data() as Record<string, unknown>);
          commitShared((prev) => ({
            ...prev,
            customerCskhQuickReplies:
              parsed.customerReplies.length > 0
                ? parsed.customerReplies
                : prev.customerCskhQuickReplies,
            adminCskhQuickReplies:
              parsed.adminReplies.length > 0 ? parsed.adminReplies : prev.adminCskhQuickReplies,
          }));
        },
        () => {
          // Chưa có cấu hình tùy chỉnh -> giữ mặc định
        },
      ),
    );

    // 5a. Danh mục Gói dự án đầu tư đồng bộ trực tiếp với Firestore (không bao giờ ghi đè nếu đã có dữ liệu)
    let cancelledProjects = false;
    let seedInitializedCache = false;
    void (async () => {
      try {
        seedInitializedCache = await checkProjectsSeedInitialized();
        if (cancelledProjects) return;
        if (isFirebaseAdmin && !seedInitializedCache) {
          await seedDefaultProjectsOnceIfEmpty(DEFAULT_PROJECTS, sharedRef.current.projectStatuses);
          seedInitializedCache = true;
        }
        if (isFirebaseAdmin && !cancelledProjects) {
          await seedFundProjectsOnceIfMissing(
            DEFAULT_PROJECTS.filter((p) => p.brand === 'Quỹ VinGroup'),
          );
        }
      } catch {
        // Không làm sập giao diện nếu lỗi mạng tạm thời; Admin vẫn có thể thao tác và thử lại
      }
    })();

    let legacyStatusUnsub: Unsubscribe | null = null;
    const stopLegacyStatusListener = () => {
      if (legacyStatusUnsub) {
        legacyStatusUnsub();
        legacyStatusUnsub = null;
      }
    };

    unsubs.push(
      onSnapshot(
        query(projectsCollection(), orderBy('sortOrder', 'asc'), limit(100)),
        (snap) => {
          if (!snap.empty) {
            stopLegacyStatusListener();
            const remoteProjects = snap.docs
              .map((d) => firestoreDocToProject(d.id, d.data() as Record<string, unknown>))
              .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
            const nextStatuses: Record<string, boolean> = {};
            remoteProjects.forEach((p) => {
              nextStatuses[p.id] = p.isOpen !== false;
            });
            commitShared((prev) => ({
              ...prev,
              projects: remoteProjects,
              projectsInitialized: true,
              projectStatuses: nextStatuses,
            }));
            return;
          }

          void (async () => {
            const initialized = seedInitializedCache || (await checkProjectsSeedInitialized());
            if (cancelledProjects || !initialized) return;
            seedInitializedCache = true;
            stopLegacyStatusListener();
            commitShared((prev) => ({
              ...prev,
              projects: [],
              projectsInitialized: true,
              projectStatuses: {},
            }));
          })();
        },
        onSnapError(OperationType.LIST, 'projects'),
      ),
    );

    // 5b. Trạng thái đóng/mở dự án (tương thích ngược — tự ngắt ngay khi collection /projects sẵn sàng)
    legacyStatusUnsub = onSnapshot(
      query(collection(db, 'projectStatuses'), limit(30)),
      (snap) => {
        if (snap.empty) return;
        const patch: Record<string, boolean> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as { projectId?: string; isOpen?: boolean };
          if (typeof data.isOpen === 'boolean') {
            patch[data.projectId || d.id] = data.isOpen;
          }
        });
        commitShared((prev) => {
          if (prev.projectsInitialized) return prev;
          return {
            ...prev,
            projectStatuses: { ...prev.projectStatuses, ...patch },
            projects: prev.projects.map((p) =>
              typeof patch[p.id] === 'boolean' ? { ...p, isOpen: patch[p.id] } : p,
            ),
          };
        });
      },
      onSnapError(OperationType.LIST, 'projectStatuses'),
    );
    unsubs.push(() => stopLegacyStatusListener());

    // 6. Thông báo & Hộp thư 1 chiều từ Quản trị viên (sắp xếp mới nhất + giảm limit ban đầu từ 200 -> 50)
    const handleDmSnapshot = (snap: { docs: Array<{ id: string; data: () => unknown }> }) => {
      const remoteDms = snap.docs
        .map((d) => firestoreDocToDirectMessage(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt - a.createdAt);
      remoteDirectMsgIdsRef.current = new Set(remoteDms.map((m) => m.id));
      commitShared((prev) => {
        const welcomeId = `dm-welcome-${uid}`;
        const existingWelcome = prev.directMessages.find((m) => m.id === welcomeId);
        const localWelcome =
          !isFirebaseAdmin && !remoteDirectMsgIdsRef.current.has(welcomeId)
            ? [existingWelcome ?? buildWelcomeNotification(uid)]
            : [];
        return {
          ...prev,
          directMessages: [...remoteDms, ...localWelcome].sort(
            (a, b) => b.createdAt - a.createdAt,
          ),
        };
      });
    };
    const dmOrderedQuery = isFirebaseAdmin
      ? query(collection(db, 'directMessages'), orderBy('createdAt', 'desc'), limit(50))
      : query(
          collection(db, 'directMessages'),
          where('targetUserId', 'in', [uid, 'all']),
          orderBy('createdAt', 'desc'),
          limit(50),
        );
    let dmActiveUnsub: Unsubscribe | null = null;
    dmActiveUnsub = onSnapshot(
      dmOrderedQuery,
      handleDmSnapshot,
      (err) => {
        const code = (err as { code?: string })?.code ?? '';
        // Dự phòng trong thời gian chờ composite index (targetUserId + createdAt DESC) build xong
        if (code === 'failed-precondition' && !cancelledProjects && !isFirebaseAdmin) {
          dmActiveUnsub = onSnapshot(
            query(
              collection(db, 'directMessages'),
              where('targetUserId', 'in', [uid, 'all']),
              limit(50),
            ),
            handleDmSnapshot,
            onSnapError(OperationType.LIST, 'directMessages'),
          );
          return;
        }
        onSnapError(OperationType.LIST, 'directMessages')(err);
      },
    );
    unsubs.push(() => {
      if (dmActiveUnsub) dmActiveUnsub();
    });

    // 7. Admin: lắng nghe danh sách hội viên mới nhất trên Firestore (sắp xếp createdAt DESC, tối đa 100 hồ sơ)
    if (isFirebaseAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100)),
          (snap) => {
            const prevRemoteIds = remoteUserIdsRef.current;
            const nextRemoteIds = new Set<string>([uid]);
            commitShared((prev) => {
              const deletedSet = new Set(prev.deletedUserIds ?? []);
              const prevById = new Map(prev.users.map((u) => [u.id, u]));
              const remoteUsers: AdminUserRecord[] = [];
              snap.docs.forEach((d) => {
                nextRemoteIds.add(d.id);
                deletedSet.delete(d.id);
                remoteUsers.push(
                  firestoreDocToAdminUser(
                    d.id,
                    d.data() as Record<string, unknown>,
                    prevById.get(d.id),
                  ),
                );
              });
              const removedRemoteIds = new Set<string>();
              prevRemoteIds.forEach((id) => {
                if (id !== uid && !nextRemoteIds.has(id)) {
                  removedRemoteIds.add(id);
                }
              });
              const localDemoUsers = prev.users.filter(
                (u) =>
                  !nextRemoteIds.has(u.id) &&
                  !removedRemoteIds.has(u.id) &&
                  !deletedSet.has(u.id),
              );
              const nextCskh =
                removedRemoteIds.size > 0
                  ? prev.cskhMessages.filter((m) => !removedRemoteIds.has(m.userId))
                  : prev.cskhMessages;
              const nextUnread = { ...prev.cskhUnreadByAdmin };
              removedRemoteIds.forEach((id) => {
                delete nextUnread[id];
              });
              return {
                ...prev,
                users: [...remoteUsers, ...localDemoUsers],
                deletedUserIds: Array.from(deletedSet),
                cskhMessages: nextCskh,
                cskhUnreadByAdmin: nextUnread,
              };
            });
            remoteUserIdsRef.current = nextRemoteIds;
            setRemoteUserIds(Array.from(nextRemoteIds));
          },
          onSnapError(OperationType.LIST, 'users'),
        ),
      );
      unsubs.push(
        onSnapshot(
          query(adminAuditLogsCollection(), orderBy('createdAt', 'desc'), limit(50)),
          (snap) => {
            const logs = snap.docs.map((d) =>
              firestoreDocToAdminAuditLog(d.id, d.data() as Record<string, unknown>),
            );
            commitShared((prev) => ({
              ...prev,
              adminAuditLogs: logs,
            }));
          },
          onSnapError(OperationType.LIST, 'adminAuditLogs'),
        ),
      );
    }

    return () => {
      cancelledProjects = true;
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, isFirebaseAdmin, commitShared, readUnsyncedProfileUids]);

  // Lắng nghe cấu hình mã giới thiệu công khai (hoạt động cả trước khi đăng nhập để xác thực trang đăng ký).
  useEffect(() => {
    const unsub = onSnapshot(
      referralConfigDocRef(),
      (snap) => {
        if (!snap.exists()) return;
        const parsed = firestoreDocToReferralConfig(snap.data() as Record<string, unknown>);
        commitShared((prev) => ({
          ...prev,
          referralConfig: parsed,
        }));
      },
      () => {
        // Giữ cấu hình mặc định ['V-ECU'] nếu chưa được khởi tạo trên Firestore
      },
    );
    return () => unsub();
  }, [commitShared]);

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
        actorName: isFirebaseAdmin
          ? firebaseUser?.displayName || firebaseUser?.email || 'Admin Firebase'
          : 'leo1102 (Quản trị viên)',
        actorEmail: isFirebaseAdmin ? firebaseUser?.email || '' : 'local-admin',
        targetUserId: payload.targetUserId ?? null,
        targetLabel: payload.targetLabel ?? null,
        summary: payload.summary.slice(0, 500),
        timestamp: now,
      };
      commitShared((prev) => ({
        ...prev,
        adminAuditLogs: [record, ...prev.adminAuditLogs].slice(0, 120),
      }));
      if (isFirebaseAdmin) {
        runFirestoreAsync(() => createAdminAuditLogDoc(record));
      }
    },
    [commitShared, firebaseUser, isFirebaseAdmin, runFirestoreAsync],
  );

  // Admin (nhẹ): chỉ theo dõi giao dịch đang chờ duyệt + 1 tin nhắn CSKH mới nhất cho danh sách hội viên
  // (bỏ lắng nghe tràn lan investments/interest_logs cho các hội viên không mở hồ sơ để giảm ~98% lượt đọc).
  useEffect(() => {
    if (!authReady || !firebaseUser || !isFirebaseAdmin) return undefined;
    const overviewUids = remoteUserIds
      .filter((id) => id !== firebaseUser.uid && id !== focusedAdminUserId);
    if (overviewUids.length === 0) return undefined;

    const unsubs: Unsubscribe[] = [];
    // Giao dịch chờ duyệt giữ giới hạn 40 hội viên; phòng chat CSKH theo dõi toàn bộ danh sách.
    overviewUids.slice(0, 40).forEach((targetUid) => {
      unsubs.push(
        onSnapshot(
          query(userTransactionsCollection(targetUid), where('status', '==', 'pending'), limit(10)),
          (snap) => {
            const pendingEntries = snap.docs.map((d) =>
              firestoreDocToPointEntry(d.id, d.data() as Record<string, unknown>),
            );
            const pendingById = new Map(pendingEntries.map((e) => [e.id, e]));
            commitShared((prev) => ({
              ...prev,
              users: prev.users.map((u) => {
                if (u.id !== targetUid) return u;
                const nonPending = u.history.filter(
                  (h) => h.status !== 'pending' && !pendingById.has(h.id),
                );
                return { ...u, history: [...pendingEntries, ...nonPending] };
              }),
            }));
          },
        ),
      );
    });
    overviewUids.forEach((targetUid) => {
      let hadFirstSnapshot = false;
      unsubs.push(
        onSnapshot(
          query(userCskhCollection(targetUid), orderBy('createdAt', 'desc'), limit(1)),
          (snap) => {
            const isLiveUpdate = hadFirstSnapshot;
            hadFirstSnapshot = true;
            const removedIds = removedDocIds(snap);
            if (snap.empty) {
              commitShared((prev) => {
                const hasAny = prev.cskhMessages.some((m) => m.userId === targetUid);
                if (!hasAny && (prev.cskhUnreadByAdmin[targetUid] ?? 0) === 0) return prev;
                return {
                  ...prev,
                  cskhMessages: mergeRemoteCskhThread(prev.cskhMessages, targetUid, [], removedIds),
                  cskhUnreadByAdmin: {
                    ...prev.cskhUnreadByAdmin,
                    [targetUid]: 0,
                  },
                };
              });
              return;
            }
            const latestMsg = snapDocToCskhMessage(snap.docs[0]);
            commitShared((prev) => {
              const prevForUid = prev.cskhMessages.filter(
                (m) => m.userId === targetUid && !m.delivery,
              );
              const lastLocal = prevForUid[prevForUid.length - 1];
              const alreadyExists = prevForUid.some((m) => m.id === latestMsg.id);
              // Nếu tin mới nhất trên server đã lùi về 1 tin cũ hơn local (do admin xóa tin mới nhất), bỏ các tin mới hơn
              if (alreadyExists) {
                if (!lastLocal || lastLocal.id === latestMsg.id) return prev;
                const keepOlder = prevForUid.filter((m) => m.timestamp <= latestMsg.timestamp);
                if (keepOlder.length === prevForUid.length) return prev;
                return {
                  ...prev,
                  cskhMessages: mergeRemoteCskhThread(
                    prev.cskhMessages,
                    targetUid,
                    keepOlder,
                    removedIds,
                  ),
                };
              }
              const isFreshUserMsg =
                (prevForUid.length > 0 || isLiveUpdate) && latestMsg.from === 'user';
              return {
                ...prev,
                cskhMessages: mergeRemoteCskhThread(
                  prev.cskhMessages,
                  targetUid,
                  [...prevForUid, latestMsg],
                  removedIds,
                ),
                cskhUnreadByAdmin: isFreshUserMsg
                  ? {
                      ...prev.cskhUnreadByAdmin,
                      [targetUid]: (prev.cskhUnreadByAdmin[targetUid] ?? 0) + 1,
                    }
                  : prev.cskhUnreadByAdmin,
              };
            });
          },
          (err) => console.warn(`CSKH listener error (users/${targetUid}/cskhMessages):`, err),
        ),
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, isFirebaseAdmin, remoteUserIds, focusedAdminUserId, commitShared]);

  // Admin (đầy đủ): chỉ mở 4 listener realtime cho ĐÚNG hội viên đang được chọn xem hồ sơ/chat CSKH.
  useEffect(() => {
    if (!authReady || !firebaseUser || !isFirebaseAdmin) return undefined;
    if (!focusedAdminUserId || focusedAdminUserId === firebaseUser.uid) return undefined;
    if (!remoteUserIds.includes(focusedAdminUserId)) return undefined;

    const targetUid = focusedAdminUserId;
    const unsubs: Unsubscribe[] = [];
    unsubs.push(
      onSnapshot(
        query(userTransactionsCollection(targetUid), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          const entries = snap.docs.map((d) =>
            firestoreDocToPointEntry(d.id, d.data() as Record<string, unknown>),
          );
          commitShared((prev) => ({
            ...prev,
            users: prev.users.map((u) => (u.id === targetUid ? { ...u, history: entries } : u)),
          }));
        },
      ),
    );
    unsubs.push(
      onSnapshot(
        query(userInvestmentsCollection(targetUid), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          const invs = snap.docs.map((d) =>
            firestoreDocToInvestment(d.id, d.data() as Record<string, unknown>),
          );
          const lockedBalance = computeLockedProjectBalance(invs);
          commitShared((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === targetUid
                ? { ...u, investments: invs, lockedProjectBalance: lockedBalance }
                : u,
            ),
          }));
        },
      ),
    );
    unsubs.push(
      onSnapshot(
        query(userInterestLogsCollection(targetUid), orderBy('createdAt', 'desc'), limit(60)),
        (snap) => {
          const logs = snap.docs.map((d) =>
            firestoreDocToInterestLog(d.id, d.data() as Record<string, unknown>, targetUid),
          );
          commitShared((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === targetUid ? { ...u, interestLogs: logs } : u,
            ),
          }));
        },
      ),
    );
    let hadFirstCskhSnapshot = false;
    unsubs.push(
      onSnapshot(
        query(userCskhCollection(targetUid), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          // Lần tải đầu chỉ nạp lịch sử phòng, không tính là tin mới chưa đọc.
          const isLiveUpdate = hadFirstCskhSnapshot;
          hadFirstCskhSnapshot = true;
          const msgs = snap.docs.map(snapDocToCskhMessage);
          const removedIds = removedDocIds(snap);
          commitShared((prev) => {
            const prevIds = new Set(
              prev.cskhMessages.filter((m) => m.userId === targetUid).map((m) => m.id),
            );
            const newlyArrivedUserMsgs = isLiveUpdate
              ? msgs.filter((m) => m.from === 'user' && !prevIds.has(m.id)).length
              : 0;
            return {
              ...prev,
              cskhMessages: mergeRemoteCskhThread(prev.cskhMessages, targetUid, msgs, removedIds),
              cskhUnreadByAdmin:
                newlyArrivedUserMsgs > 0
                  ? {
                      ...prev.cskhUnreadByAdmin,
                      [targetUid]:
                        (prev.cskhUnreadByAdmin[targetUid] ?? 0) + newlyArrivedUserMsgs,
                    }
                  : prev.cskhUnreadByAdmin,
            };
          });
        },
        (err) => console.warn(`CSKH listener error (users/${targetUid}/cskhMessages):`, err),
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, isFirebaseAdmin, remoteUserIds, focusedAdminUserId, commitShared]);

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

  const canSyncActiveToFirestore = useCallback(
    (targetUid = sharedRef.current.activeUserId) =>
      Boolean(
        firebaseUser &&
          isFirebaseMemberSyncEligible(firebaseUser) &&
          targetUid === firebaseUser.uid &&
          remoteUserIdsRef.current.has(targetUid),
      ),
    [firebaseUser],
  );

  // Trạng thái khởi điểm của tin CSKH: tài khoản mẫu cục bộ (id "u-...") chỉ trao đổi trong trình duyệt này.
  const initialCskhDelivery = (uid: string, canReachServer: boolean): CskhChatMessage['delivery'] =>
    canReachServer ? 'sending' : uid.startsWith('u-') ? undefined : 'failed';

  const pushCskhMessage = useCallback(
    (uid: string, msg: CskhChatMessage, onSent?: () => void) => {
      createCskhMessageDoc(uid, msg).then(
        () => {
          commitShared((prev) => ({
            ...prev,
            cskhMessages: markCskhDelivery(prev.cskhMessages, msg.id, undefined),
          }));
          onSent?.();
        },
        (error: unknown) => {
          console.warn('CSKH message was not delivered:', error);
          commitShared((prev) => ({
            ...prev,
            cskhMessages: markCskhDelivery(prev.cskhMessages, msg.id, 'failed'),
          }));
        },
      );
    },
    [commitShared],
  );

  const pushAdminCskhReply = (uid: string, reply: CskhChatMessage) =>
    pushCskhMessage(uid, reply, () => {
      const preview = reply.text
        ? reply.text.slice(0, 140) + (reply.text.length > 140 ? '…' : '')
        : 'CSKH VinClub đã gửi hình ảnh mới.';
      void dispatchServerWebPush({
        targetUserId: uid,
        title: 'CSKH VinClub · Tin nhắn mới',
        body: preview,
        tag: 'vinclub-cskh-msg',
        action: 'cskh',
        url: '/?open=cskh',
      });
    });

  /** Chuẩn bị gửi lại một tin lỗi của đúng người gửi; trả về null nếu tin không còn ở trạng thái lỗi. */
  const prepareCskhRetry = (
    uid: string,
    messageId: string,
    from: CskhChatMessage['from'],
    canReachServer: boolean,
  ): CskhChatMessage | null => {
    const failed = sharedRef.current.cskhMessages.find(
      (m) =>
        m.id === messageId && m.userId === uid && m.from === from && m.delivery === 'failed',
    );
    if (!failed || !canReachServer) return null;
    const now = new Date();
    const next: CskhChatMessage = {
      ...failed,
      timestamp: now.getTime(),
      timeLabel: nowTimeStr(now),
      delivery: 'sending',
    };
    commitShared((prev) => ({
      ...prev,
      cskhMessages: [...prev.cskhMessages.filter((m) => m.id !== messageId), next],
    }));
    return next;
  };

  // Đồng bộ trạng thái Vòng quay may mắn từ máy chủ khi tài khoản Firebase hoạt động.
  const refreshWheelState = useCallback(async () => {
    const uid = sharedRef.current.activeUserId;
    if (!canSyncActiveToFirestore(uid)) return;
    try {
      const serverWheel = await fetchServerWheelState();
      setWheelState({
        dayKey: serverWheel.dayKey,
        dailyTopUpAmount: serverWheel.dailyTopUpAmount,
        extraSpins: serverWheel.extraSpins,
        spinsUsed: serverWheel.spinsUsed,
        history: serverWheel.history,
      });
    } catch {
      // Giữ trạng thái hiện tại nếu máy chủ tạm chưa sẵn sàng
    }
  }, [canSyncActiveToFirestore]);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    if (canSyncActiveToFirestore(shared.activeUserId)) {
      void refreshWheelState();
    }
  }, [authReady, firebaseUser, shared.activeUserId, remoteUserIds, canSyncActiveToFirestore, refreshWheelState]);

  // Tự động làm mới vòng quay may mắn sau 00:00 hàng ngày (theo giờ địa phương).
  useEffect(() => {
    const syncDay = () => {
      const today = getLocalDayKey();
      setWheelState((prev) => (prev.dayKey === today ? prev : createFreshWheelState(today)));
      if (canSyncActiveToFirestore(sharedRef.current.activeUserId)) {
        void refreshWheelState();
      }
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
  }, [wheelState.dayKey, canSyncActiveToFirestore, refreshWheelState]);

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

      if (isFirebaseAdmin) {
        toOpen.forEach(({ project, openedAt, autoCloseAt, eventKey }) => {
          void updateProjectScheduleDoc(
            project.id,
            {
              isOpen: true,
              scheduledOpenAt: null,
              openedAt,
              autoCloseAt,
              lastAutoEventKey: eventKey,
            },
            project,
          ).catch(() => {
            // Bỏ qua lỗi mạng thoáng qua; lần kiểm tra kế tiếp hoặc thao tác Admin sẽ đồng bộ lại
          });
        });

        toClose.forEach(({ project, openedAt, eventKey }) => {
          void updateProjectScheduleDoc(
            project.id,
            {
              isOpen: false,
              scheduledOpenAt: null,
              openedAt,
              autoCloseAt: null,
              lastAutoEventKey: eventKey,
            },
            project,
          ).catch(() => {
            // Bỏ qua lỗi mạng thoáng qua
          });
        });
      }
    };

    processDueTransitions();
    const timer = window.setInterval(processDueTransitions, 1000);
    return () => window.clearInterval(timer);
  }, [hasTimedProjects, isFirebaseAdmin, commitShared]);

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
  const isFirebaseSyncedUser = canSyncActiveToFirestore(activeUser.id);

  // Đồng bộ trạng thái hoạt động trực tuyến (sáng đèn avatar) theo thời gian thực khi hội viên mở ứng dụng
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (!isAuthenticated || !activeUser.id || activeUser.accountLocked) return undefined;
    if (window.location.pathname.startsWith('/admin')) return undefined;

    const uid = activeUser.id;
    const isRemote = isFirebaseSyncedUser && Boolean(auth.currentUser && auth.currentUser.uid === uid);

    const publishPresence = (online: boolean) => {
      const now = Date.now();
      commitShared((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === uid ? { ...u, isOnline: online, lastActiveAt: now } : u,
        ),
      }));
      if (isRemote) {
        void syncUserPresence(uid, online, now);
      }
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
  }, [isAuthenticated, isFirebaseSyncedUser, activeUser.id, activeUser.accountLocked, commitShared]);

  // Tự động kiểm tra tại/sau 09:00 sáng (Asia/Ho_Chi_Minh) cho hội viên được Admin bật tính lãi 09:00
  // (kiểm tra ngay khi vào app và mỗi 60 giây để tự động cộng ngay khi đồng hồ điểm 09:00).
  useEffect(() => {
    if (!authReady || !firebaseUser || !isFirebaseMemberSyncEligible(firebaseUser)) return undefined;
    if (activeUser.id !== firebaseUser.uid) return undefined;
    if (!activeUser.dailyInterestEnabled) return undefined;

    const runCheck = () => {
      if (!remoteUserIdsRef.current.has(firebaseUser.uid)) return;
      const vn = getVietnamTimeInfo();
      if (!vn.isAfterCutoff) return;
      if (availableBalance <= 0) return;
      if (lastInterestDate === vn.dateKey) return;

      const checkKey = `${firebaseUser.uid}_${vn.dateKey}`;
      if (autoInterestCheckedRef.current.has(checkKey)) return;
      autoInterestCheckedRef.current.add(checkKey);

      void calculateDailyInterestForUser(firebaseUser.uid, {
        dateKey: vn.dateKey,
        triggeredBy: 'member_sync',
      }).catch(() => {
        autoInterestCheckedRef.current.delete(checkKey);
      });
    };

    runCheck();
    const timer = window.setInterval(runCheck, 60_000);
    return () => window.clearInterval(timer);
  }, [
    authReady,
    firebaseUser,
    activeUser.id,
    activeUser.dailyInterestEnabled,
    availableBalance,
    lastInterestDate,
  ]);

  // Admin: tự động chốt lãi 09:00 sáng (Asia/Ho_Chi_Minh) cho toàn bộ người chơi đang bật công tắc tính lãi.
  useEffect(() => {
    if (!authReady || !firebaseUser || !isFirebaseAdmin) return undefined;
    let cancelled = false;

    const runAdminScheduledInterest = async () => {
      const vn = getVietnamTimeInfo();
      if (!vn.isAfterCutoff) return;

      const candidates = sharedRef.current.users.filter(
        (u) =>
          u.dailyInterestEnabled === true &&
          u.points > 0 &&
          u.lastInterestDate !== vn.dateKey &&
          remoteUserIdsRef.current.has(u.id),
      );

      for (const candidate of candidates) {
        if (cancelled) return;
        const checkKey = `admin_${candidate.id}_${vn.dateKey}`;
        if (autoInterestCheckedRef.current.has(checkKey)) continue;
        autoInterestCheckedRef.current.add(checkKey);

        try {
          await calculateDailyInterestForUser(candidate.id, {
            dateKey: vn.dateKey,
            triggeredBy: 'cron',
          });
        } catch {
          autoInterestCheckedRef.current.delete(checkKey);
        }
      }
    };

    void runAdminScheduledInterest();
    const timer = window.setInterval(() => {
      void runAdminScheduledInterest();
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authReady, firebaseUser, isFirebaseAdmin, shared.users]);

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
          if (remoteUserIdsRef.current.has(u.id)) return u;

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
    if (!authReady) return undefined;
    let cancelled = false;

    const runAutoContractSettlements = async () => {
      if (isFirebaseAdmin) {
        const users = sharedRef.current.users;
        for (const u of users) {
          if (cancelled) return;
          const matured = u.investments.filter(
            (inv) => inv.status === 'active' && computeContractSchedule(inv).isMatured,
          );
          if (matured.length === 0) continue;

          if (remoteUserIdsRef.current.has(u.id)) {
            for (const inv of matured) {
              if (cancelled) return;
              const checkKey = `adm_${u.id}_${inv.id}`;
              if (autoContractSettledRef.current.has(checkKey)) continue;
              autoContractSettledRef.current.add(checkKey);
              const res = await settleMaturedContractInFirestore(u.id, inv.id, {
                forceEarlyByAdmin: false,
                triggeredBy: 'admin_auto',
              });
              if (res.status === 'failed') {
                autoContractSettledRef.current.delete(checkKey);
              }
            }
          } else {
            settleMaturedContractsLocal(u.id);
          }
        }
        return;
      }

      if (!isAuthenticated) return;
      const current = sharedRef.current.users.find((u) => u.id === sharedRef.current.activeUserId);
      if (!current) return;
      const matured = current.investments.filter(
        (inv) => inv.status === 'active' && computeContractSchedule(inv).isMatured,
      );
      if (matured.length === 0) return;

      if (canSyncActiveToFirestore(current.id)) {
        for (const inv of matured) {
          if (cancelled) return;
          const checkKey = `mem_${current.id}_${inv.id}`;
          if (autoContractSettledRef.current.has(checkKey)) continue;
          autoContractSettledRef.current.add(checkKey);
          const res = await settleMaturedContractInFirestore(current.id, inv.id, {
            forceEarlyByAdmin: false,
            triggeredBy: 'member_auto',
          });
          if (res.status === 'failed') {
            autoContractSettledRef.current.delete(checkKey);
          }
        }
      } else {
        settleMaturedContractsLocal(current.id);
      }
    };

    void runAutoContractSettlements();
    const timer = window.setInterval(() => {
      void runAutoContractSettlements();
    }, 10_000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    authReady,
    isAuthenticated,
    isFirebaseAdmin,
    activeUser.id,
    activeUser.investments,
    shared.users,
    canSyncActiveToFirestore,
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
    const vn = getVietnamTimeInfo();
    const uid = firebaseUser?.uid ?? activeUser.id;
    if (!activeUser.dailyInterestEnabled) {
      return {
        uid,
        dateKey: vn.dateKey,
        idempotencyKey: `${uid}_${vn.dateKey}`,
        status: 'skipped',
        baseBalance: availableBalance,
        rate: 0,
        amount: 0,
        reason: 'Tài khoản chưa được bật tính lãi tự động 09:00.',
      };
    }
    if (!firebaseUser || !isFirebaseMemberSyncEligible(firebaseUser) || !canSyncActiveToFirestore(uid)) {
      return {
        uid,
        dateKey: vn.dateKey,
        idempotencyKey: `${uid}_${vn.dateKey}`,
        status: 'skipped',
        baseBalance: availableBalance,
        rate: 0,
        amount: 0,
        reason: 'Vui lòng đăng nhập tài khoản đồng bộ Firebase để chốt lãi trực tiếp.',
      };
    }
    return calculateDailyInterestForUser(uid, {
      dateKey: vn.dateKey,
      triggeredBy: 'member_sync',
    });
  };

  const isAdminAccess = isFirebaseAdmin || isLocalAdminSession;
  const canChangePassword = Boolean(
    activeUser.passwordHash ||
      firebaseUser?.providerData.some((p) => p.providerId === 'password'),
  );

  // Chỉ throw lỗi Firestore sau khi toàn bộ React hooks đã chạy đủ thứ tự.
  if (firestoreError) {
    throw firestoreError;
  }

  return {
    authReady,
    firebaseUser,
    isAuthenticated,
    isFirebaseAdmin,
    isLocalAdminSession,
    isAdminAccess,
    canChangePassword,
    isFirebaseSyncedUser,
    signInWithGoogle: firebaseSignInWithGoogle,
    signOutFirebase: firebaseSignOut,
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
      if (auth.currentUser && auth.currentUser.uid === uid) {
        await syncUserPresence(uid, false, now);
      }
      writePersistedAdminSession(false);
      setIsAuthenticated(false);
      setIsLocalAdminSession(false);
      setWheelState(createFreshWheelState());
      if (auth.currentUser) {
        try {
          await firebaseSignOut();
        } catch {
          // Đã xóa trạng thái phiên trên giao diện
        }
      }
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

      if (canSyncActiveToFirestore(uid)) {
        try {
          if (remoteDirectMsgIdsRef.current.has(messageId)) {
            await signInboxContractDoc(messageId, {
              uid,
              signerName: currentUser.fullName,
              signatureDataUrl: cleanSig,
              signedAt,
            });
          }
          const nextSigned = currentUser.signedContractIds.includes(contractRefId)
            ? currentUser.signedContractIds
            : [...currentUser.signedContractIds, contractRefId];
          runFirestoreAsync(() => syncUserProfileFields(uid, { signedContractIds: nextSigned }), uid);
        } catch (error) {
          return {
            ok: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể đồng bộ chữ ký hợp đồng lên Firestore.',
          };
        }
      }
      return { ok: true };
    },

    refreshWheelState,
    buyWheelSpin: async (): Promise<{ ok: boolean; error?: string }> => {
      const uid = sharedRef.current.activeUserId;
      if (canSyncActiveToFirestore(uid)) {
        try {
          const res = await buyServerWheelSpin();
          setWheelState({
            dayKey: res.wheelState.dayKey,
            dailyTopUpAmount: res.wheelState.dailyTopUpAmount,
            extraSpins: res.wheelState.extraSpins,
            spinsUsed: res.wheelState.spinsUsed,
            history: res.wheelState.history,
          });
          updateActiveUser((u) => ({
            ...u,
            points: res.points,
            availableBalance: res.points,
            tier: res.tier,
          }));
          return { ok: true };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Không thể đổi thêm lượt quay.',
          };
        }
      }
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
      | {
          ok: true;
          prizeIndex: number;
          syncAfterAnimation: () => void;
        }
      | { ok: false; error: string }
    > => {
      const uid = sharedRef.current.activeUserId;
      if (!canSyncActiveToFirestore(uid)) {
        return { ok: false, error: 'LOCAL_MODE' };
      }
      try {
        const res = await spinServerWheel();
        // Trừ lượt hiển thị ngay lập tức trong lúc kim quay; số dư & lịch sử chốt sau hiệu ứng.
        setWheelState((prev) => ({
          ...prev,
          dayKey: res.wheelState.dayKey,
          dailyTopUpAmount: res.wheelState.dailyTopUpAmount,
          extraSpins: res.wheelState.extraSpins,
          spinsUsed: res.wheelState.spinsUsed,
        }));
        return {
          ok: true,
          prizeIndex: res.prizeIndex,
          syncAfterAnimation: () => {
            setWheelState({
              dayKey: res.wheelState.dayKey,
              dailyTopUpAmount: res.wheelState.dailyTopUpAmount,
              extraSpins: res.wheelState.extraSpins,
              spinsUsed: res.wheelState.spinsUsed,
              history: res.wheelState.history,
            });
            updateActiveUser((u) => {
              const existingImgMap = new Map(u.vouchers.map((v) => [v.id, v.image]));
              const fallbackMap = new Map([
                ...seed.vouchers.map((v) => [v.id, v.image] as const),
                ...seed.gifts.map((g) => [g.id, g.image] as const),
              ]);
              const nextVouchers = res.vouchers.map((v) => ({
                ...v,
                image: v.image || existingImgMap.get(v.id) || fallbackMap.get(v.id) || '',
              }));
              return {
                ...u,
                points: res.points,
                availableBalance: res.points,
                tier: res.tier,
                vouchers: nextVouchers,
              };
            });
          },
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Không thể quay vòng quay lúc này.',
        };
      }
    },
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
    addWheelHistory: (record: WheelSpinRecord) =>
      setWheelState((prev) => {
        const today = getLocalDayKey();
        const base = prev.dayKey === today ? prev : createFreshWheelState(today);
        return { ...base, history: [record, ...base.history] };
      }),
    recordDailyTopUpAmount: (amount: number) =>
      setWheelState((prev) => {
        const today = getLocalDayKey();
        const base = prev.dayKey === today ? prev : createFreshWheelState(today);
        return { ...base, dailyTopUpAmount: base.dailyTopUpAmount + Math.max(0, amount) };
      }),
    updateSettings: (patch: Partial<typeof settings>) =>
      setSettings((prev) => ({ ...prev, ...patch })),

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
      if (box.current && canSyncActiveToFirestore(uid)) {
        const payload = box.current;
        runFirestoreAsync(() => syncUserProfileFields(uid, { signedContractIds: payload }), uid);
      }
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
      if (canSyncActiveToFirestore(uid) && remoteDirectMsgIdsRef.current.has(messageId)) {
        runFirestoreAsync(() => markDirectMessageReadDoc(messageId, uid));
      }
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
      if (canSyncActiveToFirestore(uid)) {
        toMark
          .filter((id) => remoteDirectMsgIdsRef.current.has(id))
          .forEach((id) => runFirestoreAsync(() => markDirectMessageReadDoc(id, uid)));
      }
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
      if (canSyncActiveToFirestore(uid)) {
        toMark
          .filter((id) => remoteDirectMsgIdsRef.current.has(id))
          .forEach((id) => runFirestoreAsync(() => markDirectMessageReadDoc(id, uid)));
      }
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
      if (canSyncActiveToFirestore(uid)) {
        runFirestoreAsync(
          () =>
            syncUserProfileFields(uid, {
              kycStatus: 'pending',
              kycFrontImage: images.frontImage,
              kycBackImage: images.backImage,
              kycSubmittedAt: submittedAt,
              kycRejectReason: null,
            }),
          uid,
        );
      }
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
      if (canSyncActiveToFirestore(uid)) {
        runFirestoreAsync(
          () =>
            syncUserProfileFields(uid, {
              kycStatus: 'unverified',
              kycFrontImage: null,
              kycBackImage: null,
              kycSubmittedAt: null,
              kycRejectReason: null,
            }),
          uid,
        );
      }
    },

    updateInfo: (changes: Partial<PersonalInfo> & { name?: string }) => {
      const uid = sharedRef.current.activeUserId;
      const box: { current: { fullName: string; phone: string; info: PersonalInfo } | null } = {
        current: null,
      };
      updateActiveUser((u) => {
        const { name, ...infoChanges } = changes;
        const fullName = name && name.trim() ? name.trim().toUpperCase() : u.fullName;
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
      if (box.current && canSyncActiveToFirestore(uid)) {
        const p = box.current;
        runFirestoreAsync(
          () =>
            syncUserProfileFields(uid, {
              fullName: p.fullName,
              phone: p.phone,
              info: p.info,
              infoLocked: true,
            }),
          uid,
        );
      }
    },

    registerAccount: (payload: {
      fullName: string;
      username: string;
      phone: string;
      referralCode?: string;
    }) => {
      const cleanName = payload.fullName.trim().toUpperCase() || 'HỘI VIÊN MỚI';
      const cleanUsername = payload.username.trim();
      const cleanPhone = payload.phone.replace(/\s+/g, '');
      const now = new Date();
      const newId = `u-${now.getTime()}`;
      const memberCode = `VC-${String(now.getTime()).slice(-8)}`;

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
          memberCode,
          avatarUrl: null,
          points: 0,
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
          cskhMessages: [...prev.cskhMessages, welcomeChat],
        };
      });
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
      const cleanName = payload.fullName.trim().toUpperCase();
      const cleanPhone = (payload.phone ?? '').replace(/\s+/g, '');
      const cleanReferral = normalizeReferralCode(payload.referralCode ?? '');
      const now = new Date();
      const registeredAt = nowDateTimeStr(now);

      pendingRegistrationMetaRef.current = {
        username: cleanUsername,
        fullName: cleanName,
        phone: cleanPhone,
        referralCode: cleanReferral,
      };

      // Đồng bộ tạo tài khoản trên Firebase Auth và tạo hồ sơ trên Firestore.
      const fbReg = await registerWithFirebaseUsername(cleanUsername, payload.password, cleanName);
      if (fbReg.code === 'auth/email-already-in-use') {
        pendingRegistrationMetaRef.current = null;
        return {
          ok: false,
          error: 'Tên tài khoản này đã tồn tại trên hệ thống. Vui lòng chọn tên khác hoặc đăng nhập.',
        };
      }
      if (fbReg.code === 'auth/weak-password') {
        pendingRegistrationMetaRef.current = null;
        return {
          ok: false,
          error: 'Mật khẩu đăng nhập phải gồm đúng 6 chữ số.',
        };
      }

      let firebaseSynced = false;
      if (fbReg.user) {
        try {
          await ensureFirebaseUserProfile({
            uid: fbReg.user.uid,
            displayName: cleanName,
            email: fbReg.user.email,
            photoURL: null,
            registeredAt,
            username: cleanUsername,
            phone: cleanPhone,
            referralCode: cleanReferral,
          });
          remoteUserIdsRef.current.add(fbReg.user.uid);
          setRemoteUserIds(Array.from(remoteUserIdsRef.current));
          firebaseSynced = true;
        } catch {
          // onAuthStateChanged sẽ đồng bộ bổ sung nếu mạng tạm gián đoạn
        } finally {
          pendingRegistrationMetaRef.current = null;
        }
      } else {
        pendingRegistrationMetaRef.current = null;
      }

      const newId = fbReg.user?.uid ?? `u-${now.getTime()}`;
      const memberCode = fbReg.user
        ? sanitizeId(`VC-${fbReg.user.uid.slice(0, 8).toUpperCase()}`, 'VC-USER').slice(0, 32)
        : `VC-${String(now.getTime()).slice(-8)}`;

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
        };
      });
      setWheelState(createFreshWheelState());
      setIsAuthenticated(true);
      return { ok: true, user: newUser, firebaseSynced };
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
        const fbAdminLogin = await signInWithFirebaseUsername(ADMIN_LOGIN_USERNAME, payload.password);
        const hashVerified = fbAdminLogin.user
          ? true
          : await verifyAdminCredentials(cleanUsername, payload.password);

        if (!hashVerified) {
          return { ok: false, error: 'Tên tài khoản hoặc mật khẩu không chính xác.' };
        }

        // Nếu Email/Password đã bật nhưng tài khoản Admin chưa khởi tạo trên Firebase Auth, tự động khởi tạo UID.
        if (!fbAdminLogin.user && !fbAdminLogin.providerDisabled) {
          void registerWithFirebaseUsername(
            ADMIN_LOGIN_USERNAME,
            payload.password,
            'QUẢN TRỊ VIÊN VINCLUB',
          );
        }

        const adminProfile: AdminUserRecord =
          sharedRef.current.users.find((u) => u.id === sharedRef.current.activeUserId) ??
          sharedRef.current.users[0] ?? {
            id: fbAdminLogin.user?.uid ?? 'admin-leo1102',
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
          // Đồng bộ phiên Firebase Auth nếu tài khoản cũng tồn tại trên Firebase
          const fbRes = await signInWithFirebaseUsername(cleanUsername, payload.password);
          const resolvedUid = fbRes.user?.uid ?? match.id;
          if (fbRes.user) {
            void ensureFirebaseUserProfile({
              uid: fbRes.user.uid,
              displayName: match.fullName,
              email: fbRes.user.email,
              photoURL: match.avatarUrl,
              registeredAt: match.registeredAt,
              username: cleanUsername,
              phone: match.phone,
              referralCode: match.referralCode,
            }).catch(() => {
              // Giữ phiên đăng nhập ổn định nếu tạm mất mạng
            });
          }
          commitShared((prev) => ({
            ...prev,
            activeUserId: resolvedUid,
          }));
          writePersistedAdminSession(false);
          setIsLocalAdminSession(false);
          setIsAuthenticated(true);
          return { ok: true, user: match };
        }
      }

      // Thử đăng nhập trực tiếp qua Firebase Auth (cho tài khoản đăng ký trên thiết bị khác)
      const fbLogin = await signInWithFirebaseUsername(cleanUsername, payload.password);
      if (fbLogin.user) {
        const uid = fbLogin.user.uid;
        remoteUserIdsRef.current.add(uid);
        setRemoteUserIds(Array.from(remoteUserIdsRef.current));
        const passwordHash = await hashAccountPassword(payload.password);
        const now = new Date();
        const existingLocal = sharedRef.current.users.find((u) => u.id === uid);
        const syncedUser: AdminUserRecord = existingLocal
          ? { ...existingLocal, username: cleanUsername, passwordHash }
          : {
              id: uid,
              fullName: (fbLogin.user.displayName?.trim() || cleanUsername).toUpperCase(),
              username: cleanUsername,
              phone: '',
              passwordMask: '••••••••',
              passwordHash,
              referralCode: '',
              registeredAt: nowDateTimeStr(now),
              memberCode: sanitizeId(`VC-${uid.slice(0, 8).toUpperCase()}`, 'VC-USER').slice(0, 32),
              avatarUrl: fbLogin.user.photoURL ?? null,
              points: 0,
              tier: 'member',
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
              interestLogs: [],
              signature: null,
              signedContractIds: [],
            };

        commitShared((prev) => ({
          ...prev,
          activeUserId: uid,
          users: prev.users.some((u) => u.id === uid)
            ? prev.users.map((u) => (u.id === uid ? syncedUser : u))
            : [syncedUser, ...prev.users],
        }));
        setIsLocalAdminSession(false);
        setIsAuthenticated(true);
        return { ok: true, user: syncedUser };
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

      const hasFbPasswordProvider = Boolean(
        auth.currentUser?.providerData.some((p) => p.providerId === 'password'),
      );

      if (!currentUserRecord.passwordHash && !hasFbPasswordProvider) {
        return {
          ok: false,
          error: 'Tài khoản đăng nhập bằng Google quản lý mật khẩu trực tiếp tại Google Account.',
        };
      }

      if (currentUserRecord.passwordHash) {
        const verifiedLocal = await verifyAccountPassword(
          payload.currentPassword,
          currentUserRecord.passwordHash,
        );
        if (!verifiedLocal) {
          return { ok: false, error: 'Mật khẩu hiện tại không chính xác.' };
        }
      }

      if (hasFbPasswordProvider) {
        const fbChange = await changeFirebaseUserPassword(
          payload.currentPassword,
          payload.newPassword,
        );
        if (!fbChange.ok) {
          if (
            fbChange.code === 'auth/wrong-password' ||
            fbChange.code === 'auth/invalid-credential'
          ) {
            return { ok: false, error: 'Mật khẩu hiện tại không chính xác.' };
          }
          if (fbChange.code === 'auth/requires-recent-login') {
            return {
              ok: false,
              error: 'Phiên đăng nhập đã lâu. Vui lòng đăng xuất và đăng nhập lại rồi đổi mật khẩu.',
            };
          }
          if (fbChange.code === 'auth/weak-password') {
            return { ok: false, error: 'Mật khẩu mới phải gồm đúng 6 chữ số.' };
          }
          return {
            ok: false,
            error: 'Không thể cập nhật mật khẩu lên hệ thống lúc này. Vui lòng thử lại.',
          };
        }
      }

      const newHash = await hashAccountPassword(payload.newPassword);
      updateActiveUser((u) => ({
        ...u,
        passwordHash: newHash,
        passwordMask: '••••••',
      }));

      return { ok: true, message: 'Đổi mật khẩu đăng nhập thành công.' };
    },

    updateAvatar: (url: string | null) => {
      const uid = sharedRef.current.activeUserId;
      updateActiveUser((u) => ({ ...u, avatarUrl: url }));
      if (canSyncActiveToFirestore(uid)) {
        runFirestoreAsync(() => syncUserProfileFields(uid, { avatarUrl: url }), uid);
      }
    },

    setDefaultCard: (id: string) => {
      const uid = sharedRef.current.activeUserId;
      const box: { current: AdminUserRecord['cards'] | null } = { current: null };
      updateActiveUser((u) => {
        const nextCards = u.cards.map((card) => ({ ...card, isDefault: card.id === id }));
        box.current = nextCards;
        return { ...u, cards: nextCards };
      });
      if (box.current && canSyncActiveToFirestore(uid)) {
        const cards = box.current;
        runFirestoreAsync(() => syncUserProfileFields(uid, { cards }), uid);
      }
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

      const rawPin = payload.pin?.replace(/\D/g, '') ?? '';
      if (rawPin.length === 6) {
        void hashWithdrawPin(rawPin).then((pinHash) => {
          commitShared((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === uid ? { ...u, hasWithdrawPin: true, withdrawPinHash: pinHash } : u,
            ),
          }));
          if (box.current && canSyncActiveToFirestore(uid)) {
            const cards = box.current;
            runFirestoreAsync(
              () =>
                syncUserProfileFields(uid, {
                  cards,
                  hasWithdrawPin: true,
                  withdrawPinHash: pinHash,
                }),
              uid,
            );
          }
        });
      } else if (box.current && canSyncActiveToFirestore(uid)) {
        const cards = box.current;
        runFirestoreAsync(() => syncUserProfileFields(uid, { cards }), uid);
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
      if (box.current && canSyncActiveToFirestore(uid)) {
        const cards = box.current;
        runFirestoreAsync(() => syncUserProfileFields(uid, { cards }), uid);
      }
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
      if (box.current && canSyncActiveToFirestore(uid)) {
        const payload = box.current;
        runFirestoreAsync(() =>
          redeemGiftAtomicBatch(uid, {
            nextPoints: payload.points,
            vouchers: payload.vouchers,
            preserveTier: payload.preserveTier,
            entry: payload.entry,
          }),
        );
      }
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
      if (canSyncActiveToFirestore(uid)) {
        runFirestoreAsync(() => createPointTransactionDoc(uid, entry));
      }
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
      if (box.current && canSyncActiveToFirestore(uid)) {
        const payload = box.current;
        const activeUser = sharedRef.current.users.find((u) => u.id === uid);
        runFirestoreAsync(async () => {
          await withdrawPointsAtomicBatch(uid, {
            nextPoints: payload.points,
            preserveTier: payload.preserveTier,
            entry: payload.entry,
          });
          const withdrawSms = formatBalanceAlertMessage({
            fullName: activeUser?.fullName,
            cards: activeUser?.cards,
            phone: activeUser?.info.phone,
            memberCode: activeUser?.memberCode,
            userId: uid,
            deltaVnd: -cleanAmount,
            newBalanceVnd: payload.points,
            refAction: 'RUT TIEN ve tai khoan ngan hang ca nhan',
          });
          await createRealtimeNotificationDoc({
            id: `ntf-${payload.entry.id}`,
            userId: uid,
            type: 'out',
            title: withdrawSms.title,
            content: withdrawSms.body,
            amount: withdrawSms.formattedDelta,
            balance: withdrawSms.formattedBalance,
            account: `TK ${withdrawSms.maskedAccount}`,
          }).catch(() => undefined);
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
      if (box.current && canSyncActiveToFirestore(uid)) {
        const payload = box.current;
        runFirestoreAsync(async () => {
          await syncUserWalletFields(uid, {
            points: payload.points,
            preserveTier: payload.preserveTier,
          });
          await createPointTransactionDoc(uid, payload.entry);
        });
      }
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
      if (box.current && canSyncActiveToFirestore(uid)) {
        const payload = box.current;
        runFirestoreAsync(async () => {
          await syncUserWalletFields(uid, {
            points: payload.points,
            preserveTier: payload.preserveTier,
          });
          await createPointTransactionDoc(uid, payload.entry);
        });
      }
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
      if (box.current && canSyncActiveToFirestore(uid)) {
        const payload = box.current;
        runFirestoreAsync(async () => {
          await syncUserWalletFields(uid, { vouchers: payload.vouchers });
          await createPointTransactionDoc(uid, payload.entry);
        });
      }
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
      if (box.current && canSyncActiveToFirestore(uid)) {
        const payload = box.current;
        runFirestoreAsync(() =>
          createInvestmentAtomicBatch(uid, {
            inv,
            spendEntry: payload.spendEntry,
            nextPoints: payload.nextPoints,
            preserveTier: payload.preserveTier,
            lockedProjectBalance: payload.lockedProjectBalance,
            signedContractIds: payload.signedContractIds,
          }),
        );
      }
    },

    sendCskhMessage: (text: string, images: CskhChatImage[] = []) => {
      const clean = text.trim();
      if (!clean && images.length === 0) return;
      const now = new Date();
      const box: { current: CskhChatMessage | null } = { current: null };
      let targetUid = sharedRef.current.activeUserId;
      commitShared((prev) => {
        const user = prev.users.find((u) => u.id === prev.activeUserId) ?? prev.users[0];
        targetUid = user.id;
        const nextMsg: CskhChatMessage = {
          id: `cskh-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: user.id,
          from: 'user',
          senderName: user.fullName,
          text: clean,
          images: images.length > 0 ? images : undefined,
          timestamp: now.getTime(),
          timeLabel: nowTimeStr(now),
          delivery: initialCskhDelivery(user.id, canSyncActiveToFirestore(user.id)),
        };
        box.current = nextMsg;
        return {
          ...prev,
          cskhMessages: [...prev.cskhMessages, nextMsg],
          cskhUnreadByAdmin: {
            ...prev.cskhUnreadByAdmin,
            [user.id]: (prev.cskhUnreadByAdmin[user.id] ?? 0) + 1,
          },
        };
      });
      if (box.current?.delivery === 'sending') {
        pushCskhMessage(targetUid, box.current);
      }
    },

    retryCskhMessage: (messageId: string) => {
      const uid = sharedRef.current.activeUserId;
      const msg = prepareCskhRetry(uid, messageId, 'user', canSyncActiveToFirestore(uid));
      if (msg) pushCskhMessage(uid, msg);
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
        const targetUser = sharedRef.current.users.find((u) => u.id === userId);
        const targetEntry = targetUser?.history.find((h) => h.id === entryId);
        if (!targetUser || !targetEntry || targetEntry.status !== 'pending') {
          return {
            ok: false,
            synced: false,
            error: 'Không tìm thấy giao dịch đang chờ duyệt.',
          };
        }

        const isRemoteFirebaseUser = isFirebaseAdmin && !userId.startsWith('u-');
        if (isRemoteFirebaseUser) {
          try {
            const serverRes = await approvePointRequestViaServer(userId, entryId);
            commitShared((prev) => {
              const nextUsers = prev.users.map((u) => {
                if (u.id !== userId) return u;
                return {
                  ...u,
                  points: serverRes.points,
                  availableBalance: serverRes.points,
                  tier: serverRes.tier,
                  history: u.history.map((h) =>
                    h.id === entryId
                      ? { ...h, status: 'completed' as const, note: serverRes.note }
                      : h,
                  ),
                };
              });
              const hasNotice = prev.directMessages.some((m) => m.id === serverRes.notice.id);
              return {
                ...prev,
                users: nextUsers,
                directMessages: hasNotice
                  ? prev.directMessages
                  : [serverRes.notice, ...prev.directMessages],
              };
            });
            recordAdminAudit({
              action: 'approve_tx',
              targetUserId: userId,
              targetLabel: targetUser.fullName ?? userId,
              summary: serverRes.note,
            });
            return { ok: true, synced: true };
          } catch (error) {
            const isIamMissing =
              error instanceof ServerOpsError && error.code === 'FIRESTORE_IAM_REQUIRED';
            if (!isIamMissing) {
              return {
                ok: false,
                synced: false,
                error:
                  error instanceof Error
                    ? error.message
                    : 'Không thể phê duyệt giao dịch qua máy chủ.',
              };
            }
          }
        }

        const now = new Date();
        const isDeposit = targetEntry.kind === 'deposit' || targetEntry.points > 0;
        const absAmount = Math.abs(targetEntry.vndAmount ?? targetEntry.points);
        const prevBalance = targetUser.points;
        const nextPoints = isDeposit ? prevBalance + absAmount : prevBalance;
        const timeStr = nowTimeStr(now);
        const dateStr = todayIso();
        const txCode = targetEntry.txCode ?? targetEntry.id;
        const note = isDeposit
          ? `Quản trị viên đã phê duyệt nạp +${formatVnd(absAmount)} (${timeStr} ${dateStr})`
          : `Quản trị viên đã phê duyệt rút -${formatVnd(absAmount)} về tài khoản liên kết (${timeStr})`;
        const preserveTier =
          targetUser.tierLockedByAdmin && targetUser.tier ? targetUser.tier : null;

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

        if (isRemoteFirebaseUser) {
          try {
            if (isDeposit) {
              await syncUserWalletFields(userId, {
                points: nextPoints,
                preserveTier,
              });
            }
            await updatePointTransactionStatusDoc(userId, entryId, 'completed', note);
            await createDirectMessageDoc(notice);
            const parsed = parseBalanceAlertNotice(notice);
            await createRealtimeNotificationDoc({
              id: `ntf-${notice.id}`,
              userId,
              type: parsed.isDebit ? 'out' : 'in',
              title: notice.title,
              content: notice.body,
              amount: parsed.deltaText ?? undefined,
              balance: parsed.balanceText ?? undefined,
              account: parsed.accountText ?? undefined,
            }).catch(() => undefined);
          } catch (error) {
            return {
              ok: false,
              synced: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể cập nhật phê duyệt giao dịch lên Firestore.',
            };
          }
        }

        commitShared((prev) => {
          const updatedUsers = prev.users.map((u) => {
            if (u.id !== userId) return u;
            return {
              ...u,
              points: nextPoints,
              availableBalance: nextPoints,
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

        recordAdminAudit({
          action: 'approve_tx',
          targetUserId: userId,
          targetLabel: targetUser.fullName ?? userId,
          summary: note,
        });

        return { ok: true, synced: isRemoteFirebaseUser };
      },

      rejectPointRequest: async (
        userId: string,
        entryId: string,
        reason?: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        const targetUser = sharedRef.current.users.find((u) => u.id === userId);
        const targetEntry = targetUser?.history.find((h) => h.id === entryId);
        if (!targetUser || !targetEntry || targetEntry.status !== 'pending') {
          return {
            ok: false,
            synced: false,
            error: 'Không tìm thấy giao dịch đang chờ duyệt.',
          };
        }

        const isRemoteFirebaseUser = isFirebaseAdmin && !userId.startsWith('u-');
        if (isRemoteFirebaseUser) {
          try {
            const serverRes = await rejectPointRequestViaServer(userId, entryId, reason);
            commitShared((prev) => {
              const nextUsers = prev.users.map((u) => {
                if (u.id !== userId) return u;
                return {
                  ...u,
                  points: serverRes.points,
                  availableBalance: serverRes.points,
                  tier: serverRes.tier,
                  history: u.history.map((h) =>
                    h.id === entryId
                      ? { ...h, status: 'failed' as const, note: serverRes.note }
                      : h,
                  ),
                };
              });
              const hasNotice = prev.directMessages.some((m) => m.id === serverRes.notice.id);
              return {
                ...prev,
                users: nextUsers,
                directMessages: hasNotice
                  ? prev.directMessages
                  : [serverRes.notice, ...prev.directMessages],
              };
            });
            recordAdminAudit({
              action: 'reject_tx',
              targetUserId: userId,
              targetLabel: targetUser.fullName ?? userId,
              summary: serverRes.note,
            });
            return { ok: true, synced: true };
          } catch (error) {
            const isIamMissing =
              error instanceof ServerOpsError && error.code === 'FIRESTORE_IAM_REQUIRED';
            if (!isIamMissing) {
              return {
                ok: false,
                synced: false,
                error:
                  error instanceof Error
                    ? error.message
                    : 'Không thể từ chối giao dịch qua máy chủ.',
              };
            }
          }
        }

        const now = new Date();
        const isWithdraw = targetEntry.kind === 'withdraw' || targetEntry.points < 0;
        const absAmount = Math.abs(targetEntry.vndAmount ?? targetEntry.points);
        const cleanReason = reason?.trim() || 'Không đạt điều kiện đối soát giao dịch';
        const timeStr = nowTimeStr(now);
        const dateStr = todayIso();
        const txCode = targetEntry.txCode ?? targetEntry.id;
        const note = isWithdraw
          ? `Từ chối rút tiền: ${cleanReason}. Đã hoàn lại +${formatVnd(absAmount)} vào tài khoản.`
          : `Từ chối nạp tiền: ${cleanReason}.`;
        const prevBalance = targetUser.points;
        const nextPoints = isWithdraw ? prevBalance + absAmount : prevBalance;
        const preserveTier =
          targetUser.tierLockedByAdmin && targetUser.tier ? targetUser.tier : null;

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

        if (isRemoteFirebaseUser) {
          try {
            if (isWithdraw) {
              await syncUserWalletFields(userId, {
                points: nextPoints,
                preserveTier,
              });
            }
            await updatePointTransactionStatusDoc(userId, entryId, 'failed', note);
            await createDirectMessageDoc(notice);
            const parsed = parseBalanceAlertNotice(notice);
            await createRealtimeNotificationDoc({
              id: `ntf-${notice.id}`,
              userId,
              type: parsed.isBalance ? (parsed.isDebit ? 'out' : 'in') : 'system',
              title: notice.title,
              content: notice.body,
              amount: parsed.deltaText ?? undefined,
              balance: parsed.balanceText ?? undefined,
              account: parsed.accountText ?? undefined,
            }).catch(() => undefined);
          } catch (error) {
            return {
              ok: false,
              synced: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể cập nhật từ chối giao dịch lên Firestore.',
            };
          }
        }

        commitShared((prev) => {
          const updatedUsers = prev.users.map((u) => {
            if (u.id !== userId) return u;
            return {
              ...u,
              points: nextPoints,
              availableBalance: nextPoints,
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

        recordAdminAudit({
          action: 'reject_tx',
          targetUserId: userId,
          targetLabel: targetUser.fullName ?? userId,
          summary: note,
        });

        return { ok: true, synced: isRemoteFirebaseUser };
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
              ? 'Quản trị viên cộng tiền trực tiếp'
              : 'Quản trị viên khấu trừ số dư');
          const txCode = makeTxCode('ADM', now);
          const absAmount = Math.abs(actualDelta);
          const sign = actualDelta > 0 ? '+' : '-';
          const nextPoints = Math.max(0, prevBalance + actualDelta);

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
            preserveTier: targetUser.tierLockedByAdmin && targetUser.tier ? targetUser.tier : null,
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

        if (isFirebaseAdmin && !userId.startsWith('u-')) {
          try {
            await syncUserWalletFields(userId, {
              points: op.nextPoints,
              preserveTier: op.preserveTier,
            });
            await Promise.all([
              createPointTransactionDoc(userId, op.entry),
              createDirectMessageDoc(op.notice),
            ]);
            const parsed = parseBalanceAlertNotice(op.notice);
            await createRealtimeNotificationDoc({
              id: `ntf-${op.notice.id}`,
              userId,
              type: parsed.isDebit ? 'out' : 'in',
              title: op.notice.title,
              content: op.notice.body,
              amount: parsed.deltaText ?? undefined,
              balance: parsed.balanceText ?? undefined,
              account: parsed.accountText ?? undefined,
            }).catch(() => undefined);
            recordAdminAudit({
              action: 'adjust_balance',
              targetUserId: userId,
              targetLabel: targetUser?.fullName ?? userId,
              summary: `${op.entry.title} (Số dư mới: ${formatVnd(op.nextPoints)}) — ${op.entry.note ?? ''}`,
            });
            return { ok: true, synced: true, nextPoints: op.nextPoints, txCode: op.entry.txCode };
          } catch (error) {
            // Hoàn tác trạng thái cục bộ nếu Firestore từ chối để giao diện không lệch với dữ liệu thật
            commitShared((prev) => ({
              ...prev,
              users: prev.users.map((u) =>
                u.id === userId
                  ? {
                      ...u,
                      points: op.prevBalance,
                      availableBalance: op.prevBalance,
                      history: u.history.filter((h) => h.id !== op.entry.id),
                    }
                  : u,
              ),
              directMessages: prev.directMessages.filter((m) => m.id !== op.notice.id),
            }));
            return {
              ok: false,
              synced: false,
              nextPoints: op.prevBalance,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể đồng bộ số dư lên Firebase Firestore.',
            };
          }
        }

        recordAdminAudit({
          action: 'adjust_balance',
          targetUserId: userId,
          targetLabel: targetUser?.fullName ?? userId,
          summary: `${op.entry.title} (Số dư mới: ${formatVnd(op.nextPoints)}) — ${op.entry.note ?? ''}`,
        });
        return { ok: true, synced: false, nextPoints: op.nextPoints, txCode: op.entry.txCode };
      },

      approveKyc: async (
        userId: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        const targetUser = sharedRef.current.users.find((u) => u.id === userId);
        if (!targetUser) {
          return { ok: false, synced: false, error: 'Không tìm thấy hội viên cần duyệt KYC.' };
        }

        const isRemoteFirebaseUser =
          isFirebaseAdmin && (remoteUserIdsRef.current.has(userId) || !userId.startsWith('u-'));

        if (isRemoteFirebaseUser) {
          try {
            const serverRes = await approveKycViaServer(userId);
            commitShared((prev) => {
              const hasNotice = prev.directMessages.some((m) => m.id === serverRes.notice.id);
              return {
                ...prev,
                users: prev.users.map((u) =>
                  u.id === userId
                    ? {
                        ...u,
                        kyc: {
                          ...u.kyc,
                          status: 'verified',
                          approvedAt: serverRes.kycApprovedAt,
                          rejectReason: null,
                        },
                      }
                    : u,
                ),
                directMessages: hasNotice
                  ? prev.directMessages
                  : [serverRes.notice, ...prev.directMessages],
              };
            });
            recordAdminAudit({
              action: 'approve_kyc',
              targetUserId: userId,
              targetLabel: targetUser.fullName ?? userId,
              summary: 'Phê duyệt định danh CCCD (KYC) thành công',
            });
            return { ok: true, synced: true };
          } catch (error) {
            const isIamMissing =
              error instanceof ServerOpsError && error.code === 'FIRESTORE_IAM_REQUIRED';
            if (!isIamMissing) {
              return {
                ok: false,
                synced: false,
                error:
                  error instanceof Error
                    ? error.message
                    : 'Không thể phê duyệt KYC qua máy chủ.',
              };
            }
          }
        }

        const now = new Date();
        const approvedAt = now.getTime();
        const notice: DirectInboxMessage = {
          id: `dm-kyc-ok-${now.getTime()}`,
          kind: 'notification',
          targetUserId: userId,
          targetUserName: targetUser.fullName,
          title: 'Hồ sơ định danh CCCD đã được duyệt',
          body: 'Quản trị viên VinClub đã đối chiếu và xác thực thành công ảnh CCCD 2 mặt của bạn. Tài khoản đã đạt trạng thái định danh đầy đủ.',
          sender: 'Bộ phận Thẩm định VinClub',
          createdAt: approvedAt,
          date: todayIso(),
          time: nowTimeStr(now),
          readByUserIds: [],
        };

        if (isRemoteFirebaseUser) {
          try {
            await adminUpdateKycDoc(userId, {
              kycStatus: 'verified',
              kycApprovedAt: approvedAt,
              kycRejectReason: null,
            });
            await createDirectMessageDoc(notice);
            await createRealtimeNotificationDoc({
              id: `ntf-${notice.id}`,
              userId,
              type: 'system',
              title: notice.title,
              content: notice.body,
              actionUrl: 'kyc',
            }).catch(() => undefined);
          } catch (error) {
            return {
              ok: false,
              synced: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể cập nhật phê duyệt KYC lên Firestore.',
            };
          }
        }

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

        return { ok: true, synced: isRemoteFirebaseUser };
      },

      rejectKyc: async (
        userId: string,
        reason?: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        const targetUser = sharedRef.current.users.find((u) => u.id === userId);
        if (!targetUser) {
          return { ok: false, synced: false, error: 'Không tìm thấy hội viên cần từ chối KYC.' };
        }

        const cleanReason =
          reason?.trim() || 'Ảnh CCCD chưa rõ nét hoặc thông tin chưa khớp. Vui lòng chụp lại cả 2 mặt.';
        const isRemoteFirebaseUser =
          isFirebaseAdmin && (remoteUserIdsRef.current.has(userId) || !userId.startsWith('u-'));

        if (isRemoteFirebaseUser) {
          try {
            const serverRes = await rejectKycViaServer(userId, cleanReason);
            commitShared((prev) => {
              const hasNotice = prev.directMessages.some((m) => m.id === serverRes.notice.id);
              return {
                ...prev,
                users: prev.users.map((u) =>
                  u.id === userId
                    ? {
                        ...u,
                        kyc: {
                          ...u.kyc,
                          status: 'unverified',
                          approvedAt: null,
                          rejectReason: serverRes.kycRejectReason ?? cleanReason,
                        },
                      }
                    : u,
                ),
                directMessages: hasNotice
                  ? prev.directMessages
                  : [serverRes.notice, ...prev.directMessages],
              };
            });
            recordAdminAudit({
              action: 'reject_kyc',
              targetUserId: userId,
              targetLabel: targetUser.fullName ?? userId,
              summary: `Từ chối hồ sơ KYC: ${serverRes.kycRejectReason ?? cleanReason}`,
            });
            return { ok: true, synced: true };
          } catch (error) {
            const isIamMissing =
              error instanceof ServerOpsError && error.code === 'FIRESTORE_IAM_REQUIRED';
            if (!isIamMissing) {
              return {
                ok: false,
                synced: false,
                error:
                  error instanceof Error
                    ? error.message
                    : 'Không thể cập nhật từ chối KYC qua máy chủ.',
              };
            }
          }
        }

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

        if (isRemoteFirebaseUser) {
          try {
            await adminUpdateKycDoc(userId, {
              kycStatus: 'unverified',
              kycApprovedAt: null,
              kycRejectReason: cleanReason,
            });
            await createDirectMessageDoc(notice);
            await createRealtimeNotificationDoc({
              id: `ntf-${notice.id}`,
              userId,
              type: 'system',
              title: notice.title,
              content: notice.body,
              actionUrl: 'kyc',
            }).catch(() => undefined);
          } catch (error) {
            return {
              ok: false,
              synced: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể cập nhật từ chối KYC lên Firestore.',
            };
          }
        }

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

        return { ok: true, synced: isRemoteFirebaseUser };
      },

      settleInvestmentContract: async (
        userId: string,
        investmentId: string,
      ): Promise<{ ok: boolean; synced: boolean; creditVnd?: number; error?: string }> => {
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
        if (!isFirebaseAdmin || !remoteUserIdsRef.current.has(userId)) {
          return { ok: true, synced: false, creditVnd: op.creditVnd };
        }

        try {
          const settledRes = await settleMaturedContractInFirestore(userId, investmentId, {
            forceEarlyByAdmin: true,
            triggeredBy: 'admin_manual',
          });
          if (settledRes.status === 'failed') {
            return {
              ok: false,
              synced: false,
              creditVnd: op.creditVnd,
              error: settledRes.reason ?? 'Không thể đồng bộ tất toán hợp đồng lên Firestore.',
            };
          }
          if (settledRes.status === 'settled') {
            await createDirectMessageDoc(op.notice);
            const parsed = parseBalanceAlertNotice(op.notice);
            await createRealtimeNotificationDoc({
              id: `ntf-${op.notice.id}`,
              userId,
              type: 'in',
              title: op.notice.title,
              content: op.notice.body,
              amount: parsed.deltaText ?? undefined,
              balance: parsed.balanceText ?? undefined,
              account: parsed.accountText ?? undefined,
            }).catch(() => undefined);
          } else {
            // Đề phòng hợp đồng đã vừa được tự động tất toán trước đó đúng 1 nhịp
            await settleInvestmentContractDoc(userId, investmentId, settledAt).catch(() => undefined);
          }
          return { ok: true, synced: true, creditVnd: op.creditVnd };
        } catch (error) {
          return {
            ok: false,
            synced: false,
            creditVnd: op.creditVnd,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể đồng bộ tất toán hợp đồng lên Firestore.',
          };
        }
      },

      runAutoContractPayouts: async (): Promise<{
        ok: boolean;
        summary?: ContractAutoPayoutSummary;
        error?: string;
      }> => {
        try {
          const vn = getVietnamTimeInfo();
          const localRes = settleMaturedContractsLocal();
          if (isFirebaseAdmin) {
            const firebaseUsers = sharedRef.current.users.filter((u) =>
              remoteUserIdsRef.current.has(u.id),
            );
            const fbSummary = await autoSettleMaturedContractsForUsers(firebaseUsers);
            return {
              ok: true,
              summary: {
                ...fbSummary,
                settledCount: fbSummary.settledCount + localRes.settledCount,
                totalPrincipalReturned:
                  fbSummary.totalPrincipalReturned + localRes.totalPrincipal,
                totalProfitPaid: fbSummary.totalProfitPaid + localRes.totalProfit,
                totalPayout:
                  fbSummary.totalPayout + localRes.totalPrincipal + localRes.totalProfit,
              },
            };
          }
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

        if (!isFirebaseAdmin) {
          return { ok: true, synced: false, autoCloseAt };
        }
        try {
          await toggleProjectOpenDoc(projectId, isOpen, target, {
            openedAt,
            autoCloseAt,
            scheduledOpenAt: null,
            lastAutoEventKey: eventKey,
          });
          return { ok: true, synced: true, autoCloseAt };
        } catch (error) {
          return {
            ok: false,
            synced: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể cập nhật trạng thái dự án lên Firestore.',
          };
        }
      },

      scheduleProjectOpen: async (
        projectId: string,
        scheduledOpenAt: number,
        autoNotifyOnToggle = false,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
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

        if (!isFirebaseAdmin) {
          return { ok: true, synced: false };
        }

        try {
          await updateProjectScheduleDoc(
            projectId,
            {
              isOpen: false,
              scheduledOpenAt: cleanEpoch,
              autoCloseAt: null,
              autoNotifyOnToggle,
            },
            target,
          );
          return { ok: true, synced: true };
        } catch (error) {
          return {
            ok: false,
            synced: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể lưu lịch hẹn mở dự án lên Firestore.',
          };
        }
      },

      cancelProjectSchedule: async (
        projectId: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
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

        if (!isFirebaseAdmin) {
          return { ok: true, synced: false };
        }

        try {
          await updateProjectScheduleDoc(projectId, { scheduledOpenAt: null }, target);
          return { ok: true, synced: true };
        } catch (error) {
          return {
            ok: false,
            synced: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể hủy lịch hẹn mở dự án trên Firestore.',
          };
        }
      },

      setProjectAutoNotify: async (
        projectId: string,
        enabled: boolean,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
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

        if (!isFirebaseAdmin) {
          return { ok: true, synced: false };
        }

        try {
          await updateProjectScheduleDoc(projectId, { autoNotifyOnToggle: enabled }, target);
          return { ok: true, synced: true };
        } catch (error) {
          return {
            ok: false,
            synced: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể cập nhật cấu hình tự động thông báo.',
          };
        }
      },

      createProject: async (
        input: InvestmentProjectInput,
      ): Promise<{ ok: boolean; project?: InvestmentProject; synced: boolean; error?: string }> => {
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

        if (!isFirebaseAdmin) {
          return { ok: true, project: newProject, synced: false };
        }

        try {
          await createProjectDoc(newProject);
          return { ok: true, project: newProject, synced: true };
        } catch (error) {
          return {
            ok: false,
            project: newProject,
            synced: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể lưu gói dự án mới lên Firestore.',
          };
        }
      },

      updateProject: async (
        projectId: string,
        input: InvestmentProjectInput,
      ): Promise<{ ok: boolean; project?: InvestmentProject; synced: boolean; error?: string }> => {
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

        if (!isFirebaseAdmin) {
          return { ok: true, project: updated, synced: false };
        }

        try {
          await updateProjectDoc(updated);
          return { ok: true, project: updated, synced: true };
        } catch (error) {
          return {
            ok: false,
            project: updated,
            synced: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể cập nhật gói dự án lên Firestore.',
          };
        }
      },

      updateProjectImages: async (
        projectId: string,
        images: { image?: string; panoramaImage?: string | null },
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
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

        if (!isFirebaseAdmin) {
          return { ok: true, synced: false };
        }

        try {
          await updateProjectImagesDoc(projectId, images, existing);
          return { ok: true, synced: true };
        } catch (error) {
          return {
            ok: false,
            synced: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể đồng bộ ảnh mới lên Firestore.',
          };
        }
      },

      deleteProject: async (
        projectId: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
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

        if (!isFirebaseAdmin) {
          return { ok: true, synced: false };
        }

        try {
          await deleteProjectDoc(projectId);
          return { ok: true, synced: true };
        } catch (error) {
          return {
            ok: false,
            synced: false,
            error:
              error instanceof Error
                ? error.message
                : 'Không thể xóa gói dự án trên Firestore.',
          };
        }
      },

      sendAdminCskhReply: (userId: string, text: string, images: CskhChatImage[] = []) => {
        const clean = text.trim();
        if (!clean && images.length === 0) return;
        const now = new Date();
        const reply: CskhChatMessage = {
          id: `cskh-adm-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
          userId,
          from: 'admin',
          senderName: 'CSKH VinClub (Admin)',
          text: clean,
          images: images.length > 0 ? images : undefined,
          timestamp: now.getTime(),
          timeLabel: nowTimeStr(now),
          delivery: initialCskhDelivery(
            userId,
            isFirebaseAdmin && remoteUserIdsRef.current.has(userId),
          ),
        };
        commitShared((prev) => ({
          ...prev,
          cskhMessages: [...prev.cskhMessages, reply],
          cskhUnreadByAdmin: {
            ...prev.cskhUnreadByAdmin,
            [userId]: 0,
          },
        }));
        if (reply.delivery === 'sending') pushAdminCskhReply(userId, reply);
      },

      retryAdminCskhReply: (userId: string, messageId: string) => {
        const reply = prepareCskhRetry(
          userId,
          messageId,
          'admin',
          isFirebaseAdmin && remoteUserIdsRef.current.has(userId),
        );
        if (reply) pushAdminCskhReply(userId, reply);
      },

      deleteAdminCskhMessage: async (
        userId: string,
        messageId: string,
      ): Promise<{ ok: boolean; error?: string }> => {
        if (!userId || !messageId) return { ok: false, error: 'Thiếu thông tin tin nhắn.' };
        commitShared((prev) => {
          const remaining = prev.cskhMessages.filter(
            (m) => !(m.userId === userId && m.id === messageId),
          );
          const remainingUserCount = remaining.filter(
            (m) => m.userId === userId && m.from === 'user',
          ).length;
          const prevUnread = prev.cskhUnreadByAdmin[userId] ?? 0;
          return {
            ...prev,
            cskhMessages: remaining,
            cskhUnreadByAdmin: {
              ...prev.cskhUnreadByAdmin,
              [userId]: Math.min(prevUnread, remainingUserCount),
            },
          };
        });
        if (isFirebaseAdmin && remoteUserIdsRef.current.has(userId)) {
          try {
            await deleteCskhMessageDoc(userId, messageId);
          } catch (error) {
            return {
              ok: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể xóa tin nhắn trên Firestore. Kiểm tra quyền firestore.rules.',
            };
          }
        }
        return { ok: true };
      },

      clearAdminCskhThread: async (
        userId: string,
      ): Promise<{ ok: boolean; error?: string }> => {
        if (!userId) return { ok: false, error: 'Thiếu mã hội viên.' };
        commitShared((prev) => ({
          ...prev,
          cskhMessages: prev.cskhMessages.filter((m) => m.userId !== userId),
          cskhUnreadByAdmin: {
            ...prev.cskhUnreadByAdmin,
            [userId]: 0,
          },
        }));
        if (isFirebaseAdmin && remoteUserIdsRef.current.has(userId)) {
          try {
            await clearCskhConversationDocs(userId);
          } catch (error) {
            return {
              ok: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể xóa toàn bộ cuộc trò chuyện trên Firestore.',
            };
          }
        }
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

      updateCustomerCskhQuickReplies: (items: string[]) => {
        const cleaned = items
          .map((item) => item.trim().slice(0, 120))
          .filter((item) => item.length > 0)
          .slice(0, 12);
        const nextCustomer =
          cleaned.length > 0 ? cleaned : [...DEFAULT_CUSTOMER_CSKH_QUICK_REPLIES];
        const currentAdmin = sharedRef.current.adminCskhQuickReplies;
        commitShared((prev) => ({
          ...prev,
          customerCskhQuickReplies: nextCustomer,
        }));
        if (isFirebaseAdmin) {
          runFirestoreAsync(() =>
            upsertCskhQuickRepliesConfigDoc({
              customerReplies: nextCustomer,
              adminReplies: currentAdmin,
            }),
          );
        }
        recordAdminAudit({
          action: 'quick_replies_update',
          summary: `Cập nhật ${nextCustomer.length} tin nhắn gợi ý phía khách hàng`,
        });
      },

      updateAdminCskhQuickReplies: (items: string[]) => {
        const cleaned = items
          .map((item) => item.trim().slice(0, 240))
          .filter((item) => item.length > 0)
          .slice(0, 12);
        const nextAdmin =
          cleaned.length > 0 ? cleaned : [...DEFAULT_ADMIN_CSKH_QUICK_REPLIES];
        const currentCustomer = sharedRef.current.customerCskhQuickReplies;
        commitShared((prev) => ({
          ...prev,
          adminCskhQuickReplies: nextAdmin,
        }));
        if (isFirebaseAdmin) {
          runFirestoreAsync(() =>
            upsertCskhQuickRepliesConfigDoc({
              customerReplies: currentCustomer,
              adminReplies: nextAdmin,
            }),
          );
        }
        recordAdminAudit({
          action: 'quick_replies_update',
          summary: `Cập nhật ${nextAdmin.length} câu trả lời nhanh của Admin`,
        });
      },

      resetCskhQuickReplies: (target: 'customer' | 'admin') => {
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
        if (isFirebaseAdmin) {
          runFirestoreAsync(() =>
            upsertCskhQuickRepliesConfigDoc({
              customerReplies: nextCustomer,
              adminReplies: nextAdmin,
            }),
          );
        }
        recordAdminAudit({
          action: 'quick_replies_update',
          summary: `Khôi phục mặc định tin nhắn nhanh (${target === 'customer' ? 'Khách hàng' : 'Admin'})`,
        });
      },

      updateReferralConfig: async (
        nextConfig: ReferralConfig,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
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
        if (isFirebaseAdmin) {
          try {
            await upsertReferralConfigDoc(normalized);
            return { ok: true, synced: true };
          } catch (error) {
            return {
              ok: false,
              synced: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể đồng bộ cấu hình mã giới thiệu lên Firestore.',
            };
          }
        }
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
        if (
          created &&
          isFirebaseAdmin &&
          (payload.targetUserId === 'all' || remoteUserIdsRef.current.has(payload.targetUserId))
        ) {
          const msg = created;
          try {
            await createDirectMessageDoc(msg);
            return { ok: true, synced: true, message: msg };
          } catch (error) {
            return {
              ok: false,
              synced: false,
              message: msg,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể đồng bộ thông báo lên Firestore.',
            };
          }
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
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy tài khoản hội viên.' };
        }
        const isLocalMockUser = userId.startsWith('u-') || userId.startsWith('admin-');
        if (!isLocalMockUser && !isFirebaseAdmin) {
          return {
            ok: false,
            synced: false,
            error:
              'Phiên Quản trị hiện tại chưa xác thực Firebase Admin nên không thể đồng bộ hạng thẻ tới người dùng từ xa.',
          };
        }

        const isAuto = nextTierSelection === 'auto';
        const resolvedTier: CardTier = isAuto
          ? seed.getTierForPoints(target.points)
          : nextTierSelection;
        const tierLockedByAdmin = !isAuto;
        const rate = DAILY_INTEREST_RATES[resolvedTier];
        const tierLabel = DAILY_INTEREST_TIER_LABELS[resolvedTier];
        const isRemoteFirebaseUser =
          isFirebaseAdmin && (remoteUserIdsRef.current.has(userId) || !isLocalMockUser);

        if (isRemoteFirebaseUser) {
          try {
            const serverRes = await updateUserTierViaServer(userId, nextTierSelection);
            const serverRate = DAILY_INTEREST_RATES[serverRes.tier];
            const serverLabel = DAILY_INTEREST_TIER_LABELS[serverRes.tier];
            commitShared((prev) => {
              const hasNotice = prev.directMessages.some((m) => m.id === serverRes.notice.id);
              return {
                ...prev,
                users: prev.users.map((u) =>
                  u.id === userId
                    ? {
                        ...u,
                        tier: serverRes.tier,
                        tierLockedByAdmin: serverRes.tierLockedByAdmin,
                      }
                    : u,
                ),
                directMessages: hasNotice
                  ? prev.directMessages
                  : [serverRes.notice, ...prev.directMessages],
              };
            });
            recordAdminAudit({
              action: 'update_tier',
              targetUserId: userId,
              targetLabel: target.fullName,
              summary: isAuto
                ? `Chuyển hạng thẻ về tự động (${serverLabel} · ${serverRate}%/ngày)`
                : `Đổi hạng thẻ thành ${serverLabel} (lãi suất ${serverRate}%/ngày)`,
            });
            return {
              ok: true,
              synced: true,
              tier: serverRes.tier,
              tierLockedByAdmin: serverRes.tierLockedByAdmin,
            };
          } catch (error) {
            const isIamMissing =
              error instanceof ServerOpsError && error.code === 'FIRESTORE_IAM_REQUIRED';
            if (!isIamMissing) {
              return {
                ok: false,
                synced: false,
                error:
                  error instanceof Error
                    ? error.message
                    : 'Không thể cập nhật hạng thẻ qua máy chủ.',
              };
            }
          }
        }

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

        if (isRemoteFirebaseUser) {
          try {
            await adminUpdateUserTierDoc(userId, resolvedTier, tierLockedByAdmin);
            await createDirectMessageDoc(notice);
            await createRealtimeNotificationDoc({
              id: `ntf-${notice.id}`,
              userId,
              type: 'system',
              title: notice.title,
              content: notice.body,
              actionUrl: 'privileges',
            }).catch(() => undefined);
          } catch (error) {
            return {
              ok: false,
              synced: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể đồng bộ hạng thẻ lên Firestore.',
            };
          }
        }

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
          synced: isRemoteFirebaseUser,
          tier: resolvedTier,
          tierLockedByAdmin,
        };
      },

      setUserAccountLock: async (
        userId: string,
        locked: boolean,
        reason?: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy tài khoản hội viên.' };
        }
        const cleanReason = locked
          ? reason?.trim() || 'Tài khoản đang được tạm khóa bởi Quản trị viên để rà soát bảo mật.'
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

        if (isFirebaseAdmin && remoteUserIdsRef.current.has(userId)) {
          try {
            await adminSetUserAccountLockDoc(userId, locked, cleanReason);
            return { ok: true, synced: true };
          } catch (error) {
            return {
              ok: false,
              synced: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể cập nhật trạng thái khóa tài khoản lên Firestore.',
            };
          }
        }
        return { ok: true, synced: false };
      },

      deleteUser: async (
        userId: string,
      ): Promise<{ ok: boolean; synced: boolean; deletedName?: string; error?: string }> => {
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy tài khoản người dùng.' };
        }
        if (firebaseUser && isFirebaseAdmin && userId === firebaseUser.uid) {
          return {
            ok: false,
            synced: false,
            error: 'Không thể xóa tài khoản Quản trị viên đang đăng nhập.',
          };
        }

        const wasRemote = remoteUserIdsRef.current.has(userId);
        let synced = false;

        if (isFirebaseAdmin && wasRemote) {
          try {
            await adminDeleteUserDoc(userId);
            synced = true;
          } catch (error) {
            return {
              ok: false,
              synced: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể xóa tài khoản người dùng trên Firestore.',
            };
          }
        }

        if (wasRemote) {
          remoteUserIdsRef.current.delete(userId);
          setRemoteUserIds(Array.from(remoteUserIdsRef.current));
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

        return { ok: true, synced, deletedName: target.fullName };
      },

      setUserWithdrawLock: async (
        userId: string,
        locked: boolean,
        reason?: string,
      ): Promise<{ ok: boolean; synced: boolean; error?: string }> => {
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, synced: false, error: 'Không tìm thấy tài khoản hội viên.' };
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

        if (isFirebaseAdmin && remoteUserIdsRef.current.has(userId)) {
          try {
            await adminSetUserWithdrawLockDoc(userId, locked, cleanReason);
            await createDirectMessageDoc(notice).catch(() => undefined);
            return { ok: true, synced: true };
          } catch (error) {
            return {
              ok: false,
              synced: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể cập nhật trạng thái khóa rút tiền lên Firestore.',
            };
          }
        }
        return { ok: true, synced: false };
      },

      toggleUserDailyInterest: async (
        userId: string,
        enabled: boolean,
      ): Promise<{ ok: boolean; synced?: boolean; error?: string }> => {
        const target = sharedRef.current.users.find((u) => u.id === userId);
        if (!target) {
          return { ok: false, error: 'Không tìm thấy tài khoản hội viên.' };
        }

        commitShared((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === userId ? { ...u, dailyInterestEnabled: enabled } : u,
          ),
        }));
        recordAdminAudit({
          action: 'toggle_interest',
          targetUserId: userId,
          targetLabel: target.fullName,
          summary: enabled
            ? 'Bật tự động tính lãi 09:00 hàng ngày'
            : 'Tắt tự động tính lãi 09:00 hàng ngày',
        });

        let synced = false;
        if (isFirebaseAdmin && remoteUserIdsRef.current.has(userId)) {
          try {
            await adminSetUserDailyInterestDoc(userId, enabled);
            synced = true;
            if (enabled) {
              const vn = getVietnamTimeInfo();
              if (vn.isAfterCutoff && target.points > 0 && target.lastInterestDate !== vn.dateKey) {
                void calculateDailyInterestForUser(userId, {
                  dateKey: vn.dateKey,
                  triggeredBy: 'admin',
                }).catch(() => {
                  // Sẽ được kiểm tra lại tự động ở chu kỳ 60s kế tiếp
                });
              }
            }
          } catch (error) {
            return {
              ok: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Không thể cập nhật trạng thái tính lãi 09:00 lên Firestore.',
            };
          }
        }
        return { ok: true, synced };
      },

      runDailyInterestBatch: async (options?: {
        dateKey?: string;
        forceBeforeCutoff?: boolean;
      }): Promise<{ ok: boolean; summary?: DailyInterestBatchSummary; error?: string }> => {
        if (!isFirebaseAdmin) {
          return {
            ok: false,
            error: 'Chỉ Quản trị viên Firebase đã xác thực mới có quyền chạy chốt lãi toàn hệ thống.',
          };
        }
        try {
          const summary = await calculateDailyInterestForAllUsers({
            dateKey: options?.dateKey,
            triggeredBy: 'admin',
            forceBeforeCutoff: options?.forceBeforeCutoff ?? true,
          });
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
                : 'Không thể chạy chốt lãi hàng ngày trên Firestore.',
          };
        }
      },
    },
  };
}

export type Account = ReturnType<typeof useAccount>;
