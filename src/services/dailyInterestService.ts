import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { formatVnd } from '../lib/format';
import type { CardTier, InterestLogRecord, InvestmentRecord } from '../types';

export const DAILY_INTEREST_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const DAILY_INTEREST_CUTOFF_HOUR = 9;

/** Tỷ lệ lãi ngày (%) theo hạng thẻ — áp dụng duy nhất trên availableBalance */
export const DAILY_INTEREST_RATES: Record<CardTier, number> = {
  member: 0.2,
  gold: 0.4,
  platinum: 0.8,
  diamond: 1.2,
};

/** Cơ số nguyên phần nghìn (basis points / 1000) để tránh sai số dấu phẩy động và khớp tuyệt đối Firestore Rules */
export const DAILY_INTEREST_BPS: Record<CardTier, number> = {
  member: 2,
  gold: 4,
  platinum: 8,
  diamond: 12,
};

export const DAILY_INTEREST_TIER_LABELS: Record<CardTier, string> = {
  member: 'Member',
  gold: 'Gold',
  platinum: 'Platinum',
  diamond: 'Diamond',
};

export interface VietnamTimeInfo {
  dateKey: string;
  hour: number;
  minute: number;
  isAfterCutoff: boolean;
  timeLabel: string;
  scheduledLabel: string;
  nextRunLabel: string;
}

export interface DailyInterestCalculation {
  tier: CardTier;
  baseBalance: number;
  rate: number;
  amount: number;
}

export interface SingleUserDailyInterestResult {
  uid: string;
  dateKey: string;
  idempotencyKey: string;
  status: 'paid' | 'skipped' | 'already_processed' | 'before_cutoff' | 'failed';
  tier?: CardTier;
  baseBalance: number;
  rate: number;
  amount: number;
  newAvailableBalance?: number;
  totalProfitAccumulated?: number;
  reason?: string;
}

export interface DailyInterestBatchSummary {
  dateKey: string;
  timezone: string;
  executedAt: number;
  totalUsers: number;
  creditedCount: number;
  skippedCount: number;
  alreadyProcessedCount: number;
  failedCount: number;
  totalInterestPaid: number;
  results: SingleUserDailyInterestResult[];
}

export function getTierForAvailableBalance(availableBalance: number): CardTier {
  const safe = Number.isFinite(availableBalance) ? Math.max(0, availableBalance) : 0;
  if (safe >= 8_000_000_000) return 'diamond';
  if (safe >= 3_000_000_000) return 'platinum';
  if (safe >= 1_000_000_000) return 'gold';
  return 'member';
}

export function getVietnamTimeInfo(now: Date = new Date()): VietnamTimeInfo {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: DAILY_INTEREST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const getPart = (type: Intl.DateTimeFormatPartTypes, fallback: string) =>
    parts.find((p) => p.type === type)?.value ?? fallback;

  const year = getPart('year', String(now.getUTCFullYear()));
  const month = getPart('month', String(now.getUTCMonth() + 1).padStart(2, '0'));
  const day = getPart('day', String(now.getUTCDate()).padStart(2, '0'));
  const rawHour = Number(getPart('hour', '0'));
  const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0;
  const rawMinute = Number(getPart('minute', '0'));
  const minute = Number.isFinite(rawMinute) ? rawMinute : 0;

  const dateKey = `${year}-${month}-${day}`;
  const isAfterCutoff = hour >= DAILY_INTEREST_CUTOFF_HOUR;
  const timeLabel = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  const scheduledLabel = `09:00 (${day}/${month}/${year})`;
  const nextRunLabel = isAfterCutoff ? '09:00 ngày mai (GMT+7)' : '09:00 hôm nay (GMT+7)';

  return {
    dateKey,
    hour,
    minute,
    isAfterCutoff,
    timeLabel,
    scheduledLabel,
    nextRunLabel,
  };
}

export function buildInterestIdempotencyKey(uid: string, dateKey: string): string {
  return `${uid}_${dateKey}`;
}

/**
 * Tính lãi ngày dựa duy nhất trên số dư khả dụng (availableBalance),
 * KHÔNG bao gồm lockedProjectBalance hay vốn đang đầu tư dự án. Làm tròn xuống VNĐ.
 * Nếu Quản trị viên đã ấn định hạng thẻ (forcedTier), áp dụng đúng lãi suất quy định của hạng thẻ đó.
 */
