import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  documentId,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { dispatchServerWebPush } from './pwaPush';
import { deleteUserViaServer } from './serverOpsApi';
import { gifts as defaultGifts, vouchers as defaultVouchers } from '../data/account';
import {
  formatMinInvestmentText,
  formatProfitRateStr,
  parseProfitRateNum,
  resolveProjectImage,
  resolveProjectPanorama,
} from '../data/projects';
import type {
  AdminAuditLogRecord,
  AdminUserRecord,
  CardTier,
  CskhChatImage,
  CskhChatMessage,
  DirectInboxMessage,
  InterestLogRecord,
  InvestmentBrand,
  InvestmentProject,
  InvestmentRecord,
  LinkedCard,
  PersonalInfo,
  PointEntry,
  ProjectNotificationEventType,
  ReferralConfig,
  Voucher,
} from '../types';
import { getTierForAvailableBalance } from '../services/dailyInterestService';

import { isSafeDisplayImage } from './imageCompress';

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}_${Date.now()}`;
}

const DEFAULT_VOUCHER_IMAGE_BY_ID = new Map<string, string>([
  ...defaultVouchers.map((v) => [v.id, v.image] as const),
  ...defaultGifts.map((g) => [g.id, g.image] as const),
]);

function normalizeSyncedVouchers(raw: unknown): Voucher[] {
  if (!Array.isArray(raw)) return [];
  return (raw as Voucher[]).map((v) => {
    if (v && typeof v === 'object' && (!v.image || v.image.trim().length === 0)) {
      const fallback = DEFAULT_VOUCHER_IMAGE_BY_ID.get(v.id);
      if (fallback) return { ...v, image: fallback };
    }
    return v;
  });
}

export function clampStr(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLen);
}

export function sanitizeAvatarUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('blob:')) return null;
  if (isSafeDisplayImage(trimmed, 140_000)) return trimmed;
  return null;
}

export function sanitizePersonalInfo(info: Partial<PersonalInfo> | undefined): PersonalInfo {
  return {
    birthday: clampStr(info?.birthday, 40, 'Chưa cập nhật'),
    gender: clampStr(info?.gender, 32, 'Chưa cập nhật'),
    phone: clampStr(info?.phone, 24, ''),
    cccd: clampStr(info?.cccd, 32, ''),
    email: clampStr(info?.email, 160, ''),
    address: clampStr(info?.address, 240, 'Chưa cập nhật'),
    province: clampStr(info?.province, 80, ''),
    occupation: clampStr(info?.occupation, 80, ''),
  };
}

export function sanitizeCards(cards: LinkedCard[]): Record<string, unknown>[] {
  return cards.slice(0, 10).map((c) => {
    const out: Record<string, unknown> = {
      id: clampStr(c.id, 64),
      bank: clampStr(c.bank, 100),
      type: clampStr(c.type, 40),
      last4: clampStr(c.last4, 8),
      isDefault: Boolean(c.isDefault),
    };
    if (c.bankId) out.bankId = clampStr(c.bankId, 40);
    if (c.bankCode) out.bankCode = clampStr(c.bankCode, 24);
    if (c.bankFullName) out.bankFullName = clampStr(c.bankFullName, 160);
    if (c.bankBin) out.bankBin = clampStr(c.bankBin, 16);
    if (c.holderName) out.holderName = clampStr(c.holderName, 120);
    if (c.accountNumber) {
      const cleanAcc = c.accountNumber.replace(/\D/g, '').slice(0, 32);
      if (cleanAcc) out.accountNumber = cleanAcc;
    }
    if (c.linkedAt) out.linkedAt = clampStr(c.linkedAt, 40);
    if (c.bankLogo && !c.bankLogo.startsWith('data:') && c.bankLogo.length <= 300) {
      out.bankLogo = c.bankLogo;
    }
    return out;
  });
}

function deserializeCards(raw: unknown): LinkedCard[] {
  if (!Array.isArray(raw)) return [];
  const list: LinkedCard[] = [];
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const id = typeof c.id === 'string' && c.id ? c.id : `card-${list.length + 1}`;
    const bank = typeof c.bank === 'string' ? c.bank : '';
    const last4 = typeof c.last4 === 'string' ? c.last4 : '';
    if (!bank && !last4) continue;
    const card: LinkedCard = {
      id,
      bank,
      type: typeof c.type === 'string' && c.type ? c.type : 'Tài khoản NH',
      last4,
      isDefault: Boolean(c.isDefault),
    };
    if (typeof c.bankId === 'string' && c.bankId) card.bankId = c.bankId;
    if (typeof c.bankCode === 'string' && c.bankCode) card.bankCode = c.bankCode;
    if (typeof c.bankFullName === 'string' && c.bankFullName) card.bankFullName = c.bankFullName;
    if (typeof c.bankBin === 'string' && c.bankBin) card.bankBin = c.bankBin;
    if (typeof c.bankLogo === 'string' && c.bankLogo) card.bankLogo = c.bankLogo;
    if (typeof c.holderName === 'string' && c.holderName) card.holderName = c.holderName;
    if (typeof c.accountNumber === 'string' && c.accountNumber) {
      card.accountNumber = c.accountNumber.replace(/\D/g, '').slice(0, 32);
    }
    if (typeof c.linkedAt === 'string' && c.linkedAt) card.linkedAt = c.linkedAt;
    list.push(card);
  }
  return list;
}

export function sanitizeVouchers(vouchers: Voucher[]): Record<string, unknown>[] {
  return vouchers.slice(0, 50).map((v) => ({
    id: clampStr(v.id, 64),
    brand: clampStr(v.brand, 60),
    title: clampStr(v.title, 160),
    image: clampStr(v.image.startsWith('data:') ? '' : v.image, 300),
    code: clampStr(v.code, 60),
    expires: clampStr(v.expires, 40),
    quantity: Math.max(1, Math.min(999, Math.round(Number(v.quantity) || 1))),
  }));
}

export function sanitizeSignedContractIds(ids: string[]): string[] {
  return Array.from(new Set(ids.filter((x) => typeof x === 'string' && x.length > 0)))
    .map((x) => x.slice(0, 128))
    .slice(0, 100);
}

export function timestampToMillis(ts: unknown, fallback = Date.now()): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return fallback;
}

export function firestoreDocToAdminUser(
  uid: string,
  data: Record<string, unknown>,
  existingLocal?: AdminUserRecord,
): AdminUserRecord {
  const infoRaw = (data.info && typeof data.info === 'object' ? data.info : {}) as Partial<PersonalInfo>;
  const kycStatusRaw = data.kycStatus;
  const kycStatus =
    kycStatusRaw === 'verified' || kycStatusRaw === 'pending' || kycStatusRaw === 'unverified'
      ? kycStatusRaw
      : 'unverified';

  const kycFrontImage =
    typeof data.kycFrontImage === 'string'
      ? data.kycFrontImage
      : data.kycFrontImage === null
        ? null
        : existingLocal?.kyc.frontImage ?? null;
  const kycBackImage =
    typeof data.kycBackImage === 'string'
      ? data.kycBackImage
      : data.kycBackImage === null
        ? null
        : existingLocal?.kyc.backImage ?? null;
  const kycSubmittedAt =
    typeof data.kycSubmittedAt === 'number'
      ? data.kycSubmittedAt
      : data.kycSubmittedAt === null
        ? null
        : existingLocal?.kyc.submittedAt ?? null;
  const kycApprovedAt =
    kycStatus === 'verified'
      ? typeof data.kycApprovedAt === 'number'
        ? data.kycApprovedAt
        : existingLocal?.kyc.approvedAt ?? Date.now()
      : null;
  const kycRejectReason =
    typeof data.kycRejectReason === 'string'
      ? data.kycRejectReason
      : data.kycRejectReason === null
        ? null
        : existingLocal?.kyc.rejectReason ?? null;

  const points =
    typeof data.points === 'number' && Number.isFinite(data.points)
      ? Math.max(0, Math.floor(data.points))
      : typeof data.availableBalance === 'number' && Number.isFinite(data.availableBalance)
        ? Math.max(0, Math.floor(data.availableBalance))
        : 0;
  const availableBalance = points;
  const lockedProjectBalance =
    typeof data.lockedProjectBalance === 'number' && Number.isFinite(data.lockedProjectBalance)
      ? Math.max(0, data.lockedProjectBalance)
      : existingLocal?.lockedProjectBalance ?? 0;
  const totalProfitAccumulated =
    typeof data.totalProfitAccumulated === 'number' && Number.isFinite(data.totalProfitAccumulated)
      ? Math.max(0, data.totalProfitAccumulated)
      : existingLocal?.totalProfitAccumulated ?? 0;
  const rawTier = data.tier;
  const tier: CardTier =
    rawTier === 'diamond' || rawTier === 'platinum' || rawTier === 'gold' || rawTier === 'member'
      ? rawTier
      : getTierForAvailableBalance(availableBalance);
  const lastInterestDate =
    typeof data.lastInterestDate === 'string' && data.lastInterestDate.length === 10
      ? data.lastInterestDate
      : data.lastInterestDate === null
        ? null
        : existingLocal?.lastInterestDate ?? null;

  return {
    id: uid,
    fullName: clampStr(data.fullName, 120, 'HỘI VIÊN VINCLUB'),
    username: clampStr(data.username, 120, uid),
    phone: clampStr(data.phone, 24, ''),
    passwordMask: '••••••••',
    referralCode: clampStr(data.referralCode, 40, '') || existingLocal?.referralCode || '',
    registeredAt: clampStr(data.registeredAt, 40, ''),
    createdAtMs: data.createdAt
      ? timestampToMillis(data.createdAt)
      : existingLocal?.createdAtMs,
    memberCode: clampStr(data.memberCode, 32, `VC-${uid.slice(0, 8).toUpperCase()}`),
    avatarUrl:
      typeof data.avatarUrl === 'string' && isSafeDisplayImage(data.avatarUrl, 140_000)
        ? data.avatarUrl
        : existingLocal?.avatarUrl && isSafeDisplayImage(existingLocal.avatarUrl, 140_000)
          ? existingLocal.avatarUrl
          : null,
    points,
    tier,
    tierLockedByAdmin: Boolean(data.tierLockedByAdmin),
    accountLocked: Boolean(data.accountLocked),
    accountLockReason:
      typeof data.accountLockReason === 'string'
        ? data.accountLockReason
        : data.accountLockReason === null
          ? null
          : existingLocal?.accountLockReason ?? null,
    withdrawLocked: Boolean(data.withdrawLocked),
    withdrawLockReason:
      typeof data.withdrawLockReason === 'string'
        ? data.withdrawLockReason
        : data.withdrawLockReason === null
          ? null
          : existingLocal?.withdrawLockReason ?? null,
    availableBalance,
    lockedProjectBalance,
    totalProfitAccumulated,
    lastInterestDate,
    dailyInterestEnabled: Boolean(data.dailyInterestEnabled),
    info: sanitizePersonalInfo(infoRaw),
    infoLocked: Boolean(data.infoLocked),
    hasWithdrawPin: Boolean(data.hasWithdrawPin),
    withdrawPinHash:
      typeof data.withdrawPinHash === 'string' && data.withdrawPinHash.length > 0
        ? data.withdrawPinHash
        : existingLocal?.withdrawPinHash ?? null,
    kyc: {
      status: kycStatus,
      frontImage: kycFrontImage,
      backImage: kycBackImage,
      submittedAt: kycSubmittedAt,
      approvedAt: kycApprovedAt,
      rejectReason: kycRejectReason,
    },
    cards: deserializeCards(data.cards),
    vouchers: normalizeSyncedVouchers(data.vouchers),
    history: existingLocal?.history ?? [],
    investments: existingLocal?.investments ?? [],
    interestLogs: existingLocal?.interestLogs ?? [],
    signature: existingLocal?.signature ?? null,
    signedContractIds: Array.isArray(data.signedContractIds)
      ? (data.signedContractIds as string[])
      : [],
    isOnline: data.isOnline === true,
    lastActiveAt:
      typeof data.lastActiveAt === 'number' && Number.isFinite(data.lastActiveAt)
        ? data.lastActiveAt
        : existingLocal?.lastActiveAt ?? null,
  };
}

/**
 * Xác định người dùng có đang thực sự hoạt động trên ứng dụng hay không
 * (dựa trên cờ isOnline và nhịp tim lastActiveAt trong vòng 155 giây gần nhất,
 * khớp với chu kỳ heartbeat 120 giây + 35 giây biên độ mạng).
 */
export const USER_PRESENCE_TIMEOUT_MS = 155_000;

export function isUserCurrentlyOnline(
  user:
    | {
        isOnline?: boolean;
        lastActiveAt?: number | null;
        accountLocked?: boolean;
      }
    | null
    | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!user || user.accountLocked) return false;
  if (user.isOnline !== true) return false;
  if (typeof user.lastActiveAt !== 'number' || !Number.isFinite(user.lastActiveAt)) {
    return false;
  }
  return nowMs - user.lastActiveAt <= USER_PRESENCE_TIMEOUT_MS;
}

const inFlightEnsureProfile = new Map<string, Promise<boolean>>();

function isPermissionDeniedError(error: unknown): boolean {
  const code = (error as { code?: string })?.code ?? '';
  const message = error instanceof Error ? error.message : String(error);
  return (
    code === 'permission-denied' ||
    message.includes('PERMISSION_DENIED') ||
    message.toLowerCase().includes('missing or insufficient permissions')
  );
}

export async function ensureFirebaseUserProfile(params: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  registeredAt: string;
  username?: string;
  phone?: string;
  referralCode?: string;
}): Promise<boolean> {
  const existingTask = inFlightEnsureProfile.get(params.uid);
  if (existingTask) {
    return existingTask;
  }

  const task = (async (): Promise<boolean> => {
    const path = `users/${params.uid}`;
    const ref = doc(db, 'users', params.uid);
    try {
      // Kiểm tra trực tiếp từ máy chủ để tránh đọc cache âm tính cũ khiến setDoc biến thành update trái phép
      try {
        const serverSnap = await getDocFromServer(ref);
        if (serverSnap.exists()) {
          return false;
        }
      } catch (readErr) {
        const code = (readErr as { code?: string })?.code ?? '';
        const msg = readErr instanceof Error ? readErr.message.toLowerCase() : '';
        if (code === 'unavailable' || msg.includes('offline') || msg.includes('network')) {
          return false;
        }
        const cachedSnap = await getDoc(ref);
        if (cachedSnap.exists()) {
          return false;
        }
      }

      const rawEmail = clampStr(params.email ?? '', 160);
      const isSyntheticMemberEmail = rawEmail.toLowerCase().endsWith('@member.vinclub.app');
      const derivedUsername = isSyntheticMemberEmail
        ? rawEmail.slice(0, -'@member.vinclub.app'.length)
        : rawEmail;
      const cleanUsername = clampStr(
        params.username?.trim() || derivedUsername || params.uid,
        120,
        params.uid,
      );
      const storedEmail = isSyntheticMemberEmail ? '' : rawEmail;
      const cleanPhone = clampStr((params.phone ?? '').replace(/\s+/g, ''), 24);
      const cleanReferral = clampStr(params.referralCode?.trim() ?? '', 40);
      const fullName = clampStr(
        (params.displayName?.trim() || cleanUsername || 'HỘI VIÊN VINCLUB').toUpperCase(),
        120,
        'HỘI VIÊN VINCLUB',
      );
      const memberCode = sanitizeId(`VC-${params.uid.slice(0, 8).toUpperCase()}`, 'VC-USER').slice(0, 32);
      const registeredAt = clampStr(params.registeredAt, 40) || new Date().toISOString().slice(0, 10);

      const corePayload: Record<string, unknown> = {
        uid: params.uid,
        fullName,
        username: cleanUsername,
        email: storedEmail,
        phone: cleanPhone,
        memberCode,
        registeredAt,
        points: 0,
        info: sanitizePersonalInfo({ email: storedEmail, phone: cleanPhone }),
        infoLocked: false,
        hasWithdrawPin: false,
        kycStatus: 'unverified',
        cards: [],
        vouchers: [],
        signedContractIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const fullPayload: Record<string, unknown> = {
        ...corePayload,
        referralCode: cleanReferral,
        avatarUrl: sanitizeAvatarUrl(params.photoURL),
        tier: 'member',
        availableBalance: 0,
        lockedProjectBalance: 0,
        totalProfitAccumulated: 0,
        lastInterestDate: null,
        dailyInterestEnabled: false,
      };

      try {
        await setDoc(ref, fullPayload);
        return true;
      } catch (firstErr) {
        if (!isPermissionDeniedError(firstErr)) {
          throw firstErr;
        }
        // Kiểm tra lại trên máy chủ phòng trường hợp tab/luồng khác vừa tạo hồ sơ song song
        try {
          const recheckSnap = await getDocFromServer(ref);
          if (recheckSnap.exists()) {
            return false;
          }
        } catch {
          // Tiếp tục thử payload cốt lõi nếu máy chủ không phản hồi
        }
        try {
          await setDoc(ref, corePayload);
          return true;
        } catch (secondErr) {
          if (isPermissionDeniedError(secondErr)) {
            try {
              const finalSnap = await getDocFromServer(ref);
              if (finalSnap.exists()) {
                return false;
              }
            } catch {
              // Bỏ qua và ném lỗi chuẩn bên dưới
            }
          }
          throw secondErr;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  })();

  inFlightEnsureProfile.set(params.uid, task);
  try {
    return await task;
  } finally {
    if (inFlightEnsureProfile.get(params.uid) === task) {
      inFlightEnsureProfile.delete(params.uid);
    }
  }
}

export async function checkIsAdminDoc(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

/** Action A: Owner profile, cards, withdrawPinHash, KYC submission, signedContractIds update (never mixes `points`) */
export async function syncUserProfileFields(
  uid: string,
  patch: Partial<{
    fullName: string;
    phone: string;
    avatarUrl: string | null;
    info: PersonalInfo;
    infoLocked: boolean;
    hasWithdrawPin: boolean;
    withdrawPinHash: string | null;
    kycStatus: 'unverified' | 'pending' | 'verified';
    kycFrontImage: string | null;
    kycBackImage: string | null;
    kycSubmittedAt: number | null;
    kycRejectReason: string | null;
    cards: LinkedCard[];
    signedContractIds: string[];
  }>,
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.fullName !== undefined) payload.fullName = clampStr(patch.fullName, 120, 'HỘI VIÊN VINCLUB');
  if (patch.phone !== undefined) payload.phone = clampStr(patch.phone, 24);
  if (patch.avatarUrl !== undefined) payload.avatarUrl = sanitizeAvatarUrl(patch.avatarUrl);
  if (patch.info !== undefined) payload.info = sanitizePersonalInfo(patch.info);
  if (patch.infoLocked !== undefined) payload.infoLocked = Boolean(patch.infoLocked);
  if (patch.hasWithdrawPin !== undefined) payload.hasWithdrawPin = Boolean(patch.hasWithdrawPin);
  if (patch.withdrawPinHash !== undefined) {
    payload.withdrawPinHash =
      patch.withdrawPinHash === null ? null : clampStr(patch.withdrawPinHash, 128);
  }
  if (patch.kycStatus !== undefined) payload.kycStatus = patch.kycStatus;
  if (patch.kycFrontImage !== undefined) {
    payload.kycFrontImage =
      patch.kycFrontImage === null
        ? null
        : isSafeDisplayImage(patch.kycFrontImage, 260_000)
          ? patch.kycFrontImage.trim()
          : null;
  }
  if (patch.kycBackImage !== undefined) {
    payload.kycBackImage =
      patch.kycBackImage === null
        ? null
        : isSafeDisplayImage(patch.kycBackImage, 260_000)
          ? patch.kycBackImage.trim()
          : null;
  }
  if (patch.kycSubmittedAt !== undefined) {
    payload.kycSubmittedAt =
      patch.kycSubmittedAt === null ? null : Math.max(0, Math.round(patch.kycSubmittedAt));
  }
  if (patch.kycRejectReason !== undefined) {
    payload.kycRejectReason =
      patch.kycRejectReason === null ? null : clampStr(patch.kycRejectReason, 300);
  }
  if (patch.cards !== undefined) payload.cards = sanitizeCards(patch.cards);
  if (patch.signedContractIds !== undefined) {
    payload.signedContractIds = sanitizeSignedContractIds(patch.signedContractIds);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Action E: Lightweight quota-safe real-time online presence heartbeat (avoids touching other profile fields) */
export async function syncUserPresence(
  uid: string,
  isOnline: boolean,
  lastActiveAt: number = Date.now(),
): Promise<void> {
  if (!uid) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline: Boolean(isOnline),
      lastActiveAt: Math.max(0, Math.round(lastActiveAt)),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Presence updates are best-effort; never interrupt user UX or spam error boundaries
  }
}

export async function adminUpdateKycDoc(
  uid: string,
  patch: {
    kycStatus: 'verified' | 'unverified';
    kycApprovedAt: number | null;
    kycRejectReason: string | null;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      kycStatus: patch.kycStatus,
      kycApprovedAt: patch.kycApprovedAt === null ? null : Math.round(patch.kycApprovedAt),
      kycRejectReason:
        patch.kycRejectReason === null ? null : clampStr(patch.kycRejectReason, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetUserDailyInterestDoc(uid: string, enabled: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      dailyInterestEnabled: Boolean(enabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUserTierDoc(
  uid: string,
  tier: CardTier,
  tierLockedByAdmin: boolean,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      tier,
      tierLockedByAdmin: Boolean(tierLockedByAdmin),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetUserAccountLockDoc(
  uid: string,
  locked: boolean,
  reason: string | null,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      accountLocked: Boolean(locked),
      accountLockReason: locked ? clampStr(reason ?? '', 300) || null : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSetUserWithdrawLockDoc(
  uid: string,
  locked: boolean,
  reason: string | null,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      withdrawLocked: Boolean(locked),
      withdrawLockReason: locked ? clampStr(reason ?? '', 300) || null : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}


/**
 * Đọc trang tiếp theo theo thứ tự xác định (`createdAt` desc + `documentId()` tie-breaker)
 * để tránh trùng hoặc bỏ sót bản ghi khi phân trang.
 */
export async function fetchNextOrderedPage<T>(
  collectionRef: Query<DocumentData>,
  pageSize: number,
  cursor: QueryDocumentSnapshot<DocumentData> | null,
  mapDoc: (id: string, data: Record<string, unknown>) => T,
  orderField = 'createdAt',
  direction: 'asc' | 'desc' = 'desc',
): Promise<{
  items: T[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const safeSize = Math.max(1, Math.min(100, Math.round(pageSize)));
  const q = cursor
    ? query(
        collectionRef,
        orderBy(orderField, direction),
        orderBy(documentId(), direction),
        startAfter(cursor),
        limit(safeSize),
      )
    : query(
        collectionRef,
        orderBy(orderField, direction),
        orderBy(documentId(), direction),
        limit(safeSize),
      );
  const snap = await getDocs(q);
  return {
    items: snap.docs.map((d) => mapDoc(d.id, d.data() as Record<string, unknown>)),
    lastDoc: snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : cursor,
    hasMore: snap.docs.length === safeSize,
  };
}

export async function adminDeleteUserDoc(uid: string): Promise<void> {
  await deleteUserViaServer(uid);
}

/** Action B: Owner/Admin wallet update — đồng bộ points, availableBalance, lockedProjectBalance, tier */
export async function syncUserWalletFields(
  uid: string,
  patch: Partial<{
    points: number;
    preserveTier: CardTier | null;
    lockedProjectBalance: number;
    totalProfitAccumulated: number;
    vouchers: Voucher[];
    signedContractIds: string[];
  }>,
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.points !== undefined) {
    const cleanPoints = Math.max(0, Math.min(1_000_000_000_000, Math.round(patch.points)));
    payload.points = cleanPoints;
    payload.availableBalance = cleanPoints;
    payload.tier = patch.preserveTier ?? getTierForAvailableBalance(cleanPoints);
  }
  if (patch.lockedProjectBalance !== undefined) {
    payload.lockedProjectBalance = Math.max(
      0,
      Math.min(1_000_000_000_000, Math.round(patch.lockedProjectBalance)),
    );
  }
  if (patch.totalProfitAccumulated !== undefined) {
    payload.totalProfitAccumulated = Math.max(
      0,
      Math.min(1_000_000_000_000, Math.round(patch.totalProfitAccumulated)),
    );
  }
  if (patch.vouchers !== undefined) payload.vouchers = sanitizeVouchers(patch.vouchers);
  if (patch.signedContractIds !== undefined) {
    payload.signedContractIds = sanitizeSignedContractIds(patch.signedContractIds);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function buildPointTransactionPayload(uid: string, entry: PointEntry): { txId: string; payload: Record<string, unknown> } {
  const txId = sanitizeId(entry.id, 'tx');
  const payload: Record<string, unknown> = {
    id: txId,
    userId: uid,
    title: clampStr(entry.title, 160, 'Giao dịch VNĐ'),
    date: clampStr(entry.date, 20),
    time: clampStr(entry.time ?? '00:00', 16),
    points: Math.max(-1_000_000_000_000, Math.min(1_000_000_000_000, Math.round(entry.points))),
    kind: entry.kind === 'deposit' || entry.kind === 'withdraw' ? entry.kind : 'other',
    status:
      entry.status === 'pending' || entry.status === 'failed' || entry.status === 'completed'
        ? entry.status
        : 'completed',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (entry.txCode) payload.txCode = clampStr(entry.txCode, 40);
  if (typeof entry.vndAmount === 'number' && Number.isFinite(entry.vndAmount)) {
    payload.vndAmount = Math.max(0, Math.min(1_000_000_000_000, Math.round(entry.vndAmount)));
  }
  if (entry.channel) payload.channel = clampStr(entry.channel, 120);
  if (entry.note) payload.note = clampStr(entry.note, 400);
  if (
    typeof entry.receiptImage === 'string' &&
    entry.receiptImage.trim().length > 0 &&
    entry.receiptImage.length <= 260_000
  ) {
    payload.receiptImage = entry.receiptImage.trim();
  }
  return { txId, payload };
}

export async function createPointTransactionDoc(uid: string, entry: PointEntry): Promise<void> {
  const { txId, payload } = buildPointTransactionPayload(uid, entry);
  const path = `users/${uid}/transactions/${txId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'transactions', txId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function redeemGiftAtomicBatch(
  uid: string,
  params: {
    nextPoints: number;
    preserveTier?: CardTier | null;
    vouchers: Voucher[];
    entry: PointEntry;
  },
): Promise<void> {
  const cleanPoints = Math.max(0, Math.min(1_000_000_000_000, Math.round(params.nextPoints)));
  const { txId, payload } = buildPointTransactionPayload(uid, params.entry);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    points: cleanPoints,
    availableBalance: cleanPoints,
    tier: params.preserveTier ?? getTierForAvailableBalance(cleanPoints),
    vouchers: sanitizeVouchers(params.vouchers),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'transactions', txId), payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/transactions/${txId}`);
  }
}

export async function withdrawPointsAtomicBatch(
  uid: string,
  params: {
    nextPoints: number;
    preserveTier?: CardTier | null;
    entry: PointEntry;
  },
): Promise<void> {
  const cleanPoints = Math.max(0, Math.min(1_000_000_000_000, Math.round(params.nextPoints)));
  const { txId, payload } = buildPointTransactionPayload(uid, params.entry);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    points: cleanPoints,
    availableBalance: cleanPoints,
    tier: params.preserveTier ?? getTierForAvailableBalance(cleanPoints),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'transactions', txId), payload);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/transactions/${txId}`);
  }
}

