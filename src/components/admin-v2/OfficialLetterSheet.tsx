import { useEffect, useState } from 'react';
import type { AppLanguage } from './types';
import { STANDARD_LETTER_BG_URL } from './i18n';

export { STANDARD_LETTER_BG_URL };

interface OfficialLetterSheetProps {
  title: string;
  content: string;
  recipientName: string;
  userPhone: string;
  propertyTitle: string;
  bankName: string;
  userCode: string;
  sentAt?: string;
  liveClock?: boolean;
  logoUrl?: string | null;
  logoScale?: number;
  /** Ảnh con dấu (đã kèm chữ ký đại diện) */
  sealUrl?: string | null;
  sealScale?: number;
  /** Chữ ký điện tử của hội viên sau khi đã ký trong Hòm thư VinClub */
  memberSignatureUrl?: string | null;
  memberSignedByName?: string | null;
  language?: AppLanguage;
}

function formatVietnameseDateTime(date: Date): { dateLine: string; timeLine: string } {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return {
    dateLine: `TP. Hồ Chí Minh, ngày ${day} tháng ${month} năm ${year}`,
    timeLine: `Giờ phát hành: ${hours}:${minutes}`,
  };
}

function parseSentAtDisplay(sentAt: string): { dateLine: string; timeLine?: string } {
  const cleaned = sentAt.trim();
  const fullMatch = cleaned.match(
    /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[,\s·-]+(\d{1,2}:\d{2}))?/,
  );
  if (fullMatch) {
    const day = fullMatch[1].padStart(2, '0');
    const month = fullMatch[2].padStart(2, '0');
    const year = fullMatch[3];
    const time = fullMatch[4];
    return {
      dateLine: `TP. Hồ Chí Minh, ngày ${day} tháng ${month} năm ${year}`,
      timeLine: time ? `Giờ phát hành: ${time}` : undefined,
    };
  }

  if (cleaned.includes('·')) {
    const [dPart, tPart] = cleaned.split('·').map((s) => s.trim());
    return {
      dateLine: dPart.startsWith('TP.') ? dPart : `TP. Hồ Chí Minh, ${dPart}`,
      timeLine: tPart ? `Giờ phát hành: ${tPart}` : undefined,
    };
  }

  return {
    dateLine: `TP. Hồ Chí Minh, ${cleaned}`,
  };
}

