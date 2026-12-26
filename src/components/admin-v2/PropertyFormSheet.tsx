import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import { compressProjectImage } from '../../lib/imageCompress';
import type { InvestmentProjectInput } from '../../types';
import type { AppLanguage, PropertyItem, PropertyType } from './types';
import { COPY, PROPERTY_IMAGE_PRESETS } from './i18n';
import { propertyTypeToBrand } from './vinclubAdapter';
import { BottomSheet } from './BottomSheet';

interface PropertyFormSheetProps {
  open: boolean;
  initialProperty: PropertyItem | null;
  onClose: () => void;
  onSave: (
    payload: InvestmentProjectInput,
    options: { existingId?: string; featured: boolean },
  ) => Promise<void> | void;
  language: AppLanguage;
}

export function PropertyFormSheet({
  open,
  initialProperty,
  onClose,
  onSave,
  language,
}: PropertyFormSheetProps) {
  const t = COPY[language];
  const isVi = language === 'vi';

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PropertyType>('house');
  const [address, setAddress] = useState('');
  const [scaleText, setScaleText] = useState('');
  const [minInvestmentRaw, setMinInvestmentRaw] = useState(10_000_000);
  const [maxInvestmentRaw, setMaxInvestmentRaw] = useState(1_000_000_000);
  const [profitRateNum, setProfitRateNum] = useState(18);
  const [durationMinutes, setDurationMinutes] = useState(10);
  const [progressPercent, setProgressPercent] = useState(45);
  const [isOpen, setIsOpen] = useState(true);
  const [featured, setFeatured] = useState(true);
  const [imageUrl, setImageUrl] = useState(PROPERTY_IMAGE_PRESETS[0].url);
  const [notes, setNotes] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const imageUploadRef = useRef<HTMLInputElement>(null);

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
      setTitle(initialProperty.title);
      setCategory(initialProperty.category);
      setAddress(initialProperty.address);
      setScaleText(vc?.scaleText || 'Quy mô chuẩn hệ sinh thái VinGroup');
      setMinInvestmentRaw(vc?.minInvestmentRaw ?? initialProperty.price);
      setMaxInvestmentRaw(vc?.maxInvestmentRaw ?? Math.max(initialProperty.price * 100, 100_000_000));
      setProfitRateNum(vc?.profitRateNum ?? initialProperty.beds ?? 15);
      setDurationMinutes(vc?.durationMinutes ?? initialProperty.sqft ?? 10);
      setProgressPercent(vc?.progressPercent ?? initialProperty.baths ?? 45);
      setIsOpen(vc ? vc.isOpen : initialProperty.status === 'active');
      setFeatured(initialProperty.featured);
      setImageUrl(initialProperty.imageUrl);
      setNotes(initialProperty.notes);
    } else {
      setTitle('');
      setCategory('house');
      setAddress('TP. Hồ Chí Minh / Hà Nội');
      setScaleText('Gói đầu tư sinh lời ưu đãi VinClub');
      setMinInvestmentRaw(10_000_000);
      setMaxInvestmentRaw(1_000_000_000);
      setProfitRateNum(18);
      setDurationMinutes(10);
      setProgressPercent(35);
      setIsOpen(true);
      setFeatured(true);
      setImageUrl(PROPERTY_IMAGE_PRESETS[0].url);
      setNotes('');
    }
  }, [open, initialProperty]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploadingImage) return;
    const cleanTitle = title.trim();
    const cleanAddress = address.trim() || 'Hệ sinh thái VinGroup';
    const cleanScale = scaleText.trim() || 'Gói đầu tư ưu đãi VinClub';
    const cleanMin = Math.max(100_000, Math.round(Number(minInvestmentRaw) || 0));
    const cleanMax = Math.max(cleanMin, Math.round(Number(maxInvestmentRaw) || cleanMin * 100));
    const cleanRate = Number(profitRateNum);
    const cleanMinutes = Math.max(1, Math.round(Number(durationMinutes) || 10));

    if (!cleanTitle) {
      setErrorMsg(isVi ? 'Vui lòng nhập tên dự án.' : 'Please enter project title.');
      return;
    }
    if (!Number.isFinite(cleanRate) || cleanRate <= 0) {
      setErrorMsg(isVi ? 'Tỷ lệ lợi nhuận (%) phải lớn hơn 0.' : 'Profit rate must be > 0.');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onSave(
        {
          brand: propertyTypeToBrand(category),
          name: cleanTitle,
          location: cleanAddress,
          scaleText: cleanScale,
          profitRateNum: cleanRate,
          durationMinutes: cleanMinutes,
          durationDays: cleanMinutes,
          minInvestmentRaw: cleanMin,
          maxInvestmentRaw: cleanMax,
          isOpen,
          description: notes.trim() || `${cleanTitle} — gói đầu tư ưu đãi dành cho hội viên VinClub.`,
          image: imageUrl,
          progressPercent: Math.max(1, Math.min(100, Math.round(progressPercent || 35))),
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
        isVi
          ? 'Lưu trực tiếp vào Firestore & đồng bộ ngay tới ứng dụng hội viên'
          : 'Saves live to Firestore and syncs immediately to member app'
      }
      maxWidthClass="md:max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="rounded-2xl bg-[#F46B5B]/15 border border-[#F46B5B]/40 px-4 py-2.5 text-xs text-[#FFD1CB]">
            {errorMsg}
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
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
              required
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
              type="number"
              min={0.1}
              max={1000}
              step={0.5}
              value={profitRateNum}
              onChange={(e) => setProfitRateNum(Number(e.target.value))}
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {isVi ? 'Kỳ hạn (phút)' : 'Duration (min)'}
            </label>
            <input
              type="number"
              min={1}
              max={525600}
              step={1}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {isVi ? 'Tiến độ (%)' : 'Progress (%)'}
            </label>
            <input
              type="number"
              min={1}
              max={100}
              step={1}
              value={progressPercent}
              onChange={(e) => setProgressPercent(Number(e.target.value))}
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
        </div>

        {/* Min & Max Investment (VND) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {isVi ? 'Vốn tối thiểu (VNĐ)' : 'Min Investment (VND)'}
            </label>
            <input
              type="number"
              min={100000}
              step={1000000}
              value={minInvestmentRaw}
              onChange={(e) => setMinInvestmentRaw(Number(e.target.value))}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              {isVi ? 'Vốn tối đa (VNĐ)' : 'Max Investment (VND)'}
            </label>
            <input
              type="number"
              min={100000}
              step={5000000}
              value={maxInvestmentRaw}
              onChange={(e) => setMaxInvestmentRaw(Number(e.target.value))}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#272846] text-sm font-mono tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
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
      </form>
    </BottomSheet>
  );
}
