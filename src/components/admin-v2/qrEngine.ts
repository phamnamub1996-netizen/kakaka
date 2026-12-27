import jsQR from 'jsqr';
import qrcode from 'qrcode-generator';

// Configure UTF-8 byte mode for qrcode-generator v2 (stringToBytesFuncs was removed in v2)
const utf8Encoder = new TextEncoder();
qrcode.stringToBytes = (s: string) => Array.from(utf8Encoder.encode(s));

export interface BankEntry {
  bin: string;
  name: string;
}

export const VIETQR_BANKS: BankEntry[] = (
  '970436 Vietcombank|970415 VietinBank|970418 BIDV|970405 Agribank|970416 ACB|' +
  '970407 Techcombank|970422 MB Bank|970432 VPBank|970423 TPBank|970403 Sacombank|' +
  '970437 HDBank|970441 VIB|970443 SHB|970440 SeABank|970426 MSB|970448 OCB|' +
  '970431 Eximbank|970449 LPBank|970428 Nam A Bank|970409 Bac A Bank|970425 ABBANK|' +
  '970412 PVcomBank|970419 NCB|970429 SCB|970433 VietBank|970427 VietABank|' +
  '970452 KienlongBank|970400 SaigonBank|970438 BaoViet Bank|970430 PGBank|' +
  '970454 BVBank|970406 Vikki Bank|970414 MBV|970446 Co-opBank|970424 Shinhan Bank|' +
  '970457 Woori Bank|970458 UOB|970410 Standard Chartered|458761 HSBC|422589 CIMB|' +
  '970434 Indovina Bank|970439 Public Bank|970442 Hong Leong Bank|970421 VRB|' +
  '668888 KBank|546034 CAKE|546035 Ubank|963388 Timo|963369 Liobank'
)
  .split('|')
  .map((entry) => ({
    bin: entry.slice(0, 6),
    name: entry.slice(7),
  }));

export function getBankName(bin: string): string {
  return VIETQR_BANKS.find((b) => b.bin === bin)?.name ?? '';
}

export function findBankBinByName(rawName?: string | null): string | null {
  if (!rawName) return null;
  const clean = toAscii(rawName).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return null;
  const exact = VIETQR_BANKS.find(
    (b) => toAscii(b.name).toLowerCase().replace(/[^a-z0-9]/g, '') === clean,
  );
  if (exact) return exact.bin;
  const partial = VIETQR_BANKS.find((b) => {
    const norm = toAscii(b.name).toLowerCase().replace(/[^a-z0-9]/g, '');
    return clean.includes(norm) || norm.includes(clean);
  });
  if (partial) return partial.bin;
  if (clean.includes('vcb')) return '970436';
  if (clean.includes('tcb')) return '970407';
  if (clean.includes('mbbank') || clean === 'mb') return '970422';
  if (clean.includes('ctg') || clean.includes('vietin')) return '970415';
  if (clean.includes('bidv')) return '970418';
  if (clean.includes('agri')) return '970405';
  if (clean.includes('vp')) return '970432';
  if (clean.includes('tpb') || clean.includes('tienphong')) return '970423';
  if (clean.includes('sacom')) return '970403';
  return null;
}

export type QrLineKey = 'bank' | 'name' | 'acct' | 'memo' | 'amt' | 'extra';

export const QR_LINE_DEFS: { key: QrLineKey; labelVi: string; labelEn: string }[] = [
  { key: 'bank', labelVi: 'Dòng ngân hàng', labelEn: 'Bank name line' },
  { key: 'name', labelVi: 'Dòng tên', labelEn: 'Account holder line' },
  { key: 'acct', labelVi: 'Dòng số tài khoản', labelEn: 'Account number line' },
  { key: 'memo', labelVi: 'Dòng nội dung', labelEn: 'Transfer note line' },
  { key: 'amt', labelVi: 'Dòng số tiền', labelEn: 'Amount line' },
  { key: 'extra', labelVi: 'Dòng thêm', labelEn: 'Extra line' },
];

export const QR_FONTS = [
  'Be Vietnam Pro',
  'Montserrat',
  'Playfair Display',
  'Plus Jakarta Sans',
  'Arial',
] as const;

export interface Point2D {
  x: number;
  y: number;
}

export interface DetectedQr {
  data: string;
  tl: Point2D;
  tr: Point2D;
  br: Point2D;
  bl: Point2D;
}

export interface QrPlacement {
  x: number;
  y: number;
  s: number;
  a: number;
}

export interface EraseRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  cols?: string[];
}

export interface QrLineStyle {
  x: number;
  y: number;
  s: number;
  b: boolean;
  c: string;
  w?: number;
}

export interface QrStudioState {
  mode: 'bank' | 'text';
  bank: string;
  acct: string;
  name: string;
  amt: string;
  memo: string;
  free: string;
  dark: string;
  light: string;
  pad: number;
  erase: boolean;
  font: string;
  qr: QrPlacement | null;
  er: EraseRegion | null;
  prefix: string;
  mp: string;
  ap: string;
  showAmt: boolean;
  showLg: boolean;
  extra: string;
  L: Partial<Record<QrLineKey, QrLineStyle>>;
}