export function OfficialLetterSheet({
  title,
  content,
  recipientName,
  userPhone,
  propertyTitle,
  bankName,
  userCode,
  sentAt,
  liveClock = false,
  logoUrl,
  logoScale = 100,
  sealUrl,
  sealScale = 100,
  memberSignatureUrl,
  memberSignedByName,
  language = 'vi',
}: OfficialLetterSheetProps) {
  const isVi = language === 'vi';
  const clampedLogoScale = Math.min(220, Math.max(40, logoScale));
  const clampedSealScale = Math.min(220, Math.max(40, sealScale));
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (!liveClock) return;
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 15000);
    return () => window.clearInterval(timer);
  }, [liveClock]);

  const dateDisplay = liveClock
    ? formatVietnameseDateTime(now)
    : sentAt
      ? parseSentAtDisplay(sentAt)
      : formatVietnameseDateTime(now);

  const normalizedTitle = title.trim();
  const displaySubject = normalizedTitle
    ? /^v\/v\s*:/i.test(normalizedTitle)
      ? normalizedTitle
      : `V/v: ${normalizedTitle}`
    : isVi
      ? 'V/v: [Tiêu đề thư thông báo]'
      : 'Re: [Document Subject]';

  const contentLen = content.trim().length;
  const lineCount = content.split('\n').length;
  const densityScore = contentLen + lineCount * 42;

  const bodySizeClass =
    densityScore > 1250
      ? 'text-[1.48cqw] leading-[1.48]'
      : densityScore > 820
        ? 'text-[1.68cqw] leading-[1.58]'
        : 'text-[1.88cqw] leading-[1.68]';

  const docRefNumber = `Số: VC-${now.getFullYear()}/TB-${userCode.replace(/^(USR|VC)-/i, '')}`;

  return (
    <div
      className="relative w-full max-w-[760px] mx-auto aspect-[1728/2328] [container-type:inline-size] bg-[#FAF9F4] text-[#111827] font-serif select-text overflow-hidden rounded-xl shadow-2xl ring-1 ring-black/10"
      style={{
        backgroundImage: `url('${STANDARD_LETTER_BG_URL}')`,
        backgroundSize: '100% 100%',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {/* TOP-LEFT: ADMIN LOGO & DOCUMENT REFERENCE */}
      <div
        className="absolute flex flex-col items-start justify-start z-10"
        style={{
          top: '2.4%',
          left: '5.5%',
          width: '52%',
        }}
      >
        {logoUrl ? (
          <img
            src={logoUrl}
            alt="Logo đơn vị phát hành"
            className="w-auto object-contain object-left mix-blend-multiply transition-all duration-150"
            style={{
              height: `${((5.4 * clampedLogoScale) / 100).toFixed(2)}cqw`,
              maxWidth: `${((30 * clampedLogoScale) / 100).toFixed(2)}cqw`,
              maxHeight: '11.5cqw',
            }}
          />
        ) : (
          <div
            className="flex items-center transition-all duration-150"
            style={{ gap: `${((1.1 * clampedLogoScale) / 100).toFixed(2)}cqw` }}
          >
            <span
              className="rounded-[0.9cqw] bg-[#1E293B] text-[#FAF9F4] flex items-center justify-center font-sans font-extrabold tracking-tight shrink-0"
              style={{
                width: `${((4.0 * clampedLogoScale) / 100).toFixed(2)}cqw`,
                height: `${((4.0 * clampedLogoScale) / 100).toFixed(2)}cqw`,
                fontSize: `${((1.6 * clampedLogoScale) / 100).toFixed(2)}cqw`,
              }}
            >
              VC
            </span>
            <div className="leading-tight font-sans">
              <p
                className="font-extrabold tracking-[0.06em] uppercase text-[#0F172A]"
                style={{ fontSize: `${((1.55 * clampedLogoScale) / 100).toFixed(2)}cqw` }}
              >
                VINCLUB · ANH LEO
              </p>
              <p
                className="text-[#475569] font-medium"
                style={{ fontSize: `${((1.1 * clampedLogoScale) / 100).toFixed(2)}cqw` }}
              >
                Ban Quản Trị Hội Viên
              </p>
            </div>
          </div>
        )}
        <p className="mt-[0.65cqw] text-[1.35cqw] font-serif text-[#1E293B] tracking-[0.01em] tabular-nums">
          {docRefNumber}
        </p>
      </div>

      {/* DATE & TIME */}
      <div
        className="absolute text-center"
        style={{
          top: '7.15%',
          left: '60.4%',
          width: '39.6%',
        }}
      >
        <p className="text-[1.45cqw] italic text-[#1E293B] leading-[1.32] tracking-[0.005em] whitespace-nowrap">
          {dateDisplay.dateLine}
        </p>
        {dateDisplay.timeLine && (
          <p className="text-[1.28cqw] italic text-[#334155] leading-[1.3] tabular-nums mt-[0.2cqw]">
            {dateDisplay.timeLine}
          </p>
        )}
      </div>

      {/* SUBJECT */}
      <div
        className="absolute text-center"
        style={{
          top: '14.85%',
          left: '9.5%',
          right: '9.5%',
        }}
      >
        <h3 className="font-serif font-bold text-[2.15cqw] leading-[1.3] text-[#0F172A] tracking-[0.01em] text-balance line-clamp-2">
          {displaySubject}
        </h3>
      </div>

      {/* BODY */}
      <div
        className="absolute flex flex-col overflow-hidden"
        style={{
          top: '20.4%',
          left: '9.5%',
          right: '9.5%',
          bottom: '16.0%',
        }}
      >
        <div className="shrink-0 space-y-[0.55cqw] pb-[1.35cqw] mb-[1.6cqw] border-b border-[#0F172A]/15">
          <p className="text-[1.85cqw] leading-[1.4] text-[#0F172A]">
            <span className="font-semibold">Kính gửi:</span>{' '}
            <span className="font-bold">Ông/Bà {recipientName}</span>
          </p>
          <p className="text-[1.45cqw] leading-[1.45] text-[#334155] flex flex-wrap items-center gap-x-[1cqw] gap-y-[0.25cqw]">
            <span>
              Điện thoại:{' '}
              <strong className="font-semibold text-[#0F172A] tabular-nums">
                {userPhone}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#94A3B8]">
              ·
            </span>
            <span>
              Hồ sơ:{' '}
              <strong className="font-semibold text-[#0F172A]">
                {propertyTitle}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#94A3B8]">
              ·
            </span>
            <span>
              Ngân hàng:{' '}
              <strong className="font-semibold text-[#0F172A]">{bankName}</strong>
            </span>
          </p>
        </div>

        <div
          className={`flex-1 overflow-y-auto no-scrollbar font-serif text-[#111827] text-justify whitespace-pre-wrap break-words ${bodySizeClass}`}
        >
          {content.trim() ? (
            content
          ) : (
            <span className="text-[#64748B] italic">
              {isVi
                ? 'Nội dung thư thông báo sẽ được hiển thị trực tiếp tại đây...'
                : 'Letter content will be rendered directly on the official sheet...'}
            </span>
          )}
        </div>
      </div>

      {/* BOTTOM-LEFT: ARCHIVAL FOOTER OR MEMBER SIGNATURE */}
      <div
        className="absolute text-left"
        style={{
          top: '85.3%',
          left: '9.5%',
          width: '45%',
        }}
      >
        {memberSignatureUrl ? (
          <div>
            <p className="text-[1.35cqw] font-bold uppercase text-[#0F172A] leading-[1.3]">
              Chữ ký điện tử Hội viên:
            </p>
            <img
              src={memberSignatureUrl}
              alt="Chữ ký hội viên"
              className="mt-[0.4cqw] h-[6.5cqw] w-auto object-contain mix-blend-multiply"
            />
            {memberSignedByName && (
              <p className="text-[1.2cqw] font-semibold text-[#1E293B]">
                {memberSignedByName}
              </p>
            )}
          </div>
        ) : (
          <>
            <p className="text-[1.42cqw] font-bold italic text-[#0F172A] leading-[1.35]">
              Nơi nhận:
            </p>
            <ul className="mt-[0.3cqw] text-[1.22cqw] leading-[1.42] text-[#334155] space-y-[0.15cqw]">
              <li>- Như trên;</li>
              <li>- Hồ sơ hội viên ({userCode});</li>
              <li>- Lưu: Ban Quản trị VinClub.</li>
            </ul>
          </>
        )}
      </div>

      {/* BOTTOM-RIGHT: OFFICIAL SEAL */}
      <div
        className="absolute flex flex-col items-center justify-start text-center z-10"
        style={{
          top: '87.2%',
          bottom: '0.5%',
          left: '55.0%',
          width: '44.8%',
        }}
      >
        {sealUrl && (
          <img
            src={sealUrl}
            alt="Con dấu và chữ ký điện tử"
            className="w-auto object-contain mix-blend-multiply transition-all duration-150"
            style={{
              height: `${((9.5 * clampedSealScale) / 100).toFixed(2)}cqw`,
              maxWidth: `${((30 * clampedSealScale) / 100).toFixed(2)}cqw`,
              maxHeight: '17.4cqw',
            }}
          />
        )}
      </div>
    </div>
  );
}
