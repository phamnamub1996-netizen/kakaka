import { compressCanvasImage } from '../../lib/imageCompress';

export interface UpcomingProjectBannerData {
  topBadge: string;      // e.g. "SẮP MỞ NHẬN VỐN"
  openTimeText: string;  // e.g. "MỞ LÚC 16:30"
  headline: string;      // e.g. "VINPEARL PHÚ QUỐC"
  subtitle: string;      // e.g. "Quần thể Nghỉ dưỡng & Giải trí Vinpearl Phú Quốc United Center"
  scaleText: string;     // e.g. "Quy mô: 1.044 ha"
  profitLabel?: string;  // default "Lợi nhuận kỳ:"
  profitValue: string;   // e.g. "6,3%"
  durationLabel?: string;// default "Kỳ hạn:"
  durationValue: string; // e.g. "3450 phút"
  minLabel?: string;     // default "Tối thiểu:"
  minValue: string;      // e.g. "1.500.000.000 đ"
  imageUrl?: string;
}

const BANNER_W = 1120;
const BANNER_H = 360;

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        let clipped = rest;
        while (clipped.length > 3 && ctx.measureText(`${clipped}…`).width > maxWidth) {
          clipped = clipped.slice(0, -1).trimEnd();
        }
        lines.push(clipped === rest ? rest : `${clipped}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function loadBannerImage(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawStatCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;

  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, '#F0DBA0');
  grad.addColorStop(0.5, '#D4B066');
  grad.addColorStop(1, '#BC944A');

  drawRoundedRectPath(ctx, x, y, w, h, 14);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255, 245, 214, 0.72)';
  ctx.stroke();

  const cx = x + w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#232833';
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(label, cx, y + 24, w - 16);

  let valSize = 27;
  ctx.font = `800 ${valSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  while (valSize > 16 && ctx.measureText(value).width > w - 18) {
    valSize -= 1;
    ctx.font = `800 ${valSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  }
  ctx.fillStyle = '#12161F';
  ctx.fillText(value, cx, y + 54, w - 16);
  ctx.restore();
}

/**
 * Dựng banner thông báo dự án sắp mở chuẩn mẫu sang trọng (nền xanh ngọc + viền vàng kim + 3 thẻ chỉ số ánh vàng).
 * Trả về Data URL JPEG đã nén gọn dưới 215KB để đồng bộ bền vững trên Firestore.
 */
export async function renderUpcomingProjectBanner(
  data: UpcomingProjectBannerData,
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = BANNER_W;
  canvas.height = BANNER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ dựng ảnh Canvas.');
  }

  const pad = 6;
  const cardX = pad;
  const cardY = pad;
  const cardW = BANNER_W - pad * 2;
  const cardH = BANNER_H - pad * 2;
  const radius = 26;

  // Nền ngoài cùng tối sâu
  ctx.fillStyle = '#031E29';
  ctx.fillRect(0, 0, BANNER_W, BANNER_H);

  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
  ctx.clip();

  // Base deep ocean-teal gradient
  const baseGrad = ctx.createLinearGradient(0, 0, BANNER_W, BANNER_H);
  baseGrad.addColorStop(0, '#042D3E');
  baseGrad.addColorStop(0.55, '#074558');
  baseGrad.addColorStop(1, '#09586B');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Ảnh dự án bên phải (cover, dịch nhẹ sang phải giống mẫu)
  const img = await loadBannerImage(data.imageUrl);
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const photoX = BANNER_W * 0.34;
    const photoW = BANNER_W - photoX;
    const scale = Math.max(photoW / img.naturalWidth, cardH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const dx = photoX + (photoW - drawW) * 0.5;
    const dy = cardY + (cardH - drawH) * 0.5;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  // Lớp phủ chuyển sắc xanh ngọc mượt từ trái sang phải để chữ cực kỳ sắc nét
  const fadeGrad = ctx.createLinearGradient(0, 0, BANNER_W * 0.74, 0);
  fadeGrad.addColorStop(0, 'rgba(4, 44, 60, 0.99)');
  fadeGrad.addColorStop(0.46, 'rgba(6, 65, 84, 0.96)');
  fadeGrad.addColorStop(0.66, 'rgba(7, 73, 92, 0.72)');
  fadeGrad.addColorStop(0.84, 'rgba(8, 82, 102, 0.22)');
  fadeGrad.addColorStop(1, 'rgba(8, 82, 102, 0)');
  ctx.fillStyle = fadeGrad;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Ánh sáng vàng dịu ở cạnh trên giống mẫu
  const topGlow = ctx.createRadialGradient(BANNER_W * 0.34, cardY, 4, BANNER_W * 0.34, cardY, 220);
  topGlow.addColorStop(0, 'rgba(255, 236, 179, 0.42)');
  topGlow.addColorStop(1, 'rgba(255, 236, 179, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(cardX, cardY, cardW, 120);

  // ----- KHỐI CHỮ BÊN TRÁI -----
  const leftX = 44;
  const maxTextW = 550;

  // 1. Tiêu đề vàng kim IN HOA
  const headline = (data.headline || 'DỰ ÁN VINCLUB').trim().toLocaleUpperCase('vi-VN');
  let headSize = 44;
  ctx.font = `800 ${headSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  while (headSize > 28 && ctx.measureText(headline).width > maxTextW) {
    headSize -= 1;
    ctx.font = `800 ${headSize}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  const goldTextGrad = ctx.createLinearGradient(leftX, 46, leftX, 96);
  goldTextGrad.addColorStop(0, '#F5E1A6');
  goldTextGrad.addColorStop(0.55, '#E3C37A');
  goldTextGrad.addColorStop(1, '#C9A255');
  ctx.fillStyle = goldTextGrad;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(headline, leftX, 92, maxTextW);
  ctx.restore();

  // 2. Phụ đề trắng in đậm (tối đa 2 dòng)
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const subLines = wrapLines(ctx, data.subtitle || '', maxTextW, 2);
  subLines.forEach((line, idx) => {
    ctx.fillText(line, leftX, 138 + idx * 36, maxTextW);
  });
  ctx.restore();

  // 3. Quy mô dự án
  const scaleLine = data.scaleText.trim();
  if (scaleLine) {
    ctx.save();
    ctx.fillStyle = 'rgba(229, 244, 248, 0.94)';
    ctx.font = '500 24px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const scaleY = subLines.length > 1 ? 216 : 186;
    ctx.fillText(scaleLine, leftX, scaleY, maxTextW);
    ctx.restore();
  }

  // ----- 3 THẺ CHỈ SỐ VÀNG KIM PHÍA DƯỚI -----
  const statY = 248;
  const statH = 80;
  const gap = 16;
  drawStatCard(
    ctx,
    leftX,
    statY,
    160,
    statH,
    data.profitLabel || 'Lợi nhuận kỳ:',
    data.profitValue || '6,3%',
  );
  drawStatCard(
    ctx,
    leftX + 160 + gap,
    statY,
    176,
    statH,
    data.durationLabel || 'Kỳ hạn:',
    data.durationValue || '3450 phút',
  );
  drawStatCard(
    ctx,
    leftX + 160 + gap + 176 + gap,
    statY,
    254,
    statH,
    data.minLabel || 'Tối thiểu:',
    data.minValue || '1.500.000.000 đ',
  );

  ctx.restore();

  // Viền khung vàng kim ngoài cùng
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, radius);
  const frameGrad = ctx.createLinearGradient(0, 0, BANNER_W, BANNER_H);
  frameGrad.addColorStop(0, '#A58040');
  frameGrad.addColorStop(0.28, '#F6E2A5');
  frameGrad.addColorStop(0.58, '#C8A054');
  frameGrad.addColorStop(0.82, '#F1DA98');
  frameGrad.addColorStop(1, '#9E793B');
  ctx.lineWidth = 3;
  ctx.strokeStyle = frameGrad;
  ctx.stroke();
  ctx.restore();

  // ----- 2 NHÃN XẾP CHỒNG GÓC TRÊN PHẢI -----
  const topLabel = (data.topBadge || 'SẮP MỞ NHẬN VỐN').trim().toLocaleUpperCase('vi-VN');
  const timeLabel = (data.openTimeText || 'MỞ LÚC 16:30').trim().toLocaleUpperCase('vi-VN');

  ctx.save();
  ctx.font = '800 20px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const topPillW = Math.max(230, Math.min(310, Math.ceil(ctx.measureText(topLabel).width) + 42));
  const topPillH = 44;
  const topPillX = BANNER_W - topPillW - 22;
  const topPillY = 4;

  // Nhãn dưới (vàng kim - MỞ LÚC ...)
  const lowerPillW = Math.max(176, topPillW - 44);
  const lowerPillH = 40;
  const lowerPillX = topPillX + (topPillW - lowerPillW) / 2;
  const lowerPillY = topPillY + topPillH - 3;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  const lowerGrad = ctx.createLinearGradient(lowerPillX, lowerPillY, lowerPillX + lowerPillW, lowerPillY + lowerPillH);
  lowerGrad.addColorStop(0, '#EED79B');
  lowerGrad.addColorStop(0.5, '#D2AD62');
  lowerGrad.addColorStop(1, '#E2C37C');
  drawRoundedRectPath(ctx, lowerPillX, lowerPillY, lowerPillW, lowerPillH, 10);
  ctx.fillStyle = lowerGrad;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255, 246, 218, 0.78)';
  ctx.stroke();

  ctx.fillStyle = '#141820';
  ctx.font = '800 20px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(timeLabel, lowerPillX + lowerPillW / 2, lowerPillY + lowerPillH / 2 + 1, lowerPillW - 16);

  // Nhãn trên (xanh ngọc viền vàng - SẮP MỞ NHẬN VỐN)
  ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  const topGrad = ctx.createLinearGradient(topPillX, topPillY, topPillX, topPillY + topPillH);
  topGrad.addColorStop(0, '#106678');
  topGrad.addColorStop(1, '#073A4A');
  drawRoundedRectPath(ctx, topPillX, topPillY, topPillW, topPillH, 12);
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#EED693';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 20px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(topLabel, topPillX + topPillW / 2, topPillY + topPillH / 2 + 1, topPillW - 22);
  ctx.restore();

  return compressCanvasImage(canvas, {
    maxWidth: BANNER_W,
    maxHeight: BANNER_H,
    maxChars: 215_000,
  });
}
