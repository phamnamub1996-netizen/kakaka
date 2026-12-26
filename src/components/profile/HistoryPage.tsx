import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Headset,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { copyText } from '../../lib/copyText.js';
import { formatDate, formatMonth, formatVnd } from '../../lib/format';
import type { PointEntry, PointTxKind, PointTxStatus } from '../../types';
import SubPage from './SubPage';

type Filter = 'all' | 'deposit' | 'withdraw';

interface HistoryPageProps {
  history: PointEntry[];
  points: number;
  onOpenChat?: (initialText?: string) => void;
  onNotify?: (text: string) => void;
  onBack: () => void;
}

function resolveKind(entry: PointEntry): PointTxKind {
  if (entry.kind) return entry.kind;
  if (entry.points > 0) return 'deposit';
  if (entry.points < 0) return 'withdraw';
  return 'other';
}

function resolveStatus(entry: PointEntry): PointTxStatus {
  return entry.status ?? 'completed';
}

function resolveVnd(entry: PointEntry): number {
  return entry.vndAmount ?? Math.abs(entry.points);
}

const STATUS_META: Record<
  PointTxStatus,
  { label: string; colorClass: string; Icon: typeof CheckCircle2 }
> = {
  completed: { label: 'Thành công', colorClass: 'text-emerald-700', Icon: CheckCircle2 },
  pending: { label: 'Đang chờ xác nhận', colorClass: 'text-amber-700', Icon: Clock3 },
  failed: { label: 'Không thành công', colorClass: 'text-red-600', Icon: XCircle },
};