export interface SavedQrRecord {
  mode: 'bank' | 'text';
  bank: string;
  acct: string;
  name: string;
  amt: string;
  memo: string;
  free: string;
  raw?: string;
}

export interface InteractiveOverlayBox {
  key: 'er' | 'qr' | QrLineKey;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export function createInitialStudioState(): QrStudioState {
  return {
    mode: 'bank',
    bank: '970436',
    acct: '0000000000',
    name: 'NGUYEN VAN A',
    amt: '',
    memo: '',
    free: 'https://example.com',
    dark: '#000000',
    light: '#ffffff',
    pad: 8,
    erase: false,
    font: 'Be Vietnam Pro',
    qr: null,
    er: null,
    prefix: 'STK: ',
    mp: 'Nội dung: ',
    ap: 'Số tiền: ',
    showAmt: true,
    showLg: true,
    extra: '',
    L: {},
  };
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/* ---------- VietQR EMVCo TLV Encoder & Decoder ---------- */

export function toAscii(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7e]/g, '');
}

function tlv(id: string, value: string): string {
  return id + String(value.length).padStart(2, '0') + value;
}

function crc16Ccitt(str: string): string {
  let c = 0xffff;
  for (let i = 0; i < str.length; i++) {
    c ^= str.charCodeAt(i) << 8;
    for (let k = 0; k < 8; k++) {
      c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
    }
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}

function encodeUtf8Binary(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

function decodeUtf8Binary(s: string): string {
  try {
    const bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 0xff;
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return s;
  }
}

export function buildVietQrPayload(state: Pick<QrStudioState, 'bank' | 'acct' | 'amt' | 'memo'>): string {
  const amount = state.amt.replace(/\D/g, '').replace(/^0+/, '');
  const memo = toAscii(state.memo).trim().slice(0, 50);
  let s =
    tlv('00', '01') +
    tlv('01', amount ? '12' : '11') +
    tlv(
      '38',
      tlv('00', 'A000000727') +
        tlv('01', tlv('00', state.bank) + tlv('01', state.acct)) +
        tlv('02', 'QRIBFTTA'),
    ) +
    tlv('53', '704');
  if (amount) s += tlv('54', amount);
  s += tlv('58', 'VN');
  if (memo) s += tlv('62', tlv('08', memo));
  s += '6304';
  return s + crc16Ccitt(s);
}

export function parseTlv(s: string): Record<string, string> | null {
  const o: Record<string, string> = {};
  let i = 0;
  while (i + 4 <= s.length) {
    const len = Number(s.slice(i + 2, i + 4));
    if (!Number.isFinite(len) || len < 0 || i + 4 + len > s.length) return null;
    o[s.slice(i, i + 2)] = s.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return i === s.length ? o : null;
}

export interface ParsedVietQr {
  bank: string;
  acct: string;
  amt: string;
  memo: string;
  name: string;
}

export function parseVietQrPayload(s: string): ParsedVietQr | null {
  if (!s.startsWith('000201')) return null;
  const attempts: [string, (v: string) => string][] = [
    [s, (v) => v],
    [encodeUtf8Binary(s), decodeUtf8Binary],
  ];
  for (const [candidate, decode] of attempts) {
    const o = parseTlv(candidate);
    const m = o?.['38'] ? parseTlv(o['38']) : null;
    if (!m || m['00'] !== 'A000000727' || !m['01']) continue;
    const b = parseTlv(m['01']);
    if (!b || !b['01'] || !getBankName(b['00'])) continue;
    const e = o?.['62'] ? parseTlv(o['62']) : {};
    if (!e) continue;
    return {
      bank: b['00'],
      acct: b['01'],
      amt: (o?.['54'] || '').split('.')[0],
      memo: decode(e['08'] || '').trim(),
      name: decode(o?.['59'] || '').trim(),
    };
  }
  return null;
}

export function getActivePayload(state: QrStudioState, rawScanned: string): string {
  if (state.mode === 'text') return state.free.trim();
  if (!state.acct) return '';
  return rawScanned || buildVietQrPayload(state);
}

/* ---------- QR Decoding & Image Analysis ---------- */

export function scanQrFromSource(
  src: HTMLCanvasElement | ImageBitmap | HTMLImageElement,
  sizes: number[] = [1200, 800, 1800, 2600, 500],
): DetectedQr | null {
  const sw = 'naturalWidth' in src ? src.naturalWidth : src.width;
  const sh = 'naturalHeight' in src ? src.naturalHeight : src.height;
  if (!sw || !sh) return null;
  const maxDim = Math.max(sw, sh);
  const done = new Set<number>();

  for (const target of sizes) {
    const k = Math.min(1, target / maxDim);
    if (done.has(k)) continue;
    done.add(k);
    const c = makeCanvas(sw * k, sh * k);
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) continue;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(src, 0, 0, c.width, c.height);
    const imgData = g.getImageData(0, 0, c.width, c.height);
    const r = jsQR(imgData.data, c.width, c.height);
    if (r) {
      const pt = (p: { x: number; y: number }): Point2D => ({ x: p.x / k, y: p.y / k });
      const l = r.location;
      return {
        data: r.data,
        tl: pt(l.topLeftCorner),
        tr: pt(l.topRightCorner),
        br: pt(l.bottomRightCorner),
        bl: pt(l.bottomLeftCorner),
      };
    }
  }
  return null;
}

const toHex = (rgb: number[]): string =>
  '#' +
  rgb
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
    .join('');

const median = (arr: number[]): number => {
  const sorted = arr.slice().sort((x, y) => x - y);
  return sorted[sorted.length >> 1] ?? 0;
};

const lum = (d: Uint8ClampedArray, i: number): number =>
  0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

export function sampleQrColors(bg: HTMLCanvasElement, detected: DetectedQr): [string, string] {
  const n = 70;
  const c = makeCanvas(n, n);
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return ['#000000', '#ffffff'];
  const w = Math.hypot(detected.tr.x - detected.tl.x, detected.tr.y - detected.tl.y);
  const angle = Math.atan2(detected.tr.y - detected.tl.y, detected.tr.x - detected.tl.x);
  g.scale(n / Math.max(1, w), n / Math.max(1, w));
  g.rotate(-angle);
  g.translate(-detected.tl.x, -detected.tl.y);
  g.drawImage(bg, 0, 0);
  const d = g.getImageData(0, 0, n, n).data;
  const pixels: [number, number, number, number][] = [];
  for (let i = 0; i < d.length; i += 4) {
    pixels.push([lum(d, i), d[i], d[i + 1], d[i + 2]]);
  }
  pixels.sort((x, y) => x[0] - y[0]);
  const pickAt = (frac: number) => {
    const start = Math.floor(pixels.length * frac);
    const slice = pixels.slice(start, start + 200);
    if (!slice.length) return frac < 0.5 ? '#000000' : '#ffffff';
    return toHex([1, 2, 3].map((k) => median(slice.map((v) => v[k]))));
  };
  return [pickAt(0.12), pickAt(0.85)];
}

function boxBlur(
  v: Float32Array,
  w: number,
  h: number,
  r: number,
  mask?: Uint8Array,
): Float32Array {
  const W = w + 1;
  const I = new Float64Array(W * (h + 1));
  const N = new Float64Array(W * (h + 1));
  const o = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    let a = 0;
    let b = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const u = mask && mask[i] ? 0 : 1;
      a += u * v[i];
      b += u;
      const j = (y + 1) * W + x + 1;
      I[j] = I[j - W] + a;
      N[j] = N[j - W] + b;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(h, y + r + 1);
      const n = N[y1 * W + x1] - N[y0 * W + x1] - N[y1 * W + x0] + N[y0 * W + x0];
      o[y * w + x] =
        n > 0
          ? (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / n
          : v[y * w + x];
    }
  }
  return o;
}

interface DetectedTextLine {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  base: number;
  cap: number;
  col: string;
  con: number;
}

function detectTextLines(
  bg: HTMLCanvasElement,
  detected: DetectedQr,
  above: boolean,
): DetectedTextLine[] {
  const size = Math.hypot(detected.tr.x - detected.tl.x, detected.tr.y - detected.tl.y);
  const mx = (detected.tl.x + detected.br.x) / 2;
  const bot = Math.max(detected.bl.y, detected.br.y);
  const top = Math.min(detected.tl.y, detected.tr.y);
  const X0 = Math.max(0, mx - size * 0.98);
  const X1 = Math.min(bg.width, mx + size * 0.98);
  const Y0 = Math.max(0, above ? top - size * 0.8 : bot + size * 0.03);
  const Y1 = Math.min(bg.height, above ? top - size * 0.03 : bot + size * 1.1);
  if (Y1 - Y0 < size * 0.05) return [];

  const k = 420 / Math.max(1, size);
  const w = Math.max(1, Math.round((X1 - X0) * k));
  const h = Math.max(1, Math.round((Y1 - Y0) * k));
  const c = makeCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return [];
  g.drawImage(bg, X0, Y0, X1 - X0, Y1 - Y0, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const v = new Float32Array(w * h);
  for (let i = 0; i < v.length; i++) v[i] = lum(d, i * 4);
  const b = boxBlur(v, w, h, 24);

  let best: DetectedTextLine[] = [];
  let bestScore = 0;

  for (const sg of [1, -1]) {
    const ink = new Uint8Array(w * h);
    for (let i = 0; i < v.length; i++) ink[i] = (v[i] - b[i]) * sg > 38 ? 1 : 0;

    const comps: { x0: number; x1: number; y0: number; y1: number; H: number; s: number }[] = [];
    const stack: number[] = [];

    for (let i = 0; i < ink.length; i++) {
      if (ink[i] !== 1) continue;
      let x0 = w;
      let x1 = 0;
      let y0 = h;
      let y1 = 0;
      let n = 0;
      let sum = 0;
      stack.push(i);
      ink[i] = 2;
      while (stack.length) {
        const p = stack.pop()!;
        const x = p % w;
        const y = (p / w) | 0;
        n++;
        sum += (v[p] - b[p]) * sg;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const X = x + dx;
            const Y = y + dy;
            if (X >= 0 && Y >= 0 && X < w && Y < h && ink[Y * w + X] === 1) {
              ink[Y * w + X] = 2;
              stack.push(Y * w + X);
            }
          }
        }
      }
      const H = y1 - y0 + 1;
      const W = x1 - x0 + 1;
      if (H >= 8 && H <= 80 && W <= 110 && n > 12) {
        comps.push({ x0, x1, y0, y1, H, s: sum / n });
      }
    }

    comps.sort((p, q) => q.H - p.H);
    const rows: { y0: number; y1: number; H: number; c: typeof comps }[] = [];
    for (const q of comps) {
      const row = rows.find(
        (r) =>
          Math.min(r.y1, q.y1) - Math.max(r.y0, q.y0) > 0.6 * q.H && q.H > 0.45 * r.H,
      );
      if (row) row.c.push(q);
      else rows.push({ y0: q.y0, y1: q.y1, H: q.H, c: [q] });
    }

    const out: DetectedTextLine[] = [];
    for (const r of rows) {
      r.c.sort((p, q) => p.x0 - q.x0);
      let run: typeof comps = [];
      const runs: (typeof comps)[] = [run];
      for (const q of r.c) {
        const last = run[run.length - 1];
        if (last && q.x0 - last.x1 > r.H * 1.6) {
          run = [];
          runs.push(run);
        }
        run.push(q);
      }
      for (const u of runs) {
        if (u.length < 3) continue;
        const x0 = u[0].x0;
        const x1 = Math.max(...u.map((q) => q.x1));
        const H = median(u.map((q) => q.H));
        const con = median(u.map((q) => q.s));
        if (u.filter((q) => Math.abs(q.H - H) < H * 0.3).length < u.length * 0.5 || con < 50)
          continue;
        if (Math.abs((x0 + x1) / 2 - (mx - X0) * k) > 30) continue;
        const y1 = median(u.map((q) => q.y1));
        const px: number[] = [];
        for (let y = Math.min(...u.map((q) => q.y0)); y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const idx = y * w + x;
            if ((v[idx] - b[idx]) * sg > con * 0.9) px.push(idx);
          }
        }
        const col = px.length
          ? toHex([0, 1, 2].map((z) => median(px.map((idx) => d[idx * 4 + z]))))
          : sg > 0
            ? '#ffffff'
            : '#000000';
        out.push({
          x0: X0 + x0 / k,
          x1: X0 + (x1 + 1) / k,
          y0: Y0 + Math.min(...u.map((q) => q.y0)) / k,
          y1: Y0 + (Math.max(...u.map((q) => q.y1)) + 1) / k,
          base: Y0 + (y1 + 1) / k,
          cap: H / k,
          col,
          con,
        });
      }
    }

    const score = out.reduce((acc, q) => acc + q.con * (q.x1 - q.x0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = out;
    }
  }

  return best.sort((p, q) => p.y0 - q.y0).slice(0, 4);
}

