import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  firestoreDocToInterestLog,
  firestoreDocToInvestment,
} from '../lib/firestoreSync';
import {
  computeLockedProjectBalance,
  DAILY_INTEREST_TIER_LABELS,
  getTierForAvailableBalance,
} from './dailyInterestService';
import type {
  CardTier,
  InterestLogRecord,
  InvestmentBrand,
  InvestmentRecord,
} from '../types';

export type ProfitHistoryStatus = 'paid' | 'accruing' | 'reinvested';
export type ProfitHistoryFilter =
  | 'all'
  | 'investment'
  | 'daily_interest'
  | ProfitHistoryStatus;

export interface ProfitHistoryItem {
  id: string;
  source: 'investment' | 'daily_interest';
  packageName: string;
  brand: InvestmentBrand | 'Đặc quyền hội viên';
  periodLabel: string;
  dateIso: string;
  principal: number;
  profitAmount: number;
  profitPercent: number;
  status: ProfitHistoryStatus;
  bonusEngagementPoints: number;
  contractCode: string;
  reconciliationCode: string;
  paymentChannel: string;
  note: string;
  isSimulated: boolean;
  tier?: CardTier;
  idempotencyKey?: string;
  triggeredBy?: string;
}

export interface ProfitHistorySummary {
  items: ProfitHistoryItem[];
  totalCumulativeProfit: number;
  latestCycleProfit: number;
  latestCycleLabel: string;
  activePackageCount: number;
  dailyInterestCount: number;
  dailyInterestTotal: number;
  isSimulated: boolean;
  isEmpty: boolean;
  uidScoped: boolean;
}

export interface UidScopedWalletSnapshot {
  uidScoped: boolean;
  availableBalance: number;
  lockedProjectBalance: number;
  totalProfitAccumulated: number;
  lastInterestDate: string | null;
  tier: CardTier;
  investments: InvestmentRecord[];
  interestLogs: InterestLogRecord[];
}

export const PROFIT_STATUS_META: Record<
  ProfitHistoryStatus,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    description: string;
  }
> = {
  paid: {
    label: 'Đã chi trả',
    shortLabel: 'Đã chi trả',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    description: 'Lợi nhuận đã ghi nhận và cộng trực tiếp vào số dư VNĐ của bạn.',
  },
  accruing: {
    label: 'Đang tích lũy',
    shortLabel: 'Đang tích lũy',
    badgeClass: 'bg-sky-50 text-brand-deep border-brand/20',
    description: 'Gói đầu tư đang hiệu lực và ghi nhận lợi nhuận theo chu kỳ.',
  },
  reinvested: {
    label: 'Tái đầu tư',
    shortLabel: 'Tái đầu tư',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    description: 'Lợi nhuận kỳ trước được gộp tái đầu tư tiếp nối chu kỳ mới.',
  },
};

export const PROFIT_FILTER_OPTIONS: { id: ProfitHistoryFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'investment', label: 'Đầu tư dự án' },
  { id: 'daily_interest', label: 'Lãi định kỳ' },
  { id: 'paid', label: 'Đã chi trả' },
  { id: 'accruing', label: 'Đang tích lũy' },
];



