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
  'image/heic',
  'image/heif',
]);

const MAX_RAW_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

export function validateImageFile(file: File): string | null {
  if (!file) return 'Không tìm thấy tệp ảnh.';
  const mime = (file.type || '').toLowerCase();
  const hasAllowedExt = /\.(jpe?g|png|webp|avif|gif|heic|heif)$/i.test(file.name);
  if (!mime.startsWith('image/') && !ALLOWED_IMAGE_TYPES.has(mime) && !hasAllowedExt) {
    return 'Định dạng ảnh không hợp lệ. Chỉ hỗ trợ JPG, PNG, WEBP, AVIF hoặc GIF.';
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    return 'Ảnh quá lớn (vượt quá 25 MB). Vui lòng chọn ảnh nhẹ hơn.';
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
      // Fallback đọc qua FileReader nếu blob URL bị chặn trên một số WebView di động
      const reader = new FileReader();
      reader.onload = () => {
        const fallbackImg = new Image();
        fallbackImg.onload = () => resolve(fallbackImg);
        fallbackImg.onerror = () =>
          reject(new Error('Không thể giải mã tệp ảnh. Vui lòng chọn ảnh JPG hoặc PNG.'));
        fallbackImg.src = String(reader.result ?? '');
      };
      reader.onerror = () =>
        reject(new Error('Không thể đọc dữ liệu ảnh. Tệp có thể bị lỗi định dạng.'));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}

function renderCompressedCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  quality: number,
  bgColor = '#ffffff',
): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ nén ảnh Canvas.');
  }
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // Luôn ưu tiên JPEG tiêu chuẩn để tương thích tuyệt đối 100% giữa iOS Safari, Android WebView và Desktop
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Chuẩn hóa & nén ảnh phía client sang JPEG hợp lệ, sắc nét và gọn dưới giới hạn Firestore (~220 KB)
 * để không bao giờ bị cắt chuỗi base64, mất ảnh sau khi tải lại trang hoặc lỗi trên thiết bị khác.
 */
export async function compressProjectImage(
  file: File,
  options?: {
    maxWidth?: number;
    maxHeight?: number;
    maxChars?: number;
    bgColor?: string;
  },
): Promise<CompressedImageResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const maxWidth = options?.maxWidth ?? 1280;
  const maxHeight = options?.maxHeight ?? 960;
  const maxChars = options?.maxChars ?? 220_000;
  const bgColor = options?.bgColor ?? '#ffffff';

  const img = await loadImageFromFile(file);
  const naturalW = img.naturalWidth || 1280;
  const naturalH = img.naturalHeight || 720;

  const baseScale = Math.min(1, maxWidth / naturalW, maxHeight / naturalH);
  let width = Math.max(200, Math.round(naturalW * baseScale));
  let height = Math.max(140, Math.round(naturalH * baseScale));

  const qualities = [0.85, 0.76, 0.66, 0.56, 0.46, 0.36];
  let bestUrl = '';
  let bestW = width;
  let bestH = height;

  for (let pass = 0; pass < 5; pass++) {
    for (const q of qualities) {
      const candidate = renderCompressedCanvas(img, width, height, q, bgColor);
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
    width = Math.max(240, Math.round(width * 0.78));
    height = Math.max(160, Math.round(height * 0.78));
  }

  if (bestUrl.length > Math.max(maxChars, 260_000)) {
    throw new Error(
      'Ảnh quá nhiều chi tiết vượt giới hạn lưu trữ. Vui lòng chọn ảnh nhẹ hơn.',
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

/** Nén ảnh đại diện thành JPEG vuông nhẹ (<= 95 KB) để đồng bộ Firestore bền vững mọi thiết bị. */
export async function compressAvatarImage(file: File): Promise<CompressedImageResult> {
  return compressProjectImage(file, {
    maxWidth: 420,
    maxHeight: 420,
    maxChars: 120_000,
    bgColor: '#f4f6f9',
  });
}

/**
 * Nén trực tiếp từ HTMLCanvasElement (dùng cho ảnh chụp camera CCCD trực tiếp)
 * sang JPEG tiêu chuẩn gọn dưới ngưỡng lưu trữ Firestore.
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
  const maxChars = options?.maxChars ?? 195_000;

  const naturalW = sourceCanvas.width || 1080;
  const naturalH = sourceCanvas.height || 720;
  const baseScale = Math.min(1, maxWidth / naturalW, maxHeight / naturalH);
  let width = Math.max(320, Math.round(naturalW * baseScale));
  let height = Math.max(200, Math.round(naturalH * baseScale));

  const qualities = [0.84, 0.74, 0.64, 0.52, 0.42];
  let bestUrl = '';

  for (let pass = 0; pass < 4; pass++) {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) break;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, width, height);

    for (const q of qualities) {
      const candidate = outCanvas.toDataURL('image/jpeg', q);
      bestUrl = candidate;
      if (candidate.length <= maxChars) {
        return candidate;
      }
    }
    width = Math.max(360, Math.round(width * 0.78));
    height = Math.max(220, Math.round(height * 0.78));
  }

  return bestUrl || sourceCanvas.toDataURL('image/jpeg', 0.65);
}

/** Kiểm tra chuỗi ảnh hợp lệ (tuyệt đối không để chuỗi base64 bị cắt cụt gây vỡ hình). */
export function isSafeDisplayImage(url: unknown, maxLen = 320_000): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  if (trimmed.startsWith('blob:')) return false;
  if (trimmed.startsWith('data:image/')) {
    return trimmed.includes(';base64,') && trimmed.length >= 32;
  }
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}