/* ---------- Seamless Background Inpainting Eraser ---------- */

export function eraseTextRegion(canvas: HTMLCanvasElement, r: EraseRegion): void {
  const x = Math.max(0, Math.round(r.x));
  const y = Math.max(0, Math.round(r.y));
  const w = Math.min(canvas.width - x, Math.round(r.w));
  const h = Math.min(canvas.height - y, Math.round(r.h));
  if (w < 6 || h < 6) return;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return;
  const im = g.getImageData(x, y, w, h);
  const d = im.data;
  const n = w * h;
  const v = new Float32Array(n);
  for (let i = 0; i < n; i++) v[i] = lum(d, i * 4);

  const R = Math.max(6, Math.round(h * 0.2));
  const cols = (r.cols || []).map((c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)));
  const near = (i: number) =>
    cols.some(
      (c) =>
        Math.abs(c[0] - d[i * 4]) +
          Math.abs(c[1] - d[i * 4 + 1]) +
          Math.abs(c[2] - d[i * 4 + 2]) <
        130,
    );

  const grow = (m: Uint8Array, times: number) => {
    for (let t = 0; t < times; t++) {
      const s = m.slice();
      for (let Y = 0; Y < h; Y++) {
        for (let X = 0; X < w; X++) {
          const i = Y * w + X;
          if (s[i]) {
            if (X) m[i - 1] = 1;
            if (X < w - 1) m[i + 1] = 1;
            if (Y) m[i - w] = 1;
            if (Y < h - 1) m[i + w] = 1;
          }
        }
      }
    }
    return m;
  };

  let b = boxBlur(v, w, h, R);
  let m = new Uint8Array(n);
  for (let i = 0; i < n; i++) m[i] = Math.abs(v[i] - b[i]) > 26 || near(i) ? 1 : 0;
  grow(m, 3);
  for (let t = 0; t < 2; t++) {
    b = boxBlur(v, w, h, R, m);
    m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = Math.abs(v[i] - b[i]) > 16 || near(i) ? 1 : 0;
    if (!t) grow(m, 2);
  }
  grow(m, Math.max(2, Math.round(h / 90)));

  const idx: number[] = [];
  for (let i = 0; i < n; i++) if (m[i]) idx.push(i);

  for (let ch = 0; ch < 3; ch++) {
    const u = new Float32Array(n);
    for (let i = 0; i < n; i++) u[i] = d[i * 4 + ch];
    const f = boxBlur(u, w, h, Math.max(5, R >> 1), m);
    for (const i of idx) u[i] = f[i];
    for (let t = 0; t < 110; t++) {
      for (const i of idx) {
        const X = i % w;
        const left = X ? u[i - 1] : u[i + 1];
        const right = X < w - 1 ? u[i + 1] : u[i - 1];
        const up = i >= w ? u[i - w] : u[i + w];
        const down = i < n - w ? u[i + w] : u[i - w];
        u[i] += 1.6 * ((left + right + up + down) / 4 - u[i]);
      }
    }
    for (const i of idx) d[i * 4 + ch] = u[i];
  }
  g.putImageData(im, x, y);
}