export function computeDailyInterest(
  availableBalance: number,
  forcedTier?: CardTier | null,
): DailyInterestCalculation {
  const baseBalance = Number.isFinite(availableBalance)
    ? Math.max(0, Math.floor(availableBalance))
    : 0;
  const tier: CardTier =
    forcedTier === 'member' ||
    forcedTier === 'gold' ||
    forcedTier === 'platinum' ||
    forcedTier === 'diamond'
      ? forcedTier
      : getTierForAvailableBalance(baseBalance);
  const rate = DAILY_INTEREST_RATES[tier];
  const bps = DAILY_INTEREST_BPS[tier];
  const amount = Math.floor((baseBalance * bps) / 1000);
  return {
    tier,
    baseBalance,
    rate,
    amount,
  };
}

/** Tính tổng vốn đang khóa trong các hợp đồng gói dự án đang hoạt động (không được tính lãi ngày). */
export function computeLockedProjectBalance(investments: InvestmentRecord[]): number {
  return investments.reduce((sum, inv) => {
    if (inv.status !== 'active') return sum;
    const principal = Number.isFinite(inv.amount) ? Math.max(0, Math.round(inv.amount)) : 0;
    return sum + principal;
  }, 0);
}

/**
 * Chốt lãi hàng ngày cho 1 người dùng bằng Firestore Transaction với khóa chống trùng `{uid}_{YYYY-MM-DD}`.
 * - Chỉ tính trên `availableBalance` (đồng bộ 1:1 với `points`), không cộng `lockedProjectBalance`.
 * - Tự động áp dụng đúng tỷ lệ lãi của hạng thẻ (bao gồm hạng thẻ do Quản trị viên ấn định).
 * - Ghi bản ghi kiểm toán bất biến vào `users/{uid}/interest_logs/{uid}_{YYYY-MM-DD}`.
 */
