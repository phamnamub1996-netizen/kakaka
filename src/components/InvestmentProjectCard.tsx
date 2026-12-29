import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarClock, ChevronLeft, ChevronRight, Lock, Timer } from 'lucide-react';
import { formatVnd } from '../lib/format';
import { formatCompactVnd, type ProjectCapitalMetrics } from '../lib/projectInvestors';
import { formatCountdownMmSs, formatScheduleShort, type EffectiveProjectTiming } from '../lib/projectSchedule';
import type { InvestmentProject } from '../types';

interface InvestmentProjectCardProps {
  project: InvestmentProject;
  timing: EffectiveProjectTiming;
  metrics: ProjectCapitalMetrics;
  /** Chu kỳ tự động xoay vòng nhà đầu tư (ms). Mặc định 3.5 giây. */
  rotateIntervalMs?: number;
  onSelect: (project: InvestmentProject, metrics: ProjectCapitalMetrics) => void;
}

const VISIBLE_INVESTORS = 1;

export default function InvestmentProjectCard({
  project,
  timing,
  metrics,
  rotateIntervalMs = 3500,
  onSelect,
}: InvestmentProjectCardProps) {
  const [rotationIdx, setRotationIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const contributionCount = metrics.contributions.length;
  const canRotate = contributionCount > VISIBLE_INVESTORS;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Tự động reset về vị trí 0 khi hội viên vừa hoàn tất giao dịch mới (nổi bật lượt góp mới nhất)
  const latestContributionId = metrics.contributions[0]?.id ?? '';
  useEffect(() => {
    setRotationIdx(0);
  }, [latestContributionId]);

  // Xoay vòng round-robin theo chu kỳ; tạm dừng khi hover/chạm hoặc prefers-reduced-motion
  useEffect(() => {
    if (!canRotate || isPaused || prefersReducedMotion) return undefined;
    const interval = window.setInterval(() => {
      setRotationIdx((prev) => (prev + 1) % contributionCount);
    }, Math.max(1500, rotateIntervalMs));
    return () => window.clearInterval(interval);
  }, [canRotate, isPaused, prefersReducedMotion, rotateIntervalMs, contributionCount]);

  const currentEntry = useMemo(() => {
    if (contributionCount === 0) return null;
    return metrics.contributions[rotationIdx % contributionCount];
  }, [metrics.contributions, contributionCount, rotationIdx]);

  const openPkg = timing.isEffectivelyOpen && !metrics.isFullQuota;
  const isUrgentClose =
    openPkg && timing.remainingOpenMs !== null && timing.remainingOpenMs <= 5 * 60 * 1000;

  const statusLabel = openPkg
    ? timing.remainingOpenMs !== null
      ? `Đóng sau ${formatCountdownMmSs(timing.remainingOpenMs)}`
      : 'Đang mở đầu tư'
    : metrics.isFullQuota
      ? 'Đã đủ hạn mức'
      : timing.isPendingScheduledOpen && project.scheduledOpenAt
        ? `Mở sau ${formatCountdownMmSs(timing.remainingUntilOpenMs ?? 0)}`
        : 'Đang tạm đóng';

  const lockReason = metrics.isFullQuota
    ? 'Gói đã đủ hạn mức — tạm khóa góp mới'
    : timing.isPendingScheduledOpen && project.scheduledOpenAt
      ? `Tự động mở lúc ${formatScheduleShort(project.scheduledOpenAt)}`
      : 'Gói đang tạm đóng — tạm khóa góp mới';

  const handleStep = (delta: number) => {
    if (!canRotate) return;
    setRotationIdx((prev) => (prev + delta + contributionCount) % contributionCount);
  };

  return (
    <article
      onClick={() => onSelect(project, metrics)}
      className={`group relative flex flex-col overflow-hidden rounded-[22px] border bg-[#0d2b3b] text-white transition duration-200 ${
        openPkg
          ? 'cursor-pointer border-white/18 shadow-[0_12px_28px_-14px_rgba(7,39,56,0.42)] hover:border-[#5ef0f8]/55 hover:shadow-[0_16px_34px_-12px_rgba(7,39,56,0.52)]'
          : 'cursor-not-allowed border-white/15 shadow-[0_10px_26px_-14px_rgba(7,39,56,0.34)]'
      }`}
    >
      {/* Ảnh nền dự án tràn full thẻ */}
      <img
        src={project.image}
        alt={project.name}
        referrerPolicy="no-referrer"
        className={`pointer-events-none absolute inset-0 size-full object-cover object-center transition duration-500 ${
          openPkg ? 'group-hover:scale-[1.03]' : 'saturate-[0.82] brightness-[0.88]'
        }`}
      />

      {/* Lớp phủ gradient xanh đại dương trong suốt toàn thẻ */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-linear-to-b from-[#0b2736]/34 via-[#0d2d3d]/76 via-42% to-[#0b2634]/94"
      />

      {/* Phần nội dung chính nằm trực tiếp trên nền ảnh phủ kính mờ */}
      <div className="relative z-10 px-4 pt-3.5 pb-3 sm:px-5 sm:pt-4 sm:pb-3.5">
        {/* Hàng 1: Metadata cyan trái + Badge trạng thái góc phải */}
        <div className="flex items-center justify-between gap-2.5">
          <p className="min-w-0 truncate text-[12px] font-medium tracking-wide text-[#7ef0f8] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] sm:text-[12.5px]">
            <span>{project.brand}</span>
            <span aria-hidden="true" className="mx-1.5 opacity-75">
              ·
            </span>
            <span>{project.location}</span>
            <span aria-hidden="true" className="mx-1.5 opacity-75">
              ·
            </span>
            <span>{project.scaleText}</span>
          </p>

          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1 text-[11.5px] font-bold text-white shadow-sm backdrop-blur-md tabular-nums sm:text-[12px] ${
              openPkg
                ? isUrgentClose
                  ? 'bg-amber-600/95'
                  : 'bg-[#0c7f94]/92'
                : timing.isPendingScheduledOpen
                  ? 'bg-[#0a7a8e]/92'
                  : 'bg-[#164a61]/95'
            }`}
          >
            {openPkg && timing.remainingOpenMs !== null && <Timer size={12} className="shrink-0" />}
            {!openPkg && timing.isPendingScheduledOpen && (
              <CalendarClock size={12} className="shrink-0" />
            )}
            <span>{statusLabel}</span>
          </span>
        </div>

        {/* Hàng 2: Tên dự án 1 dòng nổi bật */}
        <h2 className="mt-1.5 truncate font-display text-[17px] leading-snug font-extrabold tracking-[-0.015em] text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)] sm:text-[19px]">
          {project.name}
        </h2>

        {/* Hàng 3: Thanh tiến độ 1 dòng */}
        <div className="mt-2.5 flex items-center gap-3">
          <span className="shrink-0 text-[12px] font-medium text-white/92 sm:text-[12.5px]">
            Tiến độ
          </span>
          <div
            role="progressbar"
            aria-label={`Tiến độ đầu tư ${project.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={metrics.progressPercent}
            className="h-2 flex-1 overflow-hidden rounded-full bg-white/22"
          >
            <div
              className="h-full rounded-full bg-linear-to-r from-[#0d607a] via-[#18b8cc] to-[#5ef5f5] transition-all duration-500"
              style={{ width: `${metrics.progressPercent}%` }}
            />
          </div>
          <span className="shrink-0 text-[13px] font-bold text-[#66eaf6] tabular-nums sm:text-[14px]">
            {metrics.progressPercent}%
          </span>
        </div>

        {/* Hàng 4: 3 chỉ số Lợi nhuận kỳ / Kỳ hạn / Tối thiểu */}
        <dl className="mt-3 grid grid-cols-3 divide-x divide-white/22 border-t border-white/20 pt-2.5 tabular-nums">
          <div className="pr-2.5">
            <dt className="text-[11px] font-medium text-white/78">Lợi nhuận kỳ</dt>
            <dd className="mt-0.5 text-[15.5px] leading-tight font-bold text-[#62e8f6] sm:text-[17px]">
              {project.profitRate}
            </dd>
          </div>
          <div className="px-2.5">
            <dt className="text-[11px] font-medium text-white/78">Kỳ hạn</dt>
            <dd className="mt-0.5 truncate text-[15.5px] leading-tight font-bold text-white sm:text-[17px]">
              {project.durationText}
            </dd>
          </div>
          <div className="pl-2.5">
            <dt className="text-[11px] font-medium text-white/78">Tối thiểu</dt>
            <dd className="mt-0.5 truncate text-[14.5px] leading-tight font-bold text-white sm:text-[16.5px]">
              {project.minInvestmentText} đ
            </dd>
          </div>
        </dl>

        {/* Hàng 5: Hộp kính mờ Tổng vốn đầu tư trải ngang toàn thẻ */}
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/20 bg-[#1a3a48]/52 px-3.5 py-2 backdrop-blur-md sm:px-4 sm:py-2.5">
          <span className="text-[17px] leading-tight font-extrabold text-[#f0656f] tabular-nums sm:text-[18.5px]">
            {formatCompactVnd(metrics.totalRaised)}
          </span>
          <span className="text-[12px] font-medium text-white/85 sm:text-[12.5px]">
            Tổng vốn đầu tư
          </span>
        </div>

        {/* Hàng 6: Lượt nhà đầu tư góp vốn xoay vòng trên nền kính tối */}
        {currentEntry && (
          <div
            className="mt-2.5 flex items-center gap-2.5"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onTouchStart={() => setIsPaused(true)}
            onTouchEnd={() => setIsPaused(false)}
            onTouchCancel={() => setIsPaused(false)}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              key={`${currentEntry.id}-${rotationIdx}`}
              aria-live={isPaused ? 'polite' : 'off'}
              className={`flex min-w-0 flex-1 items-center gap-2.5 ${
                prefersReducedMotion ? '' : 'animate-rise'
              }`}
            >
              <div
                aria-hidden="true"
                className="grid size-8.5 shrink-0 place-items-center rounded-full bg-[#fadde2] text-[12px] font-bold tracking-tight text-[#b9323e] shadow-xs sm:size-9"
              >
                {currentEntry.initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] leading-snug text-white/90 sm:text-[13.5px]">
                  <strong className="font-bold text-white">{currentEntry.code}</strong>{' '}
                  <span className="text-white/85">góp</span>{' '}
                  <strong className="font-bold text-[#f26670] tabular-nums">
                    {formatVnd(currentEntry.amount)}
                  </strong>
                </p>
                <p className="truncate text-[11.5px] leading-tight text-white/72 sm:text-[12px]">
                  <span>{currentEntry.investorName}</span>
                  {currentEntry.isCurrentUser && (
                    <span className="ml-1.5 font-semibold text-[#66eaf6]">· Của bạn</span>
                  )}
                </p>
              </div>
            </div>

            {canRotate && (
              <div className="flex shrink-0 items-center gap-1 text-white/72">
                <button
                  type="button"
                  onClick={() => handleStep(-1)}
                  aria-label="Xem lượt góp vốn trước"
                  className="grid size-6 place-items-center rounded-md transition hover:bg-white/12 hover:text-white"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => handleStep(1)}
                  aria-label="Xem lượt góp vốn tiếp theo"
                  className="grid size-6 place-items-center rounded-md transition hover:bg-white/12 hover:text-white"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Thanh đáy kính mờ đồng bộ: nút Đầu tư ngay khi mở hoặc lý do khóa khi tạm đóng */}
      {openPkg ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(project, metrics);
          }}
          className="relative z-10 flex h-10 w-full items-center justify-center gap-1.5 border-t border-white/20 bg-ocean-cta/92 text-[13px] font-semibold tracking-wide text-white backdrop-blur-sm transition hover:bg-ocean-cta active:brightness-95"
        >
          <span>Đầu tư ngay</span>
          <ArrowRight size={15} strokeWidth={2.1} />
        </button>
      ) : (
        <div
          role="status"
          aria-disabled="true"
          className="relative z-10 flex min-h-10 w-full items-center justify-center gap-2 border-t border-white/18 bg-[#122e3c]/62 px-4 py-2 text-center text-[12px] font-medium text-white/90 backdrop-blur-md"
        >
          <Lock size={13} className="shrink-0 text-white/80" aria-hidden="true" />
          <span>{lockReason}</span>
        </div>
      )}
    </article>
  );
}