export function buildCleanBaseCanvas(
  bg: HTMLCanvasElement,
  state: QrStudioState,
  oldQr: DetectedQr | null,
): HTMLCanvasElement {
  const base = makeCanvas(bg.width, bg.height);
  const g = base.getContext('2d');
  if (!g) return base;
  g.drawImage(bg, 0, 0);
  if (state.erase && state.er) {
    eraseTextRegion(base, state.er);
  }
  if (oldQr) {
    const mx = (oldQr.tl.x + oldQr.br.x) / 2;
    const my = (oldQr.tl.y + oldQr.br.y) / 2;
    g.fillStyle = state.light;
    g.beginPath();
    for (const p of [oldQr.tl, oldQr.tr, oldQr.br, oldQr.bl]) {
      g.lineTo(mx + (p.x - mx) * 1.015, my + (p.y - my) * 1.015);
    }
    g.closePath();
    g.fill();
  }
  return base;
}

/* ---------- Default Backdrop & Auto Layout ---------- */

export function ensureExtraLines(state: QrStudioState): void {
  const acct = state.L.acct;
  if (!acct) return;
  const z = acct.s * 0.9;
  if (!state.L.memo) {
    state.L.memo = { ...acct, y: acct.y + acct.s * 1.4, s: z, b: false };
    if (!state.extra) delete state.L.extra;
  }
  if (!state.L.amt) {
    const memo = state.L.memo;
    state.L.amt = { ...memo, y: memo.y + memo.s * 1.35 };
    if (!state.extra) delete state.L.extra;
  }
  if (!state.L.extra) {
    const amt = state.L.amt;
    state.L.extra = { ...amt, y: amt.y + amt.s * 1.35 };
  }
}

