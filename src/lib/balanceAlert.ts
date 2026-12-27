export interface CardAccountLike {
  accountNumber?: string;
  number?: string;
}

export interface BalanceAlertInput {
  fullName?: string | null;
  accountNumber?: string | null;
  cards?: CardAccountLike[] | null;
  phone?: string | null;
  memberCode?: string | null;
  userId?: string | null;
  deltaVnd: number;
  newBalanceVnd: number;
  date?: Date;
  refAction?: string;
  seedKey?: string;
}

export interface FormattedBalanceAlert {
  title: string;
  body: string;
  fullText: string;
  isDebit: boolean;
  accountNumber: string;
  maskedAccount: string;
  formattedDelta: string;
  formattedBalance: string;
  timestampStr: string;
}

/** Loại bỏ dấu tiếng Việt & ký tự lạ để tạo chuỗi nội dung SMS ngân hàng sạch (ASCII). */
function toAsciiSmsNote(input: string, isDebit: boolean): string {
  const noAccent = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (m) => (m === 'đ' ? 'd' : 'D'));
  const cleaned = noAccent
    .replace(/[^a-zA-Z0-9\s._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned) return cleaned;
  return isDebit
    ? 'RUT TIEN ve tai khoan ngan hang ca nhan'
    : 'VINCLUB cong tien thanh cong';
}

