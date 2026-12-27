import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, History } from 'lucide-react';
import { formatVnd } from '../lib/format';
import type { SingleUserDailyInterestResult } from '../services/dailyInterestService';
import {
  buildProfitHistorySummary,
  fetchUidScopedWalletSnapshot,
  type UidScopedWalletSnapshot,
} from '../services/profitHistoryService';
import type {
  InterestLogRecord,
  InvestmentBrand,
  InvestmentProject,
  InvestmentRecord,
  Member,
} from '../types';
import ProfitHistorySection from './ProfitHistorySection';
import Sheet from './Sheet';
import { VinClubCard3DInteractive } from './VinClubCard3DSheet';

interface WalletSheetProps {
  open: boolean;
  onClose: () => void;
  member: Pick<Member, 'name' | 'tier' | 'memberCode' | 'balance'>;
  activeUserId?: string;
  availableBalance?: number;
  lockedProjectBalance?: number;
  totalProfitAccumulated?: number;
  lastInterestDate?: string | null;
  interestLogs?: InterestLogRecord[];
  isFirebaseSyncedUser?: boolean;
  onRunMyDailyInterest?: () => Promise<SingleUserDailyInterestResult>;
  scrollToProfitToken?: number;
  projects?: InvestmentProject[];
  investments?: InvestmentRecord[];
  projectStatuses?: Record<string, boolean>;
  onSelectBrand?: (brand: InvestmentBrand) => void;
  onOpenContracts?: () => void;
  onTopUp?: () => void;
  onWithdraw?: () => void;
  onOpenHistory?: () => void;
  onInspectCard?: () => void;
  onNotify?: (text: string) => void;
}