export async function calculateDailyInterestForUser(
  uid: string,
  options?: {
    dateKey?: string;
    triggeredBy?: 'cron' | 'admin' | 'member_sync';
    forceBeforeCutoff?: boolean;
  },
): Promise<SingleUserDailyInterestResult> {
  const vnNow = getVietnamTimeInfo();
  const dateKey = options?.dateKey ?? vnNow.dateKey;
  const triggeredBy = options?.triggeredBy ?? 'member_sync';
  const idempotencyKey = buildInterestIdempotencyKey(uid, dateKey);

  if (!options?.forceBeforeCutoff && dateKey === vnNow.dateKey && !vnNow.isAfterCutoff) {
    return {
      uid,
      dateKey,
      idempotencyKey,
      status: 'before_cutoff',
      baseBalance: 0,
      rate: 0,
      amount: 0,
      reason: `Chưa đến khung giờ chốt lãi 09:00 (hiện tại ${vnNow.timeLabel} GMT+7).`,
    };
  }

  const userRef = doc(db, 'users', uid);
  const logRef = doc(db, 'users', uid, 'interest_logs', idempotencyKey);
  const txId = `int_${dateKey}`;
  const txRef = doc(db, 'users', uid, 'transactions', txId);

  try {
    return await runTransaction(db, async (tx) => {
      const [userSnap, existingLogSnap] = await Promise.all([tx.get(userRef), tx.get(logRef)]);

      if (!userSnap.exists()) {
        return {
          uid,
          dateKey,
          idempotencyKey,
          status: 'skipped' as const,
          baseBalance: 0,
          rate: 0,
          amount: 0,
          reason: 'Không tìm thấy hồ sơ người dùng trên Firestore.',
        };
      }

      if (existingLogSnap.exists()) {
        const logData = existingLogSnap.data() as Record<string, unknown>;
        return {
          uid,
          dateKey,
          idempotencyKey,
          status: 'already_processed' as const,
          tier: (logData.tier as CardTier | undefined) ?? 'member',
          baseBalance: typeof logData.baseBalance === 'number' ? logData.baseBalance : 0,
          rate: typeof logData.rate === 'number' ? logData.rate : 0,
          amount: typeof logData.amount === 'number' ? logData.amount : 0,
          reason: `Kỳ lãi ngày ${dateKey} đã được chốt trước đó.`,
        };
      }

      const userData = userSnap.data() as Record<string, unknown>;
      if (userData.dailyInterestEnabled !== true) {
        return {
          uid,
          dateKey,
          idempotencyKey,
          status: 'skipped' as const,
          baseBalance: typeof userData.points === 'number' ? userData.points : 0,
          rate: 0,
          amount: 0,
          reason: 'Tài khoản chưa được bật chế độ tự động tính lãi 09:00.',
        };
      }

      if (userData.lastInterestDate === dateKey) {
        return {
          uid,
          dateKey,
          idempotencyKey,
          status: 'already_processed' as const,
          baseBalance: typeof userData.points === 'number' ? userData.points : 0,
          rate: 0,
          amount: 0,
          reason: `Tài khoản đã chốt lãi cho ngày ${dateKey}.`,
        };
      }

      // Luôn lấy số dư khả dụng (points/availableBalance), tuyệt đối không cộng lockedProjectBalance.
      const rawAvailable =
        typeof userData.points === 'number' && Number.isFinite(userData.points)
          ? userData.points
          : typeof userData.availableBalance === 'number' && Number.isFinite(userData.availableBalance)
            ? userData.availableBalance
            : 0;

      const rawStoredTier = userData.tier;
      const storedTier: CardTier | null =
        rawStoredTier === 'member' ||
        rawStoredTier === 'gold' ||
        rawStoredTier === 'platinum' ||
        rawStoredTier === 'diamond'
          ? rawStoredTier
          : null;
      const tierLockedByAdmin = userData.tierLockedByAdmin === true && storedTier !== null;

      const calc = computeDailyInterest(rawAvailable, tierLockedByAdmin ? storedTier : null);
      const nextAvailableBalance = Math.min(1_000_000_000_000, calc.baseBalance + calc.amount);
      const nextTier = tierLockedByAdmin
        ? (storedTier as CardTier)
        : getTierForAvailableBalance(nextAvailableBalance);
      const prevTotalProfit =
        typeof userData.totalProfitAccumulated === 'number' &&
        Number.isFinite(userData.totalProfitAccumulated)
          ? Math.max(0, Math.floor(userData.totalProfitAccumulated))
          : 0;
      const nextTotalProfit = Math.min(1_000_000_000_000, prevTotalProfit + calc.amount);
      const logStatus: 'paid' | 'skipped' = calc.amount > 0 ? 'paid' : 'skipped';

      tx.set(logRef, {
        id: idempotencyKey,
        userId: uid,
        idempotencyKey,
        date: dateKey,
        tier: calc.tier,
        baseBalance: calc.baseBalance,
        rate: calc.rate,
        amount: calc.amount,
        status: logStatus,
        triggeredBy,
        scheduledAt: `${dateKey}T09:00:00+07:00`,
        createdAt: serverTimestamp(),
      });

      tx.update(userRef, {
        points: nextAvailableBalance,
        availableBalance: nextAvailableBalance,
        tier: nextTier,
        totalProfitAccumulated: nextTotalProfit,
        lastInterestDate: dateKey,
        updatedAt: serverTimestamp(),
      });

      if (calc.amount > 0) {
        tx.set(txRef, {
          id: txId,
          userId: uid,
          title: `Lãi số dư khả dụng 09:00 (${DAILY_INTEREST_TIER_LABELS[calc.tier]} ${calc.rate}%)`,
          date: dateKey,
          time: '09:00',
          points: calc.amount,
          kind: 'other',
          status: 'completed',
          txCode: `LAI-${dateKey.replace(/-/g, '')}`,
          vndAmount: calc.amount,
          channel: `Chốt lãi 09:00 (${DAILY_INTEREST_TIMEZONE})`,
          note: `Tính ${calc.rate}%/ngày trên số dư khả dụng ${formatVnd(calc.baseBalance)} (không gồm vốn khóa gói dự án) -> +${formatVnd(calc.amount)}.`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        uid,
        dateKey,
        idempotencyKey,
        status: logStatus,
        tier: calc.tier,
        baseBalance: calc.baseBalance,
        rate: calc.rate,
        amount: calc.amount,
        newAvailableBalance: nextAvailableBalance,
        totalProfitAccumulated: nextTotalProfit,
        reason:
          calc.amount > 0
            ? `Đã cộng +${formatVnd(calc.amount)} vào số dư khả dụng.`
            : 'Số dư khả dụng bằng 0 hoặc lãi làm tròn xuống 0 đ.',
      };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      uid,
      dateKey,
      idempotencyKey,
      status: 'failed',
      baseBalance: 0,
      rate: 0,
      amount: 0,
      reason: message,
    };
  }
}

/**
 * Hàm chốt lãi hàng loạt lúc 09:00 sáng (Asia/Ho_Chi_Minh) cho toàn bộ người dùng trên Firestore.
 * Tách riêng ở lớp service để sẵn sàng gắn trực tiếp vào Cloud Scheduler / Cron Job / Cloud Function,
 * đồng thời Quản trị viên có thể kích hoạt thủ công và đối soát kết quả ngay trên AdminPortal.
 */
export async function calculateDailyInterestForAllUsers(options?: {
  dateKey?: string;
  triggeredBy?: 'cron' | 'admin';
  forceBeforeCutoff?: boolean;
}): Promise<DailyInterestBatchSummary> {
  const vnNow = getVietnamTimeInfo();
  const dateKey = options?.dateKey ?? vnNow.dateKey;
  const triggeredBy = options?.triggeredBy ?? 'cron';

  let enabledUserIds: string[] = [];
  let disabledResults: SingleUserDailyInterestResult[] = [];
  let totalScannedUsers = 0;
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(500)));
    totalScannedUsers = snap.docs.length;
    enabledUserIds = [];
    disabledResults = [];
    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      if (data.dailyInterestEnabled === true) {
        enabledUserIds.push(d.id);
      } else {
        disabledResults.push({
          uid: d.id,
          dateKey,
          idempotencyKey: buildInterestIdempotencyKey(d.id, dateKey),
          status: 'skipped',
          baseBalance: typeof data.points === 'number' ? data.points : 0,
          rate: 0,
          amount: 0,
          reason: 'Tài khoản chưa bật tự động tính lãi 09:00.',
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  const results: SingleUserDailyInterestResult[] = [...disabledResults];
  for (const uid of enabledUserIds) {
    const res = await calculateDailyInterestForUser(uid, {
      dateKey,
      triggeredBy,
      forceBeforeCutoff: options?.forceBeforeCutoff ?? true,
    });
    results.push(res);
  }

  const creditedCount = results.filter((r) => r.status === 'paid').length;
  const skippedCount = results.filter((r) => r.status === 'skipped').length;
  const alreadyProcessedCount = results.filter((r) => r.status === 'already_processed').length;
  const failedCount = results.filter((r) => r.status === 'failed').length;
  const totalInterestPaid = results.reduce(
    (sum, r) => (r.status === 'paid' ? sum + r.amount : sum),
    0,
  );

  return {
    dateKey,
    timezone: DAILY_INTEREST_TIMEZONE,
    executedAt: Date.now(),
    totalUsers: totalScannedUsers,
    creditedCount,
    skippedCount,
    alreadyProcessedCount,
    failedCount,
    totalInterestPaid,
    results,
  };
}

/** Đọc nhật ký chốt lãi hàng ngày có khóa quyền theo `auth.currentUser.uid`. */
export async function fetchUidScopedInterestLogs(
  requestedUid: string | null | undefined,
): Promise<{ logs: InterestLogRecord[] | null; uidScoped: boolean }> {
  const authedUid = auth.currentUser?.uid ?? null;
  if (!requestedUid || !authedUid || requestedUid !== authedUid) {
    return { logs: null, uidScoped: false };
  }

  try {
    const colRef = collection(db, 'users', authedUid, 'interest_logs');
    const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc'), limit(60)));
    const logs: InterestLogRecord[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const rawTier = data.tier;
      const tier: CardTier =
        rawTier === 'diamond' || rawTier === 'platinum' || rawTier === 'gold' || rawTier === 'member'
          ? rawTier
          : 'member';
      const createdAt =
        data.createdAt &&
        typeof data.createdAt === 'object' &&
        'toMillis' in data.createdAt &&
        typeof (data.createdAt as { toMillis: () => number }).toMillis === 'function'
          ? (data.createdAt as { toMillis: () => number }).toMillis()
          : Date.now();
      return {
        id: typeof data.id === 'string' ? data.id : d.id,
        userId: typeof data.userId === 'string' ? data.userId : authedUid,
        idempotencyKey: typeof data.idempotencyKey === 'string' ? data.idempotencyKey : d.id,
        date: typeof data.date === 'string' ? data.date : '',
        tier,
        baseBalance: typeof data.baseBalance === 'number' ? data.baseBalance : 0,
        rate: typeof data.rate === 'number' ? data.rate : DAILY_INTEREST_RATES[tier],
        amount: typeof data.amount === 'number' ? data.amount : 0,
        status: data.status === 'paid' ? 'paid' : 'skipped',
        triggeredBy:
          data.triggeredBy === 'cron' ||
          data.triggeredBy === 'admin' ||
          data.triggeredBy === 'member_sync'
            ? data.triggeredBy
            : undefined,
        scheduledAt: typeof data.scheduledAt === 'string' ? data.scheduledAt : undefined,
        createdAt,
      };
    });
    return { logs, uidScoped: true };
  } catch {
    return { logs: null, uidScoped: false };
  }
}