/** Sinh số tài khoản 10 chữ số nhất quán từ thẻ liên kết / SĐT / mã hội viên. */
export function resolveMemberAccountNumber(params: {
  accountNumber?: string | null;
  cards?: CardAccountLike[] | null;
  phone?: string | null;
  memberCode?: string | null;
  userId?: string | null;
}): string {
  const explicit = String(params.accountNumber ?? '').replace(/\D/g, '');
  if (explicit.length >= 6) return explicit.slice(0, 14);

  const primaryCard = params.cards?.[0];
  const cardDigits = String(primaryCard?.accountNumber ?? primaryCard?.number ?? '').replace(/\D/g, '');
  if (cardDigits.length >= 6) return cardDigits.slice(0, 14);

  const phoneDigits = String(params.phone ?? '').replace(/\D/g, '');
  if (phoneDigits.length >= 9) {
    return phoneDigits.slice(-10).padStart(10, '1');
  }

  const seed = `${params.memberCode ?? ''}|${params.userId ?? 'vinclub'}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const eightDigits = String(Math.abs(hash) % 100_000_000).padStart(8, '0');
  return `18${eightDigits}`;
}

/** Ẩn giữa số tài khoản theo chuẩn SMS banking: 18xxx018 */
export function maskBankingAccount(rawAccount: string): string {
  const trimmed = String(rawAccount ?? '').trim();
  if (!trimmed) return '18xxx018';
  if (/^\d{2}xxx\d{3}$/i.test(trimmed)) return trimmed.toLowerCase();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 6) {
    return `${digits.slice(0, 2)}xxx${digits.slice(-3)}`;
  }
  if (digits.length >= 3) {
    return `18xxx${digits.slice(-3)}`;
  }
  return '18xxx018';
}

/** Định dạng số tiền dùng dấu phẩy chuẩn SMS banking: 36,990,000 */
export function formatBankingCommaNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.abs(Math.round(value)) : 0;
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Định dạng số tiền dùng dấu chấm ngăn cách hàng nghìn: 2.500.000 */
export function formatBankingNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.abs(Math.round(value)) : 0;
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Định dạng ngày giờ Việt Nam rút gọn (UTC+7): DD/MM/YY HH:mm */
export function formatShortVietnamTimestamp(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    const hh = pick('hour') === '24' ? '00' : pick('hour');
    return `${pick('day')}/${pick('month')}/${pick('year')} ${hh}:${pick('minute')}`;
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    const yy = String(date.getFullYear()).slice(-2);
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${yy} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
}

/** Định dạng ngày giờ Việt Nam đầy đủ (UTC+7): DD-MM-YYYY HH:mm:ss */
export function formatVietnamBankingTimestamp(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    const hh = pick('hour') === '24' ? '00' : pick('hour');
    return `${pick('day')}-${pick('month')}-${pick('year')} ${hh}:${pick('minute')}:${pick('second')}`;
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }
}

/** Chuẩn hóa câu ND giao dịch sang mẫu VinClub SMS Banking rõ ràng */
function resolveSmsDescription(refAction: string | undefined, isDebit: boolean): string {
  const raw = (refAction ?? '').trim();
  const lower = raw.toLowerCase();
  if (!raw || lower === 'vinclub chuyen tien' || lower === 'vinclub nap tien') {
    return isDebit
      ? 'RUT TIEN ve tai khoan ngan hang ca nhan'
      : 'VINCLUB cong tien thanh cong';
  }
  if (lower === 'vinclub rut tien' || lower.startsWith('rut tien')) {
    return 'RUT TIEN ve tai khoan ngan hang ca nhan';
  }
  return toAsciiSmsNote(raw, isDebit);
}

/**
 * Tạo nội dung thông báo biến động số dư chuẩn SMS banking VinClub:
 * - Cộng tiền: "TK 18xxx018|GD: +36,990,000VND | 15/01/26 15:30 |SD:37,089,000VND|ND: VINCLUB cong tien thanh cong"
 * - Trừ tiền:  "TK 18xxx018|GD: -36,990,000VND | 15/01/26 15:29 |SD:99,000VND|ND: RUT TIEN ve tai khoan ngan hang ca nhan"
 */
export function formatBalanceAlertMessage(input: BalanceAlertInput): FormattedBalanceAlert {
  const date = input.date ?? new Date();
  const accountNumber = resolveMemberAccountNumber({
    accountNumber: input.accountNumber,
    cards: input.cards,
    phone: input.phone,
    memberCode: input.memberCode,
    userId: input.userId,
  });
  const maskedAccount = maskBankingAccount(accountNumber);

  const roundedDelta = Math.round(input.deltaVnd);
  const isDebit = roundedDelta < 0;
  const sign = isDebit ? '-' : '+';
  const absComma = formatBankingCommaNumber(roundedDelta);
  const balComma = formatBankingCommaNumber(Math.max(0, Math.round(input.newBalanceVnd)));
  const formattedDelta = `${sign}${absComma}VND`;
  const formattedBalance = `${balComma}VND`;
  const timestampStr = formatShortVietnamTimestamp(date);
  const ndText = resolveSmsDescription(input.refAction, isDebit);

  const body = `TK ${maskedAccount}|GD: ${formattedDelta} | ${timestampStr} |SD:${formattedBalance}|ND: ${ndText}`;
  const title = 'Thông báo biến động số dư';

  return {
    title,
    body,
    fullText: `VinClub\n${title}\n${body}`,
    isDebit,
    accountNumber,
    maskedAccount,
    formattedDelta,
    formattedBalance,
    timestampStr,
  };
}

/** Phân tích metadata của thông báo biến động số dư (hỗ trợ cả mẫu mới `TK ...|GD:` và mẫu cũ `SD TK ...`). */
export function parseBalanceAlertNotice(msg: {
  id: string;
  kind?: string;
  title?: string;
  body?: string;
  sender?: string;
}): {
  isBalance: boolean;
  isDebit: boolean;
  accountText: string | null;
  deltaText: string | null;
  balanceText: string | null;
} {
  const id = msg.id || '';
  const title = msg.title || '';
  const body = (msg.body || '').trim();
  const sender = msg.sender || '';

  // Mẫu mới: TK 18xxx018|GD: +36,990,000VND | 15/01/26 15:30 |SD:37,089,000VND|ND: ...
  const newSmsMatch = body.match(
    /^TK\s+([^|\s]+)\s*\|\s*GD:\s*([+-][\d.,]+\s*(?:VND|VNĐ))\s*\|\s*[^|]+\|\s*SD:\s*([\d.,]+\s*(?:VND|VNĐ))/i,
  );
  if (newSmsMatch) {
    const accountText = `TK ${newSmsMatch[1]}`;
    const deltaText = newSmsMatch[2].replace(/\s+/g, '');
    const balanceText = newSmsMatch[3].replace(/\s+/g, '');
    return {
      isBalance: true,
      isDebit: deltaText.startsWith('-'),
      accountText,
      deltaText,
      balanceText,
    };
  }

  // Mẫu cũ: SD TK 1012345678 +2.500.000 VNĐ lúc 27-12-2026 21:55:12. SD 15.750.000 đồng.
  const oldSmsMatch = body.match(
    /^SD TK\s+(\S+)\s+([+-][\d.,]+\s*(?:VNĐ|VND|đồng|đ))\s+(?:lúc|luc)\s+.+?\.\s*SD\s+([\d.,]+\s*(?:đồng|VNĐ|VND|đ))\./i,
  );
  if (oldSmsMatch) {
    const accountText = `TK ${maskBankingAccount(oldSmsMatch[1])}`;
    const deltaText = oldSmsMatch[2];
    const balanceText = oldSmsMatch[3];
    return {
      isBalance: true,
      isDebit: deltaText.startsWith('-'),
      accountText,
      deltaText,
      balanceText,
    };
  }

  const isBalance =
    id.startsWith('dm-adj-') ||
    id.startsWith('dm-approve-') ||
    id.startsWith('dm-reject-') ||
    id.startsWith('dm-int-') ||
    id.startsWith('dm-settle-') ||
    id.startsWith('dm-auto-') ||
    title.toLowerCase().includes('biến động số dư') ||
    sender.toLowerCase().includes('biến động số dư');

  if (!isBalance) {
    return { isBalance: false, isDebit: false, accountText: null, deltaText: null, balanceText: null };
  }

  const isDebit =
    body.includes('Biến động: -') ||
    body.includes('GD: -') ||
    title.includes('Biến động số dư: -') ||
    title.toLowerCase().includes('khấu trừ');
  const balLine = body
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.startsWith('Số dư hiện tại:'));
  return {
    isBalance: true,
    isDebit,
    accountText: null,
    deltaText: null,
    balanceText: balLine ? balLine.replace('Số dư hiện tại:', '').trim() : null,
  };
}
