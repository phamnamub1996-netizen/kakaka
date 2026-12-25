import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileBadge,
  FilePenLine,
  FileText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BRAND_LEGAL_ENTITIES } from '../../data/projects';
import { WING_PATH } from '../../data/tiers.js';
import { formatDate, formatVnd } from '../../lib/format';
import { computeContractSchedule } from '../../services/contractPayoutService';
import type {
  InvestmentBrand,
  InvestmentRecord,
  KycStatus,
  LinkedCard,
  Member,
  PaymentMethodType,
  PersonalInfo,
  SignatureData,
} from '../../types';
import ContractDocument from '../ContractDocument';
import SubPage from './SubPage';

type FilterBrand = 'Tất cả' | InvestmentBrand;

const FILTER_TABS: FilterBrand[] = [
  'Tất cả',
  'Vinhomes',
  'VinFast',
  'Vinpearl',
  'Quỹ VinGroup',
];

const PAYMENT_LABELS: Record<PaymentMethodType, string> = {
  vpoint: 'Số dư tài khoản (VNĐ)',
  wallet: 'Ví VinClub Pay',
  bank: 'Chuyển khoản QR / Ngân hàng',
};

interface ContractItem {
  id: string;
  code: string;
  reconciliationCode?: string;
  brand: InvestmentBrand;
  title: string;
  issuer: string;
  date: string;
  summary: string;
  clauses: string[];
  signatureImage?: string;
  investment?: InvestmentRecord;
}

const BASE_CONTRACTS: ContractItem[] = [
  {
    id: 'hd-quy-vingroup',
    code: 'VC-QVG-2026-014',
    reconciliationCode: 'DS-QVG014',
    brand: 'Quỹ VinGroup',
    title: 'Hợp đồng tham gia Quỹ Đầu tư Hệ sinh thái VinGroup',
    issuer: BRAND_LEGAL_ENTITIES['Quỹ VinGroup'],
    date: '2026-12-18',
    summary:
      'Văn bản xác nhận tham gia Quỹ đầu tư phát triển hệ sinh thái VinGroup và quy trình đối soát định kỳ quyền lợi hội viên.',
    clauses: [
      'Nguồn vốn đóng góp được phân bổ minh bạch vào các dự án trọng điểm thuộc hệ sinh thái VinGroup (Vinhomes, VinFast, Vinpearl).',
      'Mọi giao dịch góp vốn, chi trả lợi tức và tất toán được đối soát tự động qua mã đối soát riêng trên hệ thống VinClub.',
      'Hội viên có quyền kiểm tra lịch sử giao dịch, tải hoặc xem lại bản hợp đồng có chữ ký điện tử bất cứ lúc nào.',
    ],
  },
  {
    id: 'hd-vinhomes-sample',
    code: 'VC-VH-2026-001',
    reconciliationCode: 'DS-VH0001',
    brand: 'Vinhomes',
    title: 'Thỏa thuận khung ưu đãi & đầu tư bất động sản Vinhomes',
    issuer: BRAND_LEGAL_ENTITIES.Vinhomes,
    date: '2026-12-15',
    summary:
      'Quy định quyền lợi tham gia các dự án đại đô thị Vinhomes và cơ chế đối soát lợi nhuận theo kỳ hạn.',
    clauses: [
      'Hội viên VinClub được ưu tiên tiếp cận các gói đầu tư đại đô thị Vinhomes với hạn mức linh hoạt.',
      'Lợi nhuận toàn kỳ và ưu đãi thành viên được tổng hợp đối soát khi đến ngày đáo hạn hợp đồng.',
      'Chữ ký điện tử của hội viên là căn cứ xác thực hợp lệ trên toàn hệ sinh thái.',
    ],
  },
  {
    id: 'hd-vinfast-sample',
    code: 'VC-VF-2026-002',
    reconciliationCode: 'DS-VF0002',
    brand: 'VinFast',
    title: 'Biên bản hợp tác hạ tầng xanh & ưu đãi VinFast',
    issuer: BRAND_LEGAL_ENTITIES.VinFast,
    date: '2026-12-16',
    summary:
      'Xác nhận quyền lợi đầu tư hạ tầng trạm sạc V-Green và chính sách ưu đãi xe điện VinFast dành cho hội viên.',
    clauses: [
      'Hội viên tham gia gói đầu tư hạ tầng xanh VinFast được ghi nhận tỷ suất lợi nhuận cố định theo hợp đồng đã ký.',
      'Quy trình thanh toán và đối soát doanh thu được cập nhật trực tiếp tại mục Hợp đồng dự án.',
      'Mọi khiếu nại hoặc yêu cầu hỗ trợ được tiếp nhận 24/7 qua bộ phận CSKH VinClub.',
    ],
  },
  {
    id: 'hd-vinpearl-sample',
    code: 'VC-VP-2026-003',
    reconciliationCode: 'DS-VP0003',
    brand: 'Vinpearl',
    title: 'Thỏa thuận đầu tư nghỉ dưỡng & đặc quyền Vinpearl',
    issuer: BRAND_LEGAL_ENTITIES.Vinpearl,
    date: '2026-12-20',
    summary:
      'Ghi nhận quyền lợi hợp tác đầu tư tổ hợp nghỉ dưỡng 5 sao và ưu đãi phòng nghỉ, ẩm thực Vinpearl.',
    clauses: [
      'Nhà đầu tư hưởng tỷ suất sinh lời theo công suất khai thác và các ưu đãi đặc quyền tại hệ thống Vinpearl toàn quốc.',
      'Tất cả hợp đồng đã ký được lưu trữ tập trung để đối soát gốc và lãi minh bạch.',
      'Quyền lợi áp dụng song song theo hạng thẻ hội viên hiển thị trên tài khoản VinClub.',
    ],
  },
];

