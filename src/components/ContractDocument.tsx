import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { CONTRACT_ARTIFACTS } from '../data/contractAssets';
import { getTier } from '../data/tiers.js';
import { formatDate, formatVndContract, numberToVietnameseWords, todayIso } from '../lib/format';
import type { InvestmentBrand, KycStatus, LinkedCard, Member, PaymentMethodType, PersonalInfo } from '../types';

/** Kích thước chuẩn tỷ lệ 3:4 (720 x 960) cho tờ giấy hợp đồng ký kết. */
const CANONICAL_WIDTH = 720;
const CANONICAL_HEIGHT = 960;

const BRAND_LEGAL_META: Record<
  InvestmentBrand,
  {
    wordmark: string;
    legalName: string;
    shortStamp: string;
    msdn: string;
    address: string;
    place: string;
    docPrefix: string;
  }
> = {
  Vinhomes: {
    wordmark: 'VINHOMES',
    legalName: 'CÔNG TY CỔ PHẦN VINHOMES',
    shortStamp: 'VINHOMES',
    msdn: '0102671977',
    address: 'Vinhomes Riverside, Long Biên, Hà Nội',
    place: 'Vinhomes',
    docPrefix: 'VH',
  },
  VinFast: {
    wordmark: 'VINFAST',
    legalName: 'CÔNG TY TNHH KINH DOANH THƯƠNG MẠI VÀ DỊCH VỤ VINFAST',
    shortStamp: 'VINFAST',
    msdn: '0108926276',
    address: 'Khu kinh tế Đình Vũ – Cát Hải, Hải Phòng',
    place: 'Hà Nội',
    docPrefix: 'VF',
  },
  Vinpearl: {
    wordmark: 'VINPEARL',
    legalName: 'CÔNG TY CỔ PHẦN VINPEARL',
    shortStamp: 'VINPEARL',
    msdn: '0108712524',
    address: 'Đảo Hòn Tre, Vĩnh Nguyên, Nha Trang',
    place: 'Nha Trang',
    docPrefix: 'VP',
  },
  'Quỹ VinGroup': {
    wordmark: 'VINGROUP',
    legalName: 'QUỸ ĐẦU TƯ PHÁT TRIỂN HỆ SINH THÁI VINGROUP',
    shortStamp: 'VINGROUP',
    msdn: '0101245486',
    address: 'Số 7 Đường Bằng Lăng 1, Long Biên, Hà Nội',
    place: 'Hà Nội',
    docPrefix: 'VG',
  },
};

const PAYMENT_LABEL_MAP: Record<PaymentMethodType, string> = {
  vpoint: 'Số dư tài khoản (VNĐ)',
  wallet: 'Ví điện tử VinClub Pay',
  bank: 'Chuyển khoản ngân hàng / Tài khoản liên kết',
};

function formatVietnameseFullDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `ngày ${Number(d)} tháng ${Number(m)} năm ${y}`;
}