function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Xuất bảng lịch sử lợi nhuận gộp thành tệp Excel (.csv chuẩn UTF-8 BOM hiển thị chuẩn tiếng Việt). */
export function exportProfitHistoryToExcelCsv(items: ProfitHistoryItem[]): boolean {
  if (typeof window === 'undefined' || items.length === 0) return false;
  const headers = [
    'STT',
    'Ngày',
    'Loại nguồn',
    'Hạng mục',
    'Số vốn / Số dư (VNĐ)',
    'Tỷ lệ (%)',
    'Lợi nhuận (VNĐ)',
    'Trạng thái',
    'Mã đối soát',
  ];

  const rows = items.map((item, idx) => [
    idx + 1,
    formatDateVi(item.dateIso),
    item.source === 'daily_interest' ? 'Lãi định kỳ' : 'Đầu tư dự án',
    item.packageName,
    item.principal,
    `${item.profitPercent.toFixed(1).replace('.', ',')}%`,
    item.profitAmount,
    PROFIT_STATUS_META[item.status].label,
    item.reconciliationCode,
  ]);

  const totalProfit = items.reduce((sum, item) => sum + item.profitAmount, 0);
  const summaryRow = ['', '', '', 'TỔNG CỘNG', '', '', totalProfit, `${items.length} dòng`, ''];

  const csvContent =
    '\uFEFF' +
    [headers, ...rows, summaryRow]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const todayStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `lich-su-loi-nhuan-vinclub-${todayStr}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

function parsePercent(rateText: string, principal: number, profit: number): number {
  const parsed = parseFloat(rateText.replace(',', '.'));
  if (Number.isFinite(parsed) && parsed > 0) return Number(parsed.toFixed(2));
  if (principal > 0) return Number(((profit / principal) * 100).toFixed(2));
  return 0;
}

function formatPeriodFromIso(iso: string): string {
  if (!iso || iso.length < 7) return 'Kỳ hiện tại';
  const year = iso.slice(0, 4);
  const month = Number(iso.slice(5, 7));
  return Number.isFinite(month) && month >= 1 && month <= 12
    ? `Kỳ T${String(month).padStart(2, '0')}/${year}`
    : 'Kỳ hiện tại';
}

function formatDateVi(iso: string): string {
  if (!iso || iso.length < 10) return iso || 'Hôm nay';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

function mapInvestmentRecordToProfitItem(inv: InvestmentRecord): ProfitHistoryItem {
  const normalizedTerms = (inv.paymentTerms || '').toLowerCase();
  const status: ProfitHistoryStatus =
    inv.status === 'completed'
      ? 'paid'
      : normalizedTerms.includes('tái đầu tư')
        ? 'reinvested'
        : 'accruing';

  const effectiveDate =
    inv.status === 'completed' && inv.maturityDate ? inv.maturityDate : inv.startDate;
  const profitPercent = parsePercent(inv.profitRateStr, inv.amount, inv.expectedProfit);
  const bonusEngagementPoints = Math.max(20, Math.round(inv.amount / 500_000) * 5);

  const paymentChannel =
    inv.paymentMethod === 'bank'
      ? 'Đối soát chuyển khoản ngân hàng'
      : inv.paymentMethod === 'wallet'
        ? 'Ví điện tử liên kết'
        : 'Số dư VNĐ tài khoản VinClub';

  return {
    id: `profit-${inv.id}`,
    source: 'investment',
    packageName: inv.projectName,
    brand: inv.brand,
    periodLabel: `${formatPeriodFromIso(effectiveDate)} · ${inv.durationText}`,
    dateIso: effectiveDate,
    principal: inv.amount,
    profitAmount: inv.expectedProfit,
    profitPercent,
    status,
    bonusEngagementPoints,
    contractCode: inv.contractCode,
    reconciliationCode: inv.reconciliationCode,
    paymentChannel,
    note: inv.paymentTerms || 'Ghi nhận theo hợp đồng điện tử đã ký trên hệ thống VinClub.',
    isSimulated: false,
  };
}

function mapInterestLogToProfitItem(log: InterestLogRecord): ProfitHistoryItem {
  const tierLabel = DAILY_INTEREST_TIER_LABELS[log.tier] ?? 'Member';

  return {
    id: `interest-${log.id}`,
    source: 'daily_interest',
    packageName: `Lợi nhuận tích lũy · Hạng ${tierLabel}`,
    brand: 'Đặc quyền hội viên',
    periodLabel: `Kỳ ngày ${formatDateVi(log.date)}`,
    dateIso: log.date,
    principal: log.baseBalance,
    profitAmount: log.amount,
    profitPercent: log.rate,
    status: 'paid',
    bonusEngagementPoints: 0,
    contractCode: `LN-${log.date.replace(/-/g, '')}`,
    reconciliationCode: `DS-${log.date.replace(/-/g, '')}`,
    paymentChannel: 'Cộng trực tiếp số dư VNĐ VinClub',
    note: 'Lợi nhuận tích lũy định kỳ theo hạng thẻ hội viên VinClub.',
    isSimulated: false,
    tier: log.tier,
    idempotencyKey: log.idempotencyKey,
    triggeredBy: log.triggeredBy,
  };
}

export interface BuildProfitHistoryOptions {
  uidScoped?: boolean;
  interestLogs?: InterestLogRecord[];
  totalProfitAccumulated?: number;
}

/**
 * Tổng hợp KPI & lịch sử lợi nhuận từ dữ liệu Firebase thật (`investments` + `interest_logs`).
 * Khi người dùng mới chưa có dữ liệu, trả về trạng thái trống (`isEmpty: true`, `items: []`).
 */
export function buildProfitHistorySummary(
  investments: InvestmentRecord[],
  uidScopedOrOptions: boolean | BuildProfitHistoryOptions = false,
): ProfitHistorySummary {
  const opts: BuildProfitHistoryOptions =
    typeof uidScopedOrOptions === 'boolean'
      ? { uidScoped: uidScopedOrOptions }
      : uidScopedOrOptions;

  const uidScoped = Boolean(opts.uidScoped);
  const interestLogs = opts.interestLogs ?? [];

  const paidInterestLogs = interestLogs.filter((l) => l.status === 'paid' && l.amount > 0);
  const interestItems = paidInterestLogs.map(mapInterestLogToProfitItem);
  const investmentItems = investments.map(mapInvestmentRecordToProfitItem);

  const realItems = [...interestItems, ...investmentItems].sort((a, b) =>
    b.dateIso.localeCompare(a.dateIso),
  );

  if (realItems.length === 0) {
    return {
      items: [],
      totalCumulativeProfit: Math.max(0, Math.floor(opts.totalProfitAccumulated ?? 0)),
      latestCycleProfit: 0,
      latestCycleLabel: 'Chưa có lịch sử',
      activePackageCount: 0,
      dailyInterestCount: 0,
      dailyInterestTotal: 0,
      isSimulated: false,
      isEmpty: true,
      uidScoped,
    };
  }

  const computedTotal = realItems.reduce((sum, item) => sum + item.profitAmount, 0);
  const totalCumulativeProfit = Math.max(
    computedTotal,
    Math.max(0, Math.floor(opts.totalProfitAccumulated ?? 0)),
  );
  const latest = realItems[0];
  const activePackageCount = investmentItems.filter(
    (item) => item.status === 'accruing' || item.status === 'reinvested',
  ).length;
  const dailyInterestTotal = interestItems.reduce((sum, item) => sum + item.profitAmount, 0);

  return {
    items: realItems,
    totalCumulativeProfit,
    latestCycleProfit: latest?.profitAmount ?? 0,
    latestCycleLabel: latest?.periodLabel ?? 'Kỳ gần nhất',
    activePackageCount,
    dailyInterestCount: interestItems.length,
    dailyInterestTotal,
    isSimulated: false,
    isEmpty: false,
    uidScoped,
  };
}

/**
 * Đọc bổ sung lịch sử đầu tư từ Firestore với rào chắn chặt theo `auth.currentUser.uid`.
 */
export async function fetchUidScopedInvestments(
  requestedUid: string | null | undefined,
): Promise<{ records: InvestmentRecord[] | null; uidScoped: boolean }> {
  const authedUid = auth.currentUser?.uid ?? null;
  if (!requestedUid || !authedUid || requestedUid !== authedUid) {
    return { records: null, uidScoped: false };
  }

  try {
    const colRef = collection(db, 'users', authedUid, 'investments');
    const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc'), limit(50)));
    const records = snap.docs.map((docSnap) =>
      firestoreDocToInvestment(docSnap.id, docSnap.data() as Record<string, unknown>),
    );
    return { records, uidScoped: true };
  } catch {
    return { records: null, uidScoped: false };
  }
}

/**
 * Đọc trọn bộ số dư khả dụng, vốn khóa gói dự án, lãi lũy kế, hợp đồng và nhật ký lãi 09:00
 * trực tiếp từ Firestore theo `auth.currentUser.uid` (chặn tuyệt đối đọc chéo uid).
 */
export async function fetchUidScopedWalletSnapshot(
  requestedUid: string | null | undefined,
): Promise<UidScopedWalletSnapshot | null> {
  const authedUid = auth.currentUser?.uid ?? null;
  if (!requestedUid || !authedUid || requestedUid !== authedUid) {
    return null;
  }

  try {
    const [userSnap, invSnap, logSnap] = await Promise.all([
      getDoc(doc(db, 'users', authedUid)),
      getDocs(query(collection(db, 'users', authedUid, 'investments'), orderBy('createdAt', 'desc'), limit(50))),
      getDocs(query(collection(db, 'users', authedUid, 'interest_logs'), orderBy('createdAt', 'desc'), limit(60))),
    ]);

    const userData = (userSnap.exists() ? userSnap.data() : {}) as Record<string, unknown>;
    const investments = invSnap.docs.map((d) =>
      firestoreDocToInvestment(d.id, d.data() as Record<string, unknown>),
    );
    const interestLogs = logSnap.docs.map((d) =>
      firestoreDocToInterestLog(d.id, d.data() as Record<string, unknown>, authedUid),
    );

    const availableBalance =
      typeof userData.availableBalance === 'number' && Number.isFinite(userData.availableBalance)
        ? Math.max(0, Math.floor(userData.availableBalance))
        : typeof userData.points === 'number' && Number.isFinite(userData.points)
          ? Math.max(0, Math.floor(userData.points))
          : 0;

    const lockedFromInvestments = computeLockedProjectBalance(investments);
    const lockedProjectBalance =
      lockedFromInvestments > 0
        ? lockedFromInvestments
        : typeof userData.lockedProjectBalance === 'number' && Number.isFinite(userData.lockedProjectBalance)
          ? Math.max(0, Math.floor(userData.lockedProjectBalance))
          : 0;

    const totalProfitAccumulated =
      typeof userData.totalProfitAccumulated === 'number' &&
      Number.isFinite(userData.totalProfitAccumulated)
        ? Math.max(0, Math.floor(userData.totalProfitAccumulated))
        : interestLogs.filter((l) => l.status === 'paid').reduce((s, l) => s + l.amount, 0);

    const lastInterestDate =
      typeof userData.lastInterestDate === 'string' && userData.lastInterestDate.length === 10
        ? userData.lastInterestDate
        : interestLogs[0]?.date ?? null;

    const rawTier = userData.tier;
    const tier: CardTier =
      rawTier === 'diamond' || rawTier === 'platinum' || rawTier === 'gold' || rawTier === 'member'
        ? rawTier
        : getTierForAvailableBalance(availableBalance);

    return {
      uidScoped: true,
      availableBalance,
      lockedProjectBalance,
      totalProfitAccumulated,
      lastInterestDate,
      tier,
      investments,
      interestLogs,
    };
  } catch {
    return null;
  }
}
