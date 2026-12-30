import type { InvestmentProject } from '../types';
import { AUTO_CLOSE_DURATION_MS } from './projectSchedule';

export interface BulkProjectUpdatePatch {
  isOpen?: boolean;
  profitRateNum?: number;
  durationMinutes?: number;
  minInvestmentRaw?: number;
  maxInvestmentRaw?: number;
  progressPercent?: number;
  location?: string;
  projectValuation?: string;
  paymentTerms?: string;
}

export interface BulkValidationResult {
  ok: boolean;
  error?: string;
}

function formatProfitRate(rateNum: number): string {
  const clean = Math.round(rateNum * 100) / 100;
  return `${String(clean).replace('.', ',')}%`;
}

function formatMinInvestment(vnd: number): string {
  if (vnd >= 1_000_000_000) {
    const ty = Math.round((vnd / 1_000_000_000) * 100) / 100;
    return `${String(ty).replace('.', ',')} Tỷ`;
  }
  if (vnd >= 1_000_000) {
    const tr = Math.round((vnd / 1_000_000) * 100) / 100;
    return `${String(tr).replace('.', ',')} Triệu`;
  }
  return new Intl.NumberFormat('vi-VN').format(Math.round(vnd));
}

function syncBadgeStatus(badge: string | undefined, brand: string, isOpen: boolean): string {
  const nextLabel = isOpen ? 'ĐANG MỞ ĐẦU TƯ' : 'TẠM ĐÓNG';
  const trimmed = (badge || '').trim();
  if (!trimmed) {
    return `${nextLabel} • ${brand.toUpperCase()}`;
  }
  if (/^(?:ĐANG MỞ ĐẦU TƯ|TẠM ĐÓNG)(?=\s|•|$)/iu.test(trimmed)) {
    return trimmed.replace(/^(?:ĐANG MỞ ĐẦU TƯ|TẠM ĐÓNG)(?=\s|•|$)/iu, nextLabel);
  }
  return `${nextLabel} • ${trimmed}`;
}

export function validateBulkProjectPatch(patch: BulkProjectUpdatePatch): BulkValidationResult {
  const hasAny =
    patch.isOpen !== undefined ||
    patch.profitRateNum !== undefined ||
    patch.durationMinutes !== undefined ||
    patch.minInvestmentRaw !== undefined ||
    patch.maxInvestmentRaw !== undefined ||
    patch.progressPercent !== undefined ||
    (patch.location !== undefined && patch.location.trim().length > 0) ||
    (patch.projectValuation !== undefined && patch.projectValuation.trim().length > 0) ||
    (patch.paymentTerms !== undefined && patch.paymentTerms.trim().length > 0);

  if (!hasAny) {
    return { ok: false, error: 'Vui lòng chọn ít nhất 1 thông tin cần cập nhật hàng loạt.' };
  }

  if (
    patch.profitRateNum !== undefined &&
    (!Number.isFinite(patch.profitRateNum) || patch.profitRateNum <= 0 || patch.profitRateNum > 1000)
  ) {
    return { ok: false, error: 'Lợi nhuận/lãi suất (%) phải nằm trong khoảng 0.01% – 1000%.' };
  }

  if (
    patch.durationMinutes !== undefined &&
    (!Number.isFinite(patch.durationMinutes) ||
      patch.durationMinutes < 1 ||
      patch.durationMinutes > 525_600)
  ) {
    return { ok: false, error: 'Kỳ hạn (phút) phải từ 1 đến 525.600 phút.' };
  }

  if (
    patch.minInvestmentRaw !== undefined &&
    (!Number.isFinite(patch.minInvestmentRaw) || patch.minInvestmentRaw <= 0)
  ) {
    return { ok: false, error: 'Số tiền đầu tư tối thiểu phải lớn hơn 0.' };
  }

  if (
    patch.maxInvestmentRaw !== undefined &&
    (!Number.isFinite(patch.maxInvestmentRaw) || patch.maxInvestmentRaw <= 0)
  ) {
    return { ok: false, error: 'Số tiền đầu tư tối đa phải lớn hơn 0.' };
  }

  if (
    patch.minInvestmentRaw !== undefined &&
    patch.maxInvestmentRaw !== undefined &&
    patch.maxInvestmentRaw < patch.minInvestmentRaw
  ) {
    return {
      ok: false,
      error: 'Số tiền đầu tư tối đa phải lớn hơn hoặc bằng số tiền tối thiểu.',
    };
  }

  if (
    patch.progressPercent !== undefined &&
    (!Number.isFinite(patch.progressPercent) ||
      patch.progressPercent < 1 ||
      patch.progressPercent > 100)
  ) {
    return { ok: false, error: 'Tiến độ huy động (%) phải từ 1 đến 100.' };
  }

  return { ok: true };
}

