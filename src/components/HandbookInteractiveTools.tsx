import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  CircleDashed,
  Headphones,
  HelpCircle,
  Search,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { TIER_LABELS_VI, TIER_ORDER, TIER_THRESHOLDS } from '../data/account';
import type { Account } from '../hooks/useAccount';
import { formatVnd } from '../lib/format';
import { computeDailyInterest } from '../services/dailyInterestService';
import type { CardTier } from '../types';

interface OnboardingChecklistProps {
  account: Account;
  onOpenPersonalInfo?: () => void;
  onOpenKyc?: () => void;
  onOpenLinkCard?: () => void;
  onOpenTopUp: () => void;
}

export function MemberOnboardingChecklist({
  account,
  onOpenPersonalInfo,
  onOpenKyc,
  onOpenLinkCard,
  onOpenTopUp,
}: OnboardingChecklistProps) {
  const isInfoFilled = (val?: string) =>
    Boolean(val && val.trim().length > 0 && val.trim() !== 'Chưa cập nhật');

  const steps = useMemo(() => {
    const profileDone =
      account.infoLocked ||
      (isInfoFilled(account.info.phone) &&
        isInfoFilled(account.info.birthday) &&
        isInfoFilled(account.info.address));
    const kycDone = account.kyc.status === 'verified';
    const kycPending = account.kyc.status === 'pending';
    const cardDone = account.cards.length > 0;
    const fundingDone = account.points > 0 || account.investments.length > 0;

    return [
      {
        id: 'profile',
        title: 'Hoàn thiện hồ sơ cá nhân',
        desc: 'Cập nhật họ tên, ngày sinh, số điện thoại và địa chỉ liên hệ.',
        done: profileDone,
        statusLabel: profileDone ? 'Hoàn tất' : 'Chưa xong',
        actionLabel: 'Cập nhật',
        onAction: onOpenPersonalInfo,
      },
      {
        id: 'kyc',
        title: 'Định danh CCCD (KYC 2 mặt)',
        desc: 'Xác thực danh tính để mở khóa đầy đủ rút tiền VNĐ & ký hợp đồng.',
        done: kycDone,
        statusLabel: kycDone ? 'Đã xác thực' : kycPending ? 'Đang duyệt' : 'Chưa KYC',
        actionLabel: kycPending ? 'Xem trạng thái' : 'Xác thực ngay',
        onAction: onOpenKyc,
      },
      {
        id: 'card',
        title: 'Liên kết tài khoản ngân hàng',
        desc: 'Thêm thẻ/tài khoản ngân hàng chính chủ để nhận tiền rút về nhanh chóng.',
        done: cardDone,
        statusLabel: cardDone ? `${account.cards.length} thẻ` : 'Chưa liên kết',
        actionLabel: 'Liên kết thẻ',
        onAction: onOpenLinkCard,
      },
      {
        id: 'funding',
        title: 'Nạp VNĐ hoặc tham gia gói dự án',
        desc: 'Kích hoạt tích lũy nâng hạng thẻ và hưởng quyền lợi hệ sinh thái VinGroup.',
        done: fundingDone,
        statusLabel: fundingDone ? 'Đã kích hoạt' : 'Chưa thực hiện',
        actionLabel: 'Nạp tiền VNĐ',
        onAction: onOpenTopUp,
      },
    ];
  }, [
    account.infoLocked,
    account.info.phone,
    account.info.birthday,
    account.info.address,
    account.kyc.status,
    account.cards.length,
    account.points,
    account.investments.length,
    onOpenPersonalInfo,
    onOpenKyc,
    onOpenLinkCard,
    onOpenTopUp,
  ]);

  const doneCount = steps.filter((s) => s.done).length;
  const pct = Math.round((doneCount / steps.length) * 100);

  return (
    <div className="rounded-2xl border border-brand/15 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold tracking-wide text-brand uppercase">
            <Sparkles size={13} />
            <span>Lộ trình khởi động hội viên mới</span>
          </p>
          <h3 className="mt-0.5 font-display text-[18px] font-extrabold tracking-[-0.02em] text-brand-deep">
            Hoàn tất 4 bước để mở khóa toàn bộ đặc quyền
          </h3>
        </div>
        <span className="rounded-full bg-mint/70 px-3 py-1 text-[12px] font-bold text-brand-deep tabular-nums">
          {doneCount}/{steps.length} bước ({pct}%)
        </span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-brand/10">
        <div
          className="h-full rounded-full bg-gradient-to-r from-brand to-emerald-500 transition-[width] duration-500"
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>

      <ol className="mt-4 divide-y divide-brand/10">
        {steps.map((step, idx) => (
          <li
            key={step.id}
            className="flex flex-col gap-2.5 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[11.5px] font-bold ${
                  step.done
                    ? 'bg-emerald-600 text-white'
                    : 'border border-brand/25 bg-brand/5 text-brand-deep'
                }`}
              >
                {step.done ? <Check size={13} strokeWidth={2.6} /> : idx + 1}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p
                    className={`text-[13.5px] font-semibold ${
                      step.done ? 'text-emerald-800 line-through decoration-emerald-500/40' : 'text-brand-deep'
                    }`}
                  >
                    {step.title}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                      step.done
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {step.statusLabel}
                  </span>
                </div>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{step.desc}</p>
              </div>
            </div>

            {!step.done && step.onAction && (
              <button
                type="button"
                onClick={step.onAction}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1 self-end rounded-xl border border-brand/20 bg-[#f5fafb] px-3 text-[12px] font-semibold whitespace-nowrap text-brand-deep transition hover:bg-mint/50 active:scale-[0.98] sm:self-center"
              >
                <span>{step.actionLabel}</span>
                <ArrowRight size={13} />
              </button>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

interface TierProfitCalculatorProps {
  currentBalance: number;
  onOpenTopUp: () => void;
  onOpenChat: (preset?: string) => void;
}

const CALC_PRESETS = [
  { label: '50 Tr', value: 50_000_000 },
  { label: '500 Tr', value: 500_000_000 },
  { label: '1 Tỷ', value: 1_000_000_000 },
  { label: '3 Tỷ', value: 3_000_000_000 },
  { label: '8 Tỷ', value: 8_000_000_000 },
];

export function TierProfitCalculator({
  currentBalance,
  onOpenTopUp,
  onOpenChat,
}: TierProfitCalculatorProps) {
  const [amount, setAmount] = useState<number>(() =>
    currentBalance >= 10_000_000 ? Math.min(10_000_000_000, currentBalance) : 1_000_000_000,
  );

  const calc = useMemo(() => {
    const res = computeDailyInterest(amount);
    const idx = TIER_ORDER.indexOf(res.tier as CardTier);
    const nextTier: CardTier | null =
      idx >= 0 && idx < TIER_ORDER.length - 1 ? TIER_ORDER[idx + 1] : null;
    const gapToNext = nextTier ? Math.max(0, TIER_THRESHOLDS[nextTier].min - amount) : 0;
    return {
      tier: res.tier as CardTier,
      rate: res.rate,
      dailyProfit: res.amount,
      monthlyProfit: res.amount * 30,
      yearlyProfit: res.amount * 365,
      nextTier,
      gapToNext,
    };
  }, [amount]);

  return (
    <div className="rounded-2xl border border-brand/15 bg-gradient-to-br from-[#f6fbfc] via-white to-[#faf6eb] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-xl bg-brand-deep text-white">
            <Calculator size={16} />
          </span>
          <div>
            <h3 className="font-display text-[17.5px] font-extrabold tracking-[-0.02em] text-brand-deep">
              Công cụ Ước tính Hạng thẻ & Lãi 09:00
            </h3>
            <p className="text-[12px] text-muted">
              Kéo thanh trượt hoặc chọn mốc số dư khả dụng để xem hạng thẻ & lợi nhuận dự kiến
            </p>
          </div>
        </div>
        <span className="rounded-full bg-brand-deep px-3 py-1 text-[12px] font-bold text-[#f4d78b]">
          {TIER_LABELS_VI[calc.tier]} · {calc.rate}% / ngày
        </span>
      </div>

      {/* Số dư đang mô phỏng + Preset nhanh */}
      <div className="mt-4 rounded-xl border border-brand/12 bg-white p-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[12px] font-medium text-muted">Số dư khả dụng mô phỏng</span>
          <span className="font-display text-[20px] font-extrabold text-brand-deep tabular-nums">
            {formatVnd(amount)}
          </span>
        </div>

        <input
          type="range"
          min={10_000_000}
          max={10_000_000_000}
          step={10_000_000}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
          aria-label="Chọn số dư mô phỏng"
          className="mt-3 h-2 w-full cursor-pointer accent-[#077d8e]"
        />

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {CALC_PRESETS.map((preset) => {
            const active = amount === preset.value;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => setAmount(preset.value)}
                className={`h-8 rounded-lg px-2.5 text-[12px] font-semibold tabular-nums transition ${
                  active
                    ? 'bg-brand-deep text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-mint/60 hover:text-brand-deep'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Kết quả ước tính */}
      <dl className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-brand/12 bg-white p-3">
          <dt className="text-[11.5px] font-medium text-muted">Lãi mỗi ngày (09:00)</dt>
          <dd className="mt-1 text-[16px] font-extrabold text-emerald-700 tabular-nums">
            +{formatVnd(calc.dailyProfit)}
          </dd>
        </div>
        <div className="rounded-xl border border-brand/12 bg-white p-3">
          <dt className="text-[11.5px] font-medium text-muted">Ước tính 30 ngày</dt>
          <dd className="mt-1 text-[16px] font-extrabold text-brand-deep tabular-nums">
            +{formatVnd(calc.monthlyProfit)}
          </dd>
        </div>
        <div className="rounded-xl border border-gold/30 bg-[#faf6eb] p-3">
          <dt className="text-[11.5px] font-medium text-muted">Ước tính 365 ngày</dt>
          <dd className="mt-1 text-[16px] font-extrabold text-[#9a6d12] tabular-nums">
            +{formatVnd(calc.yearlyProfit)}
          </dd>
        </div>
      </dl>

      <div className="mt-3.5 flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
        <p className="text-[12px] leading-relaxed text-muted tabular-nums">
          {calc.nextTier ? (
            <>
              Cần thêm <strong className="text-brand-deep">{formatVnd(calc.gapToNext)}</strong> để
              đạt <strong className="text-brand-deep">{TIER_LABELS_VI[calc.nextTier]}</strong>.
            </>
          ) : (
            <>Mốc này đã mở khóa toàn bộ đặc quyền cao cấp nhất hạng Diamond (1.2%/ngày).</>
          )}
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={onOpenTopUp}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-deep px-3.5 text-[12.5px] font-semibold whitespace-nowrap text-white transition hover:bg-brand"
          >
            <Wallet size={14} />
            <span>Nạp tích lũy</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenChat(
                `Tôi vừa mô phỏng mốc số dư ${formatVnd(amount)} (${TIER_LABELS_VI[calc.tier]}) trên Cẩm nang và muốn được tư vấn lộ trình nâng hạng.`,
              )
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-brand/20 bg-white px-3 text-[12.5px] font-semibold whitespace-nowrap text-brand-deep transition hover:bg-mint/45"
          >
            <Headphones size={14} />
            <span>Tư vấn</span>
          </button>
        </div>
      </div>
    </div>
  );
}

type FaqCategory = 'Tất cả' | 'Nạp / Rút' | 'Hạng thẻ & Lãi' | 'KYC & Bảo mật' | 'Đầu tư';

interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'Tất cả'>;
  question: string;
  answer: string;
}

const FAQ_CATEGORIES: FaqCategory[] = [
  'Tất cả',
  'Nạp / Rút',
  'Hạng thẻ & Lãi',
  'KYC & Bảo mật',
  'Đầu tư',
];

const HANDBOOK_FAQS: FaqItem[] = [
  {
    id: 'faq-deposit',
    category: 'Nạp / Rút',
    question: 'Nạp tiền VNĐ bằng cách nào và mất bao lâu để cộng vào số dư?',
    answer:
      'Tại mục Nạp tiền, nhập số tiền muốn nạp, tải biên lai (nếu có) và xác nhận — hệ thống sẽ tạo yêu cầu chờ duyệt kèm mã giao dịch (NAP-xxxxxx) và mở khung CSKH trực tiếp. Sau khi Quản trị viên đối soát và phê duyệt, số dư VNĐ được cộng ngay lập tức theo thời gian thực.',
  },
  {
    id: 'faq-withdraw',
    category: 'Nạp / Rút',
    question: 'Điều kiện để rút tiền VNĐ về tài khoản ngân hàng là gì?',
    answer:
      'Bạn cần liên kết ít nhất 1 thẻ/tài khoản ngân hàng chính chủ, thiết lập mật khẩu rút tiền (6 số) và số dư khả dụng đủ mức rút tối thiểu (100.000 đ). Khi gửi lệnh, số tiền được tạm giữ để đối soát; nếu bị từ chối, toàn bộ số tiền sẽ tự động hoàn lại vào số dư khả dụng.',
  },
  {
    id: 'faq-daily-interest',
    category: 'Hạng thẻ & Lãi',
    question: 'Lãi ngày 09:00 được tính như thế nào và hạng thẻ nào hưởng mức cao nhất?',
    answer:
      'Khi Quản trị viên bật tính lãi 09:00 cho tài khoản, lãi được tính mỗi ngày 1 lần sau 09:00 (giờ Việt Nam) trên số dư khả dụng: Member (<1 tỷ) 0.2%/ngày, Gold (1–3 tỷ) 0.4%/ngày, Platinum (3–8 tỷ) 0.8%/ngày và Diamond (>=8 tỷ) 1.2%/ngày.',
  },
  {
    id: 'faq-tier-upgrade',
    category: 'Hạng thẻ & Lãi',
    question: 'Làm sao để tự động nâng hạng thẻ từ Member lên Gold, Platinum hoặc Diamond?',
    answer:
      'Hạng thẻ VinClub tự động nâng ngay khi số dư khả dụng VNĐ đạt ngưỡng quy định (Gold từ 1 tỷ đ, Platinum từ 3 tỷ đ, Diamond từ 8 tỷ đ). Quyền lợi thẻ mới có hiệu lực ngay lập tức mà không cần làm thủ tục riêng.',
  },
  {
    id: 'faq-kyc',
    category: 'KYC & Bảo mật',
    question: 'Định danh CCCD (KYC) có bắt buộc không và mất bao lâu để duyệt?',
    answer:
      'Bạn có thể chụp trực tiếp hoặc tải ảnh 2 mặt CCCD trong mục Cá nhân → Định danh CCCD. Hồ sơ sẽ chuyển sang trạng thái Chờ duyệt để Quản trị viên xác minh; kết quả duyệt hoặc lý do bổ sung sẽ thông báo ngay trong ứng dụng.',
  },
  {
    id: 'faq-password',
    category: 'KYC & Bảo mật',
    question: 'Quên mật khẩu đăng nhập hoặc mật khẩu rút tiền thì xử lý ra sao?',
    answer:
      'Bạn có thể nhắn trực tiếp qua nút CSKH trên màn hình đăng nhập hoặc trong ứng dụng, cung cấp tên tài khoản và thông tin xác minh để tư vấn viên hỗ trợ cấp lại quyền truy cập an toàn.',
  },
  {
    id: 'faq-invest-qr',
    category: 'Đầu tư',
    question: 'Khi đầu tư gói dự án và chọn Chuyển khoản QR / Ngân hàng thì điều gì xảy ra?',
    answer:
      'Bạn có thể dùng trực tiếp Số dư tài khoản (VNĐ) để ký hợp đồng điện tử ngay lập tức, hoặc chọn Chuyển khoản QR / Ngân hàng để hệ thống tự động chuyển tiếp đầy đủ thông tin dự án và số vốn sang khung CSKH trực tiếp nhằm nhận hướng dẫn chuyển khoản chính xác.',
  },
  {
    id: 'faq-maturity',
    category: 'Đầu tư',
    question: 'Hợp đồng đầu tư đến ngày đáo hạn sẽ tất toán thế nào?',
    answer:
      'Hợp đồng đầu tư hiển thị đầy đủ mã đối soát, ngày bắt đầu và ngày đáo hạn trong mục Hợp đồng. Khi đến hạn, hệ thống hoặc Quản trị viên sẽ tất toán toàn bộ vốn gốc cộng lợi nhuận trực tiếp về số dư khả dụng VNĐ của bạn.',
  },
];

export function HandbookFaqSearch({
  onOpenChat,
}: {
  onOpenChat: (preset?: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<FaqCategory>('Tất cả');
  const [openId, setOpenId] = useState<string | null>(HANDBOOK_FAQS[0].id);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HANDBOOK_FAQS.filter((item) => {
      if (category !== 'Tất cả' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div className="rounded-2xl border border-brand/15 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle size={18} className="text-brand" />
          <div>
            <h3 className="font-display text-[18px] font-extrabold tracking-[-0.02em] text-brand-deep">
              Tra cứu Hỏi – Đáp nhanh
            </h3>
            <p className="text-[12px] text-muted">
              Tìm nhanh quy định về nạp/rút, lãi 09:00, định danh KYC và đầu tư dự án
            </p>
          </div>
        </div>
        <span className="text-[11.5px] font-semibold text-muted tabular-nums">
          {filtered.length} câu hỏi
        </span>
      </div>

      <div className="relative mt-3.5">
        <Search
          size={15}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nhập từ khóa (VD: lãi 09:00, rút tiền, KYC, đáo hạn)..."
          className="h-10 w-full rounded-xl border border-brand/15 bg-[#f7fafb] pr-3 pl-9 text-[13.5px] text-ink outline-none transition focus:border-brand focus:bg-white"
        />
      </div>

      <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
        {FAQ_CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold whitespace-nowrap transition ${
                active
                  ? 'bg-brand-deep text-white'
                  : 'bg-[#f4f7f8] text-muted hover:bg-mint/50 hover:text-brand-deep'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      <div className="mt-3 divide-y divide-brand/10 rounded-xl border border-brand/10">
        {filtered.length === 0 ? (
          <div className="px-4 py-6 text-center">
            <CircleDashed size={22} className="mx-auto text-muted" />
            <p className="mt-2 text-[13px] text-muted">
              Không tìm thấy câu hỏi phù hợp với "{query}".
            </p>
            <button
              type="button"
              onClick={() => onOpenChat(`Tôi cần tư vấn thêm về: ${query}`)}
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-[12.5px] font-semibold text-white"
            >
              <Headphones size={14} />
              <span>Hỏi trực tiếp CSKH</span>
            </button>
          </div>
        ) : (
          filtered.map((item) => {
            const expanded = openId === item.id;
            return (
              <div key={item.id} className="px-3.5 py-2.5">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpenId(expanded ? null : item.id)}
                  className="flex w-full items-start justify-between gap-3 py-1 text-left"
                >
                  <div className="min-w-0">
                    <span className="text-[10.5px] font-bold tracking-wide text-gold uppercase">
                      {item.category}
                    </span>
                    <p className="mt-0.5 text-[13.5px] leading-snug font-semibold text-brand-deep">
                      {item.question}
                    </p>
                  </div>
                  <ChevronDown
                    size={17}
                    className={`mt-1 shrink-0 text-muted transition-transform ${
                      expanded ? 'rotate-180 text-brand-deep' : ''
                    }`}
                  />
                </button>
                {expanded && (
                  <div className="mt-2 border-t border-brand/8 pt-2.5 text-[13px] leading-relaxed text-ink/85">
                    <p>{item.answer}</p>
                    <button
                      type="button"
                      onClick={() => onOpenChat(`Tôi cần giải đáp chi tiết hơn: ${item.question}`)}
                      className="mt-2.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand hover:underline"
                    >
                      <Headphones size={13} />
                      <span>Hỏi thêm tư vấn viên về mục này</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