export function createDefaultBackground(): {
  bg: HTMLCanvasElement;
  patch: Partial<QrStudioState>;
} {
  const W = 977;
  const H = 1569;
  const bg = makeCanvas(W, H);
  const g = bg.getContext('2d')!;

  const grad = g.createLinearGradient(0, H, W * 0.8, 0);
  grad.addColorStop(0, '#00b8ba');
  grad.addColorStop(0.35, '#04706f');
  grad.addColorStop(0.7, '#04303f');
  grad.addColorStop(1, '#073a63');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  g.lineWidth = 2;
  for (let i = -14; i < 70; i++) {
    g.strokeStyle = `rgba(190,255,245,${0.05 + 0.07 * Math.abs(Math.sin(i * 0.35))})`;
    g.beginPath();
    for (let x = 0; x <= W; x += 12) {
      const y = i * 24 + 70 * Math.sin(x / 170 + i * 0.05) + 34 * Math.sin(x / 67 - i * 0.11);
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }

  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.font = '700 62px "Be Vietnam Pro", sans-serif';
  g.fillText('Quét mã để', W / 2, 215);
  g.fillText('chuyển khoản', W / 2, 292);

  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(228, 400, 520, 520, 28);
  g.fill();

  g.fillStyle = 'rgba(2,32,42,.72)';
  g.beginPath();
  g.roundRect(108, 948, 760, 323, 26);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.25)';
  g.stroke();

  return {
    bg,
    patch: {
      qr: { x: 488, y: 660, s: 410, a: 0 },
      pad: 0,
      dark: '#000000',
      light: '#ffffff',
      er: null,
      erase: false,
      L: {
        bank: { x: 488, y: 1010, s: 38, b: true, c: '#a4e6df' },
        name: { x: 488, y: 1076, s: 52, b: true, c: '#ffffff' },
        acct: { x: 488, y: 1136, s: 42, b: false, c: '#ffffff' },
        memo: { x: 488, y: 1196, s: 38, b: false, c: '#ffffff' },
        amt: { x: 488, y: 1248, s: 38, b: false, c: '#ffffff' },
        extra: { x: 488, y: 1318, s: 34, b: false, c: '#ffffff' },
      },
    },
  };
}