export function applyBulkToggleToProjects(
  projects: InvestmentProject[],
  projectStatuses: Record<string, boolean>,
  projectIds: string[],
  isOpen: boolean,
  nowMs = Date.now(),
): {
  projects: InvestmentProject[];
  projectStatuses: Record<string, boolean>;
  updatedCount: number;
} {
  const idSet = new Set(projectIds);
  const nextStatuses: Record<string, boolean> = { ...projectStatuses };
  let updatedCount = 0;

  const nextProjects = projects.map((p) => {
    if (!idSet.has(p.id)) return p;
    updatedCount += 1;
    nextStatuses[p.id] = isOpen;
    return {
      ...p,
      isOpen,
      badge: syncBadgeStatus(p.badge, p.brand, isOpen),
      scheduledOpenAt: null,
      openedAt: isOpen ? nowMs : p.openedAt ?? null,
      autoCloseAt: isOpen ? nowMs + AUTO_CLOSE_DURATION_MS : null,
      lastAutoEventKey: isOpen
        ? `bulk_open_${p.id}_${Math.floor(nowMs / 1000)}`
        : p.lastAutoEventKey,
    };
  });

  return { projects: nextProjects, projectStatuses: nextStatuses, updatedCount };
}

export function applyBulkUpdateToProjects(
  projects: InvestmentProject[],
  projectStatuses: Record<string, boolean>,
  projectIds: string[],
  patch: BulkProjectUpdatePatch,
  nowMs = Date.now(),
): {
  projects: InvestmentProject[];
  projectStatuses: Record<string, boolean>;
  updatedCount: number;
} {
  const idSet = new Set(projectIds);
  const nextStatuses: Record<string, boolean> = { ...projectStatuses };
  let updatedCount = 0;

  const nextProjects = projects.map((p) => {
    if (!idSet.has(p.id)) return p;
    updatedCount += 1;

    const nextProfitRateNum =
      patch.profitRateNum !== undefined
        ? Math.round(patch.profitRateNum * 100) / 100
        : p.profitRateNum;
    const nextProfitRate =
      patch.profitRateNum !== undefined
        ? formatProfitRate(Math.round(patch.profitRateNum * 100) / 100)
        : p.profitRate;

    const prevMinutes = Math.max(1, Math.round(p.durationMinutes ?? p.durationDays ?? 10));
    const nextDurationMinutes =
      patch.durationMinutes !== undefined ? Math.round(patch.durationMinutes) : prevMinutes;
    const nextDurationText =
      patch.durationMinutes !== undefined ? `${nextDurationMinutes} phút` : p.durationText;

    const nextMin =
      patch.minInvestmentRaw !== undefined
        ? Math.round(patch.minInvestmentRaw)
        : p.minInvestmentRaw;
    const rawMax =
      patch.maxInvestmentRaw !== undefined
        ? Math.round(patch.maxInvestmentRaw)
        : p.maxInvestmentRaw;
    const nextMax = Math.max(nextMin, rawMax);

    const nextProgress =
      patch.progressPercent !== undefined
        ? Math.max(1, Math.min(100, Math.round(patch.progressPercent)))
        : p.progressPercent;

    const nextLocation =
      patch.location !== undefined && patch.location.trim().length > 0
        ? patch.location.trim()
        : p.location;

    const nextValuation =
      patch.projectValuation !== undefined && patch.projectValuation.trim().length > 0
        ? patch.projectValuation.trim()
        : p.projectValuation;

    let nextPaymentTerms = p.paymentTerms;
    if (patch.paymentTerms !== undefined && patch.paymentTerms.trim().length > 0) {
      nextPaymentTerms = patch.paymentTerms.trim();
    } else if (patch.durationMinutes !== undefined && prevMinutes !== nextDurationMinutes && p.paymentTerms) {
      nextPaymentTerms = p.paymentTerms.replace(
        new RegExp(`\\b${prevMinutes}\\s*phút\\b`, 'gi'),
        `${nextDurationMinutes} phút`,
      );
    }

    const nextIsOpen = patch.isOpen !== undefined ? Boolean(patch.isOpen) : p.isOpen !== false;
    nextStatuses[p.id] = nextIsOpen;

    const wasClosed =
      p.isOpen === false ||
      (typeof p.autoCloseAt === 'number' && p.autoCloseAt > 0 && p.autoCloseAt <= nowMs);

    return {
      ...p,
      profitRateNum: nextProfitRateNum,
      profitRate: nextProfitRate,
      durationMinutes: nextDurationMinutes,
      durationDays: nextDurationMinutes,
      durationText: nextDurationText,
      minInvestmentRaw: nextMin,
      minInvestmentText:
        patch.minInvestmentRaw !== undefined ? formatMinInvestment(nextMin) : p.minInvestmentText,
      maxInvestmentRaw: nextMax,
      progressPercent: nextProgress,
      location: nextLocation,
      projectValuation: nextValuation,
      paymentTerms: nextPaymentTerms,
      isOpen: nextIsOpen,
      badge:
        patch.isOpen !== undefined
          ? syncBadgeStatus(p.badge, p.brand, nextIsOpen)
          : p.badge,
      openedAt:
        patch.isOpen !== undefined && nextIsOpen && wasClosed ? nowMs : p.openedAt ?? null,
      autoCloseAt:
        patch.isOpen !== undefined
          ? nextIsOpen
            ? nowMs + AUTO_CLOSE_DURATION_MS
            : null
          : p.autoCloseAt ?? null,
      scheduledOpenAt: patch.isOpen === true ? null : p.scheduledOpenAt ?? null,
    };
  });

  return { projects: nextProjects, projectStatuses: nextStatuses, updatedCount };
}
