import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarCheck2,
  CarFront,
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import rawBookData from '../data/cardPrivilegesBook.json';
import { TIER_LABELS_VI, TIER_ORDER, TIER_THRESHOLDS } from '../data/account';
import { getTier } from '../data/tiers.js';
import type { Account } from '../hooks/useAccount';
import { formatVnd } from '../lib/format';
import type { CardTier } from '../types';
import CardPrivilegeIllustration from './CardPrivilegeIllustration';
import {
  HandbookFaqSearch,
  MemberOnboardingChecklist,
  TierProfitCalculator,
} from './HandbookInteractiveTools';
import TierCardArt from './TierCardArt';

type ScenarioActionTarget = 'offers' | 'chat' | 'topup' | 'contracts';

interface TierMeaningContent {
  headline: string;
  everydayMeaning: string;
  practicalHighlights: string[];
}

interface ComparisonRow {
  id: string;
  criterion: string;
  member: string;
  gold: string;
  platinum: string;
  diamond: string;
}

interface TenureMilestone {
  months: number;
  label: string;
  title: string;
  summary: string;
  reward: string;
}

interface RuleBlock {
  title: string;
  summary: string;
  points: string[];
}

interface ScenarioItem {
  id: string;
  domain: string;
  iconKey: string;
  title: string;
  situation: string;
  howToUse: string;
  tip: string;
  actionLabel: string;
  actionTarget: ScenarioActionTarget;
  chatPreset?: string;
}

interface ClosingCtaContent {
  heading: string;
  body: string;
  primary: { label: string; action: ScenarioActionTarget };
  secondary: { label: string; action: ScenarioActionTarget };
  tertiary: { label: string; action: ScenarioActionTarget };
}

interface EditorialChapter {
  id: string;
  number: number;
  roman: string;
  shortTitle: string;
  title: string;
  readingMinutes: number;
  oneLineSummary: string;
  illustrationKey: string;
  figureLabel: string;
  illustrationCaption: string;
  introParagraphs: string[];
  tierMeaning?: Record<CardTier, TierMeaningContent>;
  comparisonRows?: ComparisonRow[];
  upgradeNote?: string;
  milestones?: TenureMilestone[];
  retentionMechanism?: RuleBlock;
  tenureRewards?: RuleBlock;
  scenarios?: ScenarioItem[];
  closingCta?: ClosingCtaContent;
}

interface EditorialBookData {
  meta: {
    bookTitle: string;
    bookSubtitle: string;
    editionNote: string;
    readingGuide: string;
  };
  chapters: EditorialChapter[];
}

const BOOK = rawBookData as EditorialBookData;

interface CardPrivilegesBookPageProps {
  account: Account;
  onBack: () => void;
  onOpenOffers: () => void;
  onOpenTopUp: () => void;
  onOpenChat: (preset?: string) => void;
  onOpenContracts: () => void;
  onOpenPersonalInfo?: () => void;
  onOpenKyc?: () => void;
  onOpenLinkCard?: () => void;
}

const SCENARIO_ICON_MAP = {
  stay: Building2,
  mobility: CarFront,
  booking: CalendarCheck2,
  support: Headphones,
} as const;

