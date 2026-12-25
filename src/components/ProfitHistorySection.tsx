import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { formatDate, formatVnd } from '../lib/format';
import {
  exportProfitHistoryToExcelCsv,
  PROFIT_FILTER_OPTIONS,
  PROFIT_STATUS_META,
  type ProfitHistoryFilter,
  type ProfitHistoryItem,
  type ProfitHistoryStatus,
  type ProfitHistorySummary,
} from '../services/profitHistoryService';
import type { InvestmentBrand } from '../types';

interface ProfitHistorySectionProps {
  summary: ProfitHistorySummary;
  sectionRef?: React.RefObject<HTMLElement | null>;
  highlighted?: boolean;
  onSelectBrand?: (brand: InvestmentBrand) => void;
  onOpenContracts?: () => void;
}

function StatusIcon({ status }: { status: ProfitHistoryStatus }) {
  if (status === 'paid') return <CheckCircle2 size={12} strokeWidth={2.2} aria-hidden="true" />;
  if (status === 'reinvested') return <RefreshCw size={12} strokeWidth={2.2} aria-hidden="true" />;
  return <Clock3 size={12} strokeWidth={2.2} aria-hidden="true" />;
}

function formatCompactVnd(amount: number): string {
  if (amount === 0) return '0 đ';
  if (amount >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(2).replace('.', ',')} tỷ`;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(2).replace(/\.?0+$/, '').replace('.', ',')} tr`;
  return formatVnd(amount);
}

function formatShortDate(iso: string): string {
  if (!iso || iso.length < 10) return formatDate(iso);
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;
}

