import { formatBalanceAlertMessage } from '../lib/balanceAlert';
import { formatVnd } from '../lib/format';
import type {
  AdminUserRecord,
  CardTier,
  DirectInboxMessage,
  InterestLogRecord,
  InvestmentRecord,
  PointEntry,
} from '../types';

export const DAILY_INTEREST_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const DAILY_INTEREST_CUTOFF_HOUR = 9;
export const MAX_BALANCE_CAP = 1_000_000_000_000;

/** Tỷ lệ lãi ngày (%) theo hạng thẻ — áp dụng duy nhất trên availableBalance */
export const DAILY_INTEREST_RATES: Record<CardTier, number> = {
  member: 0.2,
  gold: 0.4,
  platinum: 0.8,
  diamond: 1.2,
};

/** Cơ số nguyên phần nghìn (basis points / 1000) để tránh sai số dấu phẩy động */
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

export interface ApplyDailyInterestOptions {
  now?: Date;
  dateKey?: string;
  triggeredBy?: 'cron' | 'admin' | 'member_sync';
  forceBeforeCutoff?: boolean;
}

export interface ApplySingleUserDailyInterestOutcome {
  user: AdminUserRecord;
  result: SingleUserDailyInterestResult;
  notice?: DirectInboxMessage;
  changed: boolean;
}