function formatDateTime(ts?: number): string {
  const date = ts ? new Date(ts) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export interface ContractDocumentProps {
  brand: InvestmentBrand;
  contractCode: string;
  reconciliationCode?: string;
  projectName: string;
  amountText?: string;
  amount?: number;
  durationText: string;
  profitRate: string;
  expectedMaturityAmount?: number;
  startDate?: string;
  maturityDate?: string;
  paymentMethod?: PaymentMethodType;
  investmentFormText?: string;
  summaryText?: string;
  customClauses?: { heading: string; body: string }[];
  member: Member;
  info?: PersonalInfo;
  kycStatus?: KycStatus;
  cards?: LinkedCard[];
  signatureImage?: string;
  signedAt?: number;
}

function ContractSheet({
  brand,
  contractCode,
  reconciliationCode,
  projectName,
  amountText,
  amount,
  durationText,
  profitRate,
  expectedMaturityAmount,
  startDate = todayIso(),
  maturityDate,
  paymentMethod = 'bank',
  investmentFormText = 'Hợp tác đầu tư trực tiếp vào dự án',
  summaryText,
  customClauses,
  member,
  info,
  kycStatus = 'verified',
  cards = [],
  signatureImage,
  signedAt,
  liveTs,
}: ContractDocumentProps & { liveTs: number }) {
  const meta = BRAND_LEGAL_META[brand];
  const tierInfo = getTier(member.tier);
  const defaultCard = cards.find((c) => c.isDefault) ?? cards[0];
  const bankLine = defaultCard
    ? `•••• •••• ${defaultCard.last4} - Ngân hàng ${defaultCard.bank}`
    : `${PAYMENT_LABEL_MAP[paymentMethod]} (${member.memberCode})`;

  const rawCccd = info?.cccd?.trim() || '001094******';
  const cccdLine =
    kycStatus === 'verified'
      ? `${rawCccd} (Đã định danh)`
      : kycStatus === 'pending'
        ? `${rawCccd} (Đang chờ duyệt)`
        : rawCccd;

  const displayAmount =
    amountText ??
    (amount !== undefined
      ? `${formatVndContract(amount)} (${numberToVietnameseWords(amount)})`
      : 'Theo thỏa thuận');
  const displayMaturity =
    expectedMaturityAmount !== undefined
      ? formatVndContract(expectedMaturityAmount)
      : 'Theo kỳ hạn đối soát';
  const docSerial = `${meta.docPrefix}-${startDate.slice(0, 4)}-${contractCode.slice(-4)}/HĐHTĐT`;

  const defaultClauses = [
    {
      heading: 'Điều 1: Mục đích hợp tác',
      body:
        summaryText ||
        `Vốn góp của Bên B được đầu tư trực tiếp vào dự án ${projectName} theo tiến độ và phương án kinh doanh của Bên A.`,
    },
    {
      heading: 'Điều 2: Phương thức thanh toán và hoàn trả',
      body: `Gốc và lợi nhuận tự động chuyển về tài khoản thụ hưởng của Bên B (${bankLine}) ngay khi đáo hạn hợp đồng.`,
    },
    {
      heading: 'Điều 3: Tính pháp lý',
      body: `Hợp đồng này có đầy đủ giá trị pháp lý điện tử theo quy định của Luật Đầu tư và pháp luật Việt Nam.`,
    },
  ];

  const clausesToRender = customClauses ?? defaultClauses;

  return (
    <div className="relative flex h-[960px] w-[720px] flex-col justify-between overflow-hidden border-[3px] border-[#163055] bg-[#fcfbf7] px-11 pt-6 pb-8 text-[#1a202c] shadow-sm select-text">
      {/* Nền giấy hoa văn Trống Đồng Đông Sơn tỷ lệ 3:4 chính thức */}
      <img
        src={CONTRACT_ARTIFACTS.watermarkBg}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 size-full object-cover opacity-85 mix-blend-multiply"
      />

      {/* Khung viền kép mảnh bên trong */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2 border border-[#163055]/45"
      />

      {/* Góc trang trí xanh navy + dải vàng kim trên trái & dưới phải */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 56"
        className="pointer-events-none absolute top-0 left-0 z-10 h-11 w-28"
      >
        <polygon points="0,0 104,0 82,22 0,22" fill="#163055" />
        <polygon points="94,0 110,0 88,22 72,22" fill="#c79a3b" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 120 56"
        className="pointer-events-none absolute right-0 bottom-0 z-10 h-10 w-28 rotate-180"
      >
        <polygon points="0,0 104,0 82,22 0,22" fill="#163055" />
        <polygon points="94,0 110,0 88,22 72,22" fill="#c79a3b" />
      </svg>

      {/* Phần nội dung văn bản (chiếm phần trên đến sát khu vực ký tên) */}
      <div className="relative z-10 space-y-1.5">
        {/* Header 2 cột cân đối: Logo thương hiệu + Quốc hiệu Tiêu ngữ */}
        <div className="flex items-start justify-between gap-6">
          <div className="flex shrink-0 flex-col items-start">
            {brand === 'Vinhomes' ? (
              <img
                src={CONTRACT_ARTIFACTS.vinhomesLogo}
                alt="VINHOMES"
                draggable={false}
                className="h-10 w-auto object-contain"
              />
            ) : brand === 'Vinpearl' ? (
              <img
                src={CONTRACT_ARTIFACTS.vinpearlLogo}
                alt="VINPEARL"
                draggable={false}
                className="h-11 w-auto max-w-[130px] object-contain"
              />
            ) : brand === 'VinFast' ? (
              <img
                src={CONTRACT_ARTIFACTS.vinfastLogo}
                alt="VINFAST"
                draggable={false}
                className="ml-2 h-11 w-auto object-contain"
              />
            ) : (
              <img
                src={CONTRACT_ARTIFACTS.vingroupLogo}
                alt="VINGROUP"
                draggable={false}
                className="ml-2 h-11 w-auto max-w-[130px] object-contain"
              />
            )}
            <p className="mt-0.5 text-[11px] font-semibold text-[#1a202c]/85 tabular-nums">
              Số: {docSerial}
            </p>
          </div>

          <div className="pt-0.5 text-center">
            <p className="font-display text-[13px] font-bold tracking-tight text-[#163055]">
              Cộng hòa Xã hội Chủ nghĩa Việt Nam
            </p>
            <p className="text-[11.5px] font-medium text-[#1a202c]">
              Độc lập - Tự do - Hạnh phúc
            </p>
            <div className="mx-auto mt-0.5 h-px w-28 border-b border-dashed border-[#163055]/50" />
            <p className="mt-0.5 text-[11px] font-light italic text-[#1a202c]/85">
              {meta.place}, {formatVietnameseFullDate(startDate)}
            </p>
          </div>
        </div>

        {/* Tiêu đề hợp đồng & Căn cứ pháp lý */}
        <div className="text-center">
          <h2 className="font-display text-[21px] leading-tight font-extrabold tracking-[-0.02em] text-[#163055]">
            Hợp đồng Hợp tác Đầu tư
          </h2>
          <p className="mt-0.5 text-[12.5px] font-semibold text-[#1a202c] tabular-nums">
            Mã hợp đồng: #{contractCode}
          </p>
          <div className="mt-0.5 space-y-0.5 text-[11px] leading-[1.3] italic text-[#2d3748]">
            <p>- Căn cứ Bộ luật Dân sự số 91/2015/QH13 ngày 24/11/2015;</p>
            <p>- Căn cứ Luật Đầu tư số 61/2020/QH14 ngày 17/06/2020;</p>
            <p>- Căn cứ vào nhu cầu và khả năng hợp tác của các Bên;</p>
          </div>
        </div>

        {/* Thông tin các bên hợp đồng */}
        <section className="space-y-0.5 text-[11.5px] leading-[1.32]">
          <h3 className="font-display text-[13px] font-extrabold tracking-tight text-[#163055]">
            Thông tin các bên hợp đồng
          </h3>

          <div className="space-y-0.5">
            <p className="font-bold text-[#1a202c]">
              Bên A (Bên nhận đầu tư): <span className="font-semibold">{meta.legalName}</span>
            </p>
            <p>Mã số doanh nghiệp (MSDN): {meta.msdn}</p>
            <p>Trụ sở: {meta.address}</p>
            <p>Đại diện bởi: Đại diện theo pháp luật / Ủy quyền</p>
          </div>

          <div className="space-y-0.5 pt-0.5">
            <p className="font-bold text-[#1a202c]">
              Bên B (Nhà đầu tư): <span className="font-semibold">{member.name}</span>
            </p>
            <p className="tabular-nums">Số CCCD: {cccdLine}</p>
            <p className="tabular-nums">Số điện thoại (SĐT): {info?.phone || '09•• ••• 566'}</p>
            <p>Tài khoản nhận tiền / thanh toán: {bankLine}</p>
            <p>Hạng thành viên: {tierInfo.label}</p>
          </div>
        </section>

        {/* Bảng Chi tiết khoản đầu tư và phương thức hợp tác */}
        <section className="space-y-1">
          <h3 className="font-display text-[13px] font-extrabold tracking-tight text-[#163055]">
            Chi tiết khoản đầu tư và phương thức hợp tác
          </h3>

          <div className="overflow-hidden border border-[#163055]/50 bg-white/75">
            <table className="w-full border-collapse text-[11.5px] leading-[1.3]">
              <tbody className="divide-y divide-[#163055]/25">
                <tr>
                  <td className="w-[40%] border-r border-[#163055]/25 px-2.5 py-[3.5px] text-[#2d3748]">
                    - Dự án đầu tư:
                  </td>
                  <td className="px-2.5 py-[3.5px] font-bold text-[#163055]">{projectName}</td>
                </tr>
                <tr>
                  <td className="border-r border-[#163055]/25 px-2.5 py-[3.5px] text-[#2d3748]">
                    - Số tiền đầu tư:
                  </td>
                  <td className="px-2.5 py-[3.5px] font-bold text-[#1a202c] tabular-nums">
                    {displayAmount}
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-[#163055]/25 px-2.5 py-[3.5px] text-[#2d3748]">
                    - Kỳ hạn hợp tác:
                  </td>
                  <td className="px-2.5 py-[3.5px] text-[#1a202c] tabular-nums">
                    {durationText}
                    {maturityDate ? ` (từ ${formatDate(startDate)} đến ${formatDate(maturityDate)})` : ''}
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-[#163055]/25 px-2.5 py-[3.5px] text-[#2d3748]">
                    - Tỷ suất lợi nhuận:
                  </td>
                  <td className="px-2.5 py-[3.5px] font-semibold text-[#8c1d18] tabular-nums">
                    {profitRate.includes('/') || profitRate.startsWith('Theo')
                      ? profitRate
                      : `${profitRate} / kỳ`}
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-[#163055]/25 px-2.5 py-[3.5px] text-[#2d3748]">
                    - Tổng số tiền dự kiến khi đáo hạn:
                  </td>
                  <td className="px-2.5 py-[3.5px] font-bold text-[#163055] tabular-nums">
                    {displayMaturity}
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-[#163055]/25 px-2.5 py-[3.5px] text-[#2d3748]">
                    - Hình thức đầu tư:
                  </td>
                  <td className="px-2.5 py-[3.5px] text-[#1a202c]">{investmentFormText}</td>
                </tr>
                {reconciliationCode && (
                  <tr>
                    <td className="border-r border-[#163055]/25 px-2.5 py-[3.5px] text-[#2d3748]">
                      - Mã đối soát điện tử:
                    </td>
                    <td className="px-2.5 py-[3.5px] font-bold text-emerald-700 tabular-nums">
                      {reconciliationCode}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Điều khoản chính */}
        <section className="space-y-0.5 text-[11px] leading-[1.32]">
          <h3 className="font-display text-[13px] font-extrabold tracking-tight text-[#163055]">
            Điều khoản chính
          </h3>
          {clausesToRender.map((c) => (
            <div key={c.heading}>
              <p className="font-bold text-[#1a202c]">{c.heading}</p>
              <p className="text-[#2d3748]">{c.body}</p>
            </div>
          ))}
        </section>
      </div>

      {/* Khu vực ký kết 2 bên luôn cân bằng và lọt gọn hoàn toàn trong khung 3:4 */}
      <section className="relative z-10 mt-auto grid grid-cols-2 items-start gap-6 pt-2 pb-1 text-center text-[11.5px]">
        {/* Cột trái: Đại diện Bên A + Con dấu & Chữ ký chính thức */}
        <div className="flex flex-col items-center">
          <p className="font-bold tracking-tight text-[#163055]">Đại diện Bên A</p>
          {brand === 'Vinhomes' ? (
            <div className="mt-0.5 flex h-[126px] w-full items-center justify-center">
              <img
                src={CONTRACT_ARTIFACTS.vinhomesSealSignature}
                alt="Con dấu và chữ ký Tổng Giám Đốc Công ty Cổ phần Vinhomes - Nguyễn Thu Hằng"
                draggable={false}
                className="h-full max-w-[245px] object-contain object-center"
              />
            </div>
          ) : brand === 'Vinpearl' ? (
            <div className="mt-0.5 flex h-[126px] w-full items-center justify-center">
              <img
                src={CONTRACT_ARTIFACTS.vinpearlSealSignature}
                alt="Con dấu và chữ ký Tổng Giám Đốc Vinpearl - Nguyễn Thanh Hương"
                draggable={false}
                className="h-full max-w-[245px] object-contain object-center mix-blend-multiply"
              />
            </div>
          ) : brand === 'VinFast' ? (
            <div className="mt-0.5 flex h-[130px] w-full items-center justify-center">
              <img
                src={CONTRACT_ARTIFACTS.vinfastSealSignature}
                alt="Con dấu và chữ ký TGĐ VinFast Trading Việt Nam - Hoàng Chí Trung"
                draggable={false}
                className="h-full max-w-[245px] object-contain object-top"
              />
            </div>
          ) : (
            <div className="mt-0.5 flex h-[126px] w-full items-center justify-center">
              <img
                src={CONTRACT_ARTIFACTS.vingroupSealSignature}
                alt="Con dấu và chữ ký Tổng Giám Đốc Tập đoàn Vingroup - Nguyễn Việt Quang"
                draggable={false}
                className="h-full max-w-[248px] object-contain object-center mix-blend-multiply"
              />
            </div>
          )}
        </div>

        {/* Cột phải: Bên B (Nhà đầu tư) + Chữ ký điện tử trực tiếp */}
        <div className="flex flex-col items-center">
          <p className="font-bold tracking-tight text-[#163055]">Bên B (Nhà đầu tư)</p>
          <p className="text-[11px] font-light italic text-[#4a5568]">Ký và ghi rõ họ tên</p>

          <div className="mt-1 flex h-[66px] w-full items-center justify-center">
            {signatureImage ? (
              <img
                src={signatureImage}
                alt={`Chữ ký của ${member.name}`}
                className="max-h-full max-w-[210px] object-contain"
              />
            ) : (
              <span className="rounded-lg border border-dashed border-[#163055]/35 bg-white/55 px-4 py-2 text-[11px] text-[#718096]">
                (Chờ chữ ký Bên B)
              </span>
            )}
          </div>

          <p className="mt-1 font-bold text-[#1a202c]">{member.name}</p>
          <p className="text-[10.5px] text-[#4a5568] tabular-nums">
            Ngày ký: {formatDateTime(signedAt ?? liveTs)}
          </p>
        </div>
      </section>
    </div>
  );
}

function ScalableContractViewport({
  props,
  liveTs,
  onToggleFullscreen,
  isFullscreen = false,
}: {
  props: ContractDocumentProps;
  liveTs: number;
  onToggleFullscreen: () => void;
  isFullscreen?: boolean;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);

  const [containerWidth, setContainerWidth] = useState<number>(340);
  const [zoomMultiplier, setZoomMultiplier] = useState<number>(1);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const updateWidth = () => {
      if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Giữ nguyên tỷ lệ chuẩn 3:4 (720 x 960) ở mọi mức thu phóng
  const horizontalAllowance = isFullscreen ? 20 : 4;
  const fitScale = Math.min(
    1.15,
    Math.max(0.32, (containerWidth - horizontalAllowance) / CANONICAL_WIDTH),
  );
  const effectiveScale = Math.min(2.2, Math.max(0.3, fitScale * zoomMultiplier));
  const displayPercent = Math.round(zoomMultiplier * 100);

  const clampZoom = (val: number) => Math.min(2.8, Math.max(0.75, Number(val.toFixed(2))));

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = zoomMultiplier;
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / pinchStartDistRef.current;
      setZoomMultiplier(clampZoom(pinchStartZoomRef.current * ratio));
    }
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartDistRef.current = null;
    }
  };

  return (
    <div className={isFullscreen ? 'flex h-full flex-col' : 'flex flex-col gap-2'}>
      {/* Thanh công cụ thu phóng hợp đồng */}
      <div
        className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-[12px] ${
          isFullscreen
            ? 'bg-white/10 text-white backdrop-blur-md'
            : 'bg-white text-brand-deep shadow-xs ring-1 ring-brand/12'
        }`}
      >
        <span className="truncate font-semibold">
          {isFullscreen ? 'Chế độ đọc toàn màn hình (3:4)' : 'Bản hợp đồng (3:4)'}
        </span>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Thu nhỏ hợp đồng"
            onClick={() => setZoomMultiplier((z) => clampZoom(z - 0.25))}
            disabled={zoomMultiplier <= 0.75}
            className={`grid size-7 place-items-center rounded-lg transition active:scale-90 disabled:opacity-35 ${
              isFullscreen ? 'hover:bg-white/15' : 'bg-canvas hover:bg-mint/50'
            }`}
          >
            <ZoomOut size={15} />
          </button>

          <button
            type="button"
            onClick={() => setZoomMultiplier(1)}
            title="Khôi phục vừa khung"
            className={`min-w-[48px] rounded-lg px-1.5 py-1 text-center text-[11.5px] font-bold tabular-nums transition ${
              isFullscreen ? 'hover:bg-white/15' : 'bg-canvas hover:bg-mint/50'
            }`}
          >
            {displayPercent}%
          </button>

          <button
            type="button"
            aria-label="Phóng to hợp đồng"
            onClick={() => setZoomMultiplier((z) => clampZoom(z + 0.25))}
            disabled={zoomMultiplier >= 2.8}
            className={`grid size-7 place-items-center rounded-lg transition active:scale-90 disabled:opacity-35 ${
              isFullscreen ? 'hover:bg-white/15' : 'bg-canvas hover:bg-mint/50'
            }`}
          >
            <ZoomIn size={15} />
          </button>

          {zoomMultiplier !== 1 && (
            <button
              type="button"
              aria-label="Vừa khung"
              onClick={() => setZoomMultiplier(1)}
              className={`grid size-7 place-items-center rounded-lg transition active:scale-90 ${
                isFullscreen ? 'hover:bg-white/15' : 'bg-canvas hover:bg-mint/50'
              }`}
            >
              <RotateCcw size={14} />
            </button>
          )}

          <button
            type="button"
            aria-label={isFullscreen ? 'Thu gọn' : 'Mở toàn màn hình'}
            onClick={onToggleFullscreen}
            className={`ml-0.5 inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition active:scale-95 ${
              isFullscreen
                ? 'bg-white text-brand-deep'
                : 'bg-brand/10 text-brand-deep hover:bg-brand/20'
            }`}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            <span className="hidden sm:inline">{isFullscreen ? 'Thu gọn' : 'Toàn màn hình'}</span>
          </button>
        </div>
      </div>

      {/* Khung hiển thị thu phóng giữ nguyên tỷ lệ 3:4 */}
      <div
        ref={viewportRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`no-scrollbar overflow-auto rounded-xl ${
          isFullscreen
            ? 'mt-2 flex-1 touch-pan-x touch-pan-y p-2'
            : 'touch-pan-x touch-pan-y py-0.5'
        }`}
      >
        <div
          className="mx-auto overflow-hidden rounded-xl shadow-sm"
          style={{
            width: `${CANONICAL_WIDTH * effectiveScale}px`,
            height: `${CANONICAL_HEIGHT * effectiveScale}px`,
          }}
        >
          <div
            style={{
              width: `${CANONICAL_WIDTH}px`,
              height: `${CANONICAL_HEIGHT}px`,
              transform: `scale(${effectiveScale})`,
              transformOrigin: 'top left',
            }}
          >
            <ContractSheet {...props} liveTs={liveTs} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ContractDocument(props: ContractDocumentProps) {
  const [liveTs, setLiveTs] = useState<number>(() => props.signedAt ?? Date.now());
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  useEffect(() => {
    if (props.signedAt) {
      setLiveTs(props.signedAt);
      return undefined;
    }
    setLiveTs(Date.now());
    const timer = window.setInterval(() => setLiveTs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [props.signedAt]);

  useEffect(() => {
    if (!fullscreenOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreenOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenOpen]);

  return (
    <>
      <ScalableContractViewport
        props={props}
        liveTs={liveTs}
        onToggleFullscreen={() => setFullscreenOpen(true)}
      />

      {fullscreenOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem và thu phóng hợp đồng toàn màn hình"
          className="fixed inset-0 z-[80] flex flex-col bg-[#08151d]/95 p-3 sm:p-5"
        >
          <ScalableContractViewport
            props={props}
            liveTs={liveTs}
            isFullscreen
            onToggleFullscreen={() => setFullscreenOpen(false)}
          />
        </div>
      )}
    </>
  );
}