export async function updatePointTransactionStatusDoc(
  uid: string,
  txId: string,
  status: 'completed' | 'failed',
  note: string,
): Promise<void> {
  const cleanTxId = sanitizeId(txId, 'tx');
  const path = `users/${uid}/transactions/${cleanTxId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', cleanTxId), {
      status,
      note: clampStr(note, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createInvestmentContractDoc(uid: string, inv: InvestmentRecord): Promise<void> {
  const invId = sanitizeId(inv.id, 'inv');
  const path = `users/${uid}/investments/${invId}`;
  const validBrands = new Set(['Vinhomes', 'VinFast', 'Vinpearl', 'Quỹ VinGroup']);
  const brand = validBrands.has(inv.brand) ? inv.brand : 'Vinhomes';
  const paymentMethod =
    inv.paymentMethod === 'wallet' || inv.paymentMethod === 'bank' ? inv.paymentMethod : 'vpoint';

  const payload: Record<string, unknown> = {
    id: invId,
    userId: uid,
    contractCode: clampStr(inv.contractCode, 40, `HD-${invId.slice(-6)}`),
    reconciliationCode: clampStr(inv.reconciliationCode, 40, `DS-${invId.slice(-6)}`),
    brand,
    projectId: sanitizeId(inv.projectId, 'proj'),
    projectName: clampStr(inv.projectName, 200, 'Dự án VinClub'),
    image: clampStr(inv.image, 320_000),
    amount: Math.max(1, Math.min(100_000_000_000, Math.round(inv.amount))),
    principal: Math.max(1, Math.min(100_000_000_000, Math.round(inv.amount))),
    expectedProfit: Math.max(0, Math.min(100_000_000_000, Math.round(inv.expectedProfit))),
    profit: Math.max(0, Math.min(100_000_000_000, Math.round(inv.expectedProfit))),
    profitRateStr: clampStr(inv.profitRateStr, 20),
    durationText: clampStr(inv.durationText, 40),
    paymentMethod,
    paymentTerms: clampStr(inv.paymentTerms, 300),
    startDate: clampStr(inv.startDate, 20),
    maturityDate: clampStr(inv.maturityDate, 20),
    signedAt: Number.isFinite(inv.signedAt) ? inv.signedAt : Date.now(),
    status: inv.status === 'completed' ? 'completed' : 'active',
    reconciliationStatus: inv.reconciliationStatus === 'pending' ? 'pending' : 'reconciled',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (
    typeof inv.durationMinutes === 'number' &&
    Number.isFinite(inv.durationMinutes) &&
    inv.durationMinutes >= 1
  ) {
    payload.durationMinutes = Math.max(1, Math.min(525_600, Math.round(inv.durationMinutes)));
  }
  if (
    typeof inv.maturityAt === 'number' &&
    Number.isFinite(inv.maturityAt) &&
    inv.maturityAt > 0
  ) {
    payload.maturityAt = Math.round(inv.maturityAt);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'investments', invId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createInvestmentAtomicBatch(
  uid: string,
  params: {
    inv: InvestmentRecord;
    spendEntry?: PointEntry;
    nextPoints?: number;
    preserveTier?: CardTier | null;
    lockedProjectBalance: number;
    signedContractIds: string[];
  },
): Promise<void> {
  const { inv, spendEntry, nextPoints, preserveTier, lockedProjectBalance, signedContractIds } =
    params;
  const invId = sanitizeId(inv.id, 'inv');
  const invPath = `users/${uid}/investments/${invId}`;
  const validBrands = new Set(['Vinhomes', 'VinFast', 'Vinpearl', 'Quỹ VinGroup']);
  const brand = validBrands.has(inv.brand) ? inv.brand : 'Vinhomes';
  const paymentMethod =
    inv.paymentMethod === 'wallet' || inv.paymentMethod === 'bank' ? inv.paymentMethod : 'vpoint';

  const invPayload: Record<string, unknown> = {
    id: invId,
    userId: uid,
    contractCode: clampStr(inv.contractCode, 40, `HD-${invId.slice(-6)}`),
    reconciliationCode: clampStr(inv.reconciliationCode, 40, `DS-${invId.slice(-6)}`),
    brand,
    projectId: sanitizeId(inv.projectId, 'proj'),
    projectName: clampStr(inv.projectName, 200, 'Dự án VinClub'),
    image: clampStr(inv.image, 320_000),
    amount: Math.max(1, Math.min(100_000_000_000, Math.round(inv.amount))),
    principal: Math.max(1, Math.min(100_000_000_000, Math.round(inv.amount))),
    expectedProfit: Math.max(0, Math.min(100_000_000_000, Math.round(inv.expectedProfit))),
    profit: Math.max(0, Math.min(100_000_000_000, Math.round(inv.expectedProfit))),
    profitRateStr: clampStr(inv.profitRateStr, 20),
    durationText: clampStr(inv.durationText, 40),
    paymentMethod,
    paymentTerms: clampStr(inv.paymentTerms, 300),
    startDate: clampStr(inv.startDate, 20),
    maturityDate: clampStr(inv.maturityDate, 20),
    signedAt: Number.isFinite(inv.signedAt) ? inv.signedAt : Date.now(),
    status: inv.status === 'completed' ? 'completed' : 'active',
    reconciliationStatus: inv.reconciliationStatus === 'pending' ? 'pending' : 'reconciled',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (
    typeof inv.durationMinutes === 'number' &&
    Number.isFinite(inv.durationMinutes) &&
    inv.durationMinutes >= 1
  ) {
    invPayload.durationMinutes = Math.max(1, Math.min(525_600, Math.round(inv.durationMinutes)));
  }
  if (
    typeof inv.maturityAt === 'number' &&
    Number.isFinite(inv.maturityAt) &&
    inv.maturityAt > 0
  ) {
    invPayload.maturityAt = Math.round(inv.maturityAt);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid, 'investments', invId), invPayload);

  if (spendEntry) {
    const txId = sanitizeId(spendEntry.id, 'tx');
    const txPayload: Record<string, unknown> = {
      id: txId,
      userId: uid,
      title: clampStr(spendEntry.title, 160, 'Đầu tư dự án'),
      date: clampStr(spendEntry.date, 20),
      time: clampStr(spendEntry.time ?? '00:00', 16),
      points: Math.max(
        -1_000_000_000_000,
        Math.min(1_000_000_000_000, Math.round(spendEntry.points)),
      ),
      kind: 'other',
      status: 'completed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof spendEntry.vndAmount === 'number' && Number.isFinite(spendEntry.vndAmount)) {
      txPayload.vndAmount = Math.max(
        0,
        Math.min(1_000_000_000_000, Math.round(spendEntry.vndAmount)),
      );
    }
    batch.set(doc(db, 'users', uid, 'transactions', txId), txPayload);
  }

  const userPatch: Record<string, unknown> = {
    lockedProjectBalance: Math.max(
      0,
      Math.min(1_000_000_000_000, Math.round(lockedProjectBalance)),
    ),
    signedContractIds: sanitizeSignedContractIds(signedContractIds),
    updatedAt: serverTimestamp(),
  };
  if (nextPoints !== undefined) {
    const cleanPoints = Math.max(0, Math.min(1_000_000_000_000, Math.round(nextPoints)));
    userPatch.points = cleanPoints;
    userPatch.availableBalance = cleanPoints;
    userPatch.tier = preserveTier ?? getTierForAvailableBalance(cleanPoints);
  }
  batch.update(doc(db, 'users', uid), userPatch);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, invPath);
  }
}

export async function settleInvestmentContractDoc(
  uid: string,
  investmentId: string,
  settledAt: number,
): Promise<void> {
  const cleanId = sanitizeId(investmentId, 'inv');
  const path = `users/${uid}/investments/${cleanId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'investments', cleanId), {
      status: 'completed',
      reconciliationStatus: 'reconciled',
      settledAt: Math.round(settledAt),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function sanitizeCskhImages(images?: CskhChatImage[]): CskhChatImage[] {
  if (!Array.isArray(images) || images.length === 0) return [];
  const out: CskhChatImage[] = [];
  for (const img of images) {
    if (!img || typeof img.url !== 'string') continue;
    const url = img.url.trim();
    if (!url || url.length > 240_000) continue;
    out.push({
      id: clampStr(img.id, 80, `img-${out.length + 1}`),
      name: clampStr(img.name, 160, 'image.jpg'),
      url,
    });
    if (out.length >= 3) break;
  }
  return out;
}

export async function createCskhMessageDoc(uid: string, msg: CskhChatMessage): Promise<void> {
  const msgId = sanitizeId(msg.id, 'cskh');
  const path = `users/${uid}/cskhMessages/${msgId}`;
  const cleanImages = sanitizeCskhImages(msg.images);
  const text = clampStr(
    msg.text.trim() || (cleanImages.length > 0 ? '[Hình ảnh đính kèm]' : ' '),
    2000,
  );
  const payload: Record<string, unknown> = {
    id: msgId,
    userId: uid,
    from: msg.from === 'admin' ? 'admin' : 'user',
    senderName: clampStr(msg.senderName, 120, 'Hội viên'),
    text,
    timeLabel: clampStr(msg.timeLabel, 16, '00:00'),
    timestamp: Number.isFinite(msg.timestamp) ? msg.timestamp : Date.now(),
    createdAt: serverTimestamp(),
  };
  if (cleanImages.length > 0) {
    payload.images = cleanImages;
  }

  try {
    await setDoc(doc(db, 'users', uid, 'cskhMessages', msgId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCskhMessageDoc(uid: string, messageId: string): Promise<void> {
  const cleanId = sanitizeId(messageId, 'cskh');
  const path = `users/${uid}/cskhMessages/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cskhMessages', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearCskhConversationDocs(uid: string): Promise<number> {
  const colRef = collection(db, 'users', uid, 'cskhMessages');
  let deleted = 0;
  try {
    while (true) {
      const snap = await getDocs(query(colRef, limit(400)));
      if (snap.empty) break;
      const batch = writeBatch(db);
      for (const docSnap of snap.docs) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
      deleted += snap.size;
      if (snap.size < 400) break;
    }
    return deleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/cskhMessages`);
  }
}

export async function upsertProjectStatusDoc(projectId: string, isOpen: boolean): Promise<void> {
  const cleanId = sanitizeId(projectId, 'proj');
  const path = `projectStatuses/${cleanId}`;
  try {
    await setDoc(doc(db, 'projectStatuses', cleanId), {
      projectId: cleanId,
      isOpen: Boolean(isOpen),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createDirectMessageDoc(msg: DirectInboxMessage): Promise<void> {
  const msgId = sanitizeId(msg.id, 'dm');
  const path = `directMessages/${msgId}`;
  const validEvents = new Set<ProjectNotificationEventType>([
    'project_open',
    'project_closing_soon',
    'project_closed',
    'general',
  ]);
  const payload: Record<string, unknown> = {
    id: msgId,
    kind: msg.kind === 'inbox' ? 'inbox' : 'notification',
    targetUserId: msg.targetUserId === 'all' ? 'all' : sanitizeId(msg.targetUserId, 'u'),
    title: clampStr(msg.title, 160, 'Thông báo VinClub'),
    body: clampStr(msg.body, 2000, ' '),
    sender: clampStr(msg.sender, 120, 'Ban Quản trị VinClub'),
    date: clampStr(msg.date, 20),
    time: clampStr(msg.time, 16),
    readByUserIds: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (msg.targetUserName) {
    payload.targetUserName = clampStr(msg.targetUserName, 120);
  }
  if (typeof msg.image === 'string' && msg.image.trim().length > 0 && msg.image.length <= 320_000) {
    payload.image = msg.image.trim();
  }
  if (msg.eventType && validEvents.has(msg.eventType)) {
    payload.eventType = msg.eventType;
  }
  if (msg.projectId && msg.projectId.trim().length > 0) {
    payload.projectId = sanitizeId(msg.projectId, 'proj');
  }
  if (msg.projectName && msg.projectName.trim().length > 0) {
    payload.projectName = clampStr(msg.projectName.trim(), 200);
  }
  if (msg.requiresSignature) {
    payload.requiresSignature = true;
    payload.contractStatus = msg.contractStatus === 'signed' ? 'signed' : 'pending_signature';
    if (msg.contractCode && msg.contractCode.trim().length > 0) {
      payload.contractCode = clampStr(msg.contractCode.trim(), 64);
    }
  }

  try {
    await setDoc(doc(db, 'directMessages', msgId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function signInboxContractDoc(
  messageId: string,
  payload: {
    uid: string;
    signerName: string;
    signatureDataUrl: string;
    signedAt: number;
  },
): Promise<void> {
  const cleanId = sanitizeId(messageId, 'dm');
  const path = `directMessages/${cleanId}`;
  if (!isSafeDisplayImage(payload.signatureDataUrl, 180_000)) {
    throw new Error('Ảnh chữ ký điện tử vượt quá kích thước cho phép.');
  }
  try {
    await updateDoc(doc(db, 'directMessages', cleanId), {
      contractStatus: 'signed',
      signedAt: Math.round(payload.signedAt),
      signedByUserId: payload.uid,
      signedByName: clampStr(payload.signerName.trim(), 120, 'Hội viên VinClub'),
      signatureDataUrl: payload.signatureDataUrl.trim(),
      readByUserIds: arrayUnion(payload.uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('No document to update')) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markDirectMessageReadDoc(messageId: string, uid: string): Promise<void> {
  const cleanId = sanitizeId(messageId, 'dm');
  const path = `directMessages/${cleanId}`;
  try {
    await updateDoc(doc(db, 'directMessages', cleanId), {
      readByUserIds: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Nếu thông báo là dữ liệu mẫu cục bộ chưa có trên Firestore thì bỏ qua nhẹ nhàng
    if (error instanceof Error && error.message.includes('No document to update')) {
      return;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function firestoreDocToPointEntry(id: string, data: Record<string, unknown>): PointEntry {
  return {
    id: clampStr(data.id, 128, id),
    title: clampStr(data.title, 160, 'Giao dịch VNĐ'),
    date: clampStr(data.date, 20),
    time: clampStr(data.time, 16),
    points: typeof data.points === 'number' ? data.points : 0,
    kind:
      data.kind === 'deposit' || data.kind === 'withdraw' || data.kind === 'other'
        ? data.kind
        : 'other',
    status:
      data.status === 'pending' || data.status === 'failed' || data.status === 'completed'
        ? data.status
        : 'completed',
    txCode: typeof data.txCode === 'string' ? data.txCode : undefined,
    vndAmount: typeof data.vndAmount === 'number' ? data.vndAmount : undefined,
    channel: typeof data.channel === 'string' ? data.channel : undefined,
    note: typeof data.note === 'string' ? data.note : undefined,
    receiptImage:
      typeof data.receiptImage === 'string' && data.receiptImage.length > 0
        ? data.receiptImage
        : undefined,
  };
}

export function firestoreDocToInvestment(id: string, data: Record<string, unknown>): InvestmentRecord {
  const validBrands = new Set(['Vinhomes', 'VinFast', 'Vinpearl', 'Quỹ VinGroup']);
  const brand =
    typeof data.brand === 'string' && validBrands.has(data.brand)
      ? (data.brand as InvestmentRecord['brand'])
      : 'Vinhomes';
  const paymentMethod =
    data.paymentMethod === 'wallet' || data.paymentMethod === 'bank' || data.paymentMethod === 'vpoint'
      ? data.paymentMethod
      : 'vpoint';
  return {
    id: clampStr(data.id, 128, id),
    contractCode: clampStr(data.contractCode, 40),
    reconciliationCode: clampStr(data.reconciliationCode, 40),
    brand,
    projectId: clampStr(data.projectId, 128),
    projectName: clampStr(data.projectName, 200),
    image: clampStr(data.image, 320_000),
    amount:
      typeof data.amount === 'number'
        ? data.amount
        : typeof data.principal === 'number'
          ? data.principal
          : 0,
    expectedProfit:
      typeof data.expectedProfit === 'number'
        ? data.expectedProfit
        : typeof data.profit === 'number'
          ? data.profit
          : 0,
    profitRateStr: clampStr(data.profitRateStr, 20),
    durationText: clampStr(data.durationText, 40),
    durationMinutes:
      typeof data.durationMinutes === 'number' &&
      Number.isFinite(data.durationMinutes) &&
      data.durationMinutes >= 1
        ? Math.round(data.durationMinutes)
        : undefined,
    paymentMethod,
    paymentTerms: clampStr(data.paymentTerms, 300),
    startDate: clampStr(data.startDate, 20),
    maturityDate: clampStr(data.maturityDate, 20),
    maturityAt:
      typeof data.maturityAt === 'number' && Number.isFinite(data.maturityAt) && data.maturityAt > 0
        ? Math.round(data.maturityAt)
        : undefined,
    signedAt: typeof data.signedAt === 'number' ? data.signedAt : timestampToMillis(data.createdAt),
    settledAt: typeof data.settledAt === 'number' ? data.settledAt : null,
    status: data.status === 'completed' ? 'completed' : 'active',
    reconciliationStatus: data.reconciliationStatus === 'pending' ? 'pending' : 'reconciled',
  };
}

export function firestoreDocToInterestLog(
  id: string,
  data: Record<string, unknown>,
  fallbackUid = '',
): InterestLogRecord {
  const rawTier = data.tier;
  const tier: CardTier =
    rawTier === 'diamond' || rawTier === 'platinum' || rawTier === 'gold' || rawTier === 'member'
      ? rawTier
      : 'member';
  return {
    id: clampStr(data.id, 128, id),
    userId: clampStr(data.userId, 128, fallbackUid),
    idempotencyKey: clampStr(data.idempotencyKey, 128, id),
    date: clampStr(data.date, 16),
    tier,
    baseBalance: typeof data.baseBalance === 'number' && Number.isFinite(data.baseBalance) ? data.baseBalance : 0,
    rate: typeof data.rate === 'number' && Number.isFinite(data.rate) ? data.rate : 0.2,
    amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
    status: data.status === 'paid' ? 'paid' : 'skipped',
    triggeredBy:
      data.triggeredBy === 'cron' ||
      data.triggeredBy === 'admin' ||
      data.triggeredBy === 'member_sync'
        ? data.triggeredBy
        : undefined,
    scheduledAt: typeof data.scheduledAt === 'string' ? data.scheduledAt : undefined,
    createdAt: timestampToMillis(data.createdAt),
  };
}

export function firestoreDocToCskhMessage(id: string, data: Record<string, unknown>): CskhChatMessage {
  const rawImages = Array.isArray(data.images)
    ? sanitizeCskhImages(data.images as CskhChatImage[])
    : [];
  return {
    id: clampStr(data.id, 128, id),
    userId: clampStr(data.userId, 128),
    from: data.from === 'admin' ? 'admin' : 'user',
    senderName: clampStr(data.senderName, 120, 'Hội viên'),
    text: clampStr(data.text, 2000),
    images: rawImages.length > 0 ? rawImages : undefined,
    timestamp: typeof data.timestamp === 'number' ? data.timestamp : timestampToMillis(data.createdAt),
    timeLabel: clampStr(data.timeLabel, 16, '00:00'),
  };
}

export function firestoreDocToDirectMessage(
  id: string,
  data: Record<string, unknown>,
): DirectInboxMessage {
  const rawEvent = data.eventType;
  const eventType: ProjectNotificationEventType | undefined =
    rawEvent === 'project_open' ||
    rawEvent === 'project_closing_soon' ||
    rawEvent === 'project_closed' ||
    rawEvent === 'general'
      ? rawEvent
      : undefined;
  return {
    id: clampStr(data.id, 128, id),
    kind: data.kind === 'inbox' ? 'inbox' : 'notification',
    targetUserId: clampStr(data.targetUserId, 128, 'all'),
    targetUserName: typeof data.targetUserName === 'string' ? data.targetUserName : undefined,
    title: clampStr(data.title, 160),
    body: clampStr(data.body, 2000),
    sender: clampStr(data.sender, 120, 'Ban Quản trị VinClub'),
    createdAt: timestampToMillis(data.createdAt),
    date: clampStr(data.date, 20),
    time: clampStr(data.time, 16),
    readByUserIds: Array.isArray(data.readByUserIds)
      ? (data.readByUserIds.filter((x): x is string => typeof x === 'string'))
      : [],
    image:
      typeof data.image === 'string' && data.image.trim().length > 0 && data.image.length <= 320_000
        ? data.image.trim()
        : undefined,
    eventType,
    projectId: typeof data.projectId === 'string' && data.projectId.length > 0 ? data.projectId : undefined,
    projectName:
      typeof data.projectName === 'string' && data.projectName.length > 0
        ? clampStr(data.projectName, 200)
        : undefined,
    requiresSignature: Boolean(data.requiresSignature),
    contractCode:
      typeof data.contractCode === 'string' && data.contractCode.length > 0
        ? clampStr(data.contractCode, 64)
        : undefined,
    contractStatus:
      data.contractStatus === 'signed'
        ? 'signed'
        : data.requiresSignature
          ? 'pending_signature'
          : undefined,
    signedAt: typeof data.signedAt === 'number' && Number.isFinite(data.signedAt) ? data.signedAt : null,
    signedByUserId: typeof data.signedByUserId === 'string' ? data.signedByUserId : null,
    signedByName: typeof data.signedByName === 'string' ? clampStr(data.signedByName, 120) : null,
    signatureDataUrl:
      typeof data.signatureDataUrl === 'string' && isSafeDisplayImage(data.signatureDataUrl, 180_000)
        ? data.signatureDataUrl.trim()
        : null,
  };
}

export function isRemoteFirebaseUserId(userId: string, remoteIds: ReadonlySet<string>): boolean {
  return remoteIds.has(userId);
}

export function userTransactionsCollection(uid: string) {
  return collection(db, 'users', uid, 'transactions');
}

export function userInvestmentsCollection(uid: string) {
  return collection(db, 'users', uid, 'investments');
}

export function userInterestLogsCollection(uid: string) {
  return collection(db, 'users', uid, 'interest_logs');
}

export function userCskhCollection(uid: string) {
  return collection(db, 'users', uid, 'cskhMessages');
}

export const PROJECTS_SEED_META_ID = 'projectsSeed';

export function projectsCollection() {
  return collection(db, 'projects');
}

const VALID_PROJECT_BRANDS = new Set<InvestmentBrand>([
  'Vinhomes',
  'VinFast',
  'Vinpearl',
  'Quỹ VinGroup',
]);

function normalizeProjectBrand(raw: unknown): InvestmentBrand {
  return typeof raw === 'string' && VALID_PROJECT_BRANDS.has(raw as InvestmentBrand)
    ? (raw as InvestmentBrand)
    : 'Vinhomes';
}

function sanitizeProjectImage(
  raw: unknown,
  brand: InvestmentBrand,
  projectId = '',
): string {
  return resolveProjectImage(projectId, raw, brand);
}

function sanitizeProjectPanorama(raw: unknown, projectId = ''): string | undefined {
  return resolveProjectPanorama(projectId, raw);
}

export function firestoreDocToProject(
  id: string,
  data: Record<string, unknown>,
): InvestmentProject {
  const brand = normalizeProjectBrand(data.brand);
  const resolvedId = clampStr(data.id, 128, id);
  const profitRateNum =
    typeof data.profitRateNum === 'number' && Number.isFinite(data.profitRateNum) && data.profitRateNum > 0
      ? data.profitRateNum
      : parseProfitRateNum(typeof data.profitRate === 'string' ? data.profitRate : '5%');
  const durationMinutes =
    typeof data.durationMinutes === 'number' &&
    Number.isFinite(data.durationMinutes) &&
    data.durationMinutes >= 1
      ? Math.round(data.durationMinutes)
      : typeof data.durationDays === 'number' &&
          Number.isFinite(data.durationDays) &&
          data.durationDays >= 1
        ? Math.round(data.durationDays)
        : 10;
  const rawDurationText = typeof data.durationText === 'string' ? data.durationText.trim() : '';
  const durationText =
    rawDurationText.length > 0 && /phút/i.test(rawDurationText)
      ? clampStr(rawDurationText, 40)
      : `${durationMinutes} phút`;
  const minInvestmentRaw =
    typeof data.minInvestmentRaw === 'number' &&
    Number.isFinite(data.minInvestmentRaw) &&
    data.minInvestmentRaw > 0
      ? Math.round(data.minInvestmentRaw)
      : 20_000_000;
  const maxInvestmentRaw =
    typeof data.maxInvestmentRaw === 'number' &&
    Number.isFinite(data.maxInvestmentRaw) &&
    data.maxInvestmentRaw >= minInvestmentRaw
      ? Math.round(data.maxInvestmentRaw)
      : Math.max(minInvestmentRaw * 100, minInvestmentRaw);
  const progressPercent =
    typeof data.progressPercent === 'number' && Number.isFinite(data.progressPercent)
      ? Math.max(1, Math.min(100, Math.round(data.progressPercent)))
      : 50;

  return {
    id: resolvedId,
    brand,
    name: clampStr(data.name, 200, 'Gói dự án VinClub'),
    location: clampStr(data.location, 120, 'Việt Nam'),
    scaleText: clampStr(data.scaleText, 120, 'Đang cập nhật'),
    image: sanitizeProjectImage(data.image, brand, resolvedId),
    panoramaImage: sanitizeProjectPanorama(data.panoramaImage, resolvedId),
    badge: clampStr(data.badge, 120, `ĐANG MỞ ĐẦU TƯ • ${brand.toUpperCase()}`),
    profitRate:
      typeof data.profitRate === 'string' && data.profitRate.trim().length > 0
        ? clampStr(data.profitRate, 24)
        : formatProfitRateStr(profitRateNum),
    profitRateNum,
    durationText,
    durationMinutes,
    durationDays: durationMinutes,
    minInvestmentText:
      typeof data.minInvestmentText === 'string' && data.minInvestmentText.trim().length > 0
        ? clampStr(data.minInvestmentText, 40)
        : formatMinInvestmentText(minInvestmentRaw),
    minInvestmentRaw,
    maxInvestmentRaw,
    projectValuation: clampStr(data.projectValuation, 160, 'Đang cập nhật theo hồ sơ dự án'),
    paymentTerms: clampStr(
      data.paymentTerms,
      300,
      'Thanh toán gốc và lợi nhuận định kỳ về tài khoản đối soát cuối kỳ hạn',
    ),
    description: clampStr(data.description, 2000, ''),
    progressPercent,
    isOpen: typeof data.isOpen === 'boolean' ? data.isOpen : true,
    sortOrder:
      typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder)
        ? Math.max(0, Math.min(100_000, Math.round(data.sortOrder)))
        : 999,
    scheduledOpenAt:
      typeof data.scheduledOpenAt === 'number' &&
      Number.isFinite(data.scheduledOpenAt) &&
      data.scheduledOpenAt > 0
        ? Math.round(data.scheduledOpenAt)
        : null,
    openedAt:
      typeof data.openedAt === 'number' && Number.isFinite(data.openedAt) && data.openedAt > 0
        ? Math.round(data.openedAt)
        : null,
    autoCloseAt:
      typeof data.autoCloseAt === 'number' &&
      Number.isFinite(data.autoCloseAt) &&
      data.autoCloseAt > 0
        ? Math.round(data.autoCloseAt)
        : null,
    autoNotifyOnToggle:
      typeof data.autoNotifyOnToggle === 'boolean' ? data.autoNotifyOnToggle : false,
    lastAutoEventKey:
      typeof data.lastAutoEventKey === 'string' && data.lastAutoEventKey.length > 0
        ? clampStr(data.lastAutoEventKey, 80)
        : undefined,
  };
}

export function buildProjectFirestorePayload(
  project: InvestmentProject,
  isCreate: boolean,
): Record<string, unknown> {
  const cleanId = sanitizeId(project.id, 'proj');
  const brand = normalizeProjectBrand(project.brand);
  const rawRate =
    typeof project.profitRateNum === 'number' && Number.isFinite(project.profitRateNum) && project.profitRateNum > 0
      ? project.profitRateNum
      : parseProfitRateNum(project.profitRate);
  const profitRateNum = Math.max(0.01, Math.min(1000, Math.round(rawRate * 100) / 100));
  const rawMinutes =
    typeof project.durationMinutes === 'number' &&
    Number.isFinite(project.durationMinutes) &&
    project.durationMinutes >= 1
      ? project.durationMinutes
      : Number(project.durationDays) || 10;
  const durationMinutes = Math.max(1, Math.min(525_600, Math.round(rawMinutes)));
  const minInvestmentRaw = Math.max(
    1,
    Math.min(1_000_000_000_000, Math.round(Number(project.minInvestmentRaw) || 20_000_000)),
  );
  const maxCandidate = Math.round(Number(project.maxInvestmentRaw) || minInvestmentRaw * 100);
  const maxInvestmentRaw = Math.max(
    minInvestmentRaw,
    Math.min(1_000_000_000_000, maxCandidate),
  );
  const progressPercent = Math.max(1, Math.min(100, Math.round(Number(project.progressPercent) || 50)));
  const sortOrder = Math.max(0, Math.min(100_000, Math.round(Number(project.sortOrder) || 0)));
  const isOpen = project.isOpen !== false;
  const panorama = sanitizeProjectPanorama(project.panoramaImage);

  const payload: Record<string, unknown> = {
    brand,
    name: clampStr(project.name.trim(), 200, 'Gói dự án VinClub'),
    location: clampStr(project.location.trim(), 120, 'Việt Nam'),
    scaleText: clampStr(project.scaleText.trim(), 120, 'Đang cập nhật'),
    image: sanitizeProjectImage(project.image, brand, cleanId),
    badge: clampStr(
      project.badge?.trim() || (isOpen ? `ĐANG MỞ ĐẦU TƯ • ${brand.toUpperCase()}` : `TẠM ĐÓNG • ${brand.toUpperCase()}`),
      120,
    ),
    profitRate: clampStr(project.profitRate?.trim() || formatProfitRateStr(profitRateNum), 24),
    profitRateNum,
    durationText: clampStr(
      project.durationText?.trim() && /phút/i.test(project.durationText)
        ? project.durationText.trim()
        : `${durationMinutes} phút`,
      40,
    ),
    durationMinutes,
    durationDays: durationMinutes,
    minInvestmentText: clampStr(
      project.minInvestmentText?.trim() || formatMinInvestmentText(minInvestmentRaw),
      40,
    ),
    minInvestmentRaw,
    maxInvestmentRaw,
    projectValuation: clampStr(
      project.projectValuation?.trim() || 'Theo hồ sơ phê duyệt hệ sinh thái VinGroup',
      160,
    ),
    paymentTerms: clampStr(
      project.paymentTerms?.trim() ||
        'Thanh toán gốc và lợi nhuận toàn kỳ trực tiếp về tài khoản đối soát',
      300,
    ),
    description: clampStr(project.description?.trim() ?? '', 2000),
    progressPercent,
    isOpen,
    sortOrder,
    updatedAt: serverTimestamp(),
  };

  if (panorama) {
    payload.panoramaImage = panorama;
  } else if (!isCreate) {
    payload.panoramaImage = deleteField();
  }

  const applyOptEpoch = (key: 'scheduledOpenAt' | 'openedAt' | 'autoCloseAt', val: unknown) => {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0 && val <= 9_999_999_999_999) {
      payload[key] = Math.round(val);
    } else if (!isCreate) {
      payload[key] = deleteField();
    }
  };
  applyOptEpoch('scheduledOpenAt', project.scheduledOpenAt);
  applyOptEpoch('openedAt', project.openedAt);
  applyOptEpoch('autoCloseAt', project.autoCloseAt);

  if (typeof project.autoNotifyOnToggle === 'boolean') {
    payload.autoNotifyOnToggle = project.autoNotifyOnToggle;
  }
  if (typeof project.lastAutoEventKey === 'string' && project.lastAutoEventKey.trim().length > 0) {
    payload.lastAutoEventKey = clampStr(project.lastAutoEventKey.trim(), 80);
  } else if (!isCreate) {
    payload.lastAutoEventKey = deleteField();
  }

  if (isCreate) {
    payload.id = cleanId;
    payload.createdAt = serverTimestamp();
  }

  return payload;
}

export async function markProjectsSeedInitialized(): Promise<void> {
  const ref = doc(db, 'appMeta', PROJECTS_SEED_META_ID);
  try {
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data()?.initialized === true) {
      return;
    }
    await setDoc(ref, {
      id: PROJECTS_SEED_META_ID,
      initialized: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `appMeta/${PROJECTS_SEED_META_ID}`);
  }
}

export async function checkProjectsSeedInitialized(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'appMeta', PROJECTS_SEED_META_ID));
    return snap.exists() && snap.data()?.initialized === true;
  } catch {
    return false;
  }
}

export async function seedDefaultProjectsOnceIfEmpty(
  defaults: InvestmentProject[],
  legacyStatuses?: Record<string, boolean>,
): Promise<boolean> {
  try {
    const metaRef = doc(db, 'appMeta', PROJECTS_SEED_META_ID);
    const metaSnap = await getDoc(metaRef);
    if (metaSnap.exists() && metaSnap.data()?.initialized === true) {
      return false;
    }

    const existingSnap = await getDocs(query(projectsCollection(), limit(1)));
    if (!existingSnap.empty) {
      await setDoc(metaRef, {
        id: PROJECTS_SEED_META_ID,
        initialized: true,
        updatedAt: serverTimestamp(),
      });
      return false;
    }

    const batch = writeBatch(db);
    defaults.forEach((project, idx) => {
      const cleanId = sanitizeId(project.id, `proj_${idx}`);
      const isOpen =
        legacyStatuses && typeof legacyStatuses[cleanId] === 'boolean'
          ? legacyStatuses[cleanId]
          : project.isOpen !== false;
      const payload = buildProjectFirestorePayload(
        {
          ...project,
          id: cleanId,
          isOpen,
          sortOrder: project.sortOrder ?? idx,
        },
        true,
      );
      batch.set(doc(db, 'projects', cleanId), payload);
    });

    batch.set(metaRef, {
      id: PROJECTS_SEED_META_ID,
      initialized: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'projects');
  }
}

export const FUND_PROJECTS_SEED_META_ID = 'fundProjectsSeed';

export async function seedFundProjectsOnceIfMissing(
  fundDefaults: InvestmentProject[],
): Promise<boolean> {
  if (fundDefaults.length === 0) return false;
  try {
    const metaRef = doc(db, 'appMeta', FUND_PROJECTS_SEED_META_ID);
    const metaSnap = await getDoc(metaRef);
    if (metaSnap.exists() && metaSnap.data()?.initialized === true) {
      return false;
    }

    const fundCheckSnap = await getDocs(
      query(projectsCollection(), where('brand', '==', 'Quỹ VinGroup'), limit(1)),
    );

    if (!fundCheckSnap.empty) {
      await setDoc(metaRef, {
        id: FUND_PROJECTS_SEED_META_ID,
        initialized: true,
        updatedAt: serverTimestamp(),
      });
      return false;
    }

    const maxSortSnap = await getDocs(
      query(projectsCollection(), orderBy('sortOrder', 'desc'), limit(1)),
    );
    let maxSort = -1;
    if (!maxSortSnap.empty) {
      const sort = (maxSortSnap.docs[0].data() as { sortOrder?: unknown }).sortOrder;
      if (typeof sort === 'number' && Number.isFinite(sort)) {
        maxSort = sort;
      }
    }

    const batch = writeBatch(db);
    fundDefaults.forEach((project, idx) => {
      const cleanId = sanitizeId(project.id, `vgf_${idx}`);
      maxSort += 1;
      const payload = buildProjectFirestorePayload(
        {
          ...project,
          id: cleanId,
          isOpen: project.isOpen !== false,
          sortOrder: maxSort,
        },
        true,
      );
      batch.set(doc(db, 'projects', cleanId), payload);
    });

    batch.set(metaRef, {
      id: FUND_PROJECTS_SEED_META_ID,
      initialized: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'projects');
  }
}

export async function createProjectDoc(project: InvestmentProject): Promise<void> {
  const cleanId = sanitizeId(project.id, 'proj');
  const path = `projects/${cleanId}`;
  try {
    const payload = buildProjectFirestorePayload({ ...project, id: cleanId }, true);
    await setDoc(doc(db, 'projects', cleanId), payload);
    await markProjectsSeedInitialized();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProjectDoc(project: InvestmentProject): Promise<void> {
  const cleanId = sanitizeId(project.id, 'proj');
  const path = `projects/${cleanId}`;
  const ref = doc(db, 'projects', cleanId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const createPayload = buildProjectFirestorePayload({ ...project, id: cleanId }, true);
      await setDoc(ref, createPayload);
    } else {
      const updatePayload = buildProjectFirestorePayload({ ...project, id: cleanId }, false);
      await updateDoc(ref, updatePayload);
    }
    await markProjectsSeedInitialized();
    try {
      await upsertProjectStatusDoc(cleanId, project.isOpen !== false);
    } catch {
      // Non-fatal: legacy status mirror
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface ProjectSchedulePatch {
  isOpen?: boolean;
  scheduledOpenAt?: number | null;
  openedAt?: number | null;
  autoCloseAt?: number | null;
  autoNotifyOnToggle?: boolean;
  lastAutoEventKey?: string | null;
}

export async function updateProjectScheduleDoc(
  projectId: string,
  patch: ProjectSchedulePatch,
  fallbackProject?: InvestmentProject,
): Promise<void> {
  const cleanId = sanitizeId(projectId, 'proj');
  const path = `projects/${cleanId}`;
  const ref = doc(db, 'projects', cleanId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      if (!fallbackProject) return;
      const merged: InvestmentProject = {
        ...fallbackProject,
        id: cleanId,
        isOpen: patch.isOpen !== undefined ? Boolean(patch.isOpen) : fallbackProject.isOpen !== false,
        scheduledOpenAt:
          patch.scheduledOpenAt !== undefined ? patch.scheduledOpenAt : fallbackProject.scheduledOpenAt,
        openedAt: patch.openedAt !== undefined ? patch.openedAt : fallbackProject.openedAt,
        autoCloseAt:
          patch.autoCloseAt !== undefined ? patch.autoCloseAt : fallbackProject.autoCloseAt,
        autoNotifyOnToggle:
          patch.autoNotifyOnToggle !== undefined
            ? patch.autoNotifyOnToggle
            : fallbackProject.autoNotifyOnToggle,
        lastAutoEventKey:
          patch.lastAutoEventKey === null
            ? undefined
            : patch.lastAutoEventKey !== undefined
              ? patch.lastAutoEventKey
              : fallbackProject.lastAutoEventKey,
      };
      await setDoc(ref, buildProjectFirestorePayload(merged, true));
      await markProjectsSeedInitialized();
    } else {
      const updatePayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (patch.isOpen !== undefined) {
        updatePayload.isOpen = Boolean(patch.isOpen);
      }
      const applyEpoch = (
        key: 'scheduledOpenAt' | 'openedAt' | 'autoCloseAt',
        value: number | null | undefined,
      ) => {
        if (value === undefined) return;
        if (value === null || !Number.isFinite(value) || value <= 0) {
          updatePayload[key] = deleteField();
        } else {
          updatePayload[key] = Math.min(9_999_999_999_999, Math.round(value));
        }
      };
      applyEpoch('scheduledOpenAt', patch.scheduledOpenAt);
      applyEpoch('openedAt', patch.openedAt);
      applyEpoch('autoCloseAt', patch.autoCloseAt);

      if (patch.autoNotifyOnToggle !== undefined) {
        updatePayload.autoNotifyOnToggle = Boolean(patch.autoNotifyOnToggle);
      }
      if (patch.lastAutoEventKey !== undefined) {
        if (patch.lastAutoEventKey === null || patch.lastAutoEventKey.trim().length === 0) {
          updatePayload.lastAutoEventKey = deleteField();
        } else {
          updatePayload.lastAutoEventKey = clampStr(patch.lastAutoEventKey.trim(), 80);
        }
      }

      await updateDoc(ref, updatePayload);
    }
    if (patch.isOpen !== undefined) {
      await upsertProjectStatusDoc(cleanId, patch.isOpen);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleProjectOpenDoc(
  projectId: string,
  isOpen: boolean,
  fallbackProject?: InvestmentProject,
  timing?: {
    openedAt?: number | null;
    autoCloseAt?: number | null;
    scheduledOpenAt?: number | null;
    lastAutoEventKey?: string | null;
  },
): Promise<void> {
  await updateProjectScheduleDoc(
    projectId,
    {
      isOpen: Boolean(isOpen),
      openedAt: timing?.openedAt,
      autoCloseAt: timing?.autoCloseAt,
      scheduledOpenAt: timing?.scheduledOpenAt,
      lastAutoEventKey: timing?.lastAutoEventKey,
    },
    fallbackProject,
  );
}

export async function updateProjectImagesDoc(
  projectId: string,
  patch: { image?: string; panoramaImage?: string | null },
  fallbackProject?: InvestmentProject,
): Promise<void> {
  const cleanId = sanitizeId(projectId, 'proj');
  const path = `projects/${cleanId}`;
  const ref = doc(db, 'projects', cleanId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      if (!fallbackProject) return;
      const merged: InvestmentProject = {
        ...fallbackProject,
        id: cleanId,
        image: patch.image ?? fallbackProject.image,
        panoramaImage:
          patch.panoramaImage === null
            ? undefined
            : patch.panoramaImage ?? fallbackProject.panoramaImage,
      };
      await setDoc(ref, buildProjectFirestorePayload(merged, true));
      await markProjectsSeedInitialized();
      return;
    }

    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof patch.image === 'string' && patch.image.trim().length > 0 && patch.image.length <= 320_000) {
      updatePayload.image = patch.image.trim();
    }
    if (patch.panoramaImage === null) {
      updatePayload.panoramaImage = deleteField();
    } else if (
      typeof patch.panoramaImage === 'string' &&
      patch.panoramaImage.trim().length > 0 &&
      patch.panoramaImage.length <= 320_000
    ) {
      updatePayload.panoramaImage = patch.panoramaImage.trim();
    }

    await updateDoc(ref, updatePayload);
    await markProjectsSeedInitialized();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProjectDoc(projectId: string): Promise<void> {
  const cleanId = sanitizeId(projectId, 'proj');
  const path = `projects/${cleanId}`;
  try {
    await markProjectsSeedInitialized();
    await deleteDoc(doc(db, 'projects', cleanId));
    try {
      await deleteDoc(doc(db, 'projectStatuses', cleanId));
    } catch {
      // Legacy status doc might not exist
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const CSKH_QUICK_REPLIES_CONFIG_ID = 'cskhQuickReplies';
export const REFERRAL_CONFIG_ID = 'referralConfig';

export function cskhQuickRepliesDocRef() {
  return doc(db, 'appConfig', CSKH_QUICK_REPLIES_CONFIG_ID);
}

export function referralConfigDocRef() {
  return doc(db, 'appConfig', REFERRAL_CONFIG_ID);
}

export function adminAuditLogsCollection() {
  return collection(db, 'adminAuditLogs');
}

export async function upsertCskhQuickRepliesConfigDoc(payload: {
  customerReplies: string[];
  adminReplies: string[];
}): Promise<void> {
  const path = `appConfig/${CSKH_QUICK_REPLIES_CONFIG_ID}`;
  const customerReplies = payload.customerReplies
    .map((s) => clampStr(s.trim(), 120))
    .filter((s) => s.length > 0)
    .slice(0, 12);
  const adminReplies = payload.adminReplies
    .map((s) => clampStr(s.trim(), 240))
    .filter((s) => s.length > 0)
    .slice(0, 12);

  try {
    await setDoc(cskhQuickRepliesDocRef(), {
      id: CSKH_QUICK_REPLIES_CONFIG_ID,
      customerReplies: customerReplies.length > 0 ? customerReplies : ['Nạp tiền VNĐ'],
      adminReplies: adminReplies.length > 0 ? adminReplies : ['Admin đã tiếp nhận yêu cầu của bạn.'],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function firestoreDocToQuickRepliesConfig(data: Record<string, unknown>): {
  customerReplies: string[];
  adminReplies: string[];
} {
  const customerReplies = Array.isArray(data.customerReplies)
    ? data.customerReplies
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 120))
        .filter((x) => x.length > 0)
        .slice(0, 12)
    : [];
  const adminReplies = Array.isArray(data.adminReplies)
    ? data.adminReplies
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 240))
        .filter((x) => x.length > 0)
        .slice(0, 12)
    : [];
  return { customerReplies, adminReplies };
}

export async function upsertReferralConfigDoc(config: ReferralConfig): Promise<void> {
  const path = `appConfig/${REFERRAL_CONFIG_ID}`;
  const codes = Array.from(
    new Set(
      config.codes
        .map((c) => clampStr(c.trim().toUpperCase(), 40))
        .filter((c) => c.length > 0),
    ),
  ).slice(0, 20);

  try {
    await setDoc(referralConfigDocRef(), {
      id: REFERRAL_CONFIG_ID,
      codes: codes.length > 0 ? codes : ['V-ECU'],
      required: Boolean(config.required),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function firestoreDocToReferralConfig(data: Record<string, unknown>): ReferralConfig {
  const codes = Array.isArray(data.codes)
    ? Array.from(
        new Set(
          data.codes
            .filter((x): x is string => typeof x === 'string')
            .map((x) => x.trim().toUpperCase().slice(0, 40))
            .filter((x) => x.length > 0),
        ),
      ).slice(0, 20)
    : [];
  return {
    codes: codes.length > 0 ? codes : ['V-ECU'],
    required: typeof data.required === 'boolean' ? data.required : true,
  };
}

export async function createAdminAuditLogDoc(record: AdminAuditLogRecord): Promise<void> {
  const cleanId = sanitizeId(record.id, 'audit');
  const path = `adminAuditLogs/${cleanId}`;
  const payload: Record<string, unknown> = {
    id: cleanId,
    action: clampStr(record.action, 64, 'admin_action'),
    actorName: clampStr(record.actorName, 120, 'Quản trị viên'),
    actorEmail: clampStr(record.actorEmail, 160, ''),
    targetUserId: record.targetUserId ? clampStr(record.targetUserId, 128) : null,
    targetLabel: record.targetLabel ? clampStr(record.targetLabel, 160) : null,
    summary: clampStr(record.summary, 500, 'Thao tác quản trị'),
    timestamp: Number.isFinite(record.timestamp) ? Math.round(record.timestamp) : Date.now(),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'adminAuditLogs', cleanId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function firestoreDocToAdminAuditLog(
  id: string,
  data: Record<string, unknown>,
): AdminAuditLogRecord {
  return {
    id: clampStr(data.id, 128, id),
    action: clampStr(data.action, 64, 'admin_action'),
    actorName: clampStr(data.actorName, 120, 'Quản trị viên'),
    actorEmail: clampStr(data.actorEmail, 160, ''),
    targetUserId: typeof data.targetUserId === 'string' ? data.targetUserId : null,
    targetLabel: typeof data.targetLabel === 'string' ? data.targetLabel : null,
    summary: clampStr(data.summary, 500, ''),
    timestamp:
      typeof data.timestamp === 'number' && Number.isFinite(data.timestamp)
        ? data.timestamp
        : timestampToMillis(data.createdAt),
  };
}

export type NotificationType = 'in' | 'out' | 'project' | 'system';

export interface CreateRealtimeNotificationInput {
  id?: string;
  userId: string;
  type: NotificationType;
  title: string;
  content: string;
  amount?: string;
  balance?: string;
  account?: string;
  imageUrl?: string;
  projectName?: string;
  badgeText?: string;
  interestRate?: string;
  minInvest?: string;
  actionUrl?: string;
}

export async function createRealtimeNotificationDoc(
  input: CreateRealtimeNotificationInput,
): Promise<string> {
  const id = sanitizeId(input.id ?? '', 'ntf');
  const cleanUserId = (input.userId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanUserId) {
    throw new Error('userId không hợp lệ khi tạo thông báo.');
  }
  const optStr = (val: string | undefined, max: number): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, max) : undefined;
  };
  const title = optStr(input.title, 160) || 'Thông báo VinClub';
  const content = optStr(input.content, 2000) || title;

  const payload: Record<string, unknown> = {
    id,
    userId: cleanUserId,
    type: input.type,
    title,
    content,
    isRead: false,
    createdAt: serverTimestamp(),
  };

  if (cleanUserId === 'all') {
    payload.readByUserIds = [];
  }

  const amount = optStr(input.amount, 64);
  if (amount) payload.amount = amount;
  const balance = optStr(input.balance, 64);
  if (balance) payload.balance = balance;
  const account = optStr(input.account, 64);
  if (account) payload.account = account;
  const imageUrl = optStr(input.imageUrl, 320000);
  if (imageUrl) payload.imageUrl = imageUrl;
  const projectName = optStr(input.projectName, 200);
  if (projectName) payload.projectName = projectName;
  const badgeText = optStr(input.badgeText, 40);
  if (badgeText) payload.badgeText = badgeText;
  const interestRate = optStr(input.interestRate, 40);
  if (interestRate) payload.interestRate = interestRate;
  const minInvest = optStr(input.minInvest, 64);
  if (minInvest) payload.minInvest = minInvest;
  const actionUrl = optStr(input.actionUrl, 300);
  if (actionUrl) payload.actionUrl = actionUrl;

  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), payload);

    // Đẩy ngay Web Push mã hóa ra màn hình khóa của hội viên (không cần mở app)
    const pushTitle =
      input.type === 'in' || input.type === 'out'
        ? 'VinClub · Thông báo biến động số dư'
        : input.type === 'project'
          ? 'VinClub · Thông báo dự án'
          : `VinClub · ${title}`;
    const pushBody =
      input.type === 'project'
        ? [input.projectName || title, content].filter(Boolean).join(' — ').slice(0, 420)
        : content;
    void dispatchServerWebPush({
      targetUserId: cleanUserId,
      title: pushTitle,
      body: pushBody,
      tag: `vinclub-${id}`,
      action: 'notifications',
      url: '/?open=notifications',
      image: imageUrl,
    });

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}


