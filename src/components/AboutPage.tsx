import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Crown,
  Eye,
  Lock,
  Maximize2,
  MessageCircle,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { benefits } from '../data/account';
import { features } from '../data/content.js';
import { getTier, WING_PATH } from '../data/tiers.js';
import type { CardTier, Member } from '../types';
import EcosystemMap from './EcosystemMap';
import SubPage from './profile/SubPage';

const ABOUT_IMAGE = '/assets/aistudio/564B5E7E-FF68-4BE1-A2D4-7E457D6ECFE5_77ca4983.png';
const ABOUT_IMAGE_ALT =
  'VinClub - Nền tảng tích lũy và đầu tư nội bộ với hệ sinh thái nội bộ khép kín và các hạng thẻ Gold, Platinum, Diamond';

const SHOWCASE_TIERS: CardTier[] = ['gold', 'platinum', 'diamond'];

const TIER_HIGHLIGHTS: Record<Exclude<CardTier, 'member'>, string> = {
  gold: 'Chào mừng 50.000.000 VNĐ, lãi suất tham chiếu 0,4% cùng ưu đãi toàn hệ sinh thái.',
  platinum: 'Chào mừng 150.000.000 VNĐ, lãi suất tham chiếu 0,8% cùng đặc quyền VinFast, Vinschool, Vinmec.',
  diamond: 'Chào mừng 300.000.000 VNĐ, lãi suất tham chiếu 1,2% cùng bác sĩ riêng tại nhà và ưu đãi cao nhất.',
};

const coreValues = [
  {
    icon: Wallet,
    title: 'Tích lũy linh hoạt',
    detail: 'Nạp tiền hoặc tích lũy từ chi tiêu, hoàn tiền trực tiếp vào ví/hạng thẻ thành viên.',
  },
  {
    icon: TrendingUp,
    title: 'Sinh lời bền vững',
    detail: 'Tái đầu tư có kiểm soát vào hệ sinh thái để tạo lợi nhuận và chi trả lãi suất nội bộ cạnh tranh.',
  },
  {
    icon: Crown,
    title: 'Đặc quyền theo hạng',
    detail: 'Hạng thẻ càng cao và số dư tích lũy càng lớn thì tỷ lệ sinh lời cùng ưu đãi dịch vụ càng vượt trội.',
  },
  {
    icon: RefreshCw,
    title: 'Thanh khoản thuận tiện',
    detail: 'Sử dụng linh hoạt cả gốc lẫn lãi để chi tiêu trong hệ sinh thái hoặc rút về tài khoản ngân hàng theo quy định.',
  },
];

const closedLoopSteps = [
  {
    step: 1,
    shortLabel: 'Huy động',
    title: 'Huy động nguồn vốn khép kín',
    detail:
      'Thành viên nạp tiền mặt, chuyển khoản hoặc tích lũy từ chi tiêu và hoàn tiền vào ví/hạng thẻ trên hệ thống.',
  },
  {
    step: 2,
    shortLabel: 'Sinh lời',
    title: 'Tạo dòng tiền và sinh lời',
    detail:
      'Đơn vị quản lý tái đầu tư nguồn vốn nhàn rỗi vào các dự án, vốn lưu động, dịch vụ trong hệ sinh thái hoặc công cụ tài chính an toàn, hướng tới mức sinh lời cao hơn chi phí chi trả.',
  },
  {
    step: 3,
    shortLabel: 'Phân bổ',
    title: 'Phân bổ quyền lợi theo hạng thẻ',
    detail:
      'Lợi nhuận được chia lại dưới dạng lãi suất nội bộ và đặc quyền tương ứng từng cấp độ thẻ.',
  },
  {
    step: 4,
    shortLabel: 'Thanh khoản',
    title: 'Thanh khoản nội bộ',
    detail:
      'Thành viên chi tiêu trực tiếp trong hệ sinh thái hoặc rút về ngân hàng đúng kỳ hạn, hạn mức quy định.',
  },
];