export interface ApplyBatchDailyInterestOutcome {
  users: AdminUserRecord[];
  notices: DirectInboxMessage[];
  summary: DailyInterestBatchSummary;
  changed: boolean;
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

export function buildInterestTransactionId(dateKey: string): string {
  return `int_${dateKey}`;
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
 * Chốt lãi hàng ngày thuần (deterministic & idempotent) cho 1 hội viên trên trạng thái ứng dụng:
 * - Chỉ áp dụng khi `dailyInterestEnabled === true`.
 * - Chỉ chạy từ 09:00 GMT+7 trở đi (trừ khi `forceBeforeCutoff: true`).
 * - Chống cộng trùng 100% theo khóa `{uid}_{YYYY-MM-DD}`, `lastInterestDate` và `int_{YYYY-MM-DD}`.
 * - Chỉ tính trên `availableBalance` (đồng bộ 1:1 với `points`), tuyệt đối không cộng `lockedProjectBalance`.
 * - Giữ nguyên hạng thẻ nếu `tierLockedByAdmin === true`, ngược lại tự nâng hạng theo số dư mới.
 */
export function applyDailyInterestToUserRecord(
  user: AdminUserRecord,
  options?: ApplyDailyInterestOptions,
): ApplySingleUserDailyInterestOutcome {
  const now = options?.now ?? new Date();
  const vnNow = getVietnamTimeInfo(now);
  const dateKey = options?.dateKey ?? vnNow.dateKey;
  const triggeredBy = options?.triggeredBy ?? 'member_sync';
  const idempotencyKey = buildInterestIdempotencyKey(user.id, dateKey);
  const txId = buildInterestTransactionId(dateKey);

  const rawAvailable =
    typeof user.points === 'number' && Number.isFinite(user.points)
      ? Math.max(0, Math.floor(user.points))
      : typeof user.availableBalance === 'number' && Number.isFinite(user.availableBalance)
        ? Math.max(0, Math.floor(user.availableBalance))
        : 0;

  if (!options?.forceBeforeCutoff && dateKey === vnNow.dateKey && !vnNow.isAfterCutoff) {
    return {
      user,
      changed: false,
      result: {
        uid: user.id,
        dateKey,
        idempotencyKey,
        status: 'before_cutoff',
        baseBalance: rawAvailable,
        rate: 0,
        amount: 0,
        reason: `Chưa đến khung giờ chốt lãi 09:00 (hiện tại ${vnNow.timeLabel} GMT+7).`,
      },
    };
  }

  if (user.dailyInterestEnabled !== true) {
    return {
      user,
      changed: false,
      result: {
        uid: user.id,
        dateKey,
        idempotencyKey,
        status: 'skipped',
        baseBalance: rawAvailable,
        rate: 0,
        amount: 0,
        reason: 'Tài khoản chưa được bật chế độ tự động tính lãi 09:00.',
      },
    };
  }

  const existingLogs = Array.isArray(user.interestLogs) ? user.interestLogs : [];
  const existingLog = existingLogs.find(
    (log) => log.idempotencyKey === idempotencyKey || log.id === idempotencyKey || log.date === dateKey,
  );
  const existingTx = user.history.some((entry) => entry.id === txId);

  if (existingLog || user.lastInterestDate === dateKey || existingTx) {
    return {
      user,
      changed: false,
      result: {
        uid: user.id,
        dateKey,
        idempotencyKey,
        status: 'already_processed',
        tier: existingLog?.tier ?? user.tier ?? getTierForAvailableBalance(rawAvailable),
        baseBalance: existingLog?.baseBalance ?? rawAvailable,
        rate: existingLog?.rate ?? 0,
        amount: existingLog?.amount ?? 0,
        reason: `Kỳ lãi ngày ${dateKey} đã được chốt trước đó.`,
      },
    };
  }

  const storedTier: CardTier | null =
    user.tier === 'member' ||
    user.tier === 'gold' ||
    user.tier === 'platinum' ||
    user.tier === 'diamond'
      ? user.tier
      : null;
  const tierLockedByAdmin = user.tierLockedByAdmin === true && storedTier !== null;

  const calc = computeDailyInterest(rawAvailable, tierLockedByAdmin ? storedTier : null);
  const nextAvailableBalance = Math.min(MAX_BALANCE_CAP, calc.baseBalance + calc.amount);
  const nextTier = tierLockedByAdmin
    ? (storedTier as CardTier)
    : getTierForAvailableBalance(nextAvailableBalance);
  const prevTotalProfit =
    typeof user.totalProfitAccumulated === 'number' && Number.isFinite(user.totalProfitAccumulated)
      ? Math.max(0, Math.floor(user.totalProfitAccumulated))
      : 0;
  const nextTotalProfit = Math.min(MAX_BALANCE_CAP, prevTotalProfit + calc.amount);
  const logStatus: 'paid' | 'skipped' = calc.amount > 0 ? 'paid' : 'skipped';

  const nextLog: InterestLogRecord = {
    id: idempotencyKey,
    userId: user.id,
    idempotencyKey,
    date: dateKey,
    tier: calc.tier,
    baseBalance: calc.baseBalance,
    rate: calc.rate,
    amount: calc.amount,
    status: logStatus,
    triggeredBy,
    scheduledAt: `${dateKey}T09:00:00+07:00`,
    createdAt: now.getTime(),
  };

  let nextHistory = user.history;
  let notice: DirectInboxMessage | undefined;

  if (calc.amount > 0) {
    const txEntry: PointEntry = {
      id: txId,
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
    };
    nextHistory = [txEntry, ...user.history];

    const sms = formatBalanceAlertMessage({
      fullName: user.fullName,
      cards: user.cards,
      phone: user.phone,
      memberCode: user.memberCode,
      userId: user.id,
      deltaVnd: calc.amount,
      newBalanceVnd: nextAvailableBalance,
      date: now,
      refAction: `VINCLUB cong lai 09:00 (${DAILY_INTEREST_TIER_LABELS[calc.tier]} ${calc.rate}%)`,
      seedKey: idempotencyKey,
    });

    notice = {
      id: `dm-interest-${idempotencyKey}`,
      kind: 'notification',
      targetUserId: user.id,
      targetUserName: user.fullName,
      title: sms.title,
      body: sms.body,
      sender: 'VinClub · Lãi định kỳ 09:00',
      createdAt: now.getTime(),
      date: dateKey,
      time: vnNow.timeLabel,
      readByUserIds: [],
    };
  }

  const nextUser: AdminUserRecord = {
    ...user,
    points: nextAvailableBalance,
    availableBalance: nextAvailableBalance,
    tier: nextTier,
    totalProfitAccumulated: nextTotalProfit,
    lastInterestDate: dateKey,
    interestLogs: [nextLog, ...existingLogs],
    history: nextHistory,
  };

  return {
    user: nextUser,
    notice,
    changed: true,
    result: {
      uid: user.id,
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
    },
  };
}

/**
 * Chốt lãi hàng loạt lúc 09:00 (Asia/Ho_Chi_Minh) cho toàn bộ hội viên đang bật tính lãi.
 * Chạy thuần trên trạng thái ứng dụng (không phụ thuộc Firebase), đồng bộ tức thì giữa Admin & User.
 */
export function applyDailyInterestBatch(
  users: AdminUserRecord[],
  options?: ApplyDailyInterestOptions & { userId?: string },
): ApplyBatchDailyInterestOutcome {
  const now = options?.now ?? new Date();
  const vnNow = getVietnamTimeInfo(now);
  const dateKey = options?.dateKey ?? vnNow.dateKey;
  const triggeredBy = options?.triggeredBy ?? 'admin';
  const forceBeforeCutoff = options?.forceBeforeCutoff ?? false;

  const results: SingleUserDailyInterestResult[] = [];
  const notices: DirectInboxMessage[] = [];
  let changed = false;
  let totalEligibleUsers = 0;

  const nextUsers = users.map((u) => {
    if (options?.userId && u.id !== options.userId) return u;
    if (u.dailyInterestEnabled !== true) return u;
    totalEligibleUsers += 1;

    const outcome = applyDailyInterestToUserRecord(u, {
      now,
      dateKey,
      triggeredBy,
      forceBeforeCutoff,
    });
    results.push(outcome.result);
    if (outcome.changed) changed = true;
    if (outcome.notice) notices.push(outcome.notice);
    return outcome.user;
  });

  const creditedCount = results.filter((r) => r.status === 'paid').length;
  const skippedCount = results.filter(
    (r) => r.status === 'skipped' || r.status === 'before_cutoff',
  ).length;
  const alreadyProcessedCount = results.filter((r) => r.status === 'already_processed').length;
  const failedCount = results.filter((r) => r.status === 'failed').length;
  const totalInterestPaid = results.reduce(
    (sum, r) => (r.status === 'paid' ? sum + r.amount : sum),
    0,
  );

  return {
    users: nextUsers,
    notices,
    changed,
    summary: {
      dateKey,
      timezone: DAILY_INTEREST_TIMEZONE,
      executedAt: now.getTime(),
      totalUsers: totalEligibleUsers,
      creditedCount,
      skippedCount,
      alreadyProcessedCount,
      failedCount,
      totalInterestPaid,
      results,
    },
  };
}
