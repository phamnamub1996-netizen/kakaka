import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import SignaturePad from 'signature_pad';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  Eraser,
  FileBadge,
  Headset,
  Landmark,
  Lock,
  PenTool,
  ShieldCheck,
  Timer,
  Wallet,
} from 'lucide-react';
import type { Account } from '../hooks/useAccount';
import ContractDocument from './ContractDocument';
import EcosystemMap from './EcosystemMap';
import Panorama360Viewer from './Panorama360Viewer';
import {
  formatDate,
  formatVnd,
} from '../lib/format';
import {
  formatCountdownMmSs,
  formatScheduleShort,
  getEffectiveProjectTiming,
} from '../lib/projectSchedule';
import {
  addMinutesVietnam,
  computeContractExpectedProfit,
  getProjectDurationMinutes,
  getVietnamDateKey,
} from '../services/contractPayoutService';
import type {
  InvestmentBrand,
  InvestmentProject,
  InvestmentRecord,
  PaymentMethodType,
} from '../types';

interface EcosystemInvestmentPageProps {
  brand: InvestmentBrand;
  account: Account;
  onBack: () => void;
  onOpenContracts: () => void;
  onOpenChat?: (initialText?: string) => void;
  onNotify: (text: string) => void;
  pageTitle?: string;
  fallbackProjects?: InvestmentProject[];
  listHeaderSlot?: ReactNode;
  listFooterSlot?: ReactNode;
}

const THEME_WAVE_ART = '/assets/aistudio/0B1E7CB3-9131-453B-8E4D-CC8333EAD6C7_4205455e.jpeg';

const BRAND_SUBTITLES: Record<InvestmentBrand, string> = {
  Vinhomes: 'Bất động sản Đại đô thị',
  VinFast: 'Hạ tầng Xe điện & Năng lượng Xanh',
  Vinpearl: 'Quần thể Nghỉ dưỡng & Giải trí',
  'Quỹ VinGroup': 'Quỹ Đầu tư Hệ sinh thái VinGroup',
};

const PAYMENT_METHODS: {
  id: PaymentMethodType;
  label: string;
  sub: string;
  icon: typeof Wallet;
}[] = [
  {
    id: 'vpoint',
    label: 'Số dư tài khoản (VNĐ)',
    sub: 'Thanh toán trực tiếp bằng số dư VNĐ',
    icon: Wallet,
  },
  {
    id: 'bank',
    label: 'Chuyển khoản QR / Ngân hàng',
    sub: 'Chuyển tiếp trực tiếp CSKH nhận thông tin chuyển khoản 24/7',
    icon: Landmark,
  },
];

function parseRate(rateText: string, rateNum?: number): number {
  if (typeof rateNum === 'number' && Number.isFinite(rateNum) && rateNum > 0) return rateNum;
  return parseFloat(rateText.replace(',', '.')) || 0;
}

