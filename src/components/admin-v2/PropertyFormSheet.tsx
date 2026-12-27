import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Cloud, CloudOff, ImagePlus, Loader2 } from 'lucide-react';
import { compressProjectImage } from '../../lib/imageCompress';
import type { InvestmentProjectInput } from '../../types';
import type { AppLanguage, PropertyItem, PropertyType } from './types';
import { COPY, PROPERTY_IMAGE_PRESETS } from './i18n';
import { formatCompactVnd, propertyTypeToBrand } from './vinclubAdapter';
import { BottomSheet } from './BottomSheet';

interface PropertyFormSheetProps {
  open: boolean;
  initialProperty: PropertyItem | null;
  onClose: () => void;
  onSave: (
    payload: InvestmentProjectInput,
    options: { existingId?: string; featured: boolean },
  ) => Promise<void> | void;
  isFirebaseAdmin?: boolean;
  onConnectGoogleAdmin?: () => Promise<void> | void;
  language: AppLanguage;
}

function parseVndDigits(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.min(1_000_000_000_000, Math.round(parsed)) : 0;
}

function formatVndInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isFinite(num)) return '';
  return num.toLocaleString('vi-VN');
}

function parseDecimalInput(raw: string): number {
  const normalized = raw.trim().replace(',', '.').replace(/[^0-9.]/g, '');
  if (!normalized) return NaN;
  const parts = normalized.split('.');
  const clean = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
  return parseFloat(clean);
}

function formatRateInput(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return String(rounded).replace('.', ',');
}

function sanitizeDecimalTyping(raw: string): string {
  const filtered = raw.replace(/[^0-9.,]/g, '');
  let hasSep = false;
  let out = '';
  for (const ch of filtered) {
    if (ch === '.' || ch === ',') {
      if (hasSep) continue;
      hasSep = true;
      out += ch;
    } else {
      out += ch;
    }
  }
  return out.slice(0, 8);
}

function sanitizeIntTyping(raw: string, maxLen: number): string {
  return raw.replace(/\D/g, '').slice(0, maxLen);
}