function ProfitDetailModal({
  item,
  onClose,
  onSelectBrand,
  onOpenContracts,
}: {
  item: ProfitHistoryItem;
  onClose: () => void;
  onSelectBrand?: (brand: InvestmentBrand) => void;
  onOpenContracts?: () => void;
}) {
  const statusMeta = PROFIT_STATUS_META[item.status];
  const isDailyInterest = item.source === 'daily_interest';
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prev?.focus();
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Chi tiết lợi nhuận: ${item.packageName}`}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="no-scrollbar max-h-[88dvh] w-full animate-rise overflow-y-auto rounded-t-3xl bg-white px-5 pt-4 pb-6 text-ink shadow-2xl outline-none sm:max-w-md sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-brand">
              {isDailyInterest ? 'Lãi định kỳ hàng ngày' : `Đầu tư dự án · ${item.brand}`}
            </p>
            <h4 className="mt-0.5 text-[17px] leading-snug font-extrabold tracking-tight text-brand-deep">
              {item.packageName}
            </h4>
          </div>
          <button
            type="button"
            aria-label="Đóng chi tiết lợi nhuận"
            onClick={onClose}
            className="-mr-1.5 grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-canvas hover:text-ink"
          >
            <X size={20} strokeWidth={1.9} />
          </button>
        </div>

        {/* Tổng lợi nhuận nổi bật */}
        <div className="mt-4 rounded-2xl border border-brand/12 bg-[#f5fafb] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-medium text-muted">Lợi nhuận kỳ ghi nhận</span>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
            >
              <StatusIcon status={item.status} />
              <span>{statusMeta.label}</span>
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 tabular-nums">
            <p className="text-[24px] font-bold tracking-tight text-emerald-700">
              +{formatVnd(item.profitAmount)}
            </p>
            <span className="text-[13px] font-semibold text-brand">
              (+{item.profitPercent.toFixed(1).replace('.', ',')}%)
            </span>
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-muted">{statusMeta.description}</p>
        </div>



        {/* Bảng thông số đối soát */}
        <dl className="mt-4 divide-y divide-brand/10 text-[13px]">
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-muted">Ngày ghi nhận</dt>
            <dd className="text-right font-semibold text-ink tabular-nums">
              {formatDate(item.dateIso)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-muted">Loại nguồn</dt>
            <dd className="text-right font-semibold text-ink">
              {isDailyInterest ? 'Lãi định kỳ hàng ngày' : `Đầu tư · ${item.brand}`}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-muted">
              {isDailyInterest ? 'Số dư sinh lời' : 'Số vốn gốc'}
            </dt>
            <dd className="text-right font-semibold text-ink tabular-nums">
              {formatVnd(item.principal)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-muted">
              {isDailyInterest ? 'Số dư sau ghi nhận' : 'Tổng gốc + lợi nhuận'}
            </dt>
            <dd className="text-right font-bold text-brand-deep tabular-nums">
              {formatVnd(item.principal + item.profitAmount)}
            </dd>
          </div>
          {item.bonusEngagementPoints > 0 && (
            <div className="flex items-center justify-between gap-3 py-2.5">
              <dt className="text-muted">Điểm gắn kết cộng thêm</dt>
              <dd className="inline-flex items-center gap-1 font-semibold text-brand tabular-nums">
                <Sparkles size={13} aria-hidden="true" />
                <span>+{item.bonusEngagementPoints.toLocaleString('vi-VN')} điểm</span>
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-muted">{isDailyInterest ? 'Mã giao dịch' : 'Mã hợp đồng'}</dt>
            <dd className="font-mono text-[12.5px] font-semibold text-ink tabular-nums">
              {item.contractCode}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-muted">Mã đối soát</dt>
            <dd className="max-w-[200px] truncate font-mono text-[12px] font-semibold text-ink tabular-nums">
              {item.reconciliationCode}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3 py-2.5">
            <dt className="shrink-0 text-muted">Kênh thanh toán</dt>
            <dd className="text-right font-medium text-ink">{item.paymentChannel}</dd>
          </div>
          <div className="py-2.5">
            <dt className="text-muted">Ghi chú</dt>
            <dd className="mt-1 text-[12.5px] leading-relaxed text-ink/85">{item.note}</dd>
          </div>
        </dl>

        {/* Nút thao tác nhanh */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {!item.isSimulated && !isDailyInterest && onOpenContracts && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenContracts();
              }}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-deep px-4 text-[13px] font-semibold text-white transition hover:bg-brand active:scale-[0.98]"
            >
              <span>Xem hợp đồng gốc</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
          {onSelectBrand && item.brand !== 'Đặc quyền hội viên' && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectBrand(item.brand as InvestmentBrand);
              }}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-brand/20 bg-[#f6fafb] px-4 text-[13px] font-semibold text-brand-deep transition hover:bg-mint/45 active:scale-[0.98]"
            >
              <span>Khám phá gói {item.brand}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ProfitHistorySection({
  summary,
  sectionRef,
  highlighted = false,
  onSelectBrand,
  onOpenContracts,
}: ProfitHistorySectionProps) {
  const [filter, setFilter] = useState<ProfitHistoryFilter>('all');
  const [selectedItem, setSelectedItem] = useState<ProfitHistoryItem | null>(null);
  const [justExported, setJustExported] = useState(false);

  const filterCounts = useMemo(() => {
    const counts: Record<ProfitHistoryFilter, number> = {
      all: summary.items.length,
      investment: 0,
      daily_interest: 0,
      paid: 0,
      accruing: 0,
      reinvested: 0,
    };
    summary.items.forEach((item) => {
      if (item.source === 'daily_interest') {
        counts.daily_interest += 1;
      } else {
        counts.investment += 1;
      }
      counts[item.status] += 1;
    });
    return counts;
  }, [summary.items]);

  const visibleItems = useMemo(() => {
    if (filter === 'all') return summary.items;
    if (filter === 'investment') {
      return summary.items.filter((item) => item.source === 'investment');
    }
    if (filter === 'daily_interest') {
      return summary.items.filter((item) => item.source === 'daily_interest');
    }
    return summary.items.filter((item) => item.status === filter);
  }, [summary.items, filter]);

  const visibleTotalProfit = useMemo(
    () => visibleItems.reduce((sum, item) => sum + item.profitAmount, 0),
    [visibleItems],
  );

  useEffect(() => {
    if (!justExported) return undefined;
    const timer = window.setTimeout(() => setJustExported(false), 2200);
    return () => window.clearTimeout(timer);
  }, [justExported]);

  const handleExportExcel = () => {
    if (visibleItems.length === 0) return;
    const ok = exportProfitHistoryToExcelCsv(visibleItems);
    if (ok) setJustExported(true);
  };

  return (
    <div className="space-y-3.5">
      {/* Dải 3 KPI tổng hợp nhanh */}
      <dl aria-label="Chỉ số tổng hợp lợi nhuận" className="grid grid-cols-3 gap-2">
        <div className="min-w-0 rounded-2xl bg-white px-3 py-3 shadow-sm">
          <dt className="truncate text-[10.5px] font-medium text-muted">
            Tổng lợi nhuận
          </dt>
          <dd className="mt-1 truncate text-[14.5px] font-extrabold text-emerald-700 tabular-nums sm:text-[15.5px]">
            {summary.totalCumulativeProfit > 0
              ? `+${formatCompactVnd(summary.totalCumulativeProfit)}`
              : '0 đ'}
          </dd>
          <p className="mt-0.5 truncate text-[10px] font-light text-muted">
            Gộp toàn bộ kỳ
          </p>
        </div>

        <div className="min-w-0 rounded-2xl bg-white px-3 py-3 shadow-sm">
          <dt className="truncate text-[10.5px] font-medium text-muted">
            Kỳ gần nhất
          </dt>
          <dd className="mt-1 truncate text-[14.5px] font-extrabold text-brand-deep tabular-nums sm:text-[15.5px]">
            {summary.latestCycleProfit > 0
              ? `+${formatCompactVnd(summary.latestCycleProfit)}`
              : '0 đ'}
          </dd>
          <p className="mt-0.5 truncate text-[10px] font-light text-muted">
            {summary.latestCycleLabel}
          </p>
        </div>

        <div className="min-w-0 rounded-2xl bg-white px-3 py-3 shadow-sm">
          <dt className="truncate text-[10.5px] font-medium text-muted">
            Gói đang chạy
          </dt>
          <dd className="mt-1 truncate text-[14.5px] font-extrabold text-brand tabular-nums sm:text-[15.5px]">
            {summary.activePackageCount} gói
          </dd>
          <p className="mt-0.5 truncate text-[10px] font-light text-muted tabular-nums">
            {summary.items.length} dòng trong bảng
          </p>
        </div>
      </dl>

      {/* Khối Bảng Excel gộp toàn bộ lợi nhuận đầu tư & lãi định kỳ hàng ngày */}
      <section
        ref={sectionRef}
        id="profit-history-section"
        aria-labelledby="profit-history-heading"
        className={`rounded-2xl bg-white p-4 shadow-sm transition-shadow duration-300 ${
          highlighted ? 'ring-2 ring-brand ring-offset-2 ring-offset-canvas' : ''
        }`}
      >
        {/* Tiêu đề + Nút xuất Excel */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3
              id="profit-history-heading"
              className="flex items-center gap-1.5 text-[14.5px] font-bold text-ink"
            >
              <FileSpreadsheet
                size={16}
                strokeWidth={2}
                className="shrink-0 text-emerald-700"
                aria-hidden="true"
              />
              <span>Bảng lịch sử lợi nhuận</span>
            </h3>
            <p className="mt-0.5 text-[11.5px] font-light text-muted">
              Gộp lợi nhuận đầu tư dự án và lãi định kỳ hàng ngày · Chạm dòng để xem chi tiết
            </p>
          </div>

          {visibleItems.length > 0 && (
            <button
              type="button"
              onClick={handleExportExcel}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-semibold transition active:scale-[0.98] ${
                justExported
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-brand/20 bg-[#f4fafb] text-brand-deep hover:bg-mint/45'
              }`}
            >
              {justExported ? (
                <>
                  <Check size={13} strokeWidth={2.4} aria-hidden="true" />
                  <span>Đã tải Excel</span>
                </>
              ) : (
                <>
                  <Download size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>Xuất Excel</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Bộ lọc gọn gàng */}
        <div
          role="group"
          aria-label="Lọc bảng lịch sử lợi nhuận"
          className="no-scrollbar mt-3 flex gap-1 overflow-x-auto rounded-xl bg-canvas p-1"
        >
          {PROFIT_FILTER_OPTIONS.map((option) => {
            const active = filter === option.id;
            const count = filterCounts[option.id];
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(option.id)}
                className={`flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-semibold whitespace-nowrap transition ${
                  active ? 'bg-white text-brand-deep shadow-xs' : 'text-muted hover:text-ink'
                }`}
              >
                <span>{option.label}</span>
                <span className="text-[10.5px] opacity-70 tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Trạng thái trống hoặc Bảng dạng Excel */}
        {summary.isEmpty ? (
          <div className="mt-3 rounded-xl border border-dashed border-brand/20 bg-[#f7fbfc] px-4 py-8 text-center">
            <p className="text-[13.5px] font-bold text-ink">
              Chưa có lịch sử
            </p>
            <p className="mx-auto mt-1 max-w-xs text-[12px] leading-relaxed font-light text-muted">
              Lợi nhuận đầu tư dự án và các kỳ trả lãi định kỳ hàng ngày sẽ tự động hiển thị tại đây.
            </p>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-brand/20 bg-canvas/50 px-4 py-6 text-center">
            <p className="text-[13px] font-semibold text-ink">
              Không có dòng nào thuộc bộ lọc này
            </p>
            <p className="mt-1 text-[12px] font-light text-muted">
              Chọn “Tất cả” để hiển thị đầy đủ cả đầu tư dự án và lãi định kỳ.
            </p>
          </div>
        ) : (
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200/90 bg-white">
            <div className="no-scrollbar max-h-[340px] overflow-x-auto overflow-y-auto">
              <table className="w-full min-w-[490px] border-collapse text-left text-[12px]">
                <thead className="sticky top-0 z-10 bg-[#eef6f7] text-[11px] font-bold text-brand-deep">
                  <tr className="border-b border-slate-200">
                    <th
                      scope="col"
                      className="w-[74px] border-r border-slate-200/80 px-2.5 py-2.5 whitespace-nowrap"
                    >
                      Ngày
                    </th>
                    <th
                      scope="col"
                      className="border-r border-slate-200/80 px-2.5 py-2.5 whitespace-nowrap"
                    >
                      Hạng mục / Nguồn
                    </th>
                    <th
                      scope="col"
                      className="w-[104px] border-r border-slate-200/80 px-2.5 py-2.5 text-right whitespace-nowrap"
                    >
                      Vốn / Số dư
                    </th>
                    <th
                      scope="col"
                      className="w-[106px] border-r border-slate-200/80 px-2.5 py-2.5 text-right whitespace-nowrap"
                    >
                      Lợi nhuận
                    </th>
                    <th
                      scope="col"
                      className="w-[92px] px-2.5 py-2.5 text-center whitespace-nowrap"
                    >
                      Trạng thái
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200/80">
                  {visibleItems.map((item, rowIdx) => {
                    const statusMeta = PROFIT_STATUS_META[item.status];
                    const isDailyInterest = item.source === 'daily_interest';
                    const rowBg = rowIdx % 2 === 1 ? 'bg-[#fafcfd]' : 'bg-white';

                    return (
                      <tr
                        key={item.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`Xem chi tiết ${item.packageName}, lợi nhuận ${formatVnd(item.profitAmount)}`}
                        onClick={() => setSelectedItem(item)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedItem(item);
                          }
                        }}
                        className={`${rowBg} cursor-pointer transition-colors hover:bg-[#edf7f8] focus-visible:bg-[#e5f4f6] focus-visible:outline-none`}
                      >
                        <td className="border-r border-slate-200/70 px-2.5 py-2.5 align-middle font-medium text-ink/85 whitespace-nowrap tabular-nums">
                          {formatShortDate(item.dateIso)}
                        </td>

                        <td className="max-w-[195px] border-r border-slate-200/70 px-2.5 py-2.5 align-middle">
                          <p className="truncate font-semibold text-ink">{item.packageName}</p>
                          <p className="mt-0.5 truncate text-[10.5px] font-light text-muted">
                            {isDailyInterest ? 'Lãi định kỳ' : `Đầu tư · ${item.brand}`}
                          </p>
                        </td>

                        <td className="border-r border-slate-200/70 px-2.5 py-2.5 text-right align-middle font-medium text-ink whitespace-nowrap tabular-nums">
                          {formatCompactVnd(item.principal)}
                        </td>

                        <td className="border-r border-slate-200/70 px-2.5 py-2.5 text-right align-middle whitespace-nowrap tabular-nums">
                          <p className="font-bold text-emerald-700">
                            +{formatVnd(item.profitAmount)}
                          </p>
                          <p className="text-[10.5px] font-semibold text-brand">
                            +{item.profitPercent.toFixed(1).replace('.', ',')}%
                          </p>
                        </td>

                        <td className="px-2 py-2.5 text-center align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                          >
                            <StatusIcon status={item.status} />
                            <span>{statusMeta.shortLabel}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-[#f2f8f9] text-[11.5px] font-bold text-brand-deep">
                    <td
                      colSpan={3}
                      className="border-r border-slate-200/80 px-2.5 py-2.5 tabular-nums"
                    >
                      Tổng cộng ({visibleItems.length} dòng)
                    </td>
                    <td className="border-r border-slate-200/80 px-2.5 py-2.5 text-right text-emerald-700 whitespace-nowrap tabular-nums">
                      +{formatVnd(visibleTotalProfit)}
                    </td>
                    <td className="px-2 py-2.5 text-center text-[10.5px] font-medium text-muted">
                      VNĐ
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </section>

      {selectedItem && (
        <ProfitDetailModal
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onSelectBrand={onSelectBrand}
          onOpenContracts={onOpenContracts}
        />
      )}
    </div>
  );
}