interface ContractsPageProps {
  member: Member;
  info?: PersonalInfo;
  kycStatus?: KycStatus;
  cards?: LinkedCard[];
  signature: SignatureData | null;
  signedIds: string[];
  investments?: InvestmentRecord[];
  onSign: (id: string) => void;
  onOpenSignature: () => void;
  onNotify: (text: string) => void;
  onBack: () => void;
}

export default function ContractsPage({
  member,
  info,
  kycStatus,
  cards,
  signature,
  signedIds,
  investments = [],
  onSign,
  onOpenSignature,
  onNotify,
  onBack,
}: ContractsPageProps) {
  const [selected, setSelected] = useState<ContractItem | null>(null);
  const [brandFilter, setBrandFilter] = useState<FilterBrand>('Tất cả');
  const signedSet = new Set(signedIds);

  const allContracts = useMemo<ContractItem[]>(() => {
    const investmentContracts: ContractItem[] = investments.map((inv) => ({
      id: inv.id,
      code: inv.contractCode || `VC-INV-${inv.id.slice(-6)}`,
      reconciliationCode: inv.reconciliationCode || `DS-${inv.id.slice(-6)}`,
      brand: inv.brand,
      title: `Hợp đồng đầu tư: ${inv.projectName}`,
      issuer: BRAND_LEGAL_ENTITIES[inv.brand],
      date: inv.startDate,
      summary: `Góp vốn ${formatVnd(inv.amount)} · Lợi nhuận ${inv.profitRateStr} (${inv.durationText}) · Đáo hạn ${formatDate(inv.maturityDate)}.`,
      clauses: [
        `Bên B (${member.name} – ${member.memberCode}) đã góp vốn ${formatVnd(inv.amount)} vào dự án ${inv.projectName} qua ${PAYMENT_LABELS[inv.paymentMethod]}.`,
        `Tỷ suất lợi nhuận toàn kỳ cam kết: ${inv.profitRateStr} (+${formatVnd(inv.expectedProfit)}) trong kỳ hạn ${inv.durationText} (đến ngày ${formatDate(inv.maturityDate)}).`,
        `${inv.paymentTerms}. Bản hợp đồng đã được ký điện tử và lưu trữ để theo dõi đối soát tự động.`,
      ],
      signatureImage: inv.signatureImage,
      investment: inv,
    }));
    return [...investmentContracts, ...BASE_CONTRACTS];
  }, [investments, member.memberCode, member.name]);

  const filteredContracts = useMemo(
    () =>
      brandFilter === 'Tất cả'
        ? allContracts
        : allContracts.filter((c) => c.brand === brandFilter),
    [allContracts, brandFilter],
  );

  const signedCount = allContracts.filter(
    (c) => signedSet.has(c.id) || Boolean(c.signatureImage),
  ).length;
  const totalInvested = investments.reduce((sum, inv) => sum + inv.amount, 0);
  const totalExpectedProfit = investments.reduce((sum, inv) => sum + inv.expectedProfit, 0);

  const handleSignSelected = () => {
    if (!selected) return;
    if (!signature) {
      onNotify('Vui lòng tạo chữ ký điện tử trước khi ký hợp đồng');
      onOpenSignature();
      return;
    }
    onSign(selected.id);
    onNotify(`Đã ký và lưu trữ ${selected.title}`);
  };

  return (
    <SubPage title="Hợp đồng dự án" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-3 pb-4">
        {/* Bảng tổng hợp lưu trữ & đối soát */}
        <section className="rounded-2xl bg-linear-to-br from-brand to-brand-deep p-4 text-white shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11.5px] text-white/75">Kho lưu trữ hợp đồng & Đối soát</p>
              <p className="mt-0.5 text-[20px] font-semibold tabular-nums">
                {signedCount}/{allContracts.length} hợp đồng đã ký
              </p>
            </div>
            <span className="grid size-11 place-items-center rounded-full bg-white/12 text-[#f0d394]">
              <FileBadge size={22} strokeWidth={1.8} aria-hidden="true" />
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-[12px]">
            <div>
              <p className="text-white/70">Tổng vốn đang đối soát</p>
              <p className="mt-0.5 text-[15px] font-bold text-[#f0d394] tabular-nums">
                {formatVnd(totalInvested)}
              </p>
            </div>
            <div>
              <p className="text-white/70">Lợi nhuận dự kiến</p>
              <p className="mt-0.5 text-[15px] font-bold text-mint tabular-nums">
                +{formatVnd(totalExpectedProfit)}
              </p>
            </div>
          </div>
        </section>

        {/* Bộ lọc liên kết 4 hệ sinh thái */}
        <div
          role="tablist"
          aria-label="Lọc hợp đồng theo hệ sinh thái"
          className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        >
          {FILTER_TABS.map((tab) => {
            const count =
              tab === 'Tất cả'
                ? allContracts.length
                : allContracts.filter((c) => c.brand === tab).length;
            const active = brandFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setBrandFilter(tab)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                  active
                    ? 'bg-brand text-white shadow-xs'
                    : 'bg-white text-ink ring-1 ring-brand/12 hover:bg-mint/40'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        {!signature && (
          <button
            type="button"
            onClick={onOpenSignature}
            className="flex items-center justify-between gap-3 rounded-2xl bg-mint px-4 py-3 text-left text-[13px] font-medium text-brand transition active:scale-[0.99]"
          >
            <span className="flex items-center gap-2.5">
              <FilePenLine size={18} strokeWidth={1.85} className="shrink-0" aria-hidden="true" />
              <span>Tạo chữ ký điện tử để ký nhanh các hợp đồng dự án.</span>
            </span>
            <ChevronRight size={16} strokeWidth={2} className="shrink-0" aria-hidden="true" />
          </button>
        )}

        {/* Danh sách hợp đồng đã lưu & trạng thái đối soát */}
        <ul className="flex flex-col gap-2.5">
          {filteredContracts.map((contract) => {
            const isSigned = signedSet.has(contract.id) || Boolean(contract.signatureImage);
            return (
              <li key={contract.id}>
                <button
                  type="button"
                  onClick={() => setSelected(contract)}
                  className="flex w-full items-start gap-3 rounded-2xl bg-white p-3.5 text-left shadow-sm ring-1 ring-brand/8 transition active:scale-[0.99]"
                >
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-xl ${
                      isSigned ? 'bg-emerald-50 text-emerald-600' : 'bg-mint text-brand'
                    }`}
                  >
                    <FileText size={20} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="rounded-md bg-brand/10 px-1.5 py-0.5 text-[10px] font-bold text-brand">
                        {contract.brand}
                      </span>
                      <span className="truncate text-[11.5px] text-muted tabular-nums">
                        {contract.code}
                        {contract.reconciliationCode ? ` · ${contract.reconciliationCode}` : ''}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-[14px] font-semibold text-ink">
                      {contract.title}
                    </span>

                    {contract.investment ? (
                      (() => {
                        const sched = computeContractSchedule(contract.investment);
                        return (
                          <span className="mt-1.5 block space-y-1.5">
                            <span className="block text-[12px] font-medium text-brand-deep tabular-nums">
                              Vốn: {formatVnd(contract.investment.amount)} · Lãi HĐ: +
                              {formatVnd(contract.investment.expectedProfit)} ({contract.investment.profitRateStr})
                            </span>
                            <span className="block">
                              <span className="flex items-center justify-between text-[11px] text-muted tabular-nums">
                                <span>
                                  {sched.isCompleted
                                    ? 'Hoàn tất kỳ hạn'
                                    : `Tiến độ ${sched.elapsedDays}/${sched.durationDays} ngày · Đáo hạn ${formatDate(contract.investment.maturityDate)}`}
                                </span>
                                <span className="font-semibold text-emerald-700">
                                  +{formatVnd(sched.accruedProfitSoFar)}
                                </span>
                              </span>
                              <span className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-brand/10">
                                <span
                                  className={`block h-full rounded-full transition-all ${
                                    sched.isCompleted ? 'bg-emerald-600' : 'bg-brand'
                                  }`}
                                  style={{ width: `${sched.progressPercent}%` }}
                                />
                              </span>
                            </span>
                          </span>
                        );
                      })()
                    ) : (
                      <span className="mt-0.5 block text-[12px] text-muted tabular-nums">
                        Ngày lập: {formatDate(contract.date)}
                      </span>
                    )}

                    <span className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold">
                      {isSigned ? (
                        <>
                          <BadgeCheck
                            size={15}
                            strokeWidth={2}
                            className="fill-emerald-600 text-white"
                            aria-hidden="true"
                          />
                          <span className="text-emerald-700">
                            {contract.investment
                              ? contract.investment.status === 'completed'
                                ? 'Đã tự động tất toán · Đã cộng gốc & lãi'
                                : 'Đang tính lãi tự động theo hợp đồng'
                              : 'Đã ký điện tử & Lưu trữ'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Clock size={14} className="text-amber-600" aria-hidden="true" />
                          <span className="text-amber-700">Chờ ký xác nhận</span>
                        </>
                      )}
                    </span>
                  </span>
                  <ChevronRight size={18} strokeWidth={1.75} className="mt-1 shrink-0 text-muted" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Modal Xem lại hợp đồng & Theo dõi đối soát */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="contract-dialog-title"
          className="absolute inset-0 z-40 flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-6"
        >
          <div className="no-scrollbar max-h-[92%] w-full animate-rise overflow-y-auto rounded-3xl bg-white shadow-2xl sm:max-w-2xl">
            <div className="relative flex items-start justify-between gap-3 overflow-hidden bg-brand-deep px-4 py-4 text-white">
              <svg
                aria-hidden="true"
                viewBox="0 0 180 120"
                className="pointer-events-none absolute -right-5 -bottom-7 w-32 opacity-[0.14]"
              >
                <path d={WING_PATH} fill="#f0d394" />
              </svg>
              <div className="relative min-w-0">
                <p className="text-[11.5px] font-medium text-[#f0d394] tabular-nums">
                  {selected.brand} · {selected.code}
                </p>
                <h3 id="contract-dialog-title" className="mt-0.5 text-[15.5px] font-semibold leading-snug">
                  {selected.title}
                </h3>
                <p className="mt-0.5 text-[11.5px] text-white/75">{selected.issuer}</p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setSelected(null)}
                className="relative grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-white active:bg-white/20"
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            <div className="flex flex-col gap-3 p-4">
              {/* Khung Theo dõi đối soát & tự động tính lãi theo hợp đồng */}
              {selected.investment &&
                (() => {
                  const sched = computeContractSchedule(selected.investment);
                  return (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[13px] font-bold text-emerald-900">
                          <ShieldCheck size={16} className="text-emerald-700" />
                          <span>Tiến độ tính lãi & Tự động trả hợp đồng</span>
                        </span>
                        <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10.5px] font-bold text-white">
                          {sched.isCompleted ? 'Đã trả gốc & lãi' : `${sched.progressPercent}% kỳ hạn`}
                        </span>
                      </div>

                      <div className="mt-2.5">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-200/70">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all"
                            style={{ width: `${sched.progressPercent}%` }}
                          />
                        </div>
                        <p className="mt-1.5 text-[11.5px] font-medium text-emerald-900 tabular-nums">
                          {sched.isCompleted
                            ? `Hợp đồng đã tất toán đủ ${formatVnd(sched.totalMaturityPayout)} về số dư tài khoản.`
                            : sched.remainingDays === 0
                              ? 'Hợp đồng đã đến ngày đáo hạn — hệ thống đang tự động hoàn trả gốc và lãi về số dư.'
                              : `Đã chạy ${sched.elapsedDays}/${sched.durationDays} ngày · Còn ${sched.remainingDays} ngày đến ngày tự động trả gốc & lãi (${formatDate(selected.investment.maturityDate)}).`}
                        </p>
                      </div>

                      <dl className="mt-2.5 divide-y divide-emerald-200/70 text-[12.5px]">
                        <div className="flex justify-between py-1.5">
                          <dt className="text-emerald-900/75">Mã đối soát</dt>
                          <dd className="font-bold text-emerald-950 tabular-nums">
                            {selected.investment.reconciliationCode}
                          </dd>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <dt className="text-emerald-900/75">Phương thức thanh toán</dt>
                          <dd className="font-semibold text-emerald-950">
                            {PAYMENT_LABELS[selected.investment.paymentMethod]}
                          </dd>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <dt className="text-emerald-900/75">Số vốn gốc</dt>
                          <dd className="font-bold text-brand-deep tabular-nums">
                            {formatVnd(selected.investment.amount)}
                          </dd>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <dt className="text-emerald-900/75">
                            Lợi nhuận cam kết ({selected.investment.profitRateStr})
                          </dt>
                          <dd className="font-bold text-emerald-700 tabular-nums">
                            +{formatVnd(selected.investment.expectedProfit)}
                          </dd>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <dt className="text-emerald-900/75">Lãi tạm tính đến hôm nay</dt>
                          <dd className="font-bold text-emerald-800 tabular-nums">
                            +{formatVnd(sched.accruedProfitSoFar)} (~+{formatVnd(sched.dailyProfitEstimate)}/ngày)
                          </dd>
                        </div>
                        <div className="flex justify-between py-1.5">
                          <dt className="text-emerald-900/75">Tổng tự động nhận khi đáo hạn</dt>
                          <dd className="font-bold text-brand-deep tabular-nums">
                            {formatVnd(selected.investment.amount + selected.investment.expectedProfit)}
                          </dd>
                        </div>
                        <div className="flex justify-between pt-1.5">
                          <dt className="text-emerald-900/75">Kỳ hạn hiệu lực</dt>
                          <dd className="font-semibold text-emerald-950 tabular-nums">
                            {formatDate(selected.investment.startDate)} → {formatDate(selected.investment.maturityDate)}
                          </dd>
                        </div>
                      </dl>

                      {/* Tiến trình đối soát 3 bước */}
                      <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-emerald-200 pt-2.5 text-center text-[10.5px] font-semibold">
                        <div className="rounded-lg bg-white/80 px-1.5 py-1.5 text-emerald-700">
                          <CheckCircle2 size={14} className="mx-auto mb-0.5" />
                          1. Đã ký số
                        </div>
                        <div className="rounded-lg bg-white/80 px-1.5 py-1.5 text-emerald-700">
                          <CheckCircle2 size={14} className="mx-auto mb-0.5" />
                          2. Đang tính lãi
                        </div>
                        {selected.investment.status === 'completed' ? (
                          <div className="rounded-lg bg-white/80 px-1.5 py-1.5 text-emerald-700">
                            <CheckCircle2 size={14} className="mx-auto mb-0.5" />
                            3. Đã trả gốc & lãi
                          </div>
                        ) : (
                          <div className="rounded-lg bg-white/80 px-1.5 py-1.5 text-brand-deep">
                            <Clock size={14} className="mx-auto mb-0.5 text-amber-600" />
                            3. Tự động đáo hạn
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

              {selected.investment ? (
                <ContractDocument
                  brand={selected.brand}
                  contractCode={selected.code}
                  reconciliationCode={selected.reconciliationCode}
                  projectName={selected.investment.projectName}
                  amount={selected.investment.amount}
                  durationText={selected.investment.durationText}
                  profitRate={selected.investment.profitRateStr}
                  expectedMaturityAmount={
                    selected.investment.amount + selected.investment.expectedProfit
                  }
                  startDate={selected.investment.startDate}
                  maturityDate={selected.investment.maturityDate}
                  paymentMethod={selected.investment.paymentMethod}
                  member={member}
                  info={info}
                  kycStatus={kycStatus}
                  cards={cards}
                  signatureImage={
                    selected.signatureImage ||
                    (signedSet.has(selected.id) ? signature?.dataUrl : undefined)
                  }
                  signedAt={selected.investment.signedAt}
                />
              ) : (
                <ContractDocument
                  brand={selected.brand}
                  contractCode={selected.code}
                  reconciliationCode={selected.reconciliationCode}
                  projectName={selected.title}
                  amountText="Theo gói tham gia & hạn mức đã đăng ký"
                  durationText="Theo phụ lục kỳ hạn đính kèm"
                  profitRate="Theo biểu suất công bố từng kỳ"
                  startDate={selected.date}
                  summaryText={selected.summary}
                  customClauses={selected.clauses.map((clause, idx) => ({
                    heading: `Điều ${idx + 1}: Nội dung thỏa thuận`,
                    body: clause,
                  }))}
                  member={member}
                  info={info}
                  kycStatus={kycStatus}
                  cards={cards}
                  signatureImage={signedSet.has(selected.id) ? signature?.dataUrl : undefined}
                  signedAt={signedSet.has(selected.id) ? signature?.updatedAt : undefined}
                />
              )}

              {signedSet.has(selected.id) || selected.signatureImage ? (
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="h-11 w-full rounded-full bg-brand text-[14px] font-semibold text-white"
                >
                  Đóng văn bản
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignSelected}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand text-[14px] font-semibold text-white transition active:scale-[0.98]"
                >
                  <FilePenLine size={17} strokeWidth={1.9} aria-hidden="true" />
                  <span>{signature ? 'Ký bằng chữ ký điện tử' : 'Tạo chữ ký để ký'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </SubPage>
  );
}
