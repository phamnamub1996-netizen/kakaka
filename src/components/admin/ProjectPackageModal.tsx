import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Compass,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getDefaultImageForBrand, parseProfitRateNum } from '../../data/projects';
import { formatVnd } from '../../lib/format';
import { compressProjectImage } from '../../lib/imageCompress';
import type { InvestmentBrand, InvestmentProject, InvestmentProjectInput } from '../../types';

type EditableBrand = InvestmentBrand;

const BRAND_OPTIONS: EditableBrand[] = ['Vinhomes', 'VinFast', 'Vinpearl', 'Quỹ VinGroup'];

function parsePositiveVnd(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  return Number(digits);
}

function formatNumberInput(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('vi-VN');
}

function parseRateInput(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

interface ProjectFormModalProps {
  mode: 'create' | 'edit';
  initialProject?: InvestmentProject | null;
  onClose: () => void;
  onSubmit: (
    input: InvestmentProjectInput,
  ) => Promise<{ ok: boolean; synced: boolean; error?: string }>;
}

export function ProjectFormModal({
  mode,
  initialProject,
  onClose,
  onSubmit,
}: ProjectFormModalProps) {
  const isEdit = mode === 'edit' && Boolean(initialProject);
  const initialBrand: EditableBrand =
    initialProject &&
    (initialProject.brand === 'Vinhomes' ||
      initialProject.brand === 'VinFast' ||
      initialProject.brand === 'Vinpearl' ||
      initialProject.brand === 'Quỹ VinGroup')
      ? initialProject.brand
      : 'Vinhomes';

  const [brand, setBrand] = useState<EditableBrand>(initialBrand);
  const [name, setName] = useState(initialProject?.name ?? '');
  const [location, setLocation] = useState(initialProject?.location ?? '');
  const [scaleText, setScaleText] = useState(initialProject?.scaleText ?? '');
  const [profitRateInput, setProfitRateInput] = useState(() => {
    if (!initialProject) return '5.2';
    const num = initialProject.profitRateNum ?? parseProfitRateNum(initialProject.profitRate);
    return String(num);
  });
  const [durationInput, setDurationInput] = useState(
    initialProject
      ? String(initialProject.durationMinutes ?? initialProject.durationDays)
      : '10',
  );
  const [minInvestmentInput, setMinInvestmentInput] = useState(
    initialProject ? initialProject.minInvestmentRaw.toLocaleString('vi-VN') : '30.000.000',
  );
  const [maxInvestmentInput, setMaxInvestmentInput] = useState(
    initialProject?.maxInvestmentRaw
      ? initialProject.maxInvestmentRaw.toLocaleString('vi-VN')
      : '',
  );
  const [progressInput, setProgressInput] = useState(
    initialProject ? String(initialProject.progressPercent) : '45',
  );
  const [isOpen, setIsOpen] = useState(initialProject ? initialProject.isOpen !== false : true);
  const [description, setDescription] = useState(initialProject?.description ?? '');

  const [imageUrl, setImageUrl] = useState(
    initialProject?.image ?? getDefaultImageForBrand(initialBrand),
  );
  const [hasCustomCardImage, setHasCustomCardImage] = useState(Boolean(initialProject?.image));
  const [panoramaUrl, setPanoramaUrl] = useState(initialProject?.panoramaImage ?? '');

  const [cardImageMeta, setCardImageMeta] = useState<string | null>(null);
  const [panoImageMeta, setPanoImageMeta] = useState<string | null>(null);
  const [compressingTarget, setCompressingTarget] = useState<'card' | 'panorama' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cardFileRef = useRef<HTMLInputElement>(null);
  const panoFileRef = useRef<HTMLInputElement>(null);

  const handleBrandChange = (nextBrand: EditableBrand) => {
    setBrand(nextBrand);
    if (!isEdit && !hasCustomCardImage) {
      setImageUrl(getDefaultImageForBrand(nextBrand));
    }
  };

  const handleUploadImage = async (
    event: ChangeEvent<HTMLInputElement>,
    target: 'card' | 'panorama',
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    setCompressingTarget(target);
    try {
      const result = await compressProjectImage(file, {
        maxWidth: target === 'panorama' ? 1440 : 1280,
        maxHeight: target === 'panorama' ? 810 : 720,
        maxChars: 240_000,
      });
      const meta = `Đã nén ${result.originalSizeKb} KB → ${result.compressedSizeKb} KB (${result.width}×${result.height})`;
      if (target === 'card') {
        setImageUrl(result.dataUrl);
        setHasCustomCardImage(true);
        setCardImageMeta(meta);
      } else {
        setPanoramaUrl(result.dataUrl);
        setPanoImageMeta(meta);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xử lý ảnh tải lên.');
    } finally {
      setCompressingTarget(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanName = name.trim();
    const cleanLocation = location.trim();
    const cleanScale = scaleText.trim();
    const rateNum = parseRateInput(profitRateInput);
    const minutes = Math.round(Number(durationInput.replace(/\D/g, '')));
    const minVnd = parsePositiveVnd(minInvestmentInput);
    const maxVnd = maxInvestmentInput.trim() ? parsePositiveVnd(maxInvestmentInput) : 0;
    const progress = Math.max(1, Math.min(100, Math.round(Number(progressInput) || 45)));

    if (!cleanName) {
      setErrorMsg('Vui lòng nhập Tên dự án.');
      return;
    }
    if (!cleanLocation) {
      setErrorMsg('Vui lòng nhập Khu vực / Địa điểm.');
      return;
    }
    if (!cleanScale) {
      setErrorMsg('Vui lòng nhập Quy mô dự án (ví dụ: 6.220 ha).');
      return;
    }
    if (!Number.isFinite(rateNum) || rateNum <= 0 || rateNum > 1000) {
      setErrorMsg('Lợi nhuận / lãi suất (%) phải là số lớn hơn 0.');
      return;
    }
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 525_600) {
      setErrorMsg('Kỳ hạn (phút) phải từ 1 đến 525.600 phút.');
      return;
    }
    if (!Number.isFinite(minVnd) || minVnd <= 0) {
      setErrorMsg('Số tiền tối thiểu đầu tư (VNĐ) phải lớn hơn 0.');
      return;
    }
    if (maxVnd > 0 && maxVnd < minVnd) {
      setErrorMsg('Số tiền tối đa phải lớn hơn hoặc bằng số tiền đầu tư tối thiểu.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmit({
        brand,
        name: cleanName,
        location: cleanLocation,
        scaleText: cleanScale,
        profitRateNum: rateNum,
        durationMinutes: minutes,
        durationDays: minutes,
        minInvestmentRaw: minVnd,
        maxInvestmentRaw: maxVnd > 0 ? maxVnd : undefined,
        progressPercent: progress,
        isOpen,
        description: description.trim(),
        image: imageUrl || getDefaultImageForBrand(brand),
        panoramaImage: panoramaUrl.trim() || undefined,
      });

      if (!result.ok) {
        setErrorMsg(result.error || 'Không thể lưu gói dự án. Vui lòng thử lại.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Chỉnh sửa gói dự án' : 'Thêm gói dự án mới'}
      className="fixed inset-0 z-80 flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-5"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-w-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-[#083a56] to-[#077d8e] px-5 py-4 text-white">
          <div className="min-w-0">
            <p className="text-[11.5px] font-medium text-[#d7f3f6]">
              VinClub Admin · Đồng bộ Firebase Firestore
            </p>
            <h2 className="truncate text-[16.5px] font-bold">
              {isEdit ? 'Chỉnh sửa gói dự án đầu tư' : 'Thêm gói dự án mới'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng biểu mẫu"
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/15 text-white transition hover:bg-white/25"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-5 text-[13px]">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] font-medium text-red-700"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Thương hiệu & Trạng thái */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700">
                Thương hiệu <span className="text-red-500">*</span>
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {BRAND_OPTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => handleBrandChange(item)}
                    className={`h-9 rounded-lg border text-[12.5px] font-semibold transition ${
                      brand === item
                        ? 'border-[#077d8e] bg-[#d7f3f6] text-[#083a56]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-slate-700">
                Trạng thái mở gói
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsOpen(true)}
                  className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border text-[12.5px] font-semibold transition ${
                    isOpen
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {isOpen && <Check size={14} />}
                  <span>Đang mở</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border text-[12.5px] font-semibold transition ${
                    !isOpen
                      ? 'border-red-600 bg-red-50 text-red-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {!isOpen && <Check size={14} />}
                  <span>Tạm đóng</span>
                </button>
              </div>
            </div>
          </div>

          {/* Tên dự án */}
          <div>
            <label htmlFor="proj-name" className="block text-[12px] font-semibold text-slate-700">
              Tên dự án <span className="text-red-500">*</span>
            </label>
            <input
              id="proj-name"
              type="text"
              required
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Vinhomes Global Gate Hạ Long / Vinhomes Hạ Long Xanh (Quảng Ninh)"
              className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] outline-none focus:border-[#077d8e]"
            />
          </div>

          {/* Khu vực & Quy mô */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="proj-location"
                className="block text-[12px] font-semibold text-slate-700"
              >
                Khu vực / Địa điểm <span className="text-red-500">*</span>
              </label>
              <input
                id="proj-location"
                type="text"
                required
                maxLength={120}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="VD: Quảng Ninh, Hà Nội, TP. Hồ Chí Minh..."
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] outline-none focus:border-[#077d8e]"
              />
            </div>

            <div>
              <label
                htmlFor="proj-scale"
                className="block text-[12px] font-semibold text-slate-700"
              >
                Quy mô <span className="text-red-500">*</span>
              </label>
              <input
                id="proj-scale"
                type="text"
                required
                maxLength={120}
                value={scaleText}
                onChange={(e) => setScaleText(e.target.value)}
                placeholder="VD: Quy mô 6.220 ha hoặc 150.000 cổng sạc"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] outline-none focus:border-[#077d8e]"
              />
            </div>
          </div>

          {/* Lợi nhuận %, Kỳ hạn phút, Tiến độ % */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <label htmlFor="proj-rate" className="block text-[12px] font-semibold text-slate-700">
                Lợi nhuận / Lãi suất (%) <span className="text-red-500">*</span>
              </label>
              <input
                id="proj-rate"
                type="text"
                inputMode="decimal"
                required
                value={profitRateInput}
                onChange={(e) => setProfitRateInput(e.target.value.replace(/[^0-9.,]/g, ''))}
                placeholder="VD: 5.2"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-[14px] font-bold text-[#077d8e] tabular-nums outline-none focus:border-[#077d8e]"
              />
            </div>

            <div>
              <label htmlFor="proj-minutes" className="block text-[12px] font-semibold text-slate-700">
                Kỳ hạn (phút) <span className="text-red-500">*</span>
              </label>
              <input
                id="proj-minutes"
                type="text"
                inputMode="numeric"
                required
                value={durationInput}
                onChange={(e) => setDurationInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="VD: 10"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-[14px] font-semibold text-slate-900 tabular-nums outline-none focus:border-[#077d8e]"
              />
            </div>

            <div>
              <label
                htmlFor="proj-progress"
                className="block text-[12px] font-semibold text-slate-700"
              >
                Tiến độ góp vốn (%)
              </label>
              <input
                id="proj-progress"
                type="number"
                min={1}
                max={100}
                value={progressInput}
                onChange={(e) => setProgressInput(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-[14px] font-semibold text-slate-900 tabular-nums outline-none focus:border-[#077d8e]"
              />
            </div>
          </div>

          {/* Số tiền tối thiểu & tối đa */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="proj-min" className="block text-[12px] font-semibold text-slate-700">
                Số tiền tối thiểu đầu tư (VNĐ) <span className="text-red-500">*</span>
              </label>
              <input
                id="proj-min"
                type="text"
                inputMode="numeric"
                required
                value={minInvestmentInput}
                onChange={(e) => setMinInvestmentInput(formatNumberInput(e.target.value))}
                placeholder="VD: 30.000.000"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-[14px] font-bold text-slate-900 tabular-nums outline-none focus:border-[#077d8e]"
              />
            </div>

            <div>
              <label htmlFor="proj-max" className="block text-[12px] font-semibold text-slate-700">
                Số tiền tối đa (VNĐ · tùy chọn)
              </label>
              <input
                id="proj-max"
                type="text"
                inputMode="numeric"
                value={maxInvestmentInput}
                onChange={(e) => setMaxInvestmentInput(formatNumberInput(e.target.value))}
                placeholder="Để trống sẽ tự nhân 100 lần mức tối thiểu"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] font-semibold text-slate-900 tabular-nums outline-none focus:border-[#077d8e]"
              />
            </div>
          </div>

          {/* Mô tả ngắn */}
          <div>
            <label htmlFor="proj-desc" className="block text-[12px] font-semibold text-slate-700">
              Mô tả ngắn
            </label>
            <textarea
              id="proj-desc"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả tổng quan về quy mô, tiện ích nổi bật và tiềm năng sinh lời của gói dự án..."
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-[13px] outline-none focus:border-[#077d8e]"
            />
          </div>

          {/* Tải ảnh lên & Xem trước 16:9 */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {/* Ảnh đại diện / Card */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-slate-800">
                  <ImageIcon size={14} className="text-[#077d8e]" />
                  Ảnh đại diện (Card 16:9)
                </span>
                <button
                  type="button"
                  disabled={compressingTarget !== null}
                  onClick={() => cardFileRef.current?.click()}
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-[#077d8e] px-2.5 text-[11.5px] font-semibold text-white transition hover:bg-[#083a56] disabled:opacity-60"
                >
                  {compressingTarget === 'card' ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Upload size={12} />
                  )}
                  <span>Tải ảnh</span>
                </button>
                <input
                  ref={cardFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  onChange={(e) => void handleUploadImage(e, 'card')}
                  className="hidden"
                />
              </div>

              <div className="relative mt-2 aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-200">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="Xem trước ảnh đại diện dự án"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center text-[11.5px] text-slate-500">
                    Chưa chọn ảnh
                  </div>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {cardImageMeta ?? 'Tự động nén ảnh nhẹ phía client trước khi đồng bộ Firestore.'}
              </p>
            </div>

            {/* Ảnh 360° 16:9 */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-slate-800">
                  <Compass size={14} className="text-[#077d8e]" />
                  Ảnh 360° (Chi tiết 16:9)
                </span>
                <div className="flex items-center gap-1">
                  {panoramaUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPanoramaUrl('');
                        setPanoImageMeta(null);
                      }}
                      className="h-7 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      Gỡ
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={compressingTarget !== null}
                    onClick={() => panoFileRef.current?.click()}
                    className="inline-flex h-7 items-center gap-1 rounded-md bg-[#083a56] px-2.5 text-[11.5px] font-semibold text-white transition hover:bg-[#077d8e] disabled:opacity-60"
                  >
                    {compressingTarget === 'panorama' ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Upload size={12} />
                    )}
                    <span>Tải 360°</span>
                  </button>
                </div>
                <input
                  ref={panoFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                  onChange={(e) => void handleUploadImage(e, 'panorama')}
                  className="hidden"
                />
              </div>

              <div className="relative mt-2 aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-200">
                {panoramaUrl || imageUrl ? (
                  <>
                    <img
                      src={panoramaUrl || imageUrl}
                      alt="Xem trước ảnh 360 độ dự án"
                      className={`h-full w-full object-cover ${panoramaUrl ? '' : 'opacity-65'}`}
                    />
                    <span className="absolute top-2 left-2 rounded bg-[#083a56]/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                      {panoramaUrl ? '360° RIÊNG · 16:9' : 'DÙNG ẢNH ĐẠI DIỆN'}
                    </span>
                  </>
                ) : (
                  <div className="grid h-full w-full place-items-center text-[11.5px] text-slate-500">
                    Chưa có ảnh 360°
                  </div>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {panoImageMeta ??
                  'Nếu để trống, Chi tiết gói đầu tư sẽ tự động dùng ảnh đại diện.'}
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting || compressingTarget !== null}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#077d8e] px-5 text-[13px] font-semibold text-white transition hover:bg-[#083a56] disabled:opacity-60"
          >
            {submitting && <Loader2 size={15} className="animate-spin" />}
            <span>{isEdit ? 'Lưu thay đổi' : 'Tạo gói dự án'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

interface ProjectImageReplaceModalProps {
  project: InvestmentProject;
  onClose: () => void;
  onSave: (patch: {
    image?: string;
    panoramaImage?: string | null;
  }) => Promise<{ ok: boolean; synced: boolean; error?: string }>;
}

export function ProjectImageReplaceModal({
  project,
  onClose,
  onSave,
}: ProjectImageReplaceModalProps) {
  const [cardImage, setCardImage] = useState(project.image);
  const [panoImage, setPanoImage] = useState<string>(project.panoramaImage ?? '');
  const [clearPano, setClearPano] = useState(false);
  const [cardDirty, setCardDirty] = useState(false);
  const [panoDirty, setPanoDirty] = useState(false);
  const [cardMeta, setCardMeta] = useState<string | null>(null);
  const [panoMeta, setPanoMeta] = useState<string | null>(null);
  const [compressing, setCompressing] = useState<'card' | 'panorama' | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cardInputRef = useRef<HTMLInputElement>(null);
  const panoInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>, target: 'card' | 'panorama') => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setCompressing(target);
    try {
      const res = await compressProjectImage(file, {
        maxWidth: target === 'panorama' ? 1440 : 1280,
        maxHeight: target === 'panorama' ? 810 : 720,
        maxChars: 240_000,
      });
      const meta = `Đã nén ${res.originalSizeKb} KB → ${res.compressedSizeKb} KB (${res.width}×${res.height})`;
      if (target === 'card') {
        setCardImage(res.dataUrl);
        setCardDirty(true);
        setCardMeta(meta);
      } else {
        setPanoImage(res.dataUrl);
        setClearPano(false);
        setPanoDirty(true);
        setPanoMeta(meta);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể nén ảnh đã chọn.');
    } finally {
      setCompressing(null);
    }
  };

  const handleSave = async () => {
    if (!cardDirty && !panoDirty) {
      onClose();
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      const patch: { image?: string; panoramaImage?: string | null } = {};
      if (cardDirty) patch.image = cardImage;
      if (panoDirty) patch.panoramaImage = clearPano ? null : panoImage;
      const result = await onSave(patch);
      if (!result.ok) {
        setErrorMsg(result.error || 'Không thể lưu ảnh mới lên Firestore.');
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Thay ảnh gói dự án"
      className="fixed inset-0 z-80 flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-w-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-[#083a56] to-[#077d8e] px-5 py-4 text-white">
          <div className="min-w-0">
            <p className="text-[11.5px] font-medium text-[#d7f3f6]">
              Thay ảnh trực tiếp · Nén tự động phía client
            </p>
            <h2 className="truncate text-[15.5px] font-bold">{project.name}</h2>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/15 text-white hover:bg-white/25"
          >
            <X size={18} />
          </button>
        </div>

        <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] font-medium text-red-700"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Card Image */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-bold text-slate-900">1. Ảnh card danh sách</h3>
                <p className="text-[11.5px] text-slate-500">
                  Hiển thị trên thẻ gói đầu tư ở mục Đầu tư & Trang Admin
                </p>
              </div>
              <button
                type="button"
                disabled={compressing !== null}
                onClick={() => cardInputRef.current?.click()}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-[#077d8e] px-3 text-[12px] font-semibold text-white transition hover:bg-[#083a56] disabled:opacity-60"
              >
                {compressing === 'card' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Upload size={14} />
                )}
                <span>Chọn ảnh mới</span>
              </button>
              <input
                ref={cardInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                onChange={(e) => void handleFile(e, 'card')}
                className="hidden"
              />
            </div>

            <div className="mt-2.5 aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-200">
              <img src={cardImage} alt="Ảnh card dự án" className="h-full w-full object-cover" />
            </div>
            {cardMeta && (
              <p className="mt-1.5 text-[11.5px] font-medium text-emerald-700">{cardMeta}</p>
            )}
          </div>

          {/* 2. 360 Panorama Image */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-bold text-slate-900">
                  2. Ảnh 360° (Tỷ lệ 16:9 · Chi tiết gói đầu tư)
                </h3>
                <p className="text-[11.5px] text-slate-500">
                  Hiển thị trong khung xoay 360° khi hội viên mở Chi tiết gói đầu tư
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(panoImage || project.panoramaImage) && !clearPano && (
                  <button
                    type="button"
                    onClick={() => {
                      setPanoImage('');
                      setClearPano(true);
                      setPanoDirty(true);
                      setPanoMeta('Sẽ gỡ ảnh 360° riêng và dùng ảnh card danh sách.');
                    }}
                    className="h-8.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Dùng ảnh card
                  </button>
                )}
                <button
                  type="button"
                  disabled={compressing !== null}
                  onClick={() => panoInputRef.current?.click()}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-[#083a56] px-3 text-[12px] font-semibold text-white transition hover:bg-[#077d8e] disabled:opacity-60"
                >
                  {compressing === 'panorama' ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Compass size={14} />
                  )}
                  <span>Chọn ảnh 360°</span>
                </button>
              </div>
              <input
                ref={panoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                onChange={(e) => void handleFile(e, 'panorama')}
                className="hidden"
              />
            </div>

            <div className="relative mt-2.5 aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-200">
              <img
                src={!clearPano && panoImage ? panoImage : cardImage}
                alt="Ảnh 360 độ dự án"
                className={`h-full w-full object-cover ${!clearPano && panoImage ? '' : 'opacity-70'}`}
              />
              <span className="absolute top-2.5 left-2.5 rounded bg-[#083a56]/85 px-2 py-0.5 text-[10.5px] font-bold text-white">
                {!clearPano && panoImage ? 'ẢNH 360° RIÊNG · 16:9' : 'ĐANG DÙNG ẢNH CARD'}
              </span>
            </div>
            {panoMeta && (
              <p className="mt-1.5 text-[11.5px] font-medium text-emerald-700">{panoMeta}</p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={saving || compressing !== null}
            onClick={() => void handleSave()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#077d8e] px-5 text-[13px] font-semibold text-white transition hover:bg-[#083a56] disabled:opacity-60"
          >
            {saving && <Loader2 size={15} className="animate-spin" />}
            <span>Lưu & đồng bộ ảnh</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface ProjectDeleteModalProps {
  project: InvestmentProject;
  relatedContractCount: number;
  relatedTotalAmount: number;
  onClose: () => void;
  onConfirm: () => Promise<{ ok: boolean; synced: boolean; error?: string }>;
}

export function ProjectDeleteModal({
  project,
  relatedContractCount,
  relatedTotalAmount,
  onClose,
  onConfirm,
}: ProjectDeleteModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    setErrorMsg(null);
    setDeleting(true);
    try {
      const res = await onConfirm();
      if (!res.ok) {
        setErrorMsg(res.error || 'Không thể xóa gói dự án.');
        return;
      }
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xác nhận xóa gói dự án"
      className="fixed inset-0 z-80 flex items-end justify-center bg-black/55 p-3 sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-2xl bg-white p-5 shadow-2xl sm:max-w-md"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-red-600">
            <Trash2 size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-bold text-slate-900">Xóa gói dự án?</h2>
            <p className="mt-1 text-[13px] text-slate-600">
              Bạn có chắc chắn muốn xóa gói{' '}
              <strong className="text-slate-900">{project.name}</strong> ({project.brand} ·{' '}
              {project.location}) khỏi danh mục đầu tư không?
            </p>
          </div>
        </div>

        {relatedContractCount > 0 && (
          <div className="mt-3.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[12.5px] text-amber-900">
            <p className="flex items-center gap-1.5 font-bold text-amber-800">
              <AlertTriangle size={15} className="shrink-0" />
              <span>Cảnh báo: Đang có {relatedContractCount} hợp đồng liên quan</span>
            </p>
            <p className="mt-1 leading-relaxed">
              Tổng giá trị hợp đồng đã ký: <strong>{formatVnd(relatedTotalAmount)}</strong>. Lịch sử
              hợp đồng của hội viên vẫn được bảo toàn, nhưng gói này sẽ bị xóa khỏi Firestore và
              không còn hiển thị ở mục Đầu tư.
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            className="h-10 flex-1 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleConfirm()}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 text-[13px] font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            <span>Xác nhận xóa</span>
          </button>
        </div>
      </div>
    </div>
  );
}
