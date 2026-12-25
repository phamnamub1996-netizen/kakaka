export const formatVnd = (amount: number) => `${amount.toLocaleString('vi-VN')} đ`;
export const formatVndContract = (amount: number) => `${amount.toLocaleString('vi-VN')} VNĐ`;
export const formatCurrency = formatVnd;

const VI_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const VI_SCALES = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ'];

function readThreeDigits(n: number, showZeroHundreds: boolean): string {
  const hundreds = Math.floor(n / 100);
  const tens = Math.floor((n % 100) / 10);
  const ones = n % 10;
  const parts: string[] = [];

  if (hundreds > 0 || showZeroHundreds) {
    parts.push(`${VI_DIGITS[hundreds]} trăm`);
  }
  if (tens > 1) {
    parts.push(`${VI_DIGITS[tens]} mươi`);
    if (ones === 1) parts.push('mốt');
    else if (ones === 5) parts.push('lăm');
    else if (ones > 0) parts.push(VI_DIGITS[ones]);
  } else if (tens === 1) {
    parts.push('mười');
    if (ones === 5) parts.push('lăm');
    else if (ones > 0) parts.push(VI_DIGITS[ones]);
  } else if (ones > 0) {
    if (parts.length > 0) parts.push('lẻ');
    parts.push(VI_DIGITS[ones]);
  }

  return parts.join(' ');
}

export const numberToVietnameseWords = (amount: number): string => {
  const whole = Math.floor(Math.abs(amount));
  if (whole === 0) return 'Không đồng';

  const groups: number[] = [];
  let temp = whole;
  while (temp > 0) {
    groups.push(temp % 1000);
    temp = Math.floor(temp / 1000);
  }

  const chunks: string[] = [];
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    const val = groups[i];
    if (val === 0) continue;
    const showZeroHundreds = i < groups.length - 1;
    const text = readThreeDigits(val, showZeroHundreds);
    const scale = VI_SCALES[i] ?? '';
    chunks.push(scale ? `${text} ${scale}` : text);
  }

  const sentence = chunks.join(' ').trim();
  const capitalized = sentence.charAt(0).toUpperCase() + sentence.slice(1);
  return whole % 1000 === 0 ? `${capitalized} đồng chẵn` : `${capitalized} đồng`;
};

export const formatDate = (iso: string) => iso.split('-').reverse().join('/');

export const formatMonth = (iso: string) => `Tháng ${Number(iso.slice(5, 7))}/${iso.slice(0, 4)}`;

export const todayIso = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((word) => word[0]).join('');