const faqs = [
  {
    question: 'Tôi có thể rút tiền tích lũy khi nào?',
    answer:
      'Thành viên có thể sử dụng linh hoạt cả gốc lẫn lãi để chi tiêu trực tiếp trong hệ sinh thái hoặc rút về tài khoản ngân hàng đúng kỳ hạn, hạn mức quy định trên hệ thống.',
  },
  {
    question: 'Kỳ hạn và lãi suất nội bộ được áp dụng như thế nào?',
    answer:
      'Nguồn vốn nhàn rỗi được tái đầu tư có kiểm soát vào hệ sinh thái để tạo dòng tiền và sinh lời, sau đó phân bổ lại dưới dạng lãi suất nội bộ cạnh tranh tương ứng từng hạng thẻ.',
  },
  {
    question: 'Hạng thẻ ảnh hưởng thế nào đến quyền lợi thành viên?',
    answer:
      'Hạng thẻ càng cao (Gold, Platinum, Diamond) và số dư tích lũy càng lớn thì tỷ lệ sinh lời cùng các đặc quyền dịch vụ trong hệ sinh thái càng vượt trội.',
  },
  {
    question: 'Tôi có thể dùng ưu đãi tại những thương hiệu nào?',
    answer:
      'Thành viên có thể sử dụng quyền lợi và ưu đãi tại các thương hiệu thuộc hệ sinh thái VinClub gồm Vinhomes, Vinpearl, VinFast và Giải trí.',
  },
];

const ECOSYSTEM_IDS = new Set(['vinhomes', 'vinpearl', 'vinfast', 'giai-tri']);
const ecosystemBrands = features.filter(
  (item): item is { id: string; label: string; image: string } =>
    ECOSYSTEM_IDS.has(item.id) && Boolean(item.image),
);

interface AboutPageProps {
  member: Pick<Member, 'name' | 'tier'> & { memberCode?: string };
  onBack: () => void;
  onOpenPrivileges: () => void;
  onOpenChat: () => void;
  onEcosystemAction: (label: string) => void;
}