export default function CardPrivilegesBookPage({
  account,
  onBack,
  onOpenOffers,
  onOpenTopUp,
  onOpenChat,
  onOpenContracts,
  onOpenPersonalInfo,
  onOpenKyc,
  onOpenLinkCard,
}: CardPrivilegesBookPageProps) {
  const [chapterIndex, setChapterIndex] = useState(0);
  const [turnDirection, setTurnDirection] = useState<'next' | 'prev'>('next');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const chapters = BOOK.chapters;
  const totalChapters = chapters.length;
  const activeChapter = chapters[chapterIndex] ?? chapters[0];
  const currentTier: CardTier = account.member.tier;
  const currentTierMeta = getTier(currentTier);

  // Tính % tiến độ lên hạng và điểm gắn kết từ dữ liệu tài khoản thực tế.
  const tierMetrics = useMemo(() => {
    const idx = TIER_ORDER.indexOf(currentTier);
    const nextTier: CardTier | null = idx >= 0 && idx < TIER_ORDER.length - 1 ? TIER_ORDER[idx + 1] : null;
    const balance = Math.max(0, account.points);
    const currentMin = TIER_THRESHOLDS[currentTier].min;
    const targetAmount = nextTier ? TIER_THRESHOLDS[nextTier].min : TIER_THRESHOLDS.diamond.min;

    let progressPercent = 100;
    let remainingToNext = 0;

    if (nextTier) {
      const span = Math.max(1, targetAmount - currentMin);
      progressPercent = Math.max(0, Math.min(100, Math.round(((balance - currentMin) / span) * 100)));
      remainingToNext = Math.max(0, targetAmount - balance);
    }

    // Điểm gắn kết tổng hợp dựa trên tích lũy VNĐ, số giao dịch, hợp đồng và định danh KYC.
    const balanceScore = Math.min(700, Math.floor(balance / 1_000_000) * 12);
    const activityScore = Math.min(150, account.history.length * 15 + account.investments.length * 35);
    const kycScore = account.kyc.status === 'verified' ? 150 : account.kyc.status === 'pending' ? 60 : 20;
    const engagementScore = Math.min(1000, balanceScore + activityScore + kycScore);

    return {
      balance,
      nextTier,
      targetAmount,
      progressPercent,
      remainingToNext,
      engagementScore,
      activeContracts: account.investments.filter((item) => item.status === 'active').length,
      voucherCount: account.vouchers.reduce((sum, item) => sum + item.quantity, 0),
    };
  }, [account.points, account.history.length, account.investments, account.kyc.status, account.vouchers, currentTier]);

  const goToChapter = (targetIdx: number) => {
    const clamped = Math.max(0, Math.min(totalChapters - 1, targetIdx));
    if (clamped === chapterIndex) return;
    setTurnDirection(clamped > chapterIndex ? 'next' : 'prev');
    setChapterIndex(clamped);
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        setTurnDirection('next');
        setChapterIndex((prev) => {
          const next = Math.min(totalChapters - 1, prev + 1);
          if (next !== prev) scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return next;
        });
      } else if (event.key === 'ArrowLeft') {
        setTurnDirection('prev');
        setChapterIndex((prev) => {
          const next = Math.max(0, prev - 1);
          if (next !== prev) scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [totalChapters]);

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    // Chỉ lật chương khi vuốt ngang rõ ràng và không lẫn cuộn dọc.
    if (Math.abs(dx) >= 64 && Math.abs(dx) > Math.abs(dy) * 1.45) {
      if (dx < 0 && chapterIndex < totalChapters - 1) {
        goToChapter(chapterIndex + 1);
      } else if (dx > 0 && chapterIndex > 0) {
        goToChapter(chapterIndex - 1);
      }
    }
  };

  const triggerAction = (target: ScenarioActionTarget, chatPreset?: string) => {
    if (target === 'offers') {
      onOpenOffers();
    } else if (target === 'topup') {
      onOpenTopUp();
    } else if (target === 'contracts') {
      onOpenContracts();
    } else {
      onOpenChat(chatPreset);
    }
  };

  const readingProgressPercent = Math.round(((chapterIndex + 1) / totalChapters) * 100);

  return (
    <div
      role="region"
      aria-label={BOOK.meta.bookTitle}
      className="absolute inset-0 z-20 flex flex-col bg-[#f5f3ee] text-ink"
    >
      {/* Compact editorial header */}
      <header className="shrink-0 border-b border-brand/10 bg-[#fbfaf6]/95 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-3 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại trang chủ"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-brand-deep transition hover:bg-brand/8 active:scale-95"
          >
            <ArrowLeft size={20} strokeWidth={1.9} />
          </button>

          <div className="min-w-0 text-center">
            <h1 className="truncate font-display text-[17px] font-extrabold tracking-[-0.02em] text-brand-deep sm:text-[19px]">
              {BOOK.meta.bookTitle}
            </h1>
            <p className="truncate text-[11.5px] font-normal text-muted">
              {BOOK.meta.bookSubtitle}
            </p>
          </div>

          <div className="flex min-w-[68px] shrink-0 items-center justify-end gap-1.5 text-right text-[12px] font-semibold text-brand-deep tabular-nums">
            <BookOpen size={15} className="text-brand" aria-hidden="true" />
            <span>
              {chapterIndex + 1}/{totalChapters}
            </span>
          </div>
        </div>

        {/* Mục lục nhảy nhanh (Quick Table of Contents) */}
        <nav
          aria-label="Mục lục 4 chương"
          className="no-scrollbar mx-auto flex max-w-4xl items-stretch overflow-x-auto border-t border-brand/8 px-2 sm:px-6"
        >
          {chapters.map((chapter, idx) => {
            const isActive = idx === chapterIndex;
            return (
              <button
                key={chapter.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => goToChapter(idx)}
                className={`relative flex min-h-[44px] shrink-0 flex-1 items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] whitespace-nowrap transition sm:text-[13px] ${
                  isActive
                    ? 'font-semibold text-brand-deep'
                    : 'font-medium text-muted hover:text-brand-deep'
                }`}
              >
                <span className="text-[11px] font-bold text-gold tabular-nums">
                  0{chapter.number}
                </span>
                <span>{chapter.shortTitle}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-brand-deep"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Fine reading progress hairline */}
        <div className="h-[2px] w-full bg-brand/8" aria-hidden="true">
          <div
            className="h-full bg-brand transition-[width] duration-300 ease-out"
            style={{ width: `${readingProgressPercent}%` }}
          />
        </div>
      </header>

      {/* Scrollable book page body with horizontal swipe support */}
      <div
        ref={scrollRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="no-scrollbar flex-1 overflow-y-auto px-3 pt-4 pb-28 sm:px-6 sm:pt-6"
      >
        <div className="mx-auto max-w-3xl">
          {/* Editorial page card */}
          <article
            key={activeChapter.id}
            className={`rounded-3xl border border-brand/12 bg-[#fdfcf9] px-5 py-6 shadow-[0_14px_40px_-24px_rgba(8,58,86,0.28)] sm:px-9 sm:py-9 ${
              turnDirection === 'next' ? 'animate-book-next' : 'animate-book-prev'
            }`}
          >
            {/* Chapter folio header */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-gold">{activeChapter.roman}</span>
              <span className="font-light text-muted tabular-nums">
                Đọc khoảng {activeChapter.readingMinutes} phút
              </span>
            </div>

            <h2 className="mt-2 font-display text-[25px] leading-[1.18] font-extrabold tracking-[-0.025em] text-balance text-brand-deep sm:text-[31px]">
              {activeChapter.title}
            </h2>

            {/* Tóm tắt 1 câu ở đầu mỗi chương */}
            <p className="mt-3 max-w-prose border-y border-brand/12 py-3.5 text-[15px] leading-relaxed font-normal text-brand-deep/85 sm:text-[15.5px]">
              {activeChapter.oneLineSummary}
            </p>

            {/* Light vector illustration + caption strictly underneath */}
            <CardPrivilegeIllustration
              illustrationKey={activeChapter.illustrationKey}
              figureLabel={activeChapter.figureLabel}
              caption={activeChapter.illustrationCaption}
            />

            {/* Breathable editorial prose */}
            <div className="max-w-prose space-y-3.5 text-[14.5px] leading-[1.72] text-ink/85 sm:text-[15px]">
              {activeChapter.introParagraphs.map((paragraph, pIdx) => (
                <p key={`${activeChapter.id}-p-${pIdx}`}>{paragraph}</p>
              ))}
            </div>

            {/* Chapter-specific interactive & structured sections */}
            {activeChapter.id === 'ch-1-today' && activeChapter.tierMeaning && (
              <section className="mt-7 space-y-6 border-t border-brand/10 pt-6">
                {/* Live current tier & progress dashboard */}
                <div className="grid gap-6 md:grid-cols-[260px_1fr] md:items-center">
                  <div className="shrink-0">
                    <TierCardArt
                      member={{
                        name: account.member.name,
                        memberCode: account.member.memberCode,
                        tier: currentTier,
                        balance: account.member.balance,
                      }}
                    />
                  </div>

                  <div className="space-y-4">
                    <div>
                      <p className="text-[12px] font-normal text-muted">
                        Hạng thẻ hiện tại
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <h3 className="font-display text-[22px] font-extrabold tracking-[-0.02em] text-brand-deep">
                          {TIER_LABELS_VI[currentTier]}
                        </h3>
                        <span className="text-[12.5px] font-light text-muted tabular-nums">
                          Mã {account.member.memberCode}
                        </span>
                      </div>
                    </div>

                    {/* Progress bar to next tier */}
                    <div className="space-y-2 rounded-2xl border border-brand/12 bg-white p-4">
                      <div className="flex items-baseline justify-between gap-2 text-[13px]">
                        <span className="font-semibold text-ink">
                          {tierMetrics.nextTier
                            ? `Tiến độ lên hạng ${getTier(tierMetrics.nextTier).label}`
                            : 'Đã chạm hạng cao nhất Diamond'}
                        </span>
                        <span className="font-bold text-brand tabular-nums">
                          {tierMetrics.progressPercent}%
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-valuenow={tierMetrics.progressPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label="Tiến độ nâng hạng thẻ"
                        className="h-2.5 w-full overflow-hidden rounded-full bg-brand/10"
                      >
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-brand to-brand-deep transition-[width] duration-500 ease-out"
                          style={{ width: `${tierMetrics.progressPercent}%` }}
                        />
                      </div>
                      <p className="text-[12.5px] leading-relaxed text-muted tabular-nums">
                        {tierMetrics.nextTier ? (
                          <>
                            Hiện có <strong className="font-semibold text-ink">{formatVnd(tierMetrics.balance)}</strong>{' '}
                            / {formatVnd(tierMetrics.targetAmount)} — còn{' '}
                            <strong className="font-semibold text-brand-deep">
                              {formatVnd(tierMetrics.remainingToNext)}
                            </strong>{' '}
                            để nâng lên {getTier(tierMetrics.nextTier).label}.
                          </>
                        ) : (
                          <>
                            Số dư tích lũy hiện tại đạt{' '}
                            <strong className="font-semibold text-ink">{formatVnd(tierMetrics.balance)}</strong> — toàn
                            bộ đặc quyền cao cấp nhất đã sẵn sàng.
                          </>
                        )}
                      </p>
                    </div>

                    {/* 3 crisp engagement stats */}
                    <dl className="grid grid-cols-3 divide-x divide-brand/10 rounded-2xl border border-brand/10 bg-[#f7fafb] py-3 text-center">
                      <div className="px-2">
                        <dt className="text-[11px] font-medium text-muted">Điểm gắn kết</dt>
                        <dd className="mt-0.5 text-[15px] font-bold text-brand-deep tabular-nums">
                          {tierMetrics.engagementScore}
                          <span className="text-[11px] font-medium text-muted">/1000</span>
                        </dd>
                      </div>
                      <div className="px-2">
                        <dt className="text-[11px] font-medium text-muted">Voucher sẵn có</dt>
                        <dd className="mt-0.5 text-[15px] font-bold text-brand-deep tabular-nums">
                          {tierMetrics.voucherCount}
                        </dd>
                      </div>
                      <div className="px-2">
                        <dt className="text-[11px] font-medium text-muted">Định danh</dt>
                        <dd className="mt-0.5 text-[13px] font-semibold text-brand-deep">
                          {account.kyc.status === 'verified'
                            ? 'Đã xác thực'
                            : account.kyc.status === 'pending'
                              ? 'Đang duyệt'
                              : 'Chưa KYC'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                {/* Practical meaning of current tier */}
                <div className="rounded-2xl border border-gold/25 bg-[#faf6eb] p-5">
                  <p className="text-[12px] font-semibold text-gold">
                    Ý nghĩa thực tế ở hạng {currentTierMeta.label}
                  </p>
                  <h3 className="mt-1 font-display text-[19px] font-extrabold tracking-[-0.02em] text-brand-deep">
                    {activeChapter.tierMeaning[currentTier].headline}
                  </h3>
                  <p className="mt-2 max-w-prose text-[14px] leading-relaxed text-ink/85">
                    {activeChapter.tierMeaning[currentTier].everydayMeaning}
                  </p>
                  <ul className="mt-4 space-y-2.5 border-t border-gold/20 pt-3.5">
                    {activeChapter.tierMeaning[currentTier].practicalHighlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-ink">
                        <Check size={16} strokeWidth={2.2} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Lộ trình khởi động hội viên mới 4 bước */}
                <MemberOnboardingChecklist
                  account={account}
                  onOpenPersonalInfo={onOpenPersonalInfo}
                  onOpenKyc={onOpenKyc}
                  onOpenLinkCard={onOpenLinkCard}
                  onOpenTopUp={onOpenTopUp}
                />
              </section>
            )}

            {activeChapter.id === 'ch-2-upgrade' && activeChapter.comparisonRows && (
              <section className="mt-7 space-y-5 border-t border-brand/10 pt-6">
                {/* Công cụ tính hạng thẻ & ước tính lãi 09:00 */}
                <TierProfitCalculator
                  currentBalance={tierMetrics.balance}
                  onOpenTopUp={onOpenTopUp}
                  onOpenChat={onOpenChat}
                />

                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display text-[20px] font-extrabold tracking-[-0.02em] text-brand-deep">
                    Bảng đối chiếu 4 bậc đặc quyền
                  </h3>
                  <span className="text-[12px] font-medium text-muted">
                    Vuốt ngang bảng trên màn hình nhỏ để xem đủ 4 hạng
                  </span>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-brand/12 bg-white">
                  <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-brand/12 bg-[#f6f9fa]">
                        <th className="w-[150px] px-3.5 py-3 font-semibold text-brand-deep">
                          Hạng mục
                        </th>
                        {TIER_ORDER.map((tierId) => {
                          const isMine = tierId === currentTier;
                          return (
                            <th
                              key={tierId}
                              scope="col"
                              className={`px-3 py-3 align-top transition ${
                                isMine
                                  ? 'border-x border-brand/20 bg-mint/45 text-brand-deep'
                                  : 'text-ink'
                              }`}
                            >
                              <div className="font-semibold">{getTier(tierId).label}</div>
                              {isMine ? (
                                <div className="mt-0.5 text-[11px] font-bold text-brand">
                                  Hạng của bạn
                                </div>
                              ) : (
                                <div className="mt-0.5 text-[11px] font-normal text-muted">
                                  {TIER_ORDER.indexOf(tierId) < TIER_ORDER.indexOf(currentTier)
                                    ? 'Đã vượt qua'
                                    : 'Bậc tiếp theo'}
                                </div>
                              )}
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand/10">
                      {activeChapter.comparisonRows.map((row) => (
                        <tr key={row.id} className="align-top">
                          <th scope="row" className="px-3.5 py-3 font-semibold text-brand-deep">
                            {row.criterion}
                          </th>
                          {TIER_ORDER.map((tierId) => {
                            const isMine = tierId === currentTier;
                            return (
                              <td
                                key={`${row.id}-${tierId}`}
                                className={`px-3 py-3 leading-relaxed tabular-nums ${
                                  isMine
                                    ? 'border-x border-brand/15 bg-mint/25 font-medium text-brand-deep'
                                    : 'text-ink/80'
                                }`}
                              >
                                {row[tierId]}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Personalized next-tier summary */}
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-brand/12 bg-[#f5fafb] p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-brand-deep">
                      {tierMetrics.nextTier
                        ? `Bước nhảy tiếp theo: ${TIER_LABELS_VI[tierMetrics.nextTier]}`
                        : 'Bạn đang ở hạng thẻ cao nhất Diamond'}
                    </p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted tabular-nums">
                      {tierMetrics.nextTier
                        ? `Chỉ cần tích lũy thêm ${formatVnd(tierMetrics.remainingToNext)} để mở khóa toàn bộ cột ${getTier(tierMetrics.nextTier).label}.`
                        : 'Toàn bộ đặc quyền ưu tiên về y tế, nghỉ dưỡng, giáo dục và di chuyển đã được kích hoạt cho bạn.'}
                    </p>
                  </div>
                  {tierMetrics.nextTier && (
                    <button
                      type="button"
                      onClick={onOpenTopUp}
                      className="flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-deep px-4 text-[13px] font-semibold whitespace-nowrap text-white transition hover:bg-brand active:scale-[0.98]"
                    >
                      <Wallet size={15} aria-hidden="true" />
                      <span>Nạp thêm tích lũy</span>
                    </button>
                  )}
                </div>

                {activeChapter.upgradeNote && (
                  <p className="text-[12px] leading-relaxed text-muted">{activeChapter.upgradeNote}</p>
                )}
              </section>
            )}

            {activeChapter.id === 'ch-3-tenure' && activeChapter.milestones && (
              <section className="mt-7 space-y-7 border-t border-brand/10 pt-6">
                <div>
                  <h3 className="font-display text-[20px] font-extrabold tracking-[-0.02em] text-brand-deep">
                    Bốn cột mốc gắn kết theo thời gian
                  </h3>
                  <ol className="mt-4 divide-y divide-brand/10 rounded-2xl border border-brand/12 bg-white">
                    {activeChapter.milestones.map((milestone) => (
                      <li
                        key={milestone.months}
                        className="grid gap-2.5 p-4 sm:grid-cols-[116px_1fr] sm:gap-5 sm:p-5"
                      >
                        <div className="flex items-baseline gap-2 sm:block">
                          <span className="font-display text-[26px] font-extrabold tracking-tight text-brand-deep tabular-nums">
                            {milestone.months}
                          </span>
                          <span className="text-[12px] font-medium text-gold sm:block">
                            tháng liên tục
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <h4 className="text-[15px] font-semibold text-brand-deep">
                            {milestone.title}
                          </h4>
                          <p className="max-w-prose text-[13.5px] leading-relaxed text-muted">
                            {milestone.summary}
                          </p>
                          <p className="pt-1 text-[13px] leading-relaxed font-medium text-brand-deep">
                            Quyền lợi mở thêm: <span className="font-normal text-ink/85">{milestone.reward}</span>
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                {/* Cơ chế giữ hạng & Thưởng thâm niên */}
                <div className="grid gap-5 md:grid-cols-2">
                  {activeChapter.retentionMechanism && (
                    <div className="rounded-2xl border border-brand/12 bg-[#f7fafb] p-5">
                      <div className="flex items-center gap-2 text-brand-deep">
                        <ShieldCheck size={18} strokeWidth={1.9} className="text-brand" aria-hidden="true" />
                        <h3 className="font-display text-[17.5px] font-extrabold tracking-tight">
                          {activeChapter.retentionMechanism.title}
                        </h3>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed font-normal text-muted">
                        {activeChapter.retentionMechanism.summary}
                      </p>
                      <ul className="mt-3.5 space-y-2.5 border-t border-brand/10 pt-3.5">
                        {activeChapter.retentionMechanism.points.map((point) => (
                          <li key={point} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-ink/85">
                            <Check size={15} strokeWidth={2.2} className="mt-1 shrink-0 text-brand" aria-hidden="true" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeChapter.tenureRewards && (
                    <div className="rounded-2xl border border-gold/25 bg-[#faf6eb] p-5">
                      <div className="flex items-center gap-2 text-brand-deep">
                        <Sparkles size={18} strokeWidth={1.9} className="text-gold" aria-hidden="true" />
                        <h3 className="font-display text-[17.5px] font-extrabold tracking-tight">
                          {activeChapter.tenureRewards.title}
                        </h3>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                        {activeChapter.tenureRewards.summary}
                      </p>
                      <ul className="mt-3.5 space-y-2.5 border-t border-gold/20 pt-3.5">
                        {activeChapter.tenureRewards.points.map((point) => (
                          <li key={point} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-ink/85">
                            <Check size={15} strokeWidth={2.2} className="mt-1 shrink-0 text-gold" aria-hidden="true" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </section>
            )}

            {activeChapter.id === 'ch-4-handbook' && activeChapter.scenarios && (
              <section className="mt-7 space-y-6 border-t border-brand/10 pt-6">
                <div className="grid gap-4 md:grid-cols-2">
                  {activeChapter.scenarios.map((scenario) => {
                    const Icon =
                      SCENARIO_ICON_MAP[scenario.iconKey as keyof typeof SCENARIO_ICON_MAP] ??
                      BookOpen;
                    return (
                      <div
                        key={scenario.id}
                        className="flex flex-col justify-between rounded-2xl border border-brand/12 bg-white p-5"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold text-gold">
                              {scenario.domain}
                            </span>
                            <Icon size={18} strokeWidth={1.8} className="text-brand" aria-hidden="true" />
                          </div>
                          <h3 className="mt-1.5 font-display text-[17.5px] leading-snug font-extrabold tracking-tight text-brand-deep">
                            {scenario.title}
                          </h3>

                          <dl className="mt-3.5 space-y-2.5 text-[13.5px] leading-relaxed">
                            <div>
                              <dt className="text-[11.5px] font-semibold text-muted">
                                Tình huống
                              </dt>
                              <dd className="mt-0.5 font-normal text-ink/85">{scenario.situation}</dd>
                            </div>
                            <div>
                              <dt className="text-[11.5px] font-semibold text-muted">
                                Cách áp dụng
                              </dt>
                              <dd className="mt-0.5 font-normal text-ink">{scenario.howToUse}</dd>
                            </div>
                            <div className="border-t border-brand/8 pt-2">
                              <dt className="text-[11.5px] font-semibold text-brand">
                                Mẹo hữu ích
                              </dt>
                              <dd className="mt-0.5 text-[13px] font-normal text-muted">{scenario.tip}</dd>
                            </div>
                          </dl>
                        </div>

                        <button
                          type="button"
                          onClick={() => triggerAction(scenario.actionTarget, scenario.chatPreset)}
                          className="mt-4 flex min-h-[44px] w-full items-center justify-between rounded-xl border border-brand/18 bg-[#f6fafb] px-4 text-[13px] font-semibold text-brand-deep transition hover:bg-mint/45 active:scale-[0.98]"
                        >
                          <span>{scenario.actionLabel}</span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Tra cứu Hỏi – Đáp nhanh theo chủ đề */}
                <HandbookFaqSearch onOpenChat={onOpenChat} />

                {/* End-of-chapter closing CTA */}
                {activeChapter.closingCta && (
                  <div className="rounded-3xl bg-brand-deep px-5 py-6 text-white sm:px-7 sm:py-7">
                    <p className="text-[12px] font-medium text-[#e5c77c]">
                      Hành động ngay · {TIER_LABELS_VI[currentTier]}
                    </p>
                    <h3 className="mt-1.5 font-display text-[21px] leading-snug font-extrabold tracking-[-0.02em] text-balance">
                      {activeChapter.closingCta.heading}
                    </h3>
                    <p className="mt-2 max-w-prose text-[13.5px] leading-relaxed font-light text-white/85">
                      {activeChapter.closingCta.body}
                    </p>

                    <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                      <button
                        type="button"
                        onClick={() => triggerAction(activeChapter.closingCta!.primary.action)}
                        className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#e5c77c] px-5 text-[13.5px] font-semibold whitespace-nowrap text-[#1e1706] transition hover:bg-[#ecd394] active:scale-[0.98]"
                      >
                        <span>{activeChapter.closingCta.primary.label}</span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerAction(activeChapter.closingCta!.secondary.action)}
                        className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 text-[13.5px] font-semibold whitespace-nowrap text-white transition hover:bg-white/16 active:scale-[0.98]"
                      >
                        <span>{activeChapter.closingCta.secondary.label}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerAction(
                            activeChapter.closingCta!.tertiary.action,
                            'Tôi vừa xem cẩm nang Đặc quyền thẻ và muốn được tư vấn tận dụng ưu đãi tốt nhất cho hạng hiện tại.',
                          )
                        }
                        className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-[13px] font-medium whitespace-nowrap text-white/85 underline decoration-white/35 underline-offset-4 transition hover:text-white"
                      >
                        <span>{activeChapter.closingCta.tertiary.label}</span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Editorial colophon + horizontal page-turn footer */}
            <footer className="mt-8 border-t border-brand/12 pt-5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={chapterIndex === 0}
                  onClick={() => goToChapter(chapterIndex - 1)}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-brand/15 bg-white px-3.5 text-[13px] font-semibold whitespace-nowrap text-brand-deep transition hover:bg-mint/35 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 sm:px-4"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  <span>Chương trước</span>
                </button>

                <div className="flex items-center gap-2" aria-label="Vị trí chương">
                  {chapters.map((chapter, idx) => (
                    <button
                      key={chapter.id}
                      type="button"
                      aria-label={`Đi tới ${chapter.roman}: ${chapter.title}`}
                      onClick={() => goToChapter(idx)}
                      className={`h-2 rounded-full transition-all ${
                        idx === chapterIndex ? 'w-6 bg-brand-deep' : 'w-2 bg-brand/25 hover:bg-brand/50'
                      }`}
                    />
                  ))}
                </div>

                {chapterIndex < totalChapters - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToChapter(chapterIndex + 1)}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-deep px-3.5 text-[13px] font-semibold whitespace-nowrap text-white transition hover:bg-brand active:scale-[0.98] sm:px-4"
                  >
                    <span>Chương tiếp</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => goToChapter(0)}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-brand/20 bg-mint/45 px-3.5 text-[13px] font-semibold whitespace-nowrap text-brand-deep transition hover:bg-mint/70 active:scale-[0.98] sm:px-4"
                  >
                    <span>Đọc lại từ đầu</span>
                  </button>
                )}
              </div>

              <p className="mt-4 text-center text-[11.5px] text-muted">
                {BOOK.meta.editionNote} · {BOOK.meta.readingGuide}
              </p>
            </footer>
          </article>
        </div>
      </div>
    </div>
  );
}