/** Ngăn kéo Thẻ của tôi trên trang chủ: Thẻ VinClub 3D, Số dư khả dụng đồng bộ & Bảng lịch sử lợi nhuận. */
export default function WalletSheet({
  open,
  onClose,
  member,
  activeUserId,
  availableBalance = 0,
  lockedProjectBalance = 0,
  totalProfitAccumulated = 0,
  interestLogs = [],
  isFirebaseSyncedUser = false,
  scrollToProfitToken = 0,
  investments = [],
  onSelectBrand,
  onOpenContracts,
  onTopUp,
  onWithdraw,
  onOpenHistory,
  onInspectCard,
  onNotify,
}: WalletSheetProps) {
  const [walletSnap, setWalletSnap] = useState<UidScopedWalletSnapshot | null>(null);
  const [profitHighlighted, setProfitHighlighted] = useState(false);
  const profitSectionRef = useRef<HTMLElement | null>(null);

  const scrollToProfitHistory = useCallback(() => {
    window.setTimeout(() => {
      profitSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setProfitHighlighted(true);
    }, 60);
  }, []);

  useEffect(() => {
    if (!profitHighlighted) return undefined;
    const timer = window.setTimeout(() => setProfitHighlighted(false), 1800);
    return () => window.clearTimeout(timer);
  }, [profitHighlighted]);

  useEffect(() => {
    if (!open || scrollToProfitToken === 0) return;
    scrollToProfitHistory();
  }, [open, scrollToProfitToken, scrollToProfitHistory]);

  useEffect(() => {
    if (!open) return undefined;
    if (isFirebaseSyncedUser && (investments.length > 0 || interestLogs.length > 0)) {
      return undefined;
    }
    let active = true;
    fetchUidScopedWalletSnapshot(activeUserId).then((snap) => {
      if (!active) return;
      setWalletSnap(snap);
    });
    return () => {
      active = false;
    };
  }, [open, activeUserId, isFirebaseSyncedUser, investments.length, interestLogs.length]);

  const uidScoped = Boolean(isFirebaseSyncedUser || walletSnap?.uidScoped);

  const effectiveInvestments = useMemo(() => {
    if (investments.length > 0) return investments;
    if (walletSnap && walletSnap.investments.length > 0) return walletSnap.investments;
    return investments;
  }, [investments, walletSnap]);

  const effectiveInterestLogs = useMemo(() => {
    if (interestLogs.length > 0) return interestLogs;
    if (walletSnap && walletSnap.interestLogs.length > 0) return walletSnap.interestLogs;
    return interestLogs;
  }, [interestLogs, walletSnap]);

  const effectiveTotalProfit = useMemo(
    () => Math.max(totalProfitAccumulated, walletSnap?.totalProfitAccumulated ?? 0),
    [totalProfitAccumulated, walletSnap],
  );

  const profitSummary = useMemo(
    () =>
      buildProfitHistorySummary(effectiveInvestments, {
        uidScoped,
        interestLogs: effectiveInterestLogs,
        totalProfitAccumulated: effectiveTotalProfit,
      }),
    [effectiveInvestments, uidScoped, effectiveInterestLogs, effectiveTotalProfit],
  );

  if (!open) return null;

  return (
    <Sheet title="Thẻ của tôi" onClose={onClose}>
      <div className="mt-2 flex flex-col gap-4 pb-2">
        <VinClubCard3DInteractive
          member={member}
          cumulativeProfit={profitSummary.totalCumulativeProfit}
          isProfitSimulated={false}
          onJumpToProfitHistory={scrollToProfitHistory}
          profitJumpLabel="Lịch sử lợi nhuận"
          onOpenFullModal={onInspectCard}
          onNotify={onNotify}
        />

        {/* Số dư khả dụng & Vốn dự án đồng bộ tức thời với thẻ trang chủ */}
        <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-brand/12 bg-white p-3.5 shadow-xs tabular-nums">
          <div className="min-w-0">
            <p className="text-[11.5px] font-medium text-muted">Số dư khả dụng</p>
            <p className="mt-0.5 truncate text-[16px] font-bold text-brand-deep">
              {formatVnd(availableBalance)}
            </p>
          </div>
          <div className="min-w-0 border-l border-brand/10 pl-3">
            <p className="text-[11.5px] font-medium text-muted">Vốn gói dự án</p>
            <p className="mt-0.5 truncate text-[16px] font-bold text-emerald-700">
              {formatVnd(lockedProjectBalance)}
            </p>
          </div>
        </div>

        {(onTopUp || onWithdraw || onOpenHistory) && (
          <div className="grid grid-cols-3 gap-2">
            {onTopUp && (
              <button
                type="button"
                onClick={onTopUp}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-brand px-2.5 text-[12.5px] font-semibold text-white shadow-xs transition active:scale-[0.98]"
              >
                <ArrowDownLeft size={15} strokeWidth={2} className="shrink-0" />
                <span className="truncate">Nạp tiền</span>
              </button>
            )}
            {onWithdraw && (
              <button
                type="button"
                onClick={onWithdraw}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-brand/20 bg-white px-2.5 text-[12.5px] font-semibold text-brand-deep shadow-xs transition hover:bg-mint/40 active:scale-[0.98]"
              >
                <ArrowUpRight size={15} strokeWidth={2} className="shrink-0 text-brand" />
                <span className="truncate">Rút tiền</span>
              </button>
            )}
            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-brand/15 bg-white px-2.5 text-[12.5px] font-semibold text-ink shadow-xs transition hover:bg-mint/35 active:scale-[0.98]"
              >
                <History size={15} strokeWidth={1.9} className="shrink-0 text-brand" />
                <span className="truncate">Lịch sử</span>
              </button>
            )}
          </div>
        )}

        {/* Dải 3 KPI & Bảng lịch sử lợi nhuận ngay dưới thẻ 3D */}
        <ProfitHistorySection
          summary={profitSummary}
          sectionRef={profitSectionRef}
          highlighted={profitHighlighted}
          onSelectBrand={onSelectBrand}
          onOpenContracts={onOpenContracts}
        />
      </div>
    </Sheet>
  );
}
