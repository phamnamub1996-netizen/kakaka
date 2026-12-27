import { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  Loader2,
  Megaphone,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { formatVnd } from '../../lib/format';
import { compressProjectImage } from '../../lib/imageCompress';
import {
  renderUpcomingProjectBanner,
  type UpcomingProjectBannerData,
} from './upcomingProjectBanner';
import type { AppLanguage, ChatConversation, PropertyItem } from './types';

export interface UpcomingProjectNoticePayload {
  targetUserId: 'all' | string;
  projectId?: string;
  projectName: string;
  headline: string;
  subtitle: string;
  openTimeText: string;
  topBadge: string;
  profitValue: string;
  durationValue: string;
  minValue: string;
  extraNote: string;
  bannerDataUrl: string;
}

interface UpcomingProjectNoticeModalProps {
  open: boolean;
  initialProperty: PropertyItem | null;
  properties: PropertyItem[];
  conversations: ChatConversation[];
  onClose: () => void;
  onSend: (payload: UpcomingProjectNoticePayload) => Promise<void>;
  language: AppLanguage;
}

function defaultOpenTimeLabel(): string {
  const d = new Date(Date.now() + 30 * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `MỞ LÚC ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatProfitClean(prop: PropertyItem): string {
  const raw = prop.vinclub?.profitRate || `${prop.beds}%`;
  return raw.replace(/^\+/, '').replace('.', ',');
}

export function UpcomingProjectNoticeModal({
  open,
  initialProperty,
  properties,
  conversations,
  onClose,
  onSend,
  language,
}: UpcomingProjectNoticeModalProps) {
  const isVi = language === 'vi';
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [targetUserId, setTargetUserId] = useState<'all' | string>('all');
  const [topBadge, setTopBadge] = useState('SẮP MỞ BÁN');
  const [openTimeText, setOpenTimeText] = useState(defaultOpenTimeLabel);
  const [headline, setHeadline] = useState('DỰ ÁN VINCLUB');
  const [subtitle, setSubtitle] = useState('Thông tin chi tiết suất đầu tư ưu tiên');
  const [scaleText, setScaleText] = useState('Quy mô: Đang cập nhật');
  const [profitValue, setProfitValue] = useState('0%');
  const [durationValue, setDurationValue] = useState('60 phút');
  const [minValue, setMinValue] = useState('10.000.000 đ');
  const [imageUrl, setImageUrl] = useState<string>('/assets/projects/vp-nhatrang-bay.webp');
  const [extraNote, setExtraNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const applyPropertyFields = (prop: PropertyItem) => {
    const vc = prop.vinclub;
    const brandUpper = (vc?.brand || 'VINCLUB').toLocaleUpperCase('vi-VN');
    const titleUpper = prop.title.toLocaleUpperCase('vi-VN');
    setSelectedProjectId(prop.id);
    setHeadline(titleUpper.length <= 26 ? titleUpper : brandUpper);
    setSubtitle(
      vc?.rawProject?.description && vc.rawProject.description.length > 0 && prop.title.length < 28
        ? `${prop.title} — ${prop.address}`
        : prop.title,
    );
    setScaleText(
      vc?.scaleText
        ? vc.scaleText.toLowerCase().startsWith('quy mô')
          ? vc.scaleText
          : `Quy mô: ${vc.scaleText}`
        : `Quy mô: ${prop.address}`,
    );
    setProfitValue(formatProfitClean(prop));
    setDurationValue(`${vc?.durationMinutes ?? prop.sqft} phút`);
    setMinValue(formatVnd(prop.price));
    setImageUrl(prop.imageUrl || '/assets/projects/vp-phuquoc-united.webp');
  };

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setTargetUserId('all');
    setTopBadge('SẮP MỞ NHẬN VỐN');
    setOpenTimeText(defaultOpenTimeLabel());
    setExtraNote('');
    const chosen = initialProperty || properties[0] || null;
    if (chosen) {
      applyPropertyFields(chosen);
    }
  }, [open, initialProperty, properties]);

  // Live Canvas preview debounce
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setRendering(true);
    const timer = window.setTimeout(async () => {
      try {
        const bannerData: UpcomingProjectBannerData = {
          topBadge,
          openTimeText,
          headline,
          subtitle,
          scaleText,
          profitValue,
          durationValue,
          minValue,
          imageUrl,
        };
        const url = await renderUpcomingProjectBanner(bannerData);
        if (!cancelled) {
          setPreviewUrl(url);
        }
      } catch {
        // Ignore transient preview error
      } finally {
        if (!cancelled) setRendering(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    open,
    topBadge,
    openTimeText,
    headline,
    subtitle,
    scaleText,
    profitValue,
    durationValue,
    minValue,
    imageUrl,
  ]);

  if (!open) return null;

  const handleUploadBg = async (file: File) => {
    try {
      setErrorMsg(null);
      const compressed = await compressProjectImage(file, {
        maxWidth: 1120,
        maxHeight: 640,
        maxChars: 210_000,
      });
      setImageUrl(compressed.dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đọc ảnh nền.');
    }
  };

  const handleSubmit = async () => {
    if (!headline.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề dự án.');
      return;
    }
    setSending(true);
    setErrorMsg(null);
    try {
      const finalBanner = await renderUpcomingProjectBanner({
        topBadge,
        openTimeText,
        headline,
        subtitle,
        scaleText,
        profitValue,
        durationValue,
        minValue,
        imageUrl,
      });

      const matchedProp = properties.find((p) => p.id === selectedProjectId);
      await onSend({
        targetUserId,
        projectId: matchedProp?.id,
        projectName: matchedProp?.title || subtitle.trim() || headline.trim(),
        headline: headline.trim(),
        subtitle: subtitle.trim(),
        openTimeText: openTimeText.trim(),
        topBadge: topBadge.trim(),
        profitValue: profitValue.trim(),
        durationValue: durationValue.trim(),
        minValue: minValue.trim(),
        extraNote: extraNote.trim(),
        bannerDataUrl: finalBanner,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể gửi thông báo dự án.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Gửi thông báo dự án sắp mở' : 'Send Upcoming Project Notice'}
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] border border-white/10 bg-[#191930] text-white shadow-2xl sm:rounded-[28px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#21223B] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-2xl bg-amber-500/20 text-amber-400">
              <Megaphone className="size-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-white">
                {isVi ? 'Thông báo dự án sắp diễn ra' : 'Upcoming Project Banner'}
              </h3>
              <p className="text-xs text-slate-400">
                {isVi
                  ? 'Tự động dựng ảnh banner chuẩn mẫu & gửi trực tiếp tới hội viên'
                  : 'Generate luxury banner card and notify members live'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="grid size-9 place-items-center rounded-xl bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Live Banner Preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                <Sparkles className="size-3.5" />
                {isVi ? 'Xem trước ảnh thông báo gửi hội viên' : 'Live Banner Preview'}
              </span>
              {rendering && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Loader2 className="size-3 animate-spin" />
                  Đang dựng...
                </span>
              )}
            </div>
            <div className="overflow-hidden rounded-2xl border border-amber-400/35 bg-[#031E29] shadow-lg">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Xem trước banner dự án sắp mở"
                  className="block w-full aspect-[1120/360] object-cover"
                />
              ) : (
                <div className="flex aspect-[1120/360] w-full items-center justify-center text-xs text-slate-400">
                  Đang khởi tạo ảnh banner...
                </div>
              )}
            </div>
          </div>

          {/* Project & Recipient Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-300">
                {isVi ? 'Chọn gói dự án mẫu' : 'Select Project'}
              </span>
              <select
                value={selectedProjectId}
                onChange={(e) => {
                  const found = properties.find((p) => p.id === e.target.value);
                  if (found) applyPropertyFields(found);
                }}
                className="h-11 w-full rounded-xl border border-white/10 bg-[#252642] px-3 text-sm text-white focus:border-[#584CF4] focus:outline-none"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#191930]">
                    {p.vinclub?.brand ? `[${p.vinclub.brand}] ` : ''}
                    {p.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300">
                <Users className="size-3.5 text-[#7D75FF]" />
                {isVi ? 'Người nhận thông báo' : 'Recipients'}
              </span>
              <select
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                className="h-11 w-full rounded-xl border border-white/10 bg-[#252642] px-3 text-sm text-white focus:border-[#584CF4] focus:outline-none"
              >
                <option value="all" className="bg-[#191930]">
                  Toàn bộ hội viên ({conversations.length})
                </option>
                {conversations.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#191930]">
                    {c.userName} ({c.profile.userCode})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Top badges */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-300">Nhãn trạng thái</span>
              <input
                type="text"
                value={topBadge}
                onChange={(e) => setTopBadge(e.target.value)}
                placeholder="SẮP MỞ NHẬN VỐN"
                className="h-10 w-full rounded-xl border border-white/10 bg-[#252642] px-3 text-sm text-white focus:border-[#584CF4] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-300">Giờ mở dự kiến</span>
              <input
                type="text"
                value={openTimeText}
                onChange={(e) => setOpenTimeText(e.target.value)}
                placeholder="MỞ LÚC 16:30"
                className="h-10 w-full rounded-xl border border-white/10 bg-[#252642] px-3 text-sm text-white focus:border-[#584CF4] focus:outline-none"
              />
            </label>
          </div>

          {/* Headline & Subtitle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-300">Tên nổi bật (chữ vàng)</span>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="VINPEARL PHÚ QUỐC"
                className="h-10 w-full rounded-xl border border-white/10 bg-[#252642] px-3 text-sm text-white focus:border-[#584CF4] focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-300">Quy mô hiển thị</span>
              <input
                type="text"
                value={scaleText}
                onChange={(e) => setScaleText(e.target.value)}
                placeholder="Quy mô: 1.044 ha"
                className="h-10 w-full rounded-xl border border-white/10 bg-[#252642] px-3 text-sm text-white focus:border-[#584CF4] focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-300">Mô tả dự án trên ảnh</span>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Quần thể Nghỉ dưỡng & Giải trí Vinpearl Phú Quốc United Center"
              className="h-10 w-full rounded-xl border border-white/10 bg-[#252642] px-3 text-sm text-white focus:border-[#584CF4] focus:outline-none"
            />
          </label>

          {/* 3 Golden Stat Boxes */}
          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-amber-300">Lợi nhuận kỳ</span>
              <input
                type="text"
                value={profitValue}
                onChange={(e) => setProfitValue(e.target.value)}
                placeholder="6,3%"
                className="h-10 w-full rounded-xl border border-amber-400/25 bg-[#252642] px-2.5 text-sm font-semibold tabular-nums text-white focus:border-amber-400 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-amber-300">Kỳ hạn</span>
              <input
                type="text"
                value={durationValue}
                onChange={(e) => setDurationValue(e.target.value)}
                placeholder="3450 phút"
                className="h-10 w-full rounded-xl border border-amber-400/25 bg-[#252642] px-2.5 text-sm font-semibold tabular-nums text-white focus:border-amber-400 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-amber-300">Tối thiểu</span>
              <input
                type="text"
                value={minValue}
                onChange={(e) => setMinValue(e.target.value)}
                placeholder="1.500.000.000 đ"
                className="h-10 w-full rounded-xl border border-amber-400/25 bg-[#252642] px-2.5 text-sm font-semibold tabular-nums text-white focus:border-amber-400 focus:outline-none"
              />
            </label>
          </div>

          {/* Optional custom photo & extra note */}
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadBg(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-[#252642] px-3.5 text-xs font-semibold text-slate-200 hover:bg-[#313358] cursor-pointer"
            >
              <ImagePlus className="size-4 text-amber-400" />
              <span>Đổi ảnh nền dự án</span>
            </button>
            <input
              type="text"
              value={extraNote}
              onChange={(e) => setExtraNote(e.target.value)}
              placeholder="Ghi chú kèm theo (không bắt buộc)..."
              className="h-10 min-w-[200px] flex-1 rounded-xl border border-white/10 bg-[#252642] px-3 text-xs text-white placeholder:text-slate-400 focus:border-[#584CF4] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-white/10 bg-[#21223B] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl bg-[#2B2D4E] px-4 text-xs font-semibold text-slate-200 hover:bg-[#363861] cursor-pointer"
          >
            {isVi ? 'Hủy' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleSubmit()}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-[#E8C56C] via-[#F59E0B] to-[#D97706] px-5 text-xs font-extrabold text-[#0A0A0C] shadow-lg transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
          >
            {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            <span>
              {sending
                ? 'Đang gửi thông báo...'
                : targetUserId === 'all'
                  ? 'Gửi toàn bộ hội viên'
                  : 'Gửi hội viên đã chọn'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