export function autoLayoutFromBackground(
  bg: HTMLCanvasElement,
  font: string,
  extra: string,
): {
  oldQr: DetectedQr | null;
  foundLinesCount: number;
  patch: Partial<QrStudioState>;
} {
  const measureCtx = makeCanvas(10, 10).getContext('2d')!;
  const fitSize = (cap: number, bold: boolean) => {
    measureCtx.font = `${bold ? 700 : 400} 100px "${font}", sans-serif`;
    return (cap * 100) / (measureCtx.measureText('H').actualBoundingBoxAscent || 72);
  };

  const oldQr = scanQrFromSource(bg);
  let found: DetectedTextLine[] = [];
  const W = bg.width;
  const H = bg.height;
  let qr: QrPlacement;
  let pad = 8;
  let dark = '#000000';
  let light = '#ffffff';
  let er: EraseRegion | null = null;
  let erase = false;
  const L: Partial<Record<QrLineKey, QrLineStyle>> = {};

  if (oldQr) {
    const s =
      (Math.hypot(oldQr.tr.x - oldQr.tl.x, oldQr.tr.y - oldQr.tl.y) +
        Math.hypot(oldQr.bl.x - oldQr.tl.x, oldQr.bl.y - oldQr.tl.y)) /
      2;
    qr = {
      x: (oldQr.tl.x + oldQr.br.x) / 2,
      y: (oldQr.tl.y + oldQr.br.y) / 2,
      s,
      a: Math.atan2(oldQr.tr.y - oldQr.tl.y, oldQr.tr.x - oldQr.tl.x),
    };
    pad = 0;
    [dark, light] = sampleQrColors(bg, oldQr);
    found = detectTextLines(bg, oldQr, false);
    if (!found.length) found = detectTextLines(bg, oldQr, true);
  } else {
    qr = { x: W / 2, y: H * 0.45, s: Math.min(W, H) * 0.45, a: 0 };
  }

  if (found.length) {
    const g = Math.max(...found.map((f) => f.cap)) * 0.7;
    const x = Math.min(...found.map((f) => f.x0)) - g * 1.5;
    const y = Math.min(...found.map((f) => f.y0)) - g;
    er = {
      x,
      y,
      w: Math.max(...found.map((f) => f.x1)) + g * 1.5 - x,
      h: Math.max(...found.map((f) => f.y1)) + g - y,
      cols: [...new Set(found.map((f) => f.col))],
    };
    erase = true;
  }

  const roleTable: QrLineKey[][] = [
    [],
    ['acct'],
    ['name', 'acct'],
    ['bank', 'name', 'acct'],
    ['bank', 'name', 'acct', 'memo'],
  ];
  const roles = roleTable[found.length] ?? [];
  roles.forEach((k, i) => {
    const f = found[i];
    const bold = k === 'bank' || k === 'name';
    L[k] = {
      x: Math.abs((f.x0 + f.x1) / 2 - qr.x) < qr.s * 0.03 ? qr.x : (f.x0 + f.x1) / 2,
      y: f.base,
      s: fitSize(f.cap, bold),
      b: bold,
      c: f.col,
    };
  });

  if (!found.length) {
    const s = qr.s * 0.085;
    const y = Math.min(qr.y + qr.s * (0.5 + pad / 100) + s * 1.7, H - s * 3.6);
    const probe = makeCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
    probe.drawImage(bg, qr.x - qr.s / 2, y - s, qr.s, s * 4, 0, 0, 1, 1);
    const c = lum(probe.getImageData(0, 0, 1, 1).data, 0) > 140 ? '#000000' : '#ffffff';
    (['bank', 'name', 'acct'] as QrLineKey[]).forEach((k, i) => {
      L[k] = { x: qr.x, y: y + i * s * 1.45, s: i === 1 ? s * 1.15 : s, b: i < 2, c };
    });
  }

  const tempState = { ...createInitialStudioState(), L, extra };
  ensureExtraLines(tempState);

  return {
    oldQr,
    foundLinesCount: found.length,
    patch: {
      qr,
      pad,
      dark,
      light,
      er,
      erase,
      L: tempState.L,
    },
  };
}

/* ---------- Canvas Renderer & Logo Badges ---------- */