export default function EcosystemInvestmentPage({
  brand,
  account,
  onBack,
  onOpenContracts,
  onOpenChat,
  onNotify,
  pageTitle,
  fallbackProjects = [],
  listHeaderSlot,
  listFooterSlot,
}: EcosystemInvestmentPageProps) {
  const projects = useMemo(() => {
    const matched = account.projects.filter((p) => p.brand === brand);
    return matched.length > 0 ? matched : fallbackProjects;
  }, [account.projects, brand, fallbackProjects]);
  const [step, setStep] = useState<'list' | 'detail' | 'contract' | 'success'>('list');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );
  const [rawAmount, setRawAmount] = useState<string>('50000000');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('vpoint');
  const [draftMeta, setDraftMeta] = useState<{ contractCode: string; reconciliationCode: string }>({
    contractCode: '',
    reconciliationCode: '',
  });

  // Nếu gói đang xem bị Admin xóa, tự động quay về danh sách an toàn
  useEffect(() => {
    if ((step === 'detail' || step === 'contract') && !selectedProject) {
      setStep('list');
      setSelectedProjectId(null);
    }
  }, [step, selectedProject]);

  // Trạng thái chữ ký điện tử tích hợp
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const [sigMode, setSigMode] = useState<'draw' | 'saved'>(account.signature ? 'saved' : 'draw');
  const [drawEmpty, setDrawEmpty] = useState(true);
  const [drawPreviewUrl, setDrawPreviewUrl] = useState<string>('');
  const [lastRecord, setLastRecord] = useState<InvestmentRecord | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const investAmount = Number(rawAmount.replace(/\D/g, '')) || 0;

  const getTiming = (project: InvestmentProject, atMs = nowMs) =>
    getEffectiveProjectTiming(project, atMs);

  const isProjectOpen = (project: InvestmentProject, atMs = nowMs) =>
    getTiming(project, atMs).isEffectivelyOpen;

  const openProjectDetail = (project: InvestmentProject) => {
    const timing = getTiming(project, Date.now());
    if (!timing.isEffectivelyOpen) {
      if (timing.isPendingScheduledOpen && project.scheduledOpenAt) {
        onNotify(
          `Gói dự án sẽ tự động mở lúc ${formatScheduleShort(project.scheduledOpenAt)}`,
        );
      } else {
        onNotify('Gói dự án này hiện đang tạm đóng nhận đầu tư');
      }
      return;
    }
    setSelectedProjectId(project.id);
    setRawAmount(String(project.minInvestmentRaw));
    setPaymentMethod('vpoint');
    const suffix = String(Date.now()).slice(-6);
    setDraftMeta({
      contractCode: `VC-${brand.slice(0, 2).toUpperCase()}-${suffix}`,
      reconciliationCode: `DS-${suffix}`,
    });
    setStep('detail');
  };

  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const pad = padRef.current;
    if (!canvas || !pad) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const savedData = pad.isEmpty() ? null : pad.toData();
    const prevW = canvas.width / (canvas.dataset.dpr ? Number(canvas.dataset.dpr) : ratio);
    const prevH = canvas.height / (canvas.dataset.dpr ? Number(canvas.dataset.dpr) : ratio);

    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    canvas.dataset.dpr = String(ratio);

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(ratio, ratio);
    }

    pad.penColor = '#0A2E8A';
    if (savedData && prevW > 0 && prevH > 0) {
      const sx = rect.width / prevW;
      const sy = rect.height / prevH;
      pad.fromData(
        savedData.map((group) => ({
          ...group,
          points: group.points.map((pt) => ({ ...pt, x: pt.x * sx, y: pt.y * sy })),
        })),
      );
      setDrawEmpty(pad.isEmpty());
    } else {
      pad.clear();
      setDrawEmpty(true);
    }
  }, []);

  useEffect(() => {
    if (step !== 'contract' || sigMode !== 'draw') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const pad = new SignaturePad(canvas, {
      backgroundColor: 'rgba(0, 0, 0, 0)',
      penColor: '#0A2E8A',
      minWidth: 1.3,
      maxWidth: 3.0,
      throttle: 8,
      minDistance: 2,
    });

    const handleEnd = () => {
      const empty = pad.isEmpty();
      setDrawEmpty(empty);
      setDrawPreviewUrl(empty ? '' : pad.toDataURL('image/png'));
    };
    pad.addEventListener('endStroke', handleEnd);
    padRef.current = pad;
    syncCanvasSize();

    const observer = new ResizeObserver(() => syncCanvasSize());
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      pad.removeEventListener('endStroke', handleEnd);
      pad.off();
      padRef.current = null;
    };
  }, [step, sigMode, syncCanvasSize]);

  const handleClearDraw = () => {
    padRef.current?.clear();
    setDrawEmpty(true);
    setDrawPreviewUrl('');
  };

  const forwardBankTransferToCskh = () => {
    if (!selectedProject) return;
    const effectiveAmount =
      investAmount >= selectedProject.minInvestmentRaw
        ? investAmount
        : selectedProject.minInvestmentRaw;
    const message = `Xin chào CSKH, tôi muốn đăng ký đầu tư gói "${selectedProject.name}" (${brand}) với số vốn ${formatVnd(effectiveAmount)} (kỳ hạn ${selectedProject.durationText}, lợi nhuận ${selectedProject.profitRate}, mã dự kiến ${draftMeta.contractCode}) qua hình thức Chuyển khoản QR / Ngân hàng. Vui lòng gửi thông tin tài khoản và hướng dẫn đối soát giúp tôi.`;
    if (onOpenChat) {
      onOpenChat(message);
    } else {
      onNotify('Vui lòng liên hệ CSKH để nhận thông tin chuyển khoản QR / Ngân hàng.');
    }
  };

  const handleProceedToContract = () => {
    if (!selectedProject) return;
    if (!isProjectOpen(selectedProject, Date.now())) {
      onNotify('Phiên mở 30 phút của gói dự án đã kết thúc và tự động đóng nhận đầu tư mới');
      setStep('list');
      return;
    }
    if (investAmount < selectedProject.minInvestmentRaw) {
      onNotify(`Vốn đầu tư tối thiểu là ${formatVnd(selectedProject.minInvestmentRaw)}`);
      return;
    }
    if (investAmount > selectedProject.maxInvestmentRaw) {
      onNotify(`Hạn mức đầu tư tối đa cho gói này là ${formatVnd(selectedProject.maxInvestmentRaw)}`);
      return;
    }
    if (paymentMethod === 'bank') {
      forwardBankTransferToCskh();
      return;
    }
    if (paymentMethod === 'vpoint' && account.points < investAmount) {
      onNotify(
        `Cần ${formatVnd(investAmount)} (hiện có ${formatVnd(account.points)}). Vui lòng chọn Chuyển khoản QR / Ngân hàng để được CSKH hỗ trợ.`,
      );
      return;
    }
    setSigMode(account.signature ? 'saved' : 'draw');
    setDrawEmpty(true);
    setDrawPreviewUrl('');
    setStep('contract');
  };

  const handleSignAndComplete = () => {
    if (!selectedProject) return;
    if (!isProjectOpen(selectedProject, Date.now())) {
      onNotify('Gói dự án đã hết thời gian mở 30 phút và khóa nhận đầu tư mới');
      setStep('list');
      return;
    }

    let finalSignatureUrl = '';
    if (sigMode === 'saved' && account.signature) {
      finalSignatureUrl = account.signature.dataUrl;
    } else {
      const pad = padRef.current;
      if (!pad || pad.isEmpty()) {
        onNotify('Vui lòng ký tên vào khung chữ ký điện tử để hoàn tất');
        return;
      }
      finalSignatureUrl = pad.toDataURL('image/png');
      if (!account.signature) {
        account.saveSignature({
          dataUrl: finalSignatureUrl,
          mode: 'draw',
          color: '#0A2E8A',
          updatedAt: Date.now(),
        });
      }
    }

    if (paymentMethod === 'vpoint' && account.points < investAmount) {
      onNotify('Số dư tài khoản không đủ để thanh toán');
      return;
    }

    const rateNum = parseRate(selectedProject.profitRate, selectedProject.profitRateNum);
    const expectedProfit = computeContractExpectedProfit(investAmount, rateNum);
    const signedAt = Date.now();
    const durationMinutes = getProjectDurationMinutes(selectedProject);
    const timing = addMinutesVietnam(durationMinutes, new Date(signedAt));

    const record: InvestmentRecord = {
      id: `inv-${signedAt}`,
      contractCode: draftMeta.contractCode,
      reconciliationCode: draftMeta.reconciliationCode,
      brand,
      projectId: selectedProject.id,
      projectName: selectedProject.name,
      image: selectedProject.panoramaImage ?? selectedProject.image,
      amount: investAmount,
      expectedProfit,
      profitRateStr: selectedProject.profitRate,
      durationText: `${durationMinutes} phút`,
      durationMinutes,
      paymentMethod,
      paymentTerms: selectedProject.paymentTerms,
      startDate: timing.startDate,
      maturityDate: timing.maturityDate,
      maturityAt: timing.maturityAt,
      signedAt,
      status: 'active',
      reconciliationStatus: 'reconciled',
      signatureImage: finalSignatureUrl,
    };

    account.addInvestment(
      record,
      paymentMethod === 'vpoint'
        ? { spendTitle: `Đầu tư ${brand}: ${selectedProject.name}` }
        : undefined,
    );
    setLastRecord(record);
    setStep('success');
    onNotify('Đã ký hợp đồng và lưu trữ vào mục Hợp đồng dự án');
  };

  const handleBackNavigation = () => {
    if (step === 'detail') setStep('list');
    else if (step === 'contract') setStep('detail');
    else if (step === 'success') setStep('list');
    else onBack();
  };

  const rateNum = selectedProject
    ? parseRate(selectedProject.profitRate, selectedProject.profitRateNum)
    : 0;
  const expectedProfit = computeContractExpectedProfit(investAmount, rateNum);
  const maturityTotal = investAmount + expectedProfit;
  const estimatedStartDate = getVietnamDateKey();
  const estimatedMaturityDate = selectedProject
    ? addMinutesVietnam(getProjectDurationMinutes(selectedProject)).maturityDate
    : estimatedStartDate;

  return (
    <div className="absolute inset-0 z-40 flex flex-col overflow-hidden bg-ivory text-ink animate-rise">
      {/* Thanh điều hướng trên cùng đồng bộ tông màu sóng đại dương chủ đạo — luôn nằm dưới thanh trạng thái / tai thỏ */}
      <header className="relative shrink-0 overflow-hidden bg-ocean-gradient px-3 pt-[calc(env(safe-area-inset-top,0px)+0.875rem)] pb-2.5 text-white sm:px-6">
        <img
          src={THEME_WAVE_ART}
          alt=""
          className="pointer-events-none absolute inset-0 size-full object-cover object-center opacity-90"
        />
        <div className="pointer-events-none absolute inset-0 bg-linear-to-r from-[#083a56]/76 via-[#06697f]/48 to-[#0bb8c4]/25" />
        <div className="relative mx-auto flex w-full max-w-5xl items-center gap-3">
          <button
            type="button"
            onClick={handleBackNavigation}
            aria-label="Quay lại"
            className="grid size-11 shrink-0 place-items-center rounded-full text-white transition hover:bg-white/15 active:scale-95 focus-visible:outline-white"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[16px] font-semibold tracking-tight text-white">
              {step === 'detail'
                ? 'Chi tiết gói đầu tư'
                : step === 'contract'
                  ? 'Ký hợp đồng điện tử'
                  : step === 'success'
                    ? 'Hoàn tất đầu tư'
                    : pageTitle ?? `Đầu tư ${brand}`}
            </h1>
            <p className="truncate text-[12px] text-white/80">
              {step === 'detail' || step === 'contract'
                ? selectedProject?.name
                : BRAND_SUBTITLES[brand]}
            </p>
          </div>
        </div>
      </header>

      <main className="no-scrollbar flex-1 overflow-y-auto px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:px-6 sm:pt-7">
        {/* BƯỚC 1: DANH SÁCH GÓI ĐẦU TƯ — THÔNG TIN ĐÈ LÊN ẢNH, TIẾN ĐỘ 1-100% VÀ NÚT ĐẦU TƯ FULL CHIỀU RỘNG ẢNH */}
        {step === 'list' && (
          <div className="mx-auto w-full max-w-5xl space-y-6">
            {listHeaderSlot}
            {projects.length === 0 ? (
              <div className="rounded-2xl border border-brand/15 bg-white p-10 text-center shadow-xs">
                <p className="text-[15px] font-semibold text-brand-deep">
                  Hiện chưa có gói đầu tư nào thuộc {brand}
                </p>
                <p className="mt-1 text-[13px] text-muted">
                  Các gói dự án mới từ hệ thống sẽ tự động hiển thị tại đây ngay khi mở bán.
                </p>
              </div>
            ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {projects.map((project) => {
                const timing = getTiming(project);
                const openPkg = timing.isEffectivelyOpen;
                const isUrgentClose =
                  openPkg &&
                  timing.remainingOpenMs !== null &&
                  timing.remainingOpenMs <= 5 * 60 * 1000;
                const progress = Math.min(100, Math.max(1, Math.round(project.progressPercent)));

                return (
                  <article
                    key={project.id}
                    onClick={() => openProjectDetail(project)}
                    className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition duration-200 ${
                      openPkg
                        ? 'cursor-pointer border-brand/15 shadow-xs hover:border-aqua/60 hover:shadow-md'
                        : 'cursor-not-allowed border-brand-deep/10 opacity-85'
                    }`}
                  >
                    {/* 1. Ảnh dự án 16:9 với toàn bộ thông tin dự án hiển thị trực tiếp lên ảnh */}
                    <div className="relative aspect-video w-full overflow-hidden bg-[#083a56]">
                      <img
                        src={project.image}
                        alt={project.name}
                        referrerPolicy="no-referrer"
                        className={`size-full object-cover transition duration-500 ${
                          openPkg ? 'group-hover:scale-[1.03]' : 'grayscale'
                        }`}
                      />

                      {openPkg && timing.remainingOpenMs !== null && (
                        <div
                          className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white shadow-sm backdrop-blur-sm tabular-nums ${
                            isUrgentClose ? 'bg-amber-600/95' : 'bg-[#083a56]/85'
                          }`}
                        >
                          <Timer size={12} className="shrink-0" />
                          <span>Đóng sau {formatCountdownMmSs(timing.remainingOpenMs)}</span>
                        </div>
                      )}

                      {!openPkg && timing.isPendingScheduledOpen && project.scheduledOpenAt && (
                        <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#077d8e]/90 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm backdrop-blur-sm tabular-nums">
                          <CalendarClock size={12} className="shrink-0" />
                          <span>
                            Mở sau {formatCountdownMmSs(timing.remainingUntilOpenMs ?? 0)}
                          </span>
                        </div>
                      )}

                      {!openPkg && !timing.isPendingScheduledOpen && (
                        <div className="absolute top-2.5 right-2.5 rounded-lg bg-[#083a56]/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                          Đang tạm đóng
                        </div>
                      )}

                      {/* Lớp phủ thông tin dự án đồng bộ với ảnh 360° */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-[#062a40]/95 via-[#083a56]/74 via-62% to-transparent px-3.5 pt-10 pb-3 text-white sm:px-4 sm:pt-14 sm:pb-3.5">
                        <p className="truncate text-[10.5px] font-medium tracking-wide text-[#7ef0f2] drop-shadow-xs sm:text-[11.5px]">
                          <span>{project.brand}</span>
                          <span aria-hidden="true" className="mx-1.5 opacity-60">·</span>
                          <span>{project.location}</span>
                          <span aria-hidden="true" className="mx-1.5 opacity-60">·</span>
                          <span>{project.scaleText}</span>
                        </p>

                        <h2 className="mt-0.5 line-clamp-2 font-display text-[14.5px] leading-snug font-extrabold tracking-[-0.015em] text-balance text-white drop-shadow-xs sm:mt-1 sm:text-[17px]">
                          {project.name}
                        </h2>

                        <dl className="mt-2 grid grid-cols-3 divide-x divide-white/20 border-t border-white/15 pt-2 tabular-nums sm:mt-2.5 sm:pt-2.5">
                          <div className="pr-2">
                            <dt className="text-[9.5px] font-medium text-white/75 sm:text-[10.5px]">
                              Lợi nhuận kỳ
                            </dt>
                            <dd className="text-[14px] leading-tight font-bold text-[#6df0f2] sm:mt-0.5 sm:text-[16.5px]">
                              {project.profitRate}
                            </dd>
                          </div>
                          <div className="px-2.5 sm:px-3">
                            <dt className="text-[9.5px] font-medium text-white/75 sm:text-[10.5px]">
                              Kỳ hạn
                            </dt>
                            <dd className="text-[14px] leading-tight font-bold text-white sm:mt-0.5 sm:text-[16.5px]">
                              {project.durationText}
                            </dd>
                          </div>
                          <div className="pl-2.5 sm:pl-3">
                            <dt className="text-[9.5px] font-medium text-white/75 sm:text-[10.5px]">
                              Tối thiểu
                            </dt>
                            <dd className="truncate text-[12.5px] leading-tight font-bold text-white sm:mt-0.5 sm:text-[14.5px]">
                              {project.minInvestmentText} đ
                            </dd>
                          </div>
                        </dl>
                      </div>
                    </div>

                    {/* 2. Thanh tiến độ dự án theo thang điểm từ 1% đến 100% */}
                    <div className="bg-white px-4 py-3.5 sm:px-5">
                      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span className="font-medium text-brand-deep/85">Tiến độ đầu tư</span>
                        <span className="text-[14px] font-bold text-brand tabular-nums">
                          {progress}%
                        </span>
                      </div>

                      <div
                        role="progressbar"
                        aria-label={`Tiến độ đầu tư ${project.name}`}
                        aria-valuemin={1}
                        aria-valuemax={100}
                        aria-valuenow={progress}
                        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-mint"
                      >
                        <div
                          className="h-full rounded-full bg-ocean-bar transition-all duration-500"
                          style={{ width: `${progress}%` }}
                        />
                      </div>

                      <div
                        aria-hidden="true"
                        className="mt-1.5 flex items-center justify-between text-[10px] font-medium text-muted/80 tabular-nums"
                      >
                        <span>1%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>

                    {/* 3. Nút đầu tư dài bằng toàn bộ chiều ngang ảnh dự án */}
                    <button
                      type="button"
                      disabled={!openPkg}
                      onClick={(e) => {
                        e.stopPropagation();
                        openProjectDetail(project);
                      }}
                      className={`mt-auto flex h-12.5 w-full items-center justify-center gap-2 text-[14.5px] font-semibold tracking-wide transition ${
                        openPkg
                          ? 'bg-ocean-cta text-white hover:brightness-105 active:brightness-95'
                          : 'cursor-not-allowed bg-brand-deep/10 text-muted'
                      }`}
                    >
                      <span>
                        {openPkg
                          ? 'Đầu tư ngay'
                          : timing.isPendingScheduledOpen && project.scheduledOpenAt
                            ? `Mở lúc ${formatScheduleShort(project.scheduledOpenAt)}`
                            : 'Tạm đóng nhận vốn'}
                      </span>
                      {openPkg && <ArrowRight size={17} strokeWidth={2.1} />}
                    </button>
                  </article>
                );
              })}
            </div>
            )}
            {listFooterSlot ?? (
              <EcosystemMap
                compact
                initialCategory={brand === 'Quỹ VinGroup' ? 'all' : brand}
                title={`Bản đồ ${brand} trên Google Maps`}
                subtitle={`Tra cứu vị trí thực tế và chỉ đường tới các điểm ${brand} trên toàn quốc`}
              />
            )}
          </div>
        )}

        {/* BƯỚC 2: CHI TIẾT GÓI ĐẦU TƯ — GỌN CHUẨN, KHÔNG CHI TIẾT THỪA */}
        {step === 'detail' && selectedProject && (
          <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-6">
            {/* CỘT TRÁI (HOẶC TRÊN CÙNG TRÊN MOBILE): ẢNH DỰ ÁN 360° 16:9 VỚI THÔNG TIN CHẠY TRỰC TIẾP TRÊN ẢNH */}
            <section className="overflow-hidden rounded-2xl border border-brand/15 bg-[#083a56] shadow-sm lg:sticky lg:top-6 lg:col-span-7">
              <Panorama360Viewer
                src={selectedProject.panoramaImage ?? selectedProject.image}
                alt={selectedProject.name}
                overlay={{
                  brand: selectedProject.brand,
                  location: selectedProject.location,
                  scaleText: selectedProject.scaleText,
                  name: selectedProject.name,
                  profitRate: selectedProject.profitRate,
                  durationText: selectedProject.durationText,
                  minInvestmentText: selectedProject.minInvestmentText,
                }}
              />
            </section>

            {/* CỘT PHẢI (HOẶC NGAY BÊN DƯỚI ẢNH 360° TRÊN MOBILE): ĐẾM NGƯỢC → SỐ TIỀN ĐẦU TƯ → THANH TOÁN → TIẾP TỤC */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              {(() => {
                const detailTiming = getTiming(selectedProject);
                if (!detailTiming.isEffectivelyOpen) {
                  return (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800">
                      <Lock size={16} className="mt-0.5 shrink-0" />
                      <div>
                        <p className="font-bold">Phiên mở đầu tư đã tự động đóng</p>
                        <p className="mt-0.5 text-[12px]">
                          Gói đã hết thời gian mở 30 phút và khóa nhận đăng ký mới. Các hợp đồng đã
                          ký trước đó vẫn giữ nguyên hiệu lực.
                        </p>
                      </div>
                    </div>
                  );
                }
                if (detailTiming.remainingOpenMs !== null) {
                  const urgent = detailTiming.remainingOpenMs <= 5 * 60 * 1000;
                  return (
                    <div
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-[13px] tabular-nums ${
                        urgent
                          ? 'border-amber-300 bg-amber-50 text-amber-900'
                          : 'border-aqua/35 bg-mint/55 text-brand-deep'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <Timer
                          size={16}
                          className={urgent ? 'text-amber-700' : 'text-brand'}
                        />
                        <span>Thời gian mở còn lại</span>
                      </span>
                      <span className="text-[16px] font-bold">
                        {formatCountdownMmSs(detailTiming.remainingOpenMs)}
                      </span>
                    </div>
                  );
                }
                return null;
              })()}

              {/* 1. Số tiền đầu tư & Lợi nhuận dự kiến */}
              <section className="rounded-2xl border border-brand/12 bg-white p-5">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="invest-amount-input"
                    className="text-[14.5px] font-semibold text-brand-deep"
                  >
                    Số tiền đầu tư
                  </label>
                  <span className="text-[12px] text-muted tabular-nums">
                    Từ {formatVnd(selectedProject.minInvestmentRaw)}
                  </span>
                </div>

                <div className="mt-2.5 flex items-center rounded-xl border border-brand/20 bg-canvas/80 px-4 transition focus-within:border-aqua focus-within:bg-white">
                  <input
                    id="invest-amount-input"
                    type="text"
                    inputMode="numeric"
                    value={investAmount > 0 ? investAmount.toLocaleString('vi-VN') : ''}
                    onChange={(e) => setRawAmount(e.target.value.replace(/\D/g, '').slice(0, 13))}
                    placeholder="0"
                    className="h-13 min-w-0 flex-1 bg-transparent text-[22px] font-bold text-brand-deep tabular-nums outline-none"
                  />
                  <span className="ml-2 text-[13px] font-semibold text-muted">VNĐ</span>
                </div>

                <div className="mt-3 grid grid-cols-4 gap-2">
                  {[1, 2, 5, 10].map((mult) => {
                    const preset = selectedProject.minInvestmentRaw * mult;
                    const active = investAmount === preset;
                    const presetLabel =
                      preset >= 1_000_000_000
                        ? `${Number((preset / 1_000_000_000).toFixed(2)).toLocaleString('vi-VN')} Tỷ`
                        : preset >= 1_000_000
                          ? `${Number((preset / 1_000_000).toFixed(2)).toLocaleString('vi-VN')} Tr`
                          : preset >= 1_000
                            ? `${Math.round(preset / 1_000).toLocaleString('vi-VN')}k`
                            : `${preset.toLocaleString('vi-VN')} đ`;
                    return (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => setRawAmount(String(preset))}
                        className={`h-10 rounded-xl text-[12px] font-semibold whitespace-nowrap tabular-nums transition active:scale-95 ${
                          active
                            ? 'bg-ocean-cta text-white shadow-xs'
                            : 'border border-brand/15 bg-canvas/70 text-brand-deep hover:border-aqua/60'
                        }`}
                      >
                        {presetLabel}
                      </button>
                    );
                  })}
                </div>

                {/* Dải tóm tắt lợi nhuận dự kiến thanh lịch */}
                <dl className="mt-4 divide-y divide-brand/15 rounded-xl border border-aqua/30 bg-mint/45 px-4 py-1 text-[13px] tabular-nums">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-brand-deep/80">
                      Lợi nhuận dự kiến ({selectedProject.profitRate})
                    </dt>
                    <dd className="text-[16px] font-bold text-brand">
                      +{formatVnd(expectedProfit)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-brand-deep/80">Tổng nhận đáo hạn</dt>
                    <dd className="text-[15.5px] font-bold text-brand-deep">
                      {formatVnd(maturityTotal)}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* 2. Phương thức thanh toán */}
              <section className="rounded-2xl border border-brand/12 bg-white p-5">
                <h3 className="text-[14.5px] font-semibold text-brand-deep">
                  Phương thức thanh toán
                </h3>

                <div className="mt-2 divide-y divide-brand/10">
                  {PAYMENT_METHODS.map((method) => {
                    const Icon = method.icon;
                    const active = paymentMethod === method.id;
                    const vpointInfo =
                      method.id === 'vpoint'
                        ? `Khả dụng ${formatVnd(account.points)}`
                        : method.sub;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(method.id);
                          if (method.id === 'bank') {
                            forwardBankTransferToCskh();
                          }
                        }}
                        className="flex min-h-[58px] w-full items-center gap-3 py-2.5 text-left transition hover:opacity-90"
                      >
                        <span
                          className={`grid size-10 shrink-0 place-items-center rounded-xl transition ${
                            active
                              ? 'bg-ocean-cta text-white'
                              : 'bg-mint/70 text-brand-deep'
                          }`}
                        >
                          <Icon size={18} strokeWidth={1.85} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold text-brand-deep">
                            {method.label}
                          </span>
                          <span className="block truncate text-[12px] text-muted tabular-nums">
                            {vpointInfo}
                          </span>
                        </span>
                        <span
                          className={`grid size-5 shrink-0 place-items-center rounded-full border transition ${
                            active
                              ? 'border-brand bg-brand text-white'
                              : 'border-brand-deep/25 bg-white'
                          }`}
                        >
                          {active && <Check size={12} strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 3. Hành động chính đồng bộ dải sóng đại dương */}
              <button
                type="button"
                disabled={!isProjectOpen(selectedProject)}
                onClick={handleProceedToContract}
                className={`flex h-13 w-full items-center justify-center gap-2 rounded-2xl px-6 text-[15px] font-semibold tracking-wide shadow-sm transition ${
                  isProjectOpen(selectedProject)
                    ? 'bg-ocean-cta text-white hover:brightness-105 active:scale-[0.985]'
                    : 'cursor-not-allowed bg-brand-deep/15 text-muted'
                }`}
              >
                {isProjectOpen(selectedProject) && paymentMethod === 'bank' && (
                  <Headset size={18} strokeWidth={2} />
                )}
                <span>
                  {!isProjectOpen(selectedProject)
                    ? 'Phiên mở đã kết thúc'
                    : paymentMethod === 'bank'
                      ? 'Chuyển tiếp CSKH để chuyển khoản'
                      : 'Tiếp tục ký hợp đồng'}
                </span>
                {isProjectOpen(selectedProject) && paymentMethod !== 'bank' && (
                  <ArrowRight size={18} strokeWidth={2} />
                )}
              </button>
            </div>
          </div>
        )}

        {/* BƯỚC 3: KÝ HỢP ĐỒNG ĐIỆN TỬ */}
        {step === 'contract' && selectedProject && (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            <ContractDocument
              brand={brand}
              contractCode={draftMeta.contractCode}
              reconciliationCode={draftMeta.reconciliationCode}
              projectName={selectedProject.name}
              amount={investAmount}
              durationText={selectedProject.durationText}
              profitRate={selectedProject.profitRate}
              expectedMaturityAmount={maturityTotal}
              startDate={estimatedStartDate}
              maturityDate={estimatedMaturityDate}
              paymentMethod={paymentMethod}
              member={account.member}
              info={account.info}
              kycStatus={account.kyc.status}
              cards={account.cards}
              signatureImage={
                sigMode === 'saved' && account.signature
                  ? account.signature.dataUrl
                  : drawPreviewUrl || undefined
              }
            />

            {/* Khu vực Chữ ký điện tử gọn gàng */}
            <section className="rounded-2xl border border-brand-deep/10 bg-white p-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-brand-deep">
                    <PenTool size={16} className="text-brand" />
                    <span>Chữ ký điện tử của Bên B</span>
                  </div>
                  {account.signature && (
                    <div className="flex rounded-lg bg-ivory p-1 text-[12px] font-medium">
                      <button
                        type="button"
                        onClick={() => setSigMode('saved')}
                        className={`rounded-md px-3 py-1 whitespace-nowrap transition ${
                          sigMode === 'saved'
                            ? 'bg-white font-semibold text-brand-deep shadow-xs'
                            : 'text-muted'
                        }`}
                      >
                        Chữ ký đã lưu
                      </button>
                      <button
                        type="button"
                        onClick={() => setSigMode('draw')}
                        className={`rounded-md px-3 py-1 whitespace-nowrap transition ${
                          sigMode === 'draw'
                            ? 'bg-white font-semibold text-brand-deep shadow-xs'
                            : 'text-muted'
                        }`}
                      >
                        Ký trực tiếp
                      </button>
                    </div>
                  )}
                </div>

                {sigMode === 'saved' && account.signature ? (
                  <div className="flex flex-col items-center rounded-xl border border-dashed border-brand-deep/20 bg-ivory/60 p-4 text-center">
                    <img
                      src={account.signature.dataUrl}
                      alt={`Chữ ký điện tử của ${account.member.name}`}
                      className="h-24 w-full object-contain"
                    />
                    <span className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-brand">
                      <BadgeCheck size={15} className="fill-brand text-white" />
                      Áp dụng chữ ký điện tử đã xác thực
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative aspect-[2/1] w-full overflow-hidden rounded-xl border border-dashed border-brand-deep/25 bg-ivory/50">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-6 bottom-1/3 h-px bg-brand-deep/15"
                      />
                      {drawEmpty && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-[16%] text-center text-[12px] text-muted"
                        >
                          Ký trực tiếp tại đây
                        </span>
                      )}
                      <canvas
                        ref={canvasRef}
                        aria-label="Khung ký điện tử"
                        className="relative z-10 block size-full cursor-crosshair touch-none"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-muted">Chữ ký được gắn trực tiếp vào hợp đồng</span>
                      <button
                        type="button"
                        onClick={handleClearDraw}
                        className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline"
                      >
                        <Eraser size={13} />
                        <span>Xóa ký lại</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep('detail')}
                className="h-12.5 w-32 shrink-0 rounded-2xl border border-brand-deep/15 bg-white text-[14px] font-semibold text-brand-deep transition hover:bg-ivory active:scale-[0.98]"
              >
                Quay lại
              </button>
              <button
                type="button"
                disabled={!isProjectOpen(selectedProject)}
                onClick={handleSignAndComplete}
                className={`flex h-12.5 flex-1 items-center justify-center gap-2 rounded-2xl text-[14.5px] font-semibold transition ${
                  isProjectOpen(selectedProject)
                    ? 'bg-ocean-cta text-white hover:brightness-105 active:scale-[0.985]'
                    : 'cursor-not-allowed bg-brand-deep/15 text-muted'
                }`}
              >
                <ShieldCheck size={18} />
                <span>
                  {isProjectOpen(selectedProject)
                    ? 'Ký & Hoàn tất đầu tư'
                    : 'Gói đã tự động đóng'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* BƯỚC 4: HOÀN TẤT ĐẦU TƯ */}
        {step === 'success' && lastRecord && (
          <section className="mx-auto mt-4 w-full max-w-md rounded-2xl border border-brand/15 bg-white p-6 text-center">
            <div className="mx-auto grid size-15 place-items-center rounded-full bg-mint text-brand">
              <CheckCircle2 size={32} strokeWidth={1.85} />
            </div>
            <h2 className="mt-4 font-display text-[22px] font-extrabold tracking-[-0.02em] text-brand-deep">
              Ký hợp đồng thành công
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
              Hợp đồng điện tử đã được lưu trữ tự động tại mục{' '}
              <strong className="font-semibold text-brand-deep">Hợp đồng dự án</strong> trong trang Cá nhân.
            </p>

            <dl className="mt-5 divide-y divide-brand/10 border-y border-brand/10 text-left text-[13px] tabular-nums">
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-muted">Mã hợp đồng</dt>
                <dd className="font-semibold text-brand-deep">{lastRecord.contractCode}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-muted">Mã đối soát</dt>
                <dd className="font-semibold text-brand-deep">{lastRecord.reconciliationCode}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-muted">Số vốn đầu tư</dt>
                <dd className="font-semibold text-brand-deep">{formatVnd(lastRecord.amount)}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-muted">Lợi nhuận dự kiến</dt>
                <dd className="font-bold text-brand">
                  +{formatVnd(lastRecord.expectedProfit)} ({lastRecord.profitRateStr})
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-muted">Thời điểm đáo hạn</dt>
                <dd className="font-semibold text-brand-deep tabular-nums">{formatDate(lastRecord.maturityDate)}</dd>
              </div>
              <div className="flex justify-between gap-2 py-2.5">
                <dt className="text-muted">Tổng nhận khi đáo hạn</dt>
                <dd className="font-bold text-emerald-700">
                  {formatVnd(lastRecord.amount + lastRecord.expectedProfit)}
                </dd>
              </div>
            </dl>
            <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] leading-relaxed text-emerald-800">
              Hệ thống tự động theo dõi kỳ hạn theo từng phút và hoàn trả đúng gốc + lãi theo hợp đồng trực tiếp vào số dư ngay khi đáo hạn.
            </p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onOpenContracts}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ocean-cta text-[14px] font-semibold text-white transition hover:brightness-105 active:scale-[0.985]"
              >
                <FileBadge size={17} />
                <span>Xem trong Hợp đồng dự án</span>
              </button>
              <button
                type="button"
                onClick={() => setStep('list')}
                className="flex h-11.5 w-full items-center justify-center gap-2 rounded-2xl border border-brand-deep/15 bg-white text-[13.5px] font-semibold text-brand-deep transition hover:bg-ivory"
              >
                <Building2 size={16} className="text-brand" />
                <span>Về danh sách dự án {brand}</span>
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