export default function HistoryPage({
  history,
  points,
  onOpenChat,
  onNotify,
  onBack,
}: HistoryPageProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<PointEntry | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const deposits = useMemo(
    () => history.filter((entry) => resolveKind(entry) === 'deposit'),
    [history],
  );
  const withdrawals = useMemo(
    () => history.filter((entry) => resolveKind(entry) === 'withdraw'),
    [history],
  );

  const completedDepositVnd = useMemo(
    () =>
      deposits
        .filter((e) => resolveStatus(e) === 'completed')
        .reduce((acc, e) => acc + resolveVnd(e), 0),
    [deposits],
  );
  const pendingDepositCount = useMemo(
    () => deposits.filter((e) => resolveStatus(e) === 'pending').length,
    [deposits],
  );
  const completedWithdrawVnd = useMemo(
    () =>
      withdrawals
        .filter((e) => resolveStatus(e) === 'completed')
        .reduce((acc, e) => acc + resolveVnd(e), 0),
    [withdrawals],
  );

  const filtered = useMemo(() => {
    const byTab =
      filter === 'deposit' ? deposits : filter === 'withdraw' ? withdrawals : history;
    const q = query.trim().toLowerCase();
    if (!q) return byTab;
    return byTab.filter((entry) => {
      const hay = `${entry.title} ${entry.txCode ?? ''} ${entry.channel ?? ''} ${entry.note ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [deposits, withdrawals, history, filter, query]);

  const months = useMemo(
    () => [...new Set(filtered.map((entry) => entry.date.slice(0, 7)))].sort().reverse(),
    [filtered],
  );

  const handleCopyCode = async (code: string) => {
    const ok = await copyText(code);
    setCopiedCode(ok);
    if (ok) {
      onNotify?.(`Đã sao chép mã giao dịch ${code}`);
      window.setTimeout(() => setCopiedCode(false), 1600);
    } else {
      onNotify?.('Không sao chép được mã giao dịch');
    }
  };

  const tabOptions: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'Tất cả', count: history.length },
    { value: 'deposit', label: 'Nạp tiền', count: deposits.length },
    { value: 'withdraw', label: 'Rút tiền', count: withdrawals.length },
  ];

  const contextSubtitle =
    filter === 'deposit'
      ? `Lịch sử nạp tiền VNĐ · ${filtered.length} giao dịch`
      : filter === 'withdraw'
        ? `Lịch sử rút tiền VNĐ · ${filtered.length} giao dịch`
        : `Tổng hợp lịch sử giao dịch VNĐ · ${filtered.length} giao dịch`;

  return (
    <SubPage title="Lịch sử giao dịch VNĐ" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-3.5 pb-4">
        {/* Thẻ tổng quan số dư & thống kê Nạp / Rút */}
        <section className="rounded-2xl bg-linear-to-br from-brand to-brand-deep p-4 text-white shadow-sm">
          <div className="min-w-0">
            <p className="text-[12px] text-white/75">Số dư khả dụng</p>
            <p className="mt-0.5 text-[26px] leading-tight font-semibold tracking-tight tabular-nums">
              {formatVnd(points)}
            </p>
          </div>

          <dl className="mt-3.5 grid grid-cols-2 divide-x divide-white/15 border-t border-white/15 pt-3">
            <div className="pr-3">
              <dt className="text-[11.5px] text-white/75">Tổng đã nạp</dt>
              <dd className="mt-0.5 text-[16px] font-semibold text-[#f0d394] tabular-nums">
                +{formatVnd(completedDepositVnd)}
              </dd>
              <dd className="mt-0.5 text-[11px] text-white/70 tabular-nums">
                {deposits.length} lượt nạp
                {pendingDepositCount > 0 ? ` (${pendingDepositCount} chờ)` : ''}
              </dd>
            </div>
            <div className="pl-3.5">
              <dt className="text-[11.5px] text-white/75">Tổng đã rút</dt>
              <dd className="mt-0.5 text-[16px] font-semibold text-white tabular-nums">
                -{formatVnd(completedWithdrawVnd)}
              </dd>
              <dd className="mt-0.5 text-[11px] text-white/70 tabular-nums">
                {withdrawals.length} lượt rút
              </dd>
            </div>
          </dl>
        </section>

        {/* Thanh chuyển phân loại Nạp / Rút & tìm kiếm */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Phân loại lịch sử nạp và rút tiền"
            className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-brand/10 p-1"
          >
            {tabOptions.map((option) => {
              const active = filter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(option.value)}
                  className={`flex min-h-[40px] min-w-0 items-center justify-center gap-0.5 rounded-lg px-1.5 text-[clamp(0.7rem,3.1vw,0.78rem)] font-semibold transition sm:gap-1 sm:px-2 ${
                    active
                      ? 'bg-white text-brand shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  <span className="shrink-0 text-[10.5px] font-medium opacity-75 tabular-nums sm:text-[11px]">
                    ({option.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-3 shadow-xs ring-1 ring-brand/10 focus-within:ring-2 focus-within:ring-brand sm:w-64">
            <Search size={16} strokeWidth={1.9} className="shrink-0 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã GD, ngân hàng..."
              aria-label="Tìm kiếm lịch sử nạp rút"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted/70"
            />
            {query && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => setQuery('')}
                className="grid size-7 place-items-center rounded-full text-muted hover:bg-canvas"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <p className="px-0.5 text-[12px] font-medium text-muted">{contextSubtitle}</p>

        {/* Danh sách giao dịch theo tháng */}
        {months.length > 0 ? (
          months.map((month) => {
            const entries = filtered.filter((entry) => entry.date.startsWith(month));
            return (
              <section key={month} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between px-0.5">
                  <h2 className="text-[13.5px] font-semibold text-ink">{formatMonth(month)}</h2>
                  <span className="text-[11.5px] text-muted tabular-nums">
                    {entries.length} giao dịch
                  </span>
                </div>

                <ul className="divide-y divide-brand/10 overflow-hidden rounded-2xl bg-white shadow-sm">
                  {entries.map((entry) => {
                    const kind = resolveKind(entry);
                    const status = resolveStatus(entry);
                    const isDeposit = kind === 'deposit' || entry.points > 0;
                    const Icon = isDeposit ? ArrowDownLeft : ArrowUpRight;
                    const statusMeta = STATUS_META[status];
                    const StatusIcon = statusMeta.Icon;
                    const vnd = resolveVnd(entry);

                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setCopiedCode(false);
                            setSelected(entry);
                          }}
                          className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-canvas/50 active:bg-canvas"
                        >
                          <span
                            className={`grid size-10 shrink-0 place-items-center rounded-full ${
                              isDeposit ? 'bg-mint text-brand' : 'bg-red-50 text-red-600'
                            }`}
                          >
                            <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-semibold text-ink">
                              {entry.title}
                            </span>
                            <span className="mt-0.5 block truncate text-[12px] text-muted tabular-nums">
                              {formatDate(entry.date)}
                              {entry.time ? ` · ${entry.time}` : ''}
                              {entry.txCode ? ` · ${entry.txCode}` : ''}
                            </span>
                            <span className="mt-0.5 flex items-center gap-1 text-[11.5px]">
                              <StatusIcon
                                size={12}
                                strokeWidth={2.1}
                                aria-hidden="true"
                                className={`shrink-0 ${statusMeta.colorClass}`}
                              />
                              <span className={`font-medium ${statusMeta.colorClass}`}>
                                {statusMeta.label}
                              </span>
                              {entry.channel && (
                                <>
                                  <span aria-hidden="true" className="text-muted/60">·</span>
                                  <span className="truncate text-muted">{entry.channel}</span>
                                </>
                              )}
                            </span>
                          </span>

                          <span className="shrink-0 text-right tabular-nums">
                            <span
                              className={`block text-[14.5px] font-semibold ${
                                status === 'pending'
                                  ? 'text-amber-700'
                                  : isDeposit
                                    ? 'text-brand'
                                    : 'text-red-600'
                              }`}
                            >
                              {isDeposit ? '+' : '-'}
                              {formatVnd(vnd)}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })
        ) : (
          <section className="flex flex-col items-center rounded-2xl bg-white px-5 py-8 text-center shadow-sm">
            <span className="grid size-12 place-items-center rounded-full bg-mint text-brand">
              {filter === 'withdraw' ? (
                <ArrowUpRight size={22} strokeWidth={1.85} aria-hidden="true" />
              ) : (
                <ArrowDownLeft size={22} strokeWidth={1.85} aria-hidden="true" />
              )}
            </span>
            <p className="mt-3 text-[14.5px] font-semibold text-ink">
              {query.trim()
                ? 'Không tìm thấy giao dịch phù hợp'
                : filter === 'deposit'
                  ? 'Chưa có lịch sử nạp tiền'
                  : filter === 'withdraw'
                    ? 'Chưa có lịch sử rút tiền'
                    : 'Chưa có giao dịch VNĐ nào'}
            </p>
            <p className="mt-1 max-w-[260px] text-[12.5px] text-muted">
              {query.trim()
                ? 'Thử tìm bằng mã giao dịch hoặc tên ngân hàng khác.'
                : filter === 'deposit'
                  ? 'Các giao dịch nạp tiền VNĐ sẽ hiển thị tại đây.'
                  : filter === 'withdraw'
                    ? 'Các giao dịch rút tiền VNĐ về ngân hàng sẽ hiển thị tại đây.'
                    : 'Các giao dịch nạp, rút và biến động số dư VNĐ sẽ hiển thị tại đây.'}
            </p>
            {query.trim() && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-4 h-11 rounded-full bg-mint px-5 text-[13px] font-semibold text-brand transition active:scale-95"
              >
                Xóa bộ lọc tìm kiếm
              </button>
            )}
          </section>
        )}
      </div>

      {/* Bảng chi tiết giao dịch nạp / rút */}
      {selected && (() => {
        const kind = resolveKind(selected);
        const status = resolveStatus(selected);
        const isDeposit = kind === 'deposit' || selected.points > 0;
        const statusMeta = STATUS_META[status];
        const StatusIcon = statusMeta.Icon;
        const vnd = resolveVnd(selected);
        const code = selected.txCode || selected.id.toUpperCase();

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tx-detail-title"
            className="absolute inset-0 z-40 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setSelected(null);
              }
            }}
            onClick={() => setSelected(null)}
          >
            <div
              className="w-full animate-rise rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-brand/15 sm:hidden" />

              <div className="flex items-center justify-between gap-2">
                <h3 id="tx-detail-title" className="text-[15.5px] font-semibold text-ink">
                  {isDeposit ? 'Chi tiết lịch sử nạp tiền' : 'Chi tiết lịch sử rút tiền'}
                </h3>
                <button
                  type="button"
                  autoFocus
                  aria-label="Đóng chi tiết giao dịch"
                  onClick={() => setSelected(null)}
                  className="grid size-11 -mr-2 place-items-center rounded-full text-muted hover:bg-canvas"
                >
                  <X size={20} strokeWidth={2} />
                </button>
              </div>

              <div className="mt-2 flex flex-col items-center border-b border-brand/10 pb-4 text-center">
                <span
                  className={`grid size-12 place-items-center rounded-full ${
                    isDeposit ? 'bg-mint text-brand' : 'bg-red-50 text-red-600'
                  }`}
                >
                  {isDeposit ? (
                    <ArrowDownLeft size={24} strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <ArrowUpRight size={24} strokeWidth={2} aria-hidden="true" />
                  )}
                </span>
                <p
                  className={`mt-2.5 text-[26px] font-semibold tracking-tight tabular-nums ${
                    status === 'pending'
                      ? 'text-amber-700'
                      : isDeposit
                        ? 'text-brand'
                        : 'text-red-600'
                  }`}
                >
                  {isDeposit ? '+' : '-'}
                  {formatVnd(vnd)}
                </p>
                <p className={`mt-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold ${statusMeta.colorClass}`}>
                  <StatusIcon size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>{statusMeta.label}</span>
                </p>
              </div>

              <dl className="divide-y divide-brand/10 text-[13px]">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-muted">Phân loại</dt>
                  <dd className="font-semibold text-ink">
                    {kind === 'deposit'
                      ? 'Nạp tiền vào tài khoản'
                      : kind === 'withdraw'
                        ? 'Rút tiền về ngân hàng'
                        : isDeposit
                          ? 'Cộng số dư VNĐ'
                          : 'Chi tiêu số dư VNĐ'}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-muted">Mã giao dịch</dt>
                  <dd className="flex items-center gap-1.5 font-semibold text-ink tabular-nums">
                    <span>{code}</span>
                    <button
                      type="button"
                      aria-label={`Sao chép mã ${code}`}
                      onClick={() => void handleCopyCode(code)}
                      className="grid size-8 place-items-center rounded-lg bg-canvas text-brand transition active:scale-90"
                    >
                      {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-muted">Thời gian</dt>
                  <dd className="font-medium text-ink tabular-nums">
                    {selected.time ? `${selected.time} · ` : ''}
                    {formatDate(selected.date)}
                  </dd>
                </div>

                {selected.channel && (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-muted">
                      {isDeposit ? 'Hình thức nạp' : 'Tài khoản nhận'}
                    </dt>
                    <dd className="text-right font-medium text-ink">{selected.channel}</dd>
                  </div>
                )}

                {selected.note && (
                  <div className="flex flex-col gap-1 py-2.5">
                    <dt className="text-muted">Ghi chú</dt>
                    <dd className="text-[12.5px] leading-relaxed text-ink">{selected.note}</dd>
                  </div>
                )}
              </dl>

              <div className="mt-4 flex gap-2.5">
                {status === 'pending' && onOpenChat && (
                  <button
                    type="button"
                    onClick={() => {
                      const checkMsg = `Kiểm tra trạng thái yêu cầu giao dịch mã ${code} (${formatVnd(vnd)}).`;
                      setSelected(null);
                      onOpenChat(checkMsg);
                    }}
                    className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-mint text-[13.5px] font-semibold text-brand transition active:scale-[0.98]"
                  >
                    <Headset size={16} strokeWidth={2} aria-hidden="true" />
                    <span>Hỏi CSKH</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="h-11 flex-1 rounded-full bg-brand text-[14px] font-semibold text-white transition active:scale-[0.98]"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </SubPage>
  );
}
