export interface CompressedImageResult {
  dataUrl: string;
  originalSizeKb: number;
  compressedSizeKb: number;
  width: number;
  height: number;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

const MAX_RAW_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

export function validateImageFile(file: File): string | null {
  if (!file) return 'Không tìm thấy tệp ảnh.';
  const mime = (file.type || '').toLowerCase();
  const hasAllowedExt = /\.(jpe?g|png|webp|avif|gif)$/i.test(file.name);
  if (!ALLOWED_IMAGE_TYPES.has(mime) && !hasAllowedExt) {
    return 'Định dạng ảnh không hợp lệ. Chỉ hỗ trợ JPG, PNG, WEBP, AVIF hoặc GIF.';
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    return 'Ảnh quá lớn (vượt quá 20 MB). Vui lòng chọn ảnh nhẹ hơn.';
  }
  return null;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Không thể đọc dữ liệu ảnh. Tệp có thể bị lỗi định dạng.'));
    };
    img.src = objectUrl;
  });
}

function renderCompressedCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  quality: number,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ nén ảnh Canvas.');
  }
  ctx.fillStyle = '#083a56';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Ưu tiên WebP (nhẹ hơn ~30% so với JPEG), fallback sang JPEG nếu trình duyệt không hỗ trợ
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Nén ảnh phía client để vừa gọn giới hạn tài liệu Firestore (tối đa ~240 KB / ảnh)
 * đồng thời giữ sắc nét tỷ lệ 16:9 cho cả ảnh card danh sách lẫn ảnh 360°.
 */
export async function compressProjectImage(
  file: File,
  options?: {
    maxWidth?: number;
    maxHeight?: number;
    maxChars?: number;
  },
): Promise<CompressedImageResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const maxWidth = options?.maxWidth ?? 1280;
  const maxHeight = options?.maxHeight ?? 720;
  const maxChars = options?.maxChars ?? 240_000;

  const img = await loadImageFromFile(file);
  const naturalW = img.naturalWidth || 1280;
  const naturalH = img.naturalHeight || 720;

  const baseScale = Math.min(1, maxWidth / naturalW, maxHeight / naturalH);
  let width = Math.max(320, Math.round(naturalW * baseScale));
  let height = Math.max(180, Math.round(naturalH * baseScale));

  const qualities = [0.82, 0.72, 0.62, 0.52, 0.42, 0.34];
  let bestUrl = '';
  let bestW = width;
  let bestH = height;

  for (let pass = 0; pass < 4; pass++) {
    for (const q of qualities) {
      const candidate = renderCompressedCanvas(img, width, height, q);
      bestUrl = candidate;
      bestW = width;
      bestH = height;
      if (candidate.length <= maxChars) {
        return {
          dataUrl: candidate,
          originalSizeKb: Math.max(1, Math.round(file.size / 1024)),
          compressedSizeKb: Math.max(1, Math.round((candidate.length * 0.75) / 1024)),
          width: bestW,
          height: bestH,
        };
      }
    }
    // Giảm kích thước thêm 20% nếu ảnh chi tiết cao vẫn vượt ngưỡng
    width = Math.max(480, Math.round(width * 0.8));
    height = Math.max(270, Math.round(height * 0.8));
  }

  if (bestUrl.length > 310_000) {
    throw new Error(
      'Ảnh sau khi nén vẫn vượt quá dung lượng cho phép của Firestore. Vui lòng chọn ảnh nhẹ hơn.',
    );
  }

  return {
    dataUrl: bestUrl,
    originalSizeKb: Math.max(1, Math.round(file.size / 1024)),
    compressedSizeKb: Math.max(1, Math.round((bestUrl.length * 0.75) / 1024)),
    width: bestW,
    height: bestH,
  };
}

/**
 * Nén trực tiếp từ HTMLCanvasElement (dùng cho ảnh chụp camera CCCD trực tiếp)
 * để đảm bảo chuỗi dataUrl gọn dưới ngưỡng lưu trữ Firestore.
 */
export function compressCanvasImage(
  sourceCanvas: HTMLCanvasElement,
  options?: {
    maxWidth?: number;
    maxHeight?: number;
    maxChars?: number;
  },
): string {
  const maxWidth = options?.maxWidth ?? 1080;
  const maxHeight = options?.maxHeight ?? 720;
  const maxChars = options?.maxChars ?? 200_000;

  const naturalW = sourceCanvas.width || 1080;
  const naturalH = sourceCanvas.height || 720;
  const baseScale = Math.min(1, maxWidth / naturalW, maxHeight / naturalH);
  let width = Math.max(320, Math.round(naturalW * baseScale));
  let height = Math.max(200, Math.round(naturalH * baseScale));

  const qualities = [0.82, 0.72, 0.62, 0.5, 0.4];
  let bestUrl = '';

  for (let pass = 0; pass < 3; pass++) {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) break;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, width, height);

    for (const q of qualities) {
      const webp = outCanvas.toDataURL('image/webp', q);
      const candidate = webp.startsWith('data:image/webp')
        ? webp
        : outCanvas.toDataURL('image/jpeg', q);
      bestUrl = candidate;
      if (candidate.length <= maxChars) {
        return candidate;
      }
    }
    width = Math.max(480, Math.round(width * 0.8));
    height = Math.max(300, Math.round(height * 0.8));
  }

  return bestUrl || sourceCanvas.toDataURL('image/jpeg', 0.65);
}
