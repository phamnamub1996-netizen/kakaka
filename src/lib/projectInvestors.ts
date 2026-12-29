import type { InvestmentProject, InvestmentRecord } from '../types';
import { initials as getInitials } from './format';

export interface ProjectContributionEntry {
  id: string;
  code: string;
  investorName: string;
  initials: string;
  amount: number;
  timestampMs: number;
  isCurrentUser?: boolean;
}

export interface ProjectCapitalMetrics {
  targetCapital: number;
  totalRaised: number;
  remainingCapital: number;
  progressPercent: number;
  isFullQuota: boolean;
  contributions: ProjectContributionEntry[];
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const SEEDED_INVESTOR_NAMES = [
  'Minh Nhật',
  'Thu Hà',
  'Quốc Tuấn',
  'Phương Thảo',
  'Đức Khang',
  'Hoàng Nam',
  'Lan Anh',
  'Việt Anh',
  'Gia Bảo',
  'Thanh Trúc',
  'Khánh Linh',
  'Hải Đăng',
  'Tuấn Kiệt',
  'Ngọc Bích',
  'Anh Khoa',
  'Bảo Châu',
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function normalizeDisplayInitials(name: string, fallbackCode: string): string {
  const fromName = getInitials(name).toUpperCase().replace(/[^A-ZĐ]/g, '');
  if (fromName.length >= 2) return fromName.slice(0, 2);
  const rawCode = fallbackCode.replace(/^VC-/, '').replace(/[^A-Z0-9]/g, '');
  return (rawCode.slice(0, 2) || 'NĐ').toUpperCase();
}

function buildDeterministicCode(rng: () => number, usedCodes: Set<string>): string {
  for (let attempt = 0; attempt < 64; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
    }
    const candidate = `VC-${suffix}`;
    if (!usedCodes.has(candidate)) {
      usedCodes.add(candidate);
      return candidate;
    }
  }
  const fallback = `VC-${(Date.now().toString(36).toUpperCase() + Math.floor(rng() * 100)).slice(-6)}`;
  usedCodes.add(fallback);
  return fallback;
}

/** Tạo mã đóng góp duy nhất chuẩn VC-XXXXXX (không trùng lặp với danh sách hiện có). */
export function generateUniqueContributionCode(existingCodes: Iterable<string> = []): string {
  const used = new Set<string>();
  for (const code of existingCodes) {
    if (code) used.add(code.trim().toUpperCase());
  }

  for (let attempt = 0; attempt < 64; attempt += 1) {
    let suffix = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      for (let i = 0; i < 6; i += 1) {
        suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
      }
    } else {
      for (let i = 0; i < 6; i += 1) {
        suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
    }
    const candidate = `VC-${suffix}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }

  return `VC-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

/** Định dạng gọn tiền tệ Việt Nam: nghìn tỷ / tỷ / triệu / đ. */
export function formatCompactVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  const trimDecimal = (val: number) =>
    val
      .toFixed(val >= 100 ? 0 : val >= 10 ? 1 : 2)
      .replace(/\.0+$|(\.\d*[1-9])0+$/, '$1')
      .replace('.', ',');

  if (safe >= 1_000_000_000_000) {
    return `${trimDecimal(safe / 1_000_000_000_000)} nghìn tỷ`;
  }
  if (safe >= 1_000_000_000) {
    return `${trimDecimal(safe / 1_000_000_000)} tỷ`;
  }
  if (safe >= 1_000_000) {
    return `${trimDecimal(safe / 1_000_000)} triệu`;
  }
  return `${safe.toLocaleString('vi-VN')} đ`;
}

/** Định dạng thời gian tương đối tiếng Việt. */
export function formatRelativeTimeVi(timestampMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 45) return 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} ngày trước`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return `${diffMonth} tháng trước`;
  return `${Math.floor(diffMonth / 12)} năm trước`;
}

function roundToNiceStep(value: number, step: number): number {
  return Math.max(step, Math.round(value / step) * step);
}

/** Tính quy mô gói vốn mục tiêu nhất quán với mức tối thiểu và tối đa của dự án. */
export function resolveProjectTargetCapital(project: InvestmentProject): number {
  const minRaw = Math.max(1, Math.round(project.minInvestmentRaw || 1));
  const maxRaw = Math.max(minRaw, Math.round(project.maxInvestmentRaw || minRaw * 50));

  if (
    typeof project.targetCapitalRaw === 'number' &&
    Number.isFinite(project.targetCapitalRaw) &&
    project.targetCapitalRaw >= minRaw
  ) {
    return Math.round(project.targetCapitalRaw);
  }

  const rawTarget = Math.max(maxRaw * 10, minRaw * 100);
  if (rawTarget >= 1_000_000_000) {
    return roundToNiceStep(rawTarget, 1_000_000_000);
  }
  if (rawTarget >= 100_000_000) {
    return roundToNiceStep(rawTarget, 100_000_000);
  }
  return roundToNiceStep(rawTarget, 10_000_000);
}

/**
 * Tổng hợp nhất quán tổng vốn đã huy động, tiến độ %, số nhà đầu tư
 * và danh sách lượt góp vốn (mỗi dòng có mã VC-XXXXXX duy nhất và số tiền >= minInvestmentRaw).
 */
export function deriveProjectCapitalMetrics(
  project: InvestmentProject,
  memberInvestments: InvestmentRecord[] = [],
  memberName = 'Hội viên VinClub',
  nowMs = Date.now(),
): ProjectCapitalMetrics {
  const minRaw = Math.max(1, Math.round(project.minInvestmentRaw || 1));
  const maxRaw = Math.max(minRaw, Math.round(project.maxInvestmentRaw || minRaw * 50));
  const targetCapital = resolveProjectTargetCapital(project);
  const basePercent = Math.min(100, Math.max(1, Math.round(project.progressPercent || 1)));

  const rng = createSeededRng(hashString(`${project.id}:${minRaw}:${basePercent}`));
  const usedCodes = new Set<string>();
  const usedNames = new Set<string>();

  // Các khoản góp vốn thực tế của hội viên khớp đúng dự án
  const realRecords = memberInvestments
    .filter((inv) => inv.projectId === project.id && Number.isFinite(inv.amount) && inv.amount > 0)
    .sort((a, b) => (b.signedAt || 0) - (a.signedAt || 0));

  const realContributions: ProjectContributionEntry[] = realRecords.map((inv, idx) => {
    const rawCode = (inv.contractCode || '').trim().toUpperCase();
    const isValidVcFormat = /^VC-[A-Z0-9]{6}$/.test(rawCode);
    const code =
      isValidVcFormat && !usedCodes.has(rawCode)
        ? (usedCodes.add(rawCode), rawCode)
        : buildDeterministicCode(createSeededRng(hashString(`${inv.id}:${idx}`)), usedCodes);
    const cleanName = memberName.trim() || 'Hội viên VinClub';
    return {
      id: `real-${inv.id}`,
      code,
      investorName: cleanName,
      initials: normalizeDisplayInitials(cleanName, code),
      amount: Math.round(inv.amount),
      timestampMs: Number.isFinite(inv.signedAt) && inv.signedAt > 0 ? inv.signedAt : nowMs,
      isCurrentUser: true,
    };
  });

  // Lịch sử các lượt góp vốn mẫu đồng bộ toán học (100% >= minInvestmentRaw, mã duy nhất)
  const seededCount = 10;
  const stepUnit =
    minRaw >= 100_000_000 ? 10_000_000 : minRaw >= 20_000_000 ? 5_000_000 : 1_000_000;
  const relativeOffsetsMs = [
    12 * 60 * 1000,
    47 * 60 * 1000,
    2 * 60 * 60 * 1000,
    6 * 60 * 60 * 1000,
    18 * 60 * 60 * 1000,
    2 * 24 * 60 * 60 * 1000,
    5 * 24 * 60 * 60 * 1000,
    14 * 24 * 60 * 60 * 1000,
    38 * 24 * 60 * 60 * 1000,
    66 * 24 * 60 * 60 * 1000,
  ];

  const namePoolStart = hashString(project.id) % SEEDED_INVESTOR_NAMES.length;
  const seededEntries: ProjectContributionEntry[] = [];

  for (let i = 0; i < seededCount; i += 1) {
    const code = buildDeterministicCode(rng, usedCodes);
    let pickedName = SEEDED_INVESTOR_NAMES[(namePoolStart + i) % SEEDED_INVESTOR_NAMES.length];
    if (usedNames.has(pickedName)) {
      pickedName = `${pickedName} ${i + 1}`;
    }
    usedNames.add(pickedName);

    const multiplier = 1 + rng() * 1.4; // 1.0x .. 2.4x mức tối thiểu
    const rawAmount = Math.min(maxRaw, Math.max(minRaw, minRaw * multiplier));
    const amount = Math.max(minRaw, Math.min(maxRaw, roundToNiceStep(rawAmount, stepUnit)));

    seededEntries.push({
      id: `seed-${project.id}-${i}`,
      code,
      investorName: pickedName,
      initials: normalizeDisplayInitials(pickedName, code),
      amount,
      timestampMs: nowMs - relativeOffsetsMs[i],
    });
  }

  // Tính tổng vốn nền khớp tiến độ % và quy mô gói (luôn >= minRaw)
  const targetRaisedFromPct = Math.round((targetCapital * basePercent) / 100);
  const seededRaisedTotal = Math.max(minRaw, Math.min(targetCapital, targetRaisedFromPct));

  const realRaisedSum = realContributions.reduce((sum, entry) => sum + entry.amount, 0);
  const totalRaised = seededRaisedTotal + realRaisedSum;
  const remainingCapital = Math.max(0, targetCapital - totalRaised);
  const progressPercent = Math.min(100, Math.max(1, Math.round((totalRaised / targetCapital) * 100)));
  const isFullQuota = totalRaised >= targetCapital || remainingCapital < minRaw;

  // Ưu tiên lượt góp vốn mới của hội viên hiện tại ở đầu danh sách xoay vòng
  const contributions = [...realContributions, ...seededEntries];

  return {
    targetCapital,
    totalRaised,
    remainingCapital,
    progressPercent,
    isFullQuota,
    contributions,
  };
}