export function getLineDisplayText(state: QrStudioState, key: QrLineKey): string {
  if (key === 'extra') return state.extra;
  if (state.mode === 'text') {
    if (key === 'name') return state.name;
    const f = state.free.trim();
    return key === 'acct' && !f.startsWith('000201') && !f.includes('\n') && f.length <= 60
      ? f
      : '';
  }
  if (key === 'memo') return state.memo.trim() ? state.mp + state.memo.trim() : '';
  if (key === 'amt') {
    const a = state.amt.replace(/\D/g, '').replace(/^0+/, '');
    return a && state.showAmt ? state.ap + a.replace(/\B(?=(\d{3})+$)/g, '.') + ' đ' : '';
  }
  if (key === 'bank') return getBankName(state.bank);
  if (key === 'name') return state.name;
  return state.acct ? state.prefix + state.acct : '';
}

export function getLineY(state: QrStudioState, key: QrLineKey): number {
  const L = state.L;
  if (state.mode === 'bank') {
    if (key === 'bank' && !state.name.trim() && L.name) return L.name.y;
    if (key === 'amt' && !state.memo.trim() && L.memo) return L.memo.y;
  }
  return L[key]?.y ?? 0;
}

export function getBadgeWidth(img: HTMLImageElement | null, h: number): number {
  if (img && img.complete && img.naturalWidth && img.naturalHeight) {
    return h * Math.max(1, Math.min(3, (img.naturalWidth / img.naturalHeight) * 0.8 + 0.2));
  }
  return h;
}

export function drawBankBadge(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  h: number,
  w: number,
): void {
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(x, y, w, h, h * 0.22);
  g.fill();

  if (img && img.complete && img.naturalWidth && img.naturalHeight) {
    const p = h * 0.1;
    const k = Math.min((w - p * 2) / img.naturalWidth, (h - p * 2) / img.naturalHeight);
    const W = img.naturalWidth * k;
    const H = img.naturalHeight * k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x + (w - W) / 2, y + (h - H) / 2, W, H);
    return;
  }

  g.fillStyle = '#24404a';
  const u = h / 24;
  g.beginPath();
  g.moveTo(x + 12 * u, y + 4 * u);
  g.lineTo(x + 20 * u, y + 9 * u);
  g.lineTo(x + 4 * u, y + 9 * u);
  g.closePath();
  g.fill();
  for (const col of [6, 10.8, 15.6]) {
    g.fillRect(x + col * u, y + 10.4 * u, 2.4 * u, 6 * u);
  }
  g.fillRect(x + 4 * u, y + 17.6 * u, 16 * u, 2.2 * u);
}

export function renderQrCardCanvas(
  canvas: HTMLCanvasElement,
  base: HTMLCanvasElement,
  state: QrStudioState,
  rawScanned: string,
  bankLogoImg: HTMLImageElement | null,
  isVi: boolean,
): { error: string; boxes: InteractiveOverlayBox[] } {
  const cx = canvas.getContext('2d');
  if (!cx) return { error: '', boxes: [] };

  if (canvas.width !== base.width || canvas.height !== base.height) {
    canvas.width = base.width;
    canvas.height = base.height;
  }

  cx.setTransform(1, 0, 0, 1, 0, 0);
  cx.clearRect(0, 0, canvas.width, canvas.height);
  cx.drawImage(base, 0, 0);

  const p = getActivePayload(state, rawScanned);
  const q = state.qr;
  let error = '';

  if (p && q) {
    let qrMatrix: ReturnType<typeof qrcode> | null = null;
    try {
      qrMatrix = qrcode(0, 'M');
      qrMatrix.addData(p, 'Byte');
      qrMatrix.make();
    } catch {
      error = isVi
        ? 'Nội dung quá dài cho một mã QR'
        : 'Content is too long for a single QR code';
    }

    if (qrMatrix) {
      const n = qrMatrix.getModuleCount();
      const flat = Math.abs(q.a) < 0.004;
      const s = q.s;
      const pad = (s * state.pad) / 100;

      cx.save();
      cx.translate(q.x, q.y);
      if (!flat) cx.rotate(q.a);
      if (flat) {
        const t = cx.getTransform();
        cx.translate(Math.round(t.e) - t.e, Math.round(t.f) - t.f);
      }

      cx.fillStyle = state.light;
      cx.beginPath();
      const o = -s / 2 - pad;
      const W = s + pad * 2;
      if (pad && cx.roundRect) cx.roundRect(o, o, W, W, pad * 0.7);
      else cx.rect(o, o, W, W);
      cx.fill();

      cx.fillStyle = state.dark;
      cx.beginPath();
      const edge = (i: number) => (flat ? Math.round((i * s) / n - s / 2) : (i * s) / n - s / 2);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (qrMatrix.isDark(r, c)) {
            let j = c;
            while (j + 1 < n && qrMatrix.isDark(r, j + 1)) j++;
            cx.rect(edge(c), edge(r), edge(j + 1) - edge(c), edge(r + 1) - edge(r));
            c = j;
          }
        }
      }
      cx.fill();
      cx.restore();
    }
  }

  const boxes: InteractiveOverlayBox[] = [];
  if (state.erase && state.er) {
    boxes.push({
      key: 'er',
      x: state.er.x,
      y: state.er.y,
      w: state.er.w,
      h: state.er.h,
      label: isVi ? 'Vùng xoá chữ cũ' : 'Erase old text region',
    });
  }
  if (q) {
    boxes.push({
      key: 'qr',
      x: q.x - q.s / 2,
      y: q.y - q.s / 2,
      w: q.s,
      h: q.s,
      label: isVi ? 'Mã QR' : 'QR Code',
    });
  }

  for (const def of QR_LINE_DEFS) {
    const l = state.L[def.key];
    if (!l) continue;
    const text = getLineDisplayText(state, def.key);
    const setFace = (size: number) => {
      cx.font = `${l.b ? 700 : 400} ${size}px "${state.font}", sans-serif`;
    };
    setFace(l.s);
    const room = Math.min(
      q ? q.s * 1.72 : canvas.width,
      Math.max(l.s * 3, 1.9 * Math.min(l.x, canvas.width - l.x)),
    );
    const showLogo = def.key === 'bank' && state.mode === 'bank' && state.showLg;
    const extraLogoW = showLogo ? getBadgeWidth(bankLogoImg, l.s * 1.2) + l.s * 0.35 : 0;
    const totalW = cx.measureText(text).width + extraLogoW;
    const scale = totalW > 0 ? Math.min(1, room / totalW) : 1;
    if (scale < 1) setFace(l.s * scale);

    cx.textAlign = 'center';
    cx.textBaseline = 'alphabetic';
    cx.fillStyle = l.c;

    const measuredW = Math.max(cx.measureText(text).width + extraLogoW * scale, l.s);
    l.w = measuredW;

    const lineY = getLineY(state, def.key);
    if (text) {
      if (showLogo) {
        const badgeH = l.s * 1.2 * scale;
        const badgeW = getBadgeWidth(bankLogoImg, badgeH);
        drawBankBadge(
          cx,
          bankLogoImg,
          l.x - measuredW / 2,
          lineY - l.s * scale * 0.36 - badgeH / 2,
          badgeH,
          badgeW,
        );
        cx.fillStyle = l.c;
      }
      cx.fillText(text, l.x + (extraLogoW * scale) / 2, lineY);
      boxes.push({
        key: def.key,
        x: l.x - measuredW / 2,
        y: lineY - l.s * 0.85,
        w: measuredW,
        h: l.s * 1.1,
        label: isVi ? def.labelVi : def.labelEn,
      });
    }
  }

  return { error, boxes };
}

