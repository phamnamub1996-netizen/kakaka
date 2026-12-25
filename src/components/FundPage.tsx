import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileBadge,
  Landmark,
  Layers,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  FUND_FAQS,
  FUND_HEADLINE,
  FUND_NAV_SERIES,
  FUND_PILLAR_ALLOCATIONS,
  type FundTimeframe,
} from '../data/fund';
import { vingroupFundProjects } from '../data/projects';
import type { Account } from '../hooks/useAccount';
import { formatDate, formatVnd } from '../lib/format';
import type { InvestmentBrand } from '../types';
import EcosystemInvestmentPage from './EcosystemInvestmentPage';
import EcosystemMap from './EcosystemMap';

interface FundPageProps {
  account: Account;
  onBack: () => void;
  onOpenContracts: () => void;
  onOpenChat?: (initialText?: string) => void;
  onOpenBrand?: (brand: Exclude<InvestmentBrand, 'Quỹ VinGroup'>) => void;
  onNotify: (text: string) => void;
}

const TIMEFRAMES: FundTimeframe[] = ['1T', '3T', '6T', '1N'];

export default function FundPage({
  account,
  onBack,
  onOpenContracts,
  onOpenChat,
  onOpenBrand,
  onNotify,
}: FundPageProps) {
  const [timeframe, setTimeframe] = useState<FundTimeframe>('6T');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number>(5);
  const [openFaqId, setOpenFaqId] = useState<string | null>(FUND_FAQS[0]?.id ?? null);

  const navSeries = FUND_NAV_SERIES[timeframe];
  const clampedPointIdx = Math.min(selectedPointIdx, navSeries.length - 1);
  const activePoint = navSeries[clampedPointIdx];

  const myFundContracts = useMemo(
    () => account.investments.filter((inv) => inv.brand === 'Quỹ VinGroup'),
    [account.investments],
  );

  const myActivePrincipal = useMemo(
    () =>
      myFundContracts
        .filter((inv) => inv.status === 'active')
        .reduce((sum, inv) => sum + inv.amount, 0),
    [myFundContracts],
  );

  const myExpectedProfit = useMemo(
    () =>
      myFundContracts
        .filter((inv) => inv.status === 'active')
        .reduce((sum, inv) => sum + inv.expectedProfit, 0),
    [myFundContracts],
  );

  // Tọa độ SVG cho biểu đồ tăng trưởng NAV/CCQ
  const chartW = 540;
  const chartH = 180;
  const padL = 18;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const minNav = Math.min(...navSeries.map((p) => p.navPerUnit)) - 1200;
  const maxNav = Math.max(...navSeries.map((p) => p.navPerUnit)) + 900;
  const navSpan = Math.max(1, maxNav - minNav);

  const getX = (idx: number) =>
    padL + (idx / Math.max(1, navSeries.length - 1)) * plotW;
  const getY = (nav: number) =>
    padT + plotH - ((nav - minNav) / navSpan) * plotH;

  const linePts = navSeries.map((p, idx) => `${getX(idx)},${getY(p.navPerUnit)}`).join(' ');
  const areaPath = `M ${getX(0)},${padT + plotH} ${navSeries
    .map((p, idx) => `L ${getX(idx)},${getY(p.navPerUnit)}`)
    .join(' ')} L ${getX(navSeries.length - 1)},${padT + plotH} Z`;

  const listHeaderSlot = (
    <div className="space-y-5">
      {/* 1. Hero Tổng quan Quỹ & Vị thế thành viên */}
      <section className="overflow-hidden rounded-2xl bg-linear-to-br from-[#062a40] via-[#083a56] to-[#077d8e] p-5 text-white shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-medium text-[#7ef0f2]">
              {FUND_HEADLINE.fundCode} · {FUND_HEADLINE.settlementWindow}
            </p>
            <h2 className="mt-1 font-display text-[19px] leading-snug font-extrabold tracking-[-0.02em] text-white sm:text-[22px]">
              {FUND_HEADLINE.entityName}
            </h2>
            <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-white/80">
              <Landmark size={14} className="shrink-0 text-[#7ef0f2]" aria-hidden="true" />
              <span>Giám sát tài sản: {FUND_HEADLINE.custodianBank}</span>
            </p>
          </div>

          <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-right backdrop-blur-xs tabular-nums">
            <p className="text-[11px] font-medium text-white/75">NAV / Chứng chỉ quỹ</p>
            <p className="mt-0.5 text-[22px] font-bold text-white">
              {FUND_HEADLINE.navPerUnit.toLocaleString('vi-VN')} đ
            </p>
            <p className="text-[12px] font-semibold text-[#6df0f2]">
              {FUND_HEADLINE.ytdGrowthText} từ đầu năm
            </p>
          </div>
        </div>

        {/* Thống kê quy mô & Vị thế tài khoản */}
        <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-white/15 pt-4 sm:grid-cols-3 tabular-nums">
          <div className="rounded-xl bg-black/15 px-3.5 py-2.5">
            <dt className="text-[11px] text-white/70">Tổng tài sản quản lý (AUM)</dt>
            <dd className="mt-0.5 text-[16px] font-bold text-white">{FUND_HEADLINE.totalAumText}</dd>
          </div>
          <div className="rounded-xl bg-black/15 px-3.5 py-2.5">
            <dt className="text-[11px] text-white/70">Vốn bạn đang tham gia Quỹ</dt>
            <dd className="mt-0.5 text-[16px] font-bold text-[#6df0f2]">
              {formatVnd(myActivePrincipal)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl bg-black/15 px-3.5 py-2.5">
            <div className="min-w-0">
              <dt className="text-[11px] text-white/70">Lợi nhuận kỳ dự kiến</dt>
              <dd className="mt-0.5 truncate text-[16px] font-bold text-emerald-300">
                +{formatVnd(myExpectedProfit)}
              </dd>
            </div>
            {myFundContracts.length > 0 && (
              <button
                type="button"
                onClick={onOpenContracts}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2.5 text-[11.5px] font-semibold text-white whitespace-nowrap transition hover:bg-white/25"
              >
                <FileBadge size={13} />
                <span>Hợp đồng ({myFundContracts.length})</span>
              </button>
            )}
          </div>
        </dl>
      </section>

      {/* 2. Biểu đồ hiệu suất NAV/CCQ tương tác */}
      <section className="rounded-2xl border border-brand/15 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-[15.5px] font-semibold text-brand-deep">
              <TrendingUp size={17} className="shrink-0 text-brand" aria-hidden="true" />
              <span>Biểu đồ hiệu suất NAV Quỹ</span>
            </h3>
            <p className="mt-0.5 text-[12px] text-muted">
              Chạm vào các mốc thời gian để xem giá trị chứng chỉ quỹ & yếu tố dẫn dắt
            </p>
          </div>

          <div
            role="group"
            aria-label="Khung thời gian hiệu suất Quỹ"
            className="flex shrink-0 rounded-xl bg-canvas p-1"
          >
            {TIMEFRAMES.map((tf) => {
              const active = timeframe === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTimeframe(tf);
                    setSelectedPointIdx(FUND_NAV_SERIES[tf].length - 1);
                  }}
                  className={`h-8 min-w-[38px] rounded-lg px-2.5 text-[12px] font-semibold whitespace-nowrap transition ${
                    active ? 'bg-white text-brand shadow-xs' : 'text-muted hover:text-ink'
                  }`}
                >
                  {tf}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-mint/45 px-4 py-3 tabular-nums">
          <div>
            <p className="text-[11.5px] font-medium text-muted">
              Mốc {activePoint.dateText} ({activePoint.label})
            </p>
            <p className="mt-0.5 text-[18px] font-bold text-brand-deep">
              {activePoint.navPerUnit.toLocaleString('vi-VN')} đ / CCQ
              <span className="ml-2 text-[13px] font-bold text-emerald-700">
                +{activePoint.growthPct.toFixed(2).replace('.', ',')}%
              </span>
            </p>
          </div>
          <p className="max-w-md text-[12px] leading-snug text-brand-deep/85">{activePoint.note}</p>
        </div>

        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          role="img"
          aria-label="Biểu đồ hiệu suất NAV Quỹ VinGroup"
          className="mt-3 w-full overflow-visible"
        >
          <defs>
            <linearGradient id="vgf-nav-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0bb8c4" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#077d8e" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="vgf-nav-stroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#083a56" />
              <stop offset="55%" stopColor="#077d8e" />
              <stop offset="100%" stopColor="#0bb8c4" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((t) => {
            const y = padT + t * plotH;
            return (
              <line
                key={t}
                x1={padL}
                x2={chartW - padR}
                y1={y}
                y2={y}
                stroke="#077d8e"
                strokeOpacity="0.14"
                strokeDasharray="4 3"
              />
            );
          })}

          <path d={areaPath} fill="url(#vgf-nav-area)" />

          <polyline
            fill="none"
            stroke="url(#vgf-nav-stroke)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePts}
          />

          {navSeries.map((pt, idx) => {
            const cx = getX(idx);
            const cy = getY(pt.navPerUnit);
            const active = idx === clampedPointIdx;
            return (
              <g key={`${timeframe}-${pt.label}`}>
                {active && (
                  <line
                    x1={cx}
                    x2={cx}
                    y1={padT}
                    y2={padT + plotH}
                    stroke="#077d8e"
                    strokeOpacity="0.35"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={active ? 6.5 : 4.5}
                  fill={active ? '#0bb8c4' : '#ffffff'}
                  stroke="#083a56"
                  strokeWidth={active ? 2.5 : 2}
                  className="cursor-pointer"
                  onClick={() => setSelectedPointIdx(idx)}
                />
                <text
                  x={cx}
                  y={chartH - 6}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={active ? '700' : '500'}
                  fill={active ? '#077d8e' : '#466a78'}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      {/* 3. Cơ cấu phân bổ vốn 4 trụ cột hệ sinh thái */}
      <section className="rounded-2xl border border-brand/15 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-[15.5px] font-semibold text-brand-deep">
              <Layers size={17} className="shrink-0 text-brand" aria-hidden="true" />
              <span>Cơ cấu phân bổ tài sản Quỹ</span>
            </h3>
            <p className="mt-0.5 text-[12px] text-muted">
              Đa dạng hóa tự động qua 4 trụ cột cốt lõi để cân bằng lợi suất và thanh khoản
            </p>
          </div>
        </div>

        {/* Thanh tỷ trọng tổng hợp */}
        <div
          aria-label="Thanh tỷ trọng phân bổ Quỹ VinGroup"
          className="mt-3.5 flex h-3 w-full overflow-hidden rounded-full bg-canvas"
        >
          {FUND_PILLAR_ALLOCATIONS.map((pillar) => (
            <div
              key={pillar.id}
              title={`${pillar.shortName}: ${pillar.weightPct}%`}
              style={{ width: `${pillar.weightPct}%`, backgroundColor: pillar.color }}
              className="h-full border-r border-white/60 last:border-r-0"
            />
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {FUND_PILLAR_ALLOCATIONS.map((pillar) => (
            <div
              key={pillar.id}
              className="flex flex-col justify-between gap-2.5 rounded-xl border border-brand/12 bg-canvas/55 p-3.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2 tabular-nums">
                  <span className="inline-flex items-center gap-2 text-[13.5px] font-bold text-brand-deep">
                    <span
                      aria-hidden="true"
                      className="inline-block size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: pillar.color }}
                    />
                    <span>{pillar.shortName}</span>
                  </span>
                  <span className="text-[14px] font-bold text-brand">{pillar.weightPct}%</span>
                </div>
                <p className="mt-1 text-[11.5px] font-semibold text-brand-deep/80">
                  {pillar.role} · <span className="text-emerald-700">{pillar.targetYield}</span>
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">{pillar.summary}</p>
              </div>

              {pillar.targetBrand && onOpenBrand && (
                <button
                  type="button"
                  onClick={() => onOpenBrand(pillar.targetBrand!)}
                  className="inline-flex h-9 w-fit items-center gap-1 rounded-lg bg-white px-3 text-[12px] font-semibold text-brand shadow-2xs transition hover:bg-mint/60"
                >
                  <span>Xem dự án {pillar.targetBrand}</span>
                  <ArrowRight size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Tiêu đề danh sách gói chứng chỉ Quỹ */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
        <div>
          <h3 className="font-display text-[17.5px] font-extrabold tracking-[-0.015em] text-brand-deep">
            Gói chứng chỉ Quỹ VinGroup đang mở
          </h3>
          <p className="text-[12.5px] font-normal text-muted">
            Chọn gói phù hợp kỳ hạn để ký hợp đồng điện tử trực tiếp bằng VNĐ
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
          <ShieldCheck size={14} />
          <span>Đối soát VNĐ 1:1</span>
        </span>
      </div>
    </div>
  );

  const listFooterSlot = (
    <div className="space-y-6 pt-2">
      {/* 4. Bản đồ Google Maps hệ sinh thái thực tế */}
      <EcosystemMap
        initialCategory="all"
        title="Bản đồ Tài sản Hệ sinh thái VinGroup"
        subtitle="Tra cứu vị trí thực tế Vinhomes, VinFast & Vinpearl trực tiếp từ Google Maps"
      />

      {/* 5. Hợp đồng Quỹ VinGroup của hội viên */}
      <section className="rounded-2xl border border-brand/15 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-[15.5px] font-semibold text-brand-deep">
              <Building2 size={17} className="shrink-0 text-brand" aria-hidden="true" />
              <span>Hợp đồng Quỹ VinGroup của bạn</span>
            </h3>
            <p className="mt-0.5 text-[12px] text-muted">
              Theo dõi trạng thái đáo hạn & tất toán VNĐ trực tiếp trên hệ thống
            </p>
          </div>
          {myFundContracts.length > 0 && (
            <button
              type="button"
              onClick={onOpenContracts}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-mint px-3 text-[12px] font-semibold text-brand transition hover:bg-aqua/25"
            >
              <span>Tất cả hợp đồng</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>

        {myFundContracts.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-brand/20 bg-canvas/60 px-4 py-6 text-center">
            <p className="text-[13px] font-semibold text-brand-deep">
              Bạn chưa có hợp đồng nào tại Quỹ VinGroup
            </p>
            <p className="mt-1 text-[12px] text-muted">
              Chọn một gói chứng chỉ Quỹ phía trên và ký điện tử để bắt đầu tích lũy sinh lời.
            </p>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-brand/10">
            {myFundContracts.map((inv) => {
              const settled = inv.status === 'completed';
              return (
                <li
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-[13px] tabular-nums"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold text-brand-deep">
                        {inv.projectName}
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${
                          settled ? 'text-emerald-700' : 'text-brand'
                        }`}
                      >
                        <CheckCircle2 size={12} />
                        <span>{settled ? 'Đã tất toán' : 'Đang hiệu lực'}</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-muted">
                      Mã {inv.contractCode} · {inv.profitRateStr} ({inv.durationText}) · Đáo hạn{' '}
                      {formatDate(inv.maturityDate)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold text-brand-deep">{formatVnd(inv.amount)}</p>
                    <p className="text-[11.5px] font-semibold text-emerald-700">
                      +{formatVnd(inv.expectedProfit)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 6. FAQ Quỹ VinGroup */}
      <section className="rounded-2xl border border-brand/15 bg-white p-4 shadow-xs sm:p-5">
        <h3 className="text-[15.5px] font-semibold text-brand-deep">
          Câu hỏi thường gặp về Quỹ VinGroup
        </h3>
        <ul className="mt-2 divide-y divide-brand/10">
          {FUND_FAQS.map((faq) => {
            const isOpen = openFaqId === faq.id;
            return (
              <li key={faq.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 py-3 text-left"
                >
                  <span className="text-[13.5px] font-semibold text-ink">{faq.question}</span>
                  <ChevronDown
                    size={17}
                    className={`shrink-0 text-brand transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <p className="pb-3.5 text-[13px] leading-relaxed text-muted">{faq.answer}</p>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );

  return (
    <EcosystemInvestmentPage
      brand="Quỹ VinGroup"
      pageTitle="Quỹ VinGroup"
      account={account}
      fallbackProjects={vingroupFundProjects}
      listHeaderSlot={listHeaderSlot}
      listFooterSlot={listFooterSlot}
      onBack={onBack}
      onOpenContracts={onOpenContracts}
      onOpenChat={onOpenChat}
      onNotify={onNotify}
    />
  );
}