export function PropertyFormSheet({
  open,
  initialProperty,
  onClose,
  onSave,
  isFirebaseAdmin = true,
  onConnectGoogleAdmin,
  language,
}: PropertyFormSheetProps) {
  const t = COPY[language];
  const isVi = language === 'vi';

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PropertyType>('house');
  const [address, setAddress] = useState('');
  const [scaleText, setScaleText] = useState('');
  const [minInvestmentText, setMinInvestmentText] = useState('10.000.000');
  const [maxInvestmentText, setMaxInvestmentText] = useState('1.000.000.000');
  const [profitRateText, setProfitRateText] = useState('18');
  const [durationMinutesText, setDurationMinutesText] = useState('10');
  const [progressPercentText, setProgressPercentText] = useState('45');
  const [isOpen, setIsOpen] = useState(true);
  const [featured, setFeatured] = useState(true);
  const [imageUrl, setImageUrl] = useState(PROPERTY_IMAGE_PRESETS[0].url);
  const [notes, setNotes] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);
  const errorBoxRef = useRef<HTMLDivElement>(null);

  const parsedMinVnd = parseVndDigits(minInvestmentText);
  const parsedMaxVnd = parseVndDigits(maxInvestmentText);
  const parsedProgress = Math.max(1, Math.min(100, Number(progressPercentText) || 1));

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setUploadingImage(true);
    try {
      const compressed = await compressProjectImage(file, {
        maxWidth: 1200,
        maxHeight: 860,
        maxChars: 210_000,
      });
      setImageUrl(compressed.dataUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể nén ảnh dự án. Vui lòng chọn ảnh khác.',
      );
    } finally {
      setUploadingImage(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (initialProperty) {
      const vc = initialProperty.vinclub;
      const minVal = vc?.minInvestmentRaw ?? initialProperty.price;
      const maxVal = vc?.maxInvestmentRaw ?? Math.max(minVal * 100, 100_000_000);
      const rateVal = vc?.profitRateNum ?? initialProperty.beds ?? 15;
      const durVal = vc?.durationMinutes ?? initialProperty.sqft ?? 10;
      const progVal = vc?.progressPercent ?? initialProperty.baths ?? 45;

      setTitle(initialProperty.title);
      setCategory(initialProperty.category);
      setAddress(initialProperty.address);
      setScaleText(vc?.scaleText || 'Quy mô chuẩn hệ sinh thái VinGroup');
      setMinInvestmentText(Math.max(0, Math.round(minVal)).toLocaleString('vi-VN'));
      setMaxInvestmentText(Math.max(0, Math.round(maxVal)).toLocaleString('vi-VN'));
      setProfitRateText(formatRateInput(rateVal));
      setDurationMinutesText(String(Math.max(1, Math.round(durVal))));
      setProgressPercentText(String(Math.max(1, Math.min(100, Math.round(progVal)))));
      setIsOpen(vc ? vc.isOpen : initialProperty.status === 'active');
      setFeatured(initialProperty.featured);
      setImageUrl(initialProperty.imageUrl);
      setNotes(initialProperty.notes);
    } else {
      setTitle('');
      setCategory('house');
      setAddress('TP. Hồ Chí Minh / Hà Nội');
      setScaleText('Gói đầu tư sinh lời ưu đãi VinClub');
      setMinInvestmentText((10_000_000).toLocaleString('vi-VN'));
      setMaxInvestmentText((1_000_000_000).toLocaleString('vi-VN'));
      setProfitRateText('18');
      setDurationMinutesText('10');
      setProgressPercentText('35');
      setIsOpen(true);
      setFeatured(true);
      setImageUrl(PROPERTY_IMAGE_PRESETS[0].url);
      setNotes('');
    }
  }, [open, initialProperty]);

  useEffect(() => {
    if (errorMsg && errorBoxRef.current) {
      errorBoxRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [errorMsg]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploadingImage) return;
    const cleanTitle = title.trim();
    const cleanAddress = address.trim() || 'Hệ sinh thái VinGroup';
    const cleanScale = scaleText.trim() || 'Gói đầu tư ưu đãi VinClub';
    const cleanRate = parseDecimalInput(profitRateText);
    const cleanMinutes = Number(durationMinutesText.replace(/\D/g, ''));
    const cleanProgress = Number(progressPercentText.replace(/\D/g, ''));
    const cleanMin = parseVndDigits(minInvestmentText);
    const cleanMax = parseVndDigits(maxInvestmentText);

    if (!cleanTitle) {
      setErrorMsg(isVi ? 'Vui lòng nhập tên gói dự án.' : 'Please enter project title.');
      return;
    }
    if (!Number.isFinite(cleanRate) || cleanRate <= 0 || cleanRate > 1000) {
      setErrorMsg(
        isVi
          ? 'Tỷ lệ lợi nhuận (%) phải lớn hơn 0 và không quá 1.000%.'
          : 'Profit rate must be between 0.01 and 1000%.',
      );
      return;
    }
    if (!Number.isFinite(cleanMinutes) || cleanMinutes < 1 || cleanMinutes > 525_600) {
      setErrorMsg(
        isVi
          ? 'Kỳ hạn (phút) phải là số nguyên từ 1 đến 525.600 phút.'
          : 'Duration (minutes) must be between 1 and 525,600.',
      );
      return;
    }
    if (!Number.isFinite(cleanProgress) || cleanProgress < 1 || cleanProgress > 100) {
      setErrorMsg(
        isVi ? 'Tiến độ (%) phải từ 1 đến 100.' : 'Progress (%) must be between 1 and 100.',
      );
      return;
    }
    if (!Number.isFinite(cleanMin) || cleanMin <= 0) {
      setErrorMsg(
        isVi
          ? 'Vốn tối thiểu (VNĐ) phải lớn hơn 0.'
          : 'Minimum investment (VND) must be greater than 0.',
      );
      return;
    }
    const resolvedMax = cleanMax > 0 ? cleanMax : Math.max(cleanMin * 100, cleanMin);
    if (resolvedMax < cleanMin) {
      setErrorMsg(
        isVi
          ? 'Vốn tối đa (VNĐ) phải lớn hơn hoặc bằng vốn tối thiểu.'
          : 'Maximum investment must be greater than or equal to minimum investment.',
      );
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const roundedRate = Math.round(cleanRate * 100) / 100;
      const roundedMinutes = Math.round(cleanMinutes);
      await onSave(
        {
          brand: propertyTypeToBrand(category),
          name: cleanTitle,
          location: cleanAddress,
          scaleText: cleanScale,
          profitRateNum: roundedRate,
          durationMinutes: roundedMinutes,
          durationDays: roundedMinutes,
          minInvestmentRaw: cleanMin,
          maxInvestmentRaw: resolvedMax,
          isOpen,
          description: notes.trim() || `${cleanTitle} — gói đầu tư ưu đãi dành cho hội viên VinClub.`,
          image: imageUrl,
          progressPercent: Math.max(1, Math.min(100, Math.round(cleanProgress))),
        },
        {
          existingId: initialProperty?.id,
          featured,
        },
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu gói dự án.');
    } finally {
      setSubmitting(false);
    }
  };

  const categories: PropertyType[] = ['house', 'apartment', 'office', 'land'];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={initialProperty ? t.editProperty : t.addProperty}
      subtitle={
        isFirebaseAdmin
          ? isVi
            ? 'Lưu trực tiếp vào Firestore & đồng bộ ngay tới ứng dụng hội viên'
            : 'Saves live to Firestore and syncs immediately to member app'
          : isVi
            ? 'Đang ở chế độ nội bộ — kết nối Google Admin để đồng bộ mọi máy'
            : 'Local admin mode — connect Google Admin to sync across devices'
      }
      maxWidthClass="md:max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {!isFirebaseAdmin && (
          <div className="rounded-2xl bg-amber-500/15 border border-amber-400/35 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <CloudOff className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <p className="text-[11.5px] leading-relaxed text-amber-100">
                {isVi
                  ? 'Chưa kết nối Google Admin: thay đổi chỉ lưu trên trình duyệt này. Kết nối Google Admin để đồng bộ trực tiếp tới tất cả điện thoại hội viên.'
                  : 'Google Admin not connected: edits only save locally. Connect Google Admin to sync to all member devices.'}
              </p>
            </div>
            {onConnectGoogleAdmin && (
              <button
                type="button"
                disabled={connectingGoogle}
                onClick={async () => {
                  setConnectingGoogle(true);
                  try {
                    await onConnectGoogleAdmin();
                  } finally {
                    setConnectingGoogle(false);
                  }
                }}
                className="min-h-[36px] px-3 rounded-xl bg-[#1BB97D] hover:bg-[#22CE8C] text-[#0E1726] text-[11.5px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>{connectingGoogle ? 'Đang kết nối...' : 'Kết nối Google Admin'}</span>
              </button>
            )}
          </div>
        )}

        {errorMsg && (
          <div
            ref={errorBoxRef}
            role="alert"
            className="flex items-start gap-2 rounded-2xl bg-[#F46B5B]/15 border border-[#F46B5B]/45 px-4 py-3 text-xs text-[#FFD1CB]"
          >
            <AlertCircle className="w-4 h-4 text-[#F46B5B] shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Photo Selector + Compressed Upload */}
        <div>
          <input
            ref={imageUploadRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleUploadImage(e)}
            className="hidden"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold text-slate-300 mb-2">
            {isVi ? 'Ảnh đại diện gói dự án (tự nén chuẩn Firestore)' : 'Project Photo'}
          </p>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 touch-pan-x">
            <button
              type="button"
              disabled={uploadingImage}
              onClick={() => imageUploadRef.current?.click()}
              className="w-24 h-16 rounded-2xl border border-dashed border-white/25 bg-[#272846] hover:bg-[#31335A] text-slate-200 flex flex-col items-center justify-center gap-1 shrink-0 cursor-pointer transition-colors"
            >
              {uploadingImage ? (
                <Loader2 className="w-4 h-4 text-[#38BDF8] animate-spin" />
              ) : (
                <ImagePlus className="w-4 h-4 text-[#38BDF8]" />
              )}
              <span className="text-[10px] font-semibold">
                {uploadingImage ? 'Đang nén...' : isVi ? 'Tải ảnh lên' : 'Upload'}
              </span>
            </button>
            {!PROPERTY_IMAGE_PRESETS.some((p) => p.url === imageUrl) && imageUrl && (
              <div className="relative w-24 h-16 rounded-2xl overflow-hidden shrink-0 ring-2 ring-[#584CF4]">
                <img
                  src={imageUrl}
                  alt={isVi ? 'Ảnh dự án hiện tại' : 'Current photo'}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            {PROPERTY_IMAGE_PRESETS.map((preset) => {
              const selected = imageUrl === preset.url;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setImageUrl(preset.url)}
                  className={`relative w-24 h-16 rounded-2xl overflow-hidden shrink-0 cursor-pointer transition-all ${
                    selected ? 'ring-2 ring-[#584CF4] scale-[1.02]' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Category / Brand Tabs */}
        <div>
          <p className="text-xs font-semibold text-slate-300 mb-1.5">
            {isVi ? 'Phân loại thương hiệu (4 kênh đồng bộ)' : 'Brand Category'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[44px] px-2 rounded-2xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                    active
                      ? 'bg-[#F46B5B] text-white'
                      : 'bg-[#272846] text-slate-300 hover:bg-[#31335A]'
                  }`}
                >
                  {t.categories[cat]} · {propertyTypeToBrand(cat)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {isVi ? 'Tên gói dự án' : 'Project Title'}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={isVi ? 'VD: Vinhomes Ocean Park 3...' : 'Project title...'}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#272846] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {isVi ? 'Địa điểm / Khu vực' : 'Location'}
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="TP. Thủ Đức, TP. Hồ Chí Minh"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#272846] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            {isVi ? 'Quy mô / Mô tả ngắn' : 'Project Scale'}
          </label>
          <input
            type="text"
            value={scaleText}
            onChange={(e) => setScaleText(e.target.value)}
            placeholder="271 ha · Đại đô thị thông minh"
            className="w-full min-h-[46px] px-4 rounded-2xl bg-[#272846] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
          />
        </div>

        {/* Profit Rate % & Duration (Minutes) & Progress % */}
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {isVi ? 'Lợi nhuận (%)' : 'Profit (%)'}
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={profitRateText}
              onChange={(e) => {
                setProfitRateText(sanitizeDecimalTyping(e.target.value));
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="6,8"
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {isVi ? 'Kỳ hạn (phút)' : 'Duration (min)'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={durationMinutesText}
              onChange={(e) => {
                setDurationMinutesText(sanitizeIntTyping(e.target.value, 6));
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="12"
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {isVi ? 'Tiến độ (%)' : 'Progress (%)'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={progressPercentText}
              onChange={(e) => {
                const digits = sanitizeIntTyping(e.target.value, 3);
                if (!digits) {
                  setProgressPercentText('');
                } else {
                  setProgressPercentText(String(Math.min(100, Number(digits))));
                }
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="42"
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
        </div>

        {/* Quick Progress Slider */}
        <div className="rounded-2xl bg-[#272846]/70 px-4 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1.5">
            <span>{isVi ? 'Thanh kéo tiến độ nhanh' : 'Quick progress slider'}</span>
            <span className="font-mono font-bold text-[#38BDF8] tabular-nums">
              {parsedProgress}%
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={parsedProgress}
            onChange={(e) => setProgressPercentText(e.target.value)}
            aria-label={isVi ? 'Thanh kéo tiến độ dự án' : 'Project progress slider'}
            className="w-full accent-[#584CF4] cursor-pointer"
          />
        </div>

        {/* Min & Max Investment (VND) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                {isVi ? 'Vốn tối thiểu (VNĐ)' : 'Min Investment (VND)'}
              </label>
              {parsedMinVnd > 0 && (
                <span className="text-[11px] font-mono font-semibold text-[#1BB97D] tabular-nums">
                  {formatCompactVnd(parsedMinVnd)}
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              value={minInvestmentText}
              onChange={(e) => {
                setMinInvestmentText(formatVndInput(e.target.value));
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="100.000.000"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label className="block text-xs font-semibold text-slate-300">
                {isVi ? 'Vốn tối đa (VNĐ)' : 'Max Investment (VND)'}
              </label>
              {parsedMaxVnd > 0 && (
                <span className="text-[11px] font-mono font-semibold text-[#7D74FF] tabular-nums">
                  {formatCompactVnd(parsedMaxVnd)}
                </span>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              value={maxInvestmentText}
              onChange={(e) => {
                setMaxInvestmentText(formatVndInput(e.target.value));
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="10.000.000.000"
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
        </div>

        {/* Toggles: Open Now & Featured */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#272846] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-white">
                {isVi ? 'Mở đầu tư ngay' : 'Open Package'}
              </p>
              <p className="text-[11px] text-slate-400">
                {isVi ? 'Cho phép hội viên tham gia ngay' : 'Allow members to invest'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isOpen}
              onClick={() => setIsOpen((prev) => !prev)}
              className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                isOpen ? 'bg-[#1BB97D]' : 'bg-[#393B66]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  isOpen ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#272846] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-white">
                {isVi ? 'Ghim nổi bật' : 'Pin Featured'}
              </p>
              <p className="text-[11px] text-slate-400">
                {isVi ? 'Ưu tiên trên trang chủ Admin' : 'Highlight on dashboard'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={featured}
              onClick={() => setFeatured((prev) => !prev)}
              className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                featured ? 'bg-[#584CF4]' : 'bg-[#393B66]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  featured ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            {isVi ? 'Mô tả chi tiết gói dự án' : 'Description'}
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              isVi
                ? 'Thông tin chi tiết về chính sách sinh lời, pháp lý, thanh toán gốc & lãi...'
                : 'Project description and terms...'
            }
            className="w-full p-3.5 rounded-2xl bg-[#272846] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
          />
        </div>

        {/* Sticky Submit Bar so Save is always reachable on mobile */}
        <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-2 bg-gradient-to-t from-[#21223B] via-[#21223B] to-[#21223B]/80 backdrop-blur-xs">
          <button
            type="submit"
            disabled={submitting || uploadingImage}
            className="w-full min-h-[48px] rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] disabled:opacity-60 active:scale-[0.99] text-white text-sm font-bold shadow-lg shadow-[#584CF4]/25 cursor-pointer touch-manipulation"
          >
            {submitting
              ? isVi
                ? 'Đang lưu & đồng bộ...'
                : 'Saving...'
              : initialProperty
                ? isVi
                  ? 'Lưu thay đổi gói dự án'
                  : 'Save Changes'
                : isVi
                  ? 'Tạo & mở gói dự án mới'
                  : 'Publish Project'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
