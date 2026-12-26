import { useMemo } from 'react';
import { BarChart3, PieChart, TrendingUp } from 'lucide-react';
import { getTierForPoints, TIER_LABELS_VI, TIER_ORDER } from '../../data/account';
import { formatVnd } from '../../lib/format';
import type { AdminUserRecord, CardTier, InvestmentBrand } from '../../types';

interface AdminAnalyticsSectionProps {
  users: AdminUserRecord[];
}

const TIER_BAR_COLORS: Record<CardTier, string> = {
  member: 'bg-slate-400',
  gold: 'bg-amber-500',
  platinum: 'bg-cyan-600',
  diamond: 'bg-[#083a56]',
};

const BRAND_LIST: InvestmentBrand[] = ['Vinhomes', 'VinFast', 'Vinpearl', 'Quỹ VinGroup'];
const BRAND_COLORS: Record<InvestmentBrand, string> = {
  Vinhomes: 'bg-[#077d8e]',
  VinFast: 'bg-blue-600',
  Vinpearl: 'bg-amber-500',
  'Quỹ VinGroup': 'bg-emerald-600',
};

function getLast7DateKeys(): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${day}`);
  }
  return out;
}

function formatCompactVnd(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(1)} Tỷ`;
  if (abs >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)} Tr`;
  if (abs >= 1_000) return `${Math.round(amount / 1_000)}K`;
  return String(Math.round(amount));
}

export default function AdminAnalyticsSection({ users }: AdminAnalyticsSectionProps) {
  const analytics = useMemo(() => {
    const tierCounts: Record<CardTier, number> = {
      member: 0,
      gold: 0,
      platinum: 0,
      diamond: 0,
    };

    const brandTotals: Record<InvestmentBrand, { amount: number; count: number }> = {
      Vinhomes: { amount: 0, count: 0 },
      VinFast: { amount: 0, count: 0 },
      Vinpearl: { amount: 0, count: 0 },
      'Quỹ VinGroup': { amount: 0, count: 0 },
    };

    const last7Keys = getLast7DateKeys();
    const dailyMap = new Map<string, { date: string; deposit: number; withdraw: number }>();
    last7Keys.forEach((date) => dailyMap.set(date, { date, deposit: 0, withdraw: 0 }));

    let totalDeposits7d = 0;
    let totalWithdraws7d = 0;

    users.forEach((user) => {
      const tier = user.tier ?? getTierForPoints(user.availableBalance ?? user.points);
      tierCounts[tier] = (tierCounts[tier] ?? 0) + 1;

      user.investments.forEach((inv) => {
        if (brandTotals[inv.brand]) {
          brandTotals[inv.brand].amount += inv.amount;
          brandTotals[inv.brand].count += 1;
        }
      });

      user.history.forEach((entry) => {
        if (entry.status !== 'completed') return;
        const bucket = dailyMap.get(entry.date);
        if (!bucket) return;
        const vnd = Math.abs(entry.vndAmount ?? entry.points);
        if (entry.kind === 'deposit') {
          bucket.deposit += vnd;
          totalDeposits7d += vnd;
        } else if (entry.kind === 'withdraw') {
          bucket.withdraw += vnd;
          totalWithdraws7d += vnd;
        }
      });
    });

    const dailySeries = last7Keys.map((date) => dailyMap.get(date)!);
    const maxDailyVal = Math.max(
      1,
      ...dailySeries.map((d) => Math.max(d.deposit, d.withdraw)),
    );
    const totalInvestedAll = BRAND_LIST.reduce((sum, b) => sum + brandTotals[b].amount, 0);

    return {
      tierCounts,
      brandTotals,
      totalInvestedAll,
      dailySeries,
      maxDailyVal,
      totalDeposits7d,
      totalWithdraws7d,
    };
  }, [users]);

  const totalUsers = Math.max(1, users.length);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      {/* 1. Biểu đồ dòng tiền Nạp / Rút 7 ngày gần nhất */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 size={17} className="text-[#077d8e]" />
            <div>
              <h2 className="text-[14.5px] font-bold text-slate-900">
                Dòng tiền Nạp / Rút (7 ngày gần nhất)
              </h2>
              <p className="text-[11.5px] text-slate-500">
                Tổng hợp các lệnh đã hoàn tất trên toàn hệ thống
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-[11.5px] tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
              <span className="size-2.5 rounded-sm bg-emerald-500" />
              Nạp: {formatCompactVnd(analytics.totalDeposits7d)}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
              <span className="size-2.5 rounded-sm bg-rose-400" />
              Rút: {formatCompactVnd(analytics.totalWithdraws7d)}
            </span>
          </div>
        </div>

        <div className="mt-4 grid h-40 grid-cols-7 items-end gap-2 rounded-xl bg-slate-50/70 px-3 pt-4 pb-2">
          {analytics.dailySeries.map((item) => {
            const depPct = item.deposit > 0 ? Math.max(8, Math.round((item.deposit / analytics.maxDailyVal) * 100)) : 3;
            const wdPct = item.withdraw > 0 ? Math.max(8, Math.round((item.withdraw / analytics.maxDailyVal) * 100)) : 3;
            const label = `${item.date.slice(8, 10)}/${item.date.slice(5, 7)}`;
            return (
              <div key={item.date} className="flex h-full flex-col items-center justify-end gap-1.5">
                <div className="flex h-full w-full items-end justify-center gap-1">
                  <div
                    title={`Nạp ${label}: ${formatVnd(item.deposit)}`}
                    style={{ height: `${depPct}%` }}
                    className={`w-3 rounded-t-md transition-all sm:w-4 ${
                      item.deposit > 0 ? 'bg-emerald-500' : 'bg-slate-200'
                    }`}
                  />
                  <div
                    title={`Rút ${label}: ${formatVnd(item.withdraw)}`}
                    style={{ height: `${wdPct}%` }}
                    className={`w-3 rounded-t-md transition-all sm:w-4 ${
                      item.withdraw > 0 ? 'bg-rose-400' : 'bg-slate-200'
                    }`}
                  />
                </div>
                <span className="text-[10.5px] font-medium text-slate-500 tabular-nums">{label}</span>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-600 tabular-nums">
          <span>
            Chênh lệch dòng tiền ròng 7 ngày:{' '}
            <strong
              className={
                analytics.totalDeposits7d - analytics.totalWithdraws7d >= 0
                  ? 'text-emerald-700'
                  : 'text-rose-600'
              }
            >
              {analytics.totalDeposits7d - analytics.totalWithdraws7d >= 0 ? '+' : ''}
              {formatVnd(analytics.totalDeposits7d - analytics.totalWithdraws7d)}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1 text-[11.5px] text-slate-500">
            <TrendingUp size={13} className="text-[#077d8e]" />
            Cập nhật trực tiếp theo thời gian thực
          </span>
        </div>
      </section>

      {/* 2. Phân bố hạng thẻ & Vốn hệ sinh thái */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <div className="flex items-center gap-2">
            <PieChart size={16} className="text-[#077d8e]" />
            <h2 className="text-[14.5px] font-bold text-slate-900">Phân bố hạng thẻ</h2>
          </div>
          <div className="mt-3 space-y-2.5">
            {TIER_ORDER.map((tierId) => {
              const count = analytics.tierCounts[tierId] ?? 0;
              const pct = Math.round((count / totalUsers) * 100);
              return (
                <div key={tierId}>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-slate-700">{TIER_LABELS_VI[tierId]}</span>
                    <span className="font-medium text-slate-500 tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${TIER_BAR_COLORS[tierId]}`}
                      style={{ width: `${Math.max(count > 0 ? 6 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3">
          <p className="text-[12px] font-bold text-slate-800">Vốn theo hệ sinh thái</p>
          <div className="mt-2 space-y-1.5">
            {BRAND_LIST.map((brand) => {
              const stats = analytics.brandTotals[brand];
              const pct =
                analytics.totalInvestedAll > 0
                  ? Math.round((stats.amount / analytics.totalInvestedAll) * 100)
                  : 0;
              return (
                <div key={brand} className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                    <span className={`size-2 rounded-full ${BRAND_COLORS[brand]}`} />
                    {brand} ({stats.count})
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatCompactVnd(stats.amount)} đ {pct > 0 ? `(${pct}%)` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