/* ---------- Image & Logo Helpers ---------- */

export async function loadImageToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  let im: ImageBitmap | HTMLImageElement;
  try {
    im = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      im = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const w = 'naturalWidth' in im ? im.naturalWidth : im.width;
  const h = 'naturalHeight' in im ? im.naturalHeight : im.height;
  const k = Math.min(1, 4000 / Math.max(1, w, h), Math.sqrt(12e6 / Math.max(1, w * h)));
  const c = makeCanvas(w * k, h * k);
  c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
  if ('close' in im && typeof im.close === 'function') im.close();
  return c;
}

export async function cropLogoFileToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const iw = img.naturalWidth || 256;
    const ih = img.naturalHeight || 256;
    const k = Math.min(1, 320 / Math.max(iw, ih));
    let c = makeCanvas(iw * k, ih * k);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width;
    let y0 = c.height;
    let x1 = 0;
    let y1 = 0;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const q = (y * c.width + x) * 4;
        if (d[q + 3] > 20 && Math.min(d[q], d[q + 1], d[q + 2]) < 244) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 > x0 && y1 > y0) {
      const trimmed = makeCanvas(x1 - x0 + 1, y1 - y0 + 1);
      trimmed.getContext('2d')!.drawImage(c, -x0, -y0);
      c = trimmed;
    }
    return c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function preloadCanvasFont(fontName: string): Promise<void> {
  if (!document.fonts?.load) return;
  await Promise.race([
    Promise.all(
      [400, 700].map((w) => document.fonts.load(`${w} 40px "${fontName}"`, 'NGUYỄN Văn Ạ 0123')),
    ).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]);
}

/* ---------- Browser Persistence (Compatible with existing QR Studio keys) ---------- */

export const qrStorage = {
  getJson<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },
  setJson(key: string, value: unknown): boolean {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
  async bgIdb(op: 'get' | 'put' | 'del', val?: Blob): Promise<Blob | null> {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open('qrbg', 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('f')) {
            req.result.createObjectStore('f');
          }
        };
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          const store = req.result.transaction('f', 'readwrite').objectStore('f');
          const q =
            op === 'put' && val
              ? store.put(val, 'bg')
              : op === 'get'
                ? store.get('bg')
                : store.delete('bg');
          q.onsuccess = () => resolve((q.result as Blob) ?? null);
          q.onerror = () => resolve(null);
        };
      } catch {
        resolve(null);
      }
    });
  },
};
