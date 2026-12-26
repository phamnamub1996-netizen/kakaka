import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { formatVnd } from '../lib/format';
import { sanitizeId } from '../lib/firestoreSync';
import {
  getTierForAvailableBalance,
  getVietnamTimeInfo,
} from './dailyInterestService';
import type { AdminUserRecord, InvestmentRecord } from '../types';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;

function parseIsoUtcMs(iso: string): number | null {
  if (!ISO_DATE_RE.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  return Date.UTC(y, m - 1, d);
}

/** Chuyển mốc thời gian sang chuỗi YYYY-MM-DD HH:mm theo múi giờ Việt Nam (GMT+7). */
export function formatVietnamDateTime(date: Date): string {
  const vnMs = date.getTime() + 7 * 3_600_000;
  const vn = new Date(vnMs);
  const y = vn.getUTCFullYear();
  const mo = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const d = String(vn.getUTCDate()).padStart(2, '0');
  const h = String(vn.getUTCHours()).padStart(2, '0');
  const mi = String(vn.getUTCMinutes()).padStart(2, '0');
  return `${y}-${mo}-${d} ${h}:${mi}`;
}

/** Chuyển chuỗi YYYY-MM-DD HH:mm (GMT+7) về mốc Unix epoch ms. */
export function parseVietnamDateTimeMs(str: string): number | null {
  if (!ISO_DATETIME_RE.test(str)) return null;
  const [datePart, timePart] = str.split(' ');
  const [y, mo, d] = datePart.split('-').map(Number);
  const [h, mi] = timePart.split(':').map(Number);
  if (![y, mo, d, h, mi].every(Number.isFinite)) return null;
  return Date.UTC(y, mo - 1, d, h, mi) - 7 * 3_600_000;
}

/**
 * Cộng thêm `minutes` phút tính từ thời điểm hiện tại theo múi giờ Việt Nam (GMT+7).
 * Trả về cả chuỗi `YYYY-MM-DD HH:mm` và mốc mili-giây `maturityAt` chính xác tuyệt đối.
 */
export function addMinutesVietnam(
  minutes: number,
  now: Date = new Date(),
): { startDate: string; startDateTime: string; maturityDate: string; maturityAt: number; durationMinutes: number } {
  const safeMinutes = Number.isFinite(minutes) ? Math.max(1, Math.round(minutes)) : 1;
  const startMs = now.getTime();
  const maturityAt = startMs + safeMinutes * 60_000;
  return {
    startDate: getVietnamTimeInfo(now).dateKey,
    startDateTime: formatVietnamDateTime(now),
    maturityDate: formatVietnamDateTime(new Date(maturityAt)),
    maturityAt,
    durationMinutes: safeMinutes,
  };
}

/**
 * Cộng thêm `days` ngày dương lịch dựa trên ngày hiện tại theo múi giờ Việt Nam (GMT+7).
 * Giữ lại để tương thích ngược với hợp đồng cũ.
 */
export function addDaysVietnamIso(days: number, now: Date = new Date()): string {
  const vn = getVietnamTimeInfo(now);
  const baseMs = parseIsoUtcMs(vn.dateKey) ?? Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const safeDays = Number.isFinite(days) ? Math.max(1, Math.round(days)) : 1;
  const target = new Date(baseMs + safeDays * 86_400_000);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getVietnamDateKey(now: Date = new Date()): string {
  return getVietnamTimeInfo(now).dateKey;
}

export function diffIsoDays(fromIso: string, toIso: string): number {
  const a = parseIsoUtcMs(fromIso);
  const b = parseIsoUtcMs(toIso);
  if (a === null || b === null) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function parseDurationDaysFromText(durationText: string): number {
  const match = String(durationText ?? '').match(/(\d+)/);
  if (!match) return 7;
  const n = Number(match[1]);
  return Number.isFinite(n) && n >= 1 ? Math.round(n) : 7;
}

export function parseDurationMinutesFromText(durationText: string): number {
  const match = String(durationText ?? '').match(/(\d+)/);
  if (!match) return 10;
  const n = Number(match[1]);
  return Number.isFinite(n) && n >= 1 ? Math.round(n) : 10;
}

export function getProjectDurationMinutes(project: {
  durationMinutes?: number;
  durationDays?: number;
  durationText?: string;
}): number {
  if (
    typeof project.durationMinutes === 'number' &&
    Number.isFinite(project.durationMinutes) &&
    project.durationMinutes >= 1
  ) {
    return Math.round(project.durationMinutes);
  }
  if (
    typeof project.durationDays === 'number' &&
    Number.isFinite(project.durationDays) &&
    project.durationDays >= 1
  ) {
    return Math.round(project.durationDays);
  }
  return parseDurationMinutesFromText(project.durationText ?? '');
}

export function computeContractExpectedProfit(amount: number, profitRateNum: number): number {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  const safeRate = Number.isFinite(profitRateNum) ? Math.max(0, profitRateNum) : 0;
  return Math.round((safeAmount * safeRate) / 100);
}

export function buildContractSettlementTxId(investmentId: string): string {
  return `inv_settle_${sanitizeId(investmentId, 'inv')}`;
}

export interface ContractScheduleSnapshot {
  /** Đơn vị kỳ hạn của hợp đồng ('minute' cho gói mới theo phút, 'day' cho hợp đồng cũ). */
  unit: 'minute' | 'day';
  unitLabel: 'phút' | 'ngày';
  durationValue: number;
  elapsedValue: number;
  remainingValue: number;
  durationMinutes: number;
  elapsedMinutes: number;
  remainingMinutes: number;
  durationDays: number;
  elapsedDays: number;
  remainingDays: number;
  progressPercent: number;
  principal: number;
  expectedProfit: number;
  totalMaturityPayout: number;
  dailyProfitEstimate: number;
  accruedProfitSoFar: number;
  todayVn: string;
  isMatured: boolean;
  isCompleted: boolean;
}

/**
 * Tính chính xác tiến độ kỳ hạn (theo phút cho hợp đồng mới, tương thích ngược theo ngày cho hợp đồng cũ),
 * lãi tạm tính và số tiền trả khi đáo hạn khớp 100% với bản hợp đồng đã ký.
 */
export function computeContractSchedule(
  inv: Pick<
    InvestmentRecord,
    'amount' | 'expectedProfit' | 'startDate' | 'maturityDate' | 'durationText' | 'status'
  > & {
    durationMinutes?: number;
    maturityAt?: number;
    signedAt?: number;
  },
  now: Date = new Date(),
): ContractScheduleSnapshot {
  const todayVn = getVietnamTimeInfo(now).dateKey;
  const nowMs = now.getTime();
  const principal = Math.max(0, Math.round(inv.amount));
  const expectedProfit = Math.max(0, Math.round(inv.expectedProfit));
  const totalMaturityPayout = principal + expectedProfit;
  const isCompleted = inv.status === 'completed';

  const isMinuteContract =
    (typeof inv.maturityAt === 'number' && Number.isFinite(inv.maturityAt) && inv.maturityAt > 0) ||
    ISO_DATETIME_RE.test(inv.maturityDate) ||
    (typeof inv.durationMinutes === 'number' && inv.durationMinutes >= 1) ||
    /phút/i.test(inv.durationText ?? '');

  if (isMinuteContract) {
    const parsedMaturityMs =
      typeof inv.maturityAt === 'number' && Number.isFinite(inv.maturityAt) && inv.maturityAt > 0
        ? inv.maturityAt
        : parseVietnamDateTimeMs(inv.maturityDate);
    const durationMinutes =
      typeof inv.durationMinutes === 'number' && Number.isFinite(inv.durationMinutes) && inv.durationMinutes >= 1
        ? Math.round(inv.durationMinutes)
        : parseDurationMinutesFromText(inv.durationText);
    const startMs =
      typeof inv.signedAt === 'number' && Number.isFinite(inv.signedAt) && inv.signedAt > 0
        ? inv.signedAt
        : parsedMaturityMs !== null
          ? parsedMaturityMs - durationMinutes * 60_000
          : nowMs;
    const effectiveMaturityMs = parsedMaturityMs ?? startMs + durationMinutes * 60_000;
    const totalDurationMs = Math.max(60_000, effectiveMaturityMs - startMs);
    const isMatured = !isCompleted && nowMs >= effectiveMaturityMs;

    const elapsedMs = isCompleted || isMatured
      ? totalDurationMs
      : Math.max(0, Math.min(totalDurationMs, nowMs - startMs));
    const remainingMs = isCompleted || isMatured
      ? 0
      : Math.max(0, effectiveMaturityMs - nowMs);

    const elapsedMinutes = isCompleted || isMatured
      ? durationMinutes
      : Math.max(0, Math.min(durationMinutes, Math.floor(elapsedMs / 60_000)));
    const remainingMinutes = isCompleted || isMatured
      ? 0
      : Math.max(1, Math.ceil(remainingMs / 60_000));
    const progressPercent = isCompleted || isMatured
      ? 100
      : Math.max(0, Math.min(99, Math.round((elapsedMs / totalDurationMs) * 100)));
    const perUnitProfit = Math.floor(expectedProfit / durationMinutes);
    const accruedProfitSoFar = isCompleted || isMatured
      ? expectedProfit
      : Math.floor((expectedProfit * elapsedMs) / totalDurationMs);

    return {
      unit: 'minute',
      unitLabel: 'phút',
      durationValue: durationMinutes,
      elapsedValue: elapsedMinutes,
      remainingValue: remainingMinutes,
      durationMinutes,
      elapsedMinutes,
      remainingMinutes,
      durationDays: durationMinutes,
      elapsedDays: elapsedMinutes,
      remainingDays: remainingMinutes,
      progressPercent,
      principal,
      expectedProfit,
      totalMaturityPayout,
      dailyProfitEstimate: perUnitProfit,
      accruedProfitSoFar,
      todayVn,
      isMatured,
      isCompleted,
    };
  }

  const spanFromDates = diffIsoDays(inv.startDate, inv.maturityDate);
  const durationDays =
    spanFromDates >= 1 ? spanFromDates : parseDurationDaysFromText(inv.durationText);

  const hasValidMaturity = ISO_DATE_RE.test(inv.maturityDate);
  const isMatured = !isCompleted && hasValidMaturity && todayVn >= inv.maturityDate;

  const rawElapsed = diffIsoDays(inv.startDate, todayVn);
  const elapsedDays = isCompleted || isMatured
    ? durationDays
    : Math.max(0, Math.min(durationDays, rawElapsed));
  const remainingDays = isCompleted || isMatured
    ? 0
    : Math.max(0, diffIsoDays(todayVn, inv.maturityDate));

  const progressPercent = isCompleted || isMatured
    ? 100
    : Math.max(0, Math.min(100, Math.round((elapsedDays / durationDays) * 100)));

  const dailyProfitEstimate = Math.floor(expectedProfit / durationDays);
  const accruedProfitSoFar = isCompleted || isMatured
    ? expectedProfit
    : Math.floor((expectedProfit * elapsedDays) / durationDays);

  return {
    unit: 'day',
    unitLabel: 'ngày',
    durationValue: durationDays,
    elapsedValue: elapsedDays,
    remainingValue: remainingDays,
    durationMinutes: durationDays * 1440,
    elapsedMinutes: elapsedDays * 1440,
    remainingMinutes: remainingDays * 1440,
    durationDays,
    elapsedDays,
    remainingDays,
    progressPercent,
    principal,
    expectedProfit,
    totalMaturityPayout,
    dailyProfitEstimate,
    accruedProfitSoFar,
    todayVn,
    isMatured,
    isCompleted,
  };
}

export interface ContractSettlementResult {
  uid: string;
  investmentId: string;
  contractCode?: string;
  status: 'settled' | 'already_settled' | 'not_matured' | 'skipped' | 'failed';
  principal: number;
  profit: number;
  totalPayout: number;
  newAvailableBalance?: number;
  reason?: string;
}

export interface ContractAutoPayoutSummary {
  executedAt: number;
  dateKey: string;
  checkedCount: number;
  settledCount: number;
  alreadySettledCount: number;
  notMaturedCount: number;
  failedCount: number;
  totalPrincipalReturned: number;
  totalProfitPaid: number;
  totalPayout: number;
  results: ContractSettlementResult[];
}

/**
 * Tất toán hợp đồng đầu tư nguyên tử (Atomic Firestore Transaction):
 * - Chống cộng trùng 100% qua khóa idempotent `inv_settle_{investmentId}`
 * - Cộng đúng Gốc + Lãi cam kết theo bản hợp đồng vào số dư khả dụng
 * - Tự động giảm vốn khóa dự án, cộng tổng lợi nhuận tích lũy và cập nhật hạng thẻ
 */
export async function settleMaturedContractInFirestore(
  uid: string,
  investmentId: string,
  options?: {
    forceEarlyByAdmin?: boolean;
    triggeredBy?: 'member_auto' | 'admin_auto' | 'admin_manual';
  },
): Promise<ContractSettlementResult> {
  const cleanUid = sanitizeId(uid, 'user');
  const cleanInvId = sanitizeId(investmentId, 'inv');
  const txId = buildContractSettlementTxId(cleanInvId);
  const vn = getVietnamTimeInfo();
  const forceEarly = Boolean(options?.forceEarlyByAdmin);
  const triggeredBy = options?.triggeredBy ?? 'member_auto';

  const userRef = doc(db, 'users', cleanUid);
  const invRef = doc(db, 'users', cleanUid, 'investments', cleanInvId);
  const txRef = doc(db, 'users', cleanUid, 'transactions', txId);

  try {
    return await runTransaction(db, async (tx) => {
      const [userSnap, invSnap, txSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(invRef),
        tx.get(txRef),
      ]);

      if (!userSnap.exists() || !invSnap.exists()) {
        return {
          uid: cleanUid,
          investmentId: cleanInvId,
          status: 'skipped',
          principal: 0,
          profit: 0,
          totalPayout: 0,
          reason: 'not_found',
        };
      }

      const invData = invSnap.data() as Record<string, unknown>;
      const contractCode = String(invData.contractCode ?? cleanInvId);
      const principal = Math.max(
        1,
        Math.round(Number(invData.amount ?? invData.principal ?? 0)),
      );
      const profit = Math.max(
        0,
        Math.round(Number(invData.expectedProfit ?? invData.profit ?? 0)),
      );
      const totalPayout = principal + profit;

      if (invData.status === 'completed' || txSnap.exists()) {
        return {
          uid: cleanUid,
          investmentId: cleanInvId,
          contractCode,
          status: 'already_settled',
          principal,
          profit,
          totalPayout,
        };
      }

      const maturityDate = String(invData.maturityDate ?? '');
      const maturityAt =
        typeof invData.maturityAt === 'number' && Number.isFinite(invData.maturityAt) && invData.maturityAt > 0
          ? invData.maturityAt
          : null;
      const nowDateTimeVn = formatVietnamDateTime(new Date());
      const isMatured =
        (maturityAt !== null && Date.now() >= maturityAt) ||
        (ISO_DATETIME_RE.test(maturityDate) && nowDateTimeVn >= maturityDate) ||
        (ISO_DATE_RE.test(maturityDate) && vn.dateKey >= maturityDate);
      if (!forceEarly && !isMatured) {
        return {
          uid: cleanUid,
          investmentId: cleanInvId,
          contractCode,
          status: 'not_matured',
          principal,
          profit,
          totalPayout,
          reason: `Đáo hạn lúc ${maturityDate}`,
        };
      }

      const userData = userSnap.data() as Record<string, unknown>;
      const currentPoints = Math.max(
        0,
        Math.round(Number(userData.points ?? userData.availableBalance ?? 0)),
      );
      const nextPoints = currentPoints + totalPayout;
      const currentLocked = Math.max(0, Math.round(Number(userData.lockedProjectBalance ?? 0)));
      const nextLocked = Math.max(0, currentLocked - principal);
      const currentTotalProfit = Math.max(
        0,
        Math.round(Number(userData.totalProfitAccumulated ?? 0)),
      );
      const nextTotalProfit = currentTotalProfit + profit;
      const storedTier =
        userData.tier === 'member' ||
        userData.tier === 'gold' ||
        userData.tier === 'platinum' ||
        userData.tier === 'diamond'
          ? userData.tier
          : null;
      const nextTier =
        userData.tierLockedByAdmin === true && storedTier
          ? storedTier
          : getTierForAvailableBalance(nextPoints);
      const settledAt = Date.now();

      const brand = String(invData.brand ?? 'VinClub');
      const projectName = String(invData.projectName ?? 'Gói đầu tư VinClub');
      const profitRateStr = String(invData.profitRateStr ?? '');

      const titlePrefix =
        triggeredBy === 'admin_manual'
          ? 'Tất toán hợp đồng'
          : 'Tự động trả gốc & lãi hợp đồng';

      tx.update(invRef, {
        status: 'completed',
        reconciliationStatus: 'reconciled',
        settledAt,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        id: txId,
        userId: cleanUid,
        txCode: contractCode.slice(0, 40),
        kind: 'other',
        status: 'completed',
        title: `${titlePrefix} ${contractCode}`.slice(0, 160),
        date: vn.dateKey,
        time: vn.timeLabel,
        points: totalPayout,
        vndAmount: totalPayout,
        channel: `${brand} · ${projectName}`.slice(0, 120),
        note: `Trả đúng hợp đồng (${profitRateStr || 'theo kỳ hạn'}): gốc ${formatVnd(principal)} + lãi ${formatVnd(profit)} = +${formatVnd(totalPayout)}`.slice(
          0,
          400,
        ),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        points: nextPoints,
        availableBalance: nextPoints,
        lockedProjectBalance: nextLocked,
        totalProfitAccumulated: nextTotalProfit,
        tier: nextTier,
        lastSettledInvestmentId: cleanInvId,
        updatedAt: serverTimestamp(),
      });

      return {
        uid: cleanUid,
        investmentId: cleanInvId,
        contractCode,
        status: 'settled',
        principal,
        profit,
        totalPayout,
        newAvailableBalance: nextPoints,
      };
    });
  } catch (error) {
    return {
      uid: cleanUid,
      investmentId: cleanInvId,
      status: 'failed',
      principal: 0,
      profit: 0,
      totalPayout: 0,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function autoSettleMaturedContractsForUser(
  uid: string,
  investments: InvestmentRecord[],
  triggeredBy: 'member_auto' | 'admin_auto' = 'member_auto',
): Promise<ContractAutoPayoutSummary> {
  const vn = getVietnamTimeInfo();
  const matured = investments.filter(
    (inv) => inv.status === 'active' && computeContractSchedule(inv).isMatured,
  );

  const results: ContractSettlementResult[] = [];
  for (const inv of matured) {
    const res = await settleMaturedContractInFirestore(uid, inv.id, {
      forceEarlyByAdmin: false,
      triggeredBy,
    });
    results.push(res);
  }

  return buildSummary(vn.dateKey, investments.filter((i) => i.status === 'active').length, results);
}

export async function autoSettleMaturedContractsForUsers(
  users: AdminUserRecord[],
): Promise<ContractAutoPayoutSummary> {
  const vn = getVietnamTimeInfo();
  const results: ContractSettlementResult[] = [];
  let activeChecked = 0;

  for (const user of users) {
    const activeInvs = user.investments.filter((inv) => inv.status === 'active');
    activeChecked += activeInvs.length;
    for (const inv of activeInvs) {
      if (!computeContractSchedule(inv).isMatured) continue;
      const res = await settleMaturedContractInFirestore(user.id, inv.id, {
        forceEarlyByAdmin: false,
        triggeredBy: 'admin_auto',
      });
      results.push(res);
    }
  }

  return buildSummary(vn.dateKey, activeChecked, results);
}

function buildSummary(
  dateKey: string,
  checkedCount: number,
  results: ContractSettlementResult[],
): ContractAutoPayoutSummary {
  let settledCount = 0;
  let alreadySettledCount = 0;
  let notMaturedCount = 0;
  let failedCount = 0;
  let totalPrincipalReturned = 0;
  let totalProfitPaid = 0;

  for (const r of results) {
    if (r.status === 'settled') {
      settledCount += 1;
      totalPrincipalReturned += r.principal;
      totalProfitPaid += r.profit;
    } else if (r.status === 'already_settled') {
      alreadySettledCount += 1;
    } else if (r.status === 'not_matured') {
      notMaturedCount += 1;
    } else if (r.status === 'failed') {
      failedCount += 1;
    }
  }

  return {
    executedAt: Date.now(),
    dateKey,
    checkedCount,
    settledCount,
    alreadySettledCount,
    notMaturedCount,
    failedCount,
    totalPrincipalReturned,
    totalProfitPaid,
    totalPayout: totalPrincipalReturned + totalProfitPaid,
    results,
  };
}