export default function AboutPage({
  member,
  onBack,
  onOpenPrivileges,
  onOpenChat,
  onEcosystemAction,
}: AboutPageProps) {
  const [zoomed, setZoomed] = useState(false);
  const initialTier: Exclude<CardTier, 'member'> =
    member.tier === 'member' ? 'gold' : member.tier;
  const [selectedTier, setSelectedTier] = useState<Exclude<CardTier, 'member'>>(initialTier);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  useEffect(() => {
    setSelectedTier(member.tier === 'member' ? 'gold' : member.tier);
  }, [member.tier]);

  const activeTierInfo = getTier(selectedTier);
  const tierBenefits = benefits.filter((b) => b.from === selectedTier);
  const activeStep = closedLoopSteps[activeStepIndex];
  const progressPercent = (activeStepIndex / (closedLoopSteps.length - 1)) * 100;

  return (
    <>
      <SubPage title="Về chúng tôi" onBack={onBack}>
        <div className="flex shrink-0 flex-col gap-6 pb-4">
          {/* Ảnh giới thiệu */}
          <button
            type="button"
            onClick={() => setZoomed(true)}
            aria-label="Phóng to ảnh giới thiệu VinClub"
            className="group relative block w-full overflow-hidden rounded-2xl bg-[#002975] shadow-sm transition active:scale-[0.99]"
          >
            <img
              src={ABOUT_IMAGE}
              alt={ABOUT_IMAGE_ALT}
              referrerPolicy="no-referrer"
              className="block h-auto w-full"
              draggable={false}
            />
            <span
              aria-hidden="true"
              className="absolute right-2.5 bottom-2.5 grid size-8 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm transition group-hover:bg-black/60"
            >
              <Maximize2 size={15} strokeWidth={2} />
            </span>
          </button>

          {/* Giới thiệu chung */}
          <section aria-labelledby="about-intro-title" className="rounded-2xl bg-white p-5 shadow-sm">
            <h2
              id="about-intro-title"
              className="text-[19px] leading-snug font-semibold text-balance text-ink"
            >
              VinClub
            </h2>
            <p className="mt-1 text-[13px] font-medium text-brand">
              Nền tảng tích lũy và đầu tư nội bộ
            </p>
            <p className="mt-3 text-[14px] leading-[1.65] text-ink/85">
              <strong className="font-semibold text-ink">VinClub</strong> là nền tảng tích lũy và đầu tư nội bộ dành riêng cho thành viên trong hệ sinh thái. Nền tảng vận hành từ nguồn vốn do chính cộng đồng thành viên đóng góp và tích lũy nhằm luân chuyển dòng tiền, tài trợ cho các dự án phát triển chung và tối ưu hóa giá trị dài hạn.
            </p>
          </section>

          {/* Giá trị cốt lõi */}
          <section aria-labelledby="about-values-title" className="flex flex-col gap-2.5">
            <h2
              id="about-values-title"
              className="px-1 text-[16px] leading-snug font-semibold text-balance text-ink"
            >
              Giá trị cốt lõi dành cho thành viên
            </h2>
            <ul className="divide-y divide-brand/10 rounded-2xl bg-white px-4 shadow-sm">
              {coreValues.map(({ icon: Icon, title, detail }) => (
                <li key={title} className="flex items-start gap-3.5 py-4">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-mint text-brand">
                    <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[14.5px] leading-snug font-semibold text-ink">
                      {title}
                    </h3>
                    <p className="mt-1 text-[13.5px] leading-[1.6] text-muted">
                      {detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* Ý tưởng 2: Thẻ minh họa 3 hạng Gold / Platinum / Diamond */}
          <section aria-labelledby="about-tiers-title" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between px-1">
              <h2
                id="about-tiers-title"
                className="text-[16px] leading-snug font-semibold text-balance text-ink"
              >
                Đặc quyền 3 hạng thẻ
              </h2>
              <span className="text-[12px] text-muted">Chạm để xem</span>
            </div>

            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pt-1 pb-2">
              {SHOWCASE_TIERS.map((tierId) => {
                const tier = getTier(tierId);
                const isSelected = selectedTier === tierId;
                return (
                  <button
                    key={tierId}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedTier(tierId as Exclude<CardTier, 'member'>)}
                    className={`relative aspect-[8/5] w-[min(248px,76vw)] shrink-0 snap-center overflow-hidden rounded-2xl text-left transition ${
                      isSelected
                        ? 'scale-100 shadow-lg shadow-brand-deep/20 ring-2 ring-brand ring-offset-2 ring-offset-canvas'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ color: tier.ink }}
                  >
                    <img
                      src={tier.fullArt}
                      alt={`Thẻ VinClub hạng ${tier.label}`}
                      className="absolute inset-0 size-full object-cover"
                      draggable={false}
                    />
                    <div
                      className="absolute inset-0 rounded-2xl"
                      style={{
                        background: `linear-gradient(10deg, ${tier.scrim}f0 0%, ${tier.scrim}99 34%, transparent 58%)`,
                        boxShadow: `inset 0 0 0 1px ${tier.rim}`,
                      }}
                    />
                    <div className="absolute top-2.5 right-3 flex items-center gap-1.5">
                      {member.tier === tierId && (
                        <span className="rounded-md bg-white/25 px-2 py-0.5 text-[10px] font-bold backdrop-blur-xs">
                          Hạng hiện tại
                        </span>
                      )}
                    </div>
                    <div className="absolute right-3 bottom-2.5 left-3.5 flex items-end justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-bold uppercase tracking-wide">
                          {member.name}
                        </span>
                        <span className="block truncate font-mono text-[10px] opacity-85 tabular-nums">
                          {member.memberCode}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11.5px] font-semibold opacity-95">
                        {tier.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-ink">
                  {activeTierInfo.title}
                </h3>
                {member.tier === selectedTier && (
                  <span className="shrink-0 text-[12px] font-medium text-brand">
                    Hạng của bạn
                  </span>
                )}
              </div>
              <p className="mt-1 text-[13.5px] leading-[1.55] text-muted">
                {TIER_HIGHLIGHTS[selectedTier]}
              </p>
              <ul className="mt-3 divide-y divide-brand/10 border-t border-brand/10">
                {tierBenefits.map((benefit) => (
                  <li key={benefit.title} className="flex items-start gap-2.5 py-2.5">
                    <Check
                      size={16}
                      strokeWidth={2}
                      className="mt-0.5 shrink-0 text-brand"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 text-[13.5px] leading-snug text-ink/90">
                      <strong className="font-medium text-ink">{benefit.title}</strong>
                      <span className="text-muted"> · {benefit.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Ý tưởng 3: Sơ đồ 4 bước tương tác */}
          <section aria-labelledby="about-loop-title" className="flex flex-col gap-2.5">
            <h2
              id="about-loop-title"
              className="px-1 text-[16px] leading-snug font-semibold text-balance text-ink"
            >
              Cơ chế vận hành khép kín (4 bước)
            </h2>
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="absolute top-[18px] right-[12.5%] left-[12.5%] h-0.5 bg-brand/15"
                >
                  <div
                    className="h-full bg-brand transition-all duration-200"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div
                  role="tablist"
                  aria-label="Các bước vận hành khép kín"
                  className="relative grid grid-cols-4 gap-1"
                >
                  {closedLoopSteps.map(({ step, shortLabel }, index) => {
                    const isActive = index === activeStepIndex;
                    const isDone = index < activeStepIndex;
                    return (
                      <button
                        key={step}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-controls={`loop-step-panel-${step}`}
                        id={`loop-step-tab-${step}`}
                        onClick={() => setActiveStepIndex(index)}
                        className="group flex min-h-[44px] flex-col items-center gap-1.5 rounded-xl py-0.5"
                      >
                        <span
                          className={`grid size-8 place-items-center rounded-full text-[13px] font-semibold tabular-nums transition ${
                            isActive
                              ? 'bg-brand-deep text-white shadow-sm ring-4 ring-mint'
                              : isDone
                                ? 'bg-brand text-white'
                                : 'bg-canvas text-muted group-hover:text-brand'
                          }`}
                        >
                          {step}
                        </span>
                        <span
                          className={`text-[11px] leading-tight whitespace-nowrap transition ${
                            isActive ? 'font-semibold text-brand-deep' : 'text-muted'
                          }`}
                        >
                          {shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                role="tabpanel"
                id={`loop-step-panel-${activeStep.step}`}
                aria-labelledby={`loop-step-tab-${activeStep.step}`}
                className="mt-5 border-t border-brand/10 pt-4"
              >
                <p className="text-[12px] font-medium text-brand tabular-nums">
                  Bước {activeStep.step} / {closedLoopSteps.length}
                </p>
                <h3 className="mt-1 text-[15px] leading-snug font-semibold text-ink">
                  {activeStep.title}
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-[1.6] text-muted">
                  {activeStep.detail}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-brand/10 pt-3">
                <button
                  type="button"
                  onClick={() =>
                    setActiveStepIndex((prev) =>
                      prev === 0 ? closedLoopSteps.length - 1 : prev - 1,
                    )
                  }
                  className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-muted transition hover:bg-canvas hover:text-ink active:scale-95"
                >
                  <ArrowLeft size={15} strokeWidth={1.9} aria-hidden="true" />
                  <span>Bước trước</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveStepIndex((prev) => (prev + 1) % closedLoopSteps.length)
                  }
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-mint px-3.5 text-[13px] font-semibold text-brand transition hover:bg-brand/15 active:scale-95"
                >
                  {activeStepIndex === closedLoopSteps.length - 1 ? (
                    <>
                      <RotateCw size={14} strokeWidth={2} aria-hidden="true" />
                      <span>Quay lại bước 1</span>
                    </>
                  ) : (
                    <>
                      <span>Bước tiếp</span>
                      <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Ý tưởng 4: Dải hệ sinh thái */}
          <section aria-labelledby="about-eco-title" className="flex flex-col gap-2.5">
            <h2
              id="about-eco-title"
              className="px-1 text-[16px] leading-snug font-semibold text-balance text-ink"
            >
              Hệ sinh thái VinClub
            </h2>
            <ul className="grid grid-cols-4 gap-1.5 rounded-2xl bg-white p-3 shadow-sm sm:gap-2 sm:p-4">
              {ecosystemBrands.map(({ id, label, image }) => (
                <li key={id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onEcosystemAction(label)}
                    className="group flex w-full min-w-0 flex-col items-center gap-1.5 rounded-xl py-1"
                  >
                    <img
                      src={image}
                      alt={label}
                      draggable={false}
                      className="size-11 rounded-[18%] object-cover shadow-sm transition group-active:scale-90 sm:size-12"
                    />
                    <span className="w-full break-words text-center text-[clamp(0.68rem,2.95vw,0.78rem)] leading-tight text-ink/90">
                      {label}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {/* Bản đồ mạng lưới Hệ sinh thái trên Google Maps */}
          <EcosystemMap
            compact
            title="Mạng lưới Hệ sinh thái trên Bản đồ"
            subtitle="Khám phá vị trí thực tế các dự án & điểm dịch vụ VinGroup"
          />

          {/* Ý tưởng 5: Câu hỏi thường gặp (FAQ ngắn) */}
          <section aria-labelledby="about-faq-title" className="flex flex-col gap-2.5">
            <h2
              id="about-faq-title"
              className="px-1 text-[16px] leading-snug font-semibold text-balance text-ink"
            >
              Câu hỏi thường gặp
            </h2>
            <ul className="divide-y divide-brand/10 rounded-2xl bg-white px-4 shadow-sm">
              {faqs.map(({ question, answer }, index) => {
                const isOpen = openFaqIndex === index;
                return (
                  <li key={question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`about-faq-panel-${index}`}
                      onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                      className="flex min-h-[52px] w-full items-center justify-between gap-3 py-3.5 text-left"
                    >
                      <span className="text-[14px] leading-snug font-semibold text-ink">
                        {question}
                      </span>
                      <ChevronDown
                        size={18}
                        strokeWidth={1.8}
                        aria-hidden="true"
                        className={`shrink-0 text-brand transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p
                        id={`about-faq-panel-${index}`}
                        className="pb-4 text-[13.5px] leading-[1.6] text-muted"
                      >
                        {answer}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Tờ giấy cam kết khẳng định / Ảnh đính kèm */}
          <section
            aria-labelledby="about-commitment-title"
            className="flex flex-col gap-3.5"
          >
            <div className="relative overflow-hidden rounded-2xl bg-white p-2 shadow-sm">
              <img
                src="/assets/aistudio/BD1DAF58-7F69-4354-B6D4-95C1B365D477_570f9f09.png"
                alt="Cam kết đồng hành"
                referrerPolicy="no-referrer"
                className="block h-auto w-full rounded-xl object-contain"
                draggable={false}
              />
            </div>

            {/* Nút hành động cuối trang */}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onOpenPrivileges}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-deep px-4 text-[14px] font-semibold text-white shadow-sm transition hover:bg-brand active:scale-[0.98]"
              >
                <Crown size={17} strokeWidth={2} className="text-[#f0d394]" aria-hidden="true" />
                <span>Khám phá ưu đãi đặc quyền</span>
              </button>
              <button
                type="button"
                onClick={onOpenChat}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-[13.5px] font-medium text-brand shadow-sm transition hover:bg-mint active:scale-[0.98]"
              >
                <MessageCircle size={16} strokeWidth={1.9} aria-hidden="true" />
                <span>Hỏi trợ lý CSKH</span>
              </button>
            </div>
          </section>
        </div>
      </SubPage>

      {zoomed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh giới thiệu VinClub"
          className="absolute inset-0 z-50 flex flex-col bg-black/95"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setZoomed(false);
            }
          }}
        >
          <div className="flex shrink-0 justify-end p-3 pt-5">
            <button
              type="button"
              autoFocus
              aria-label="Đóng xem ảnh"
              onClick={() => setZoomed(false)}
              className="grid size-11 place-items-center rounded-full bg-white/15 text-white transition active:bg-white/25 focus-visible:outline-white"
            >
              <X size={20} strokeWidth={2} />
            </button>
          </div>
          <div
            className="no-scrollbar flex flex-1 items-center justify-center overflow-auto px-3 pb-6 sm:px-6"
            onClick={() => setZoomed(false)}
          >
            <img
              src={ABOUT_IMAGE}
              alt={ABOUT_IMAGE_ALT}
              referrerPolicy="no-referrer"
              className="h-auto max-h-full w-full max-w-4xl rounded-lg object-contain"
              draggable={false}
              onClick={(event) => event.stopPropagation()}
            />
          </div>
        </div>
      )}
    </>
  );
}
