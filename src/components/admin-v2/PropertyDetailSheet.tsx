import { useState } from 'react';
import {
  BellRing,
  Bookmark,
  CalendarClock,
  Clock,
  Edit3,
  FileCheck2,
  Layers,
  MapPin,
  Percent,
  Star,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { formatVnd } from '../../lib/format';
import { formatScheduleShort } from '../../lib/projectSchedule';
import type { AppLanguage, PropertyItem, PropertyStatus } from './types';
import { COPY } from './i18n';
import { BottomSheet } from './BottomSheet';

interface PropertyDetailSheetProps {
  property: PropertyItem | null;
  onClose: () => void;
  onEdit: (property: PropertyItem) => void;
  onDelete: (id: string) => void;
  onToggleFeatured: (id: string) => void;
  onToggleSave: (id: string) => void;
  onChangeStatus: (id: string, status: PropertyStatus) => void;
  onScheduleOpen?: (id: string, scheduledEpochMs: number) => void;
  onCancelSchedule?: (id: string) => void;
  onBroadcastProjectNotice?: (property: PropertyItem) => void;
  onOpenLayerStudio: (property: PropertyItem) => void;
  language: AppLanguage;
}

export function PropertyDetailSheet({
  property,
  onClose,
  onEdit,
  onDelete,
  onToggleFeatured,
  onToggleSave,
  onChangeStatus,
  onScheduleOpen,
  onCancelSchedule,
  onBroadcastProjectNotice,
  onOpenLayerStudio,
  language,
}: PropertyDetailSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showScheduleBox, setShowScheduleBox] = useState(false);
  const [scheduleInput, setScheduleInput] = useState('');
  const t = COPY[language];
  const isVi = language === 'vi';

  if (!property) return null;

  const vc = property.vinclub;
  const isOpen = vc ? vc.isOpen : property.status === 'active';
  const durationMinutes = vc?.durationMinutes ?? property.sqft;
  const profitRate = vc?.profitRate ?? `+${property.beds}%`;
  const minInv = vc?.minInvestmentRaw ?? property.price;
  const maxInv = vc?.maxInvestmentRaw ?? property.price * 100;
  const scheduledOpenAt = vc?.scheduledOpenAt ?? null;

  const handleOpenSchedulePicker = () => {
    const defaultDate = new Date(Date.now() + 10 * 60 * 1000);
    const localIso = new Date(defaultDate.getTime() - defaultDate.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setScheduleInput(localIso);
    setShowScheduleBox((prev) => !prev);
  };

  const handleConfirmSchedule = () => {
    if (!scheduleInput || !onScheduleOpen) return;
    const ms = new Date(scheduleInput).getTime();
    if (!Number.isFinite(ms)) return;
    onScheduleOpen(property.id, ms);
    setShowScheduleBox(false);
  };

  return (
    <BottomSheet
      open={Boolean(property)}
      onClose={() => {
        setConfirmDelete(false);
        setShowScheduleBox(false);
        onClose();
      }}
      title={property.title}
      subtitle={`${vc?.brand || t.categories[property.category]} · ${property.address}`}
      maxWidthClass="md:max-w-2xl"
    >
      <div className="space-y-5">
        <div className="relative rounded-[22px] overflow-hidden">
          <img
            src={property.imageUrl}
            alt={property.title}
            referrerPolicy="no-referrer"
            className="w-full h-52 sm:h-64 object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#191930]/90 via-transparent to-transparent" />
          <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-slate-300">
                {vc?.brand || t.categories[property.category]} · {vc?.scaleText || ''}
              </p>
              <p className="text-xl sm:text-2xl font-bold text-white font-mono tabular-nums truncate">
                {formatVnd(minInv)}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFeatured(property.id)}
                className={`min-h-[44px] px-3.5 rounded-2xl text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md cursor-pointer touch-manipulation transition-colors ${
                  property.featured
                    ? 'bg-[#F46B5B] text-white'
                    : 'bg-[#191930]/75 text-slate-200 hover:bg-[#2B2D4E]'
                }`}
              >
                <Star className={`w-4 h-4 ${property.featured ? 'fill-white' : ''}`} />
                <span>{isVi ? 'Nổi bật' : 'Featured'}</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleSave(property.id)}
                aria-label="Bookmark project"
                className="w-11 h-11 rounded-2xl bg-[#191930]/75 backdrop-blur-md flex items-center justify-center text-white cursor-pointer touch-manipulation"
              >
                <Bookmark
                  className={`w-4 h-4 ${
                    property.saved ? 'fill-[#F46B5B] text-[#F46B5B]' : ''
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Key VinClub Investment Metrics — tap to edit directly */}
        <div className="grid grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onEdit(property)}
            title={isVi ? 'Chạm để sửa lợi nhuận' : 'Tap to edit profit'}
            className="rounded-2xl bg-[#272846] hover:bg-[#31335A] active:scale-[0.98] p-3 text-center transition-colors cursor-pointer touch-manipulation"
          >
            <TrendingUp className="w-4 h-4 text-[#1BB97D] mx-auto mb-1" />
            <p className="text-sm font-bold text-white font-mono tabular-nums">
              {profitRate}
            </p>
            <p className="text-[11px] text-slate-400">{t.bed}</p>
          </button>
          <button
            type="button"
            onClick={() => onEdit(property)}
            title={isVi ? 'Chạm để sửa kỳ hạn' : 'Tap to edit duration'}
            className="rounded-2xl bg-[#272846] hover:bg-[#31335A] active:scale-[0.98] p-3 text-center transition-colors cursor-pointer touch-manipulation"
          >
            <Clock className="w-4 h-4 text-[#F46B5B] mx-auto mb-1" />
            <p className="text-sm font-bold text-white font-mono tabular-nums">
              {durationMinutes}
            </p>
            <p className="text-[11px] text-slate-400">{t.sqftUnit}</p>
          </button>
          <button
            type="button"
            onClick={() => onEdit(property)}
            title={isVi ? 'Chạm để sửa tiến độ' : 'Tap to edit progress'}
            className="rounded-2xl bg-[#272846] hover:bg-[#31335A] active:scale-[0.98] p-3 text-center transition-colors cursor-pointer touch-manipulation"
          >
            <Percent className="w-4 h-4 text-[#FFA56B] mx-auto mb-1" />
            <p className="text-sm font-bold text-white font-mono tabular-nums">
              {property.baths}%
            </p>
            <p className="text-[11px] text-slate-400">{t.bath}</p>
          </button>
          <div className="rounded-2xl bg-[#272846] p-3 text-center">
            <FileCheck2 className="w-4 h-4 text-[#38BDF8] mx-auto mb-1" />
            <p className="text-sm font-bold text-white font-mono tabular-nums">
              {property.kitchens}
            </p>
            <p className="text-[11px] text-slate-400">{t.kitchen}</p>
          </div>
        </div>

        {/* Quick Open / Close & Schedule Controls */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-300">
            {isVi ? 'Điều khiển mở / đóng gói đầu tư (Đồng bộ Realtime)' : 'Live Open / Close Package Control'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onChangeStatus(property.id, 'active')}
              className={`min-h-[44px] px-3 rounded-2xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                isOpen
                  ? 'bg-[#1BB97D] text-[#111629]'
                  : 'bg-[#272846] text-slate-300 hover:bg-[#31335A]'
              }`}
            >
              {isVi ? 'Mở đầu tư ngay' : 'Open Now'}
            </button>
            <button
              type="button"
              onClick={() => onChangeStatus(property.id, 'draft')}
              className={`min-h-[44px] px-3 rounded-2xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                !isOpen && !scheduledOpenAt
                  ? 'bg-[#F46B5B] text-white'
                  : 'bg-[#272846] text-slate-300 hover:bg-[#31335A]'
              }`}
            >
              {isVi ? 'Tạm đóng gói' : 'Close Package'}
            </button>
            <button
              type="button"
              onClick={handleOpenSchedulePicker}
              className={`col-span-2 sm:col-span-1 min-h-[44px] px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                scheduledOpenAt
                  ? 'bg-[#FFA56B] text-[#191930]'
                  : 'bg-[#272846] text-slate-300 hover:bg-[#31335A]'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>{scheduledOpenAt ? formatScheduleShort(scheduledOpenAt) : isVi ? 'Hẹn giờ mở' : 'Schedule'}</span>
            </button>
          </div>

          {showScheduleBox && (
            <div className="rounded-2xl bg-[#1D1E36] border border-white/10 p-3.5 space-y-2.5 animate-fade-in">
              <p className="text-xs font-semibold text-white">
                {isVi ? 'Chọn thời điểm tự động mở gói (tự đóng sau 30 phút)' : 'Pick auto-open time'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="datetime-local"
                  value={scheduleInput}
                  onChange={(e) => setScheduleInput(e.target.value)}
                  className="flex-1 min-w-[190px] h-10 px-3 rounded-xl bg-[#141526] border border-white/15 text-xs text-white focus:border-[#584CF4] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleConfirmSchedule}
                  className="h-10 px-4 rounded-xl bg-[#584CF4] hover:bg-[#665BFF] text-white text-xs font-bold cursor-pointer"
                >
                  {isVi ? 'Lưu lịch hẹn' : 'Save'}
                </button>
                {scheduledOpenAt && onCancelSchedule && (
                  <button
                    type="button"
                    onClick={() => {
                      onCancelSchedule(property.id);
                      setShowScheduleBox(false);
                    }}
                    className="h-10 px-3 rounded-xl bg-[#F46B5B]/20 text-[#F46B5B] text-xs font-semibold cursor-pointer"
                  >
                    {isVi ? 'Hủy hẹn' : 'Cancel'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Capital Range & Description */}
        <div className="rounded-2xl bg-[#272846] p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#5D52FF]" />
              <span>{property.address}</span>
            </span>
            <span className="font-mono tabular-nums text-[#1BB97D] font-semibold">
              {formatVnd(minInv)} – {formatVnd(maxInv)}
            </span>
          </div>
          {property.notes && (
            <p className="text-sm text-slate-200/90 leading-relaxed pt-1">
              {property.notes}
            </p>
          )}
        </div>

        {/* Primary Touch Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onEdit(property)}
            className="min-h-[48px] px-4 rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
          >
            <Edit3 className="w-4 h-4" />
            <span>{t.editProperty}</span>
          </button>

          {onBroadcastProjectNotice && (
            <button
              type="button"
              onClick={() => onBroadcastProjectNotice(property)}
              className="min-h-[48px] px-4 rounded-2xl bg-[#1BB97D]/20 hover:bg-[#1BB97D]/30 border border-[#1BB97D]/35 text-[#1BB97D] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
            >
              <BellRing className="w-4 h-4" />
              <span>{isVi ? 'Báo mở gói' : 'Notify All'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenLayerStudio(property)}
            className="min-h-[48px] px-4 rounded-2xl bg-[#2A2C4E] hover:bg-[#353762] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
          >
            <Layers className="w-4 h-4 text-[#38BDF8]" />
            <span>{isVi ? 'Studio SVG' : 'SVG Studio'}</span>
          </button>
        </div>

        {/* Delete Confirmation */}
        <div className="pt-1 border-t border-white/8">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="w-full min-h-[44px] rounded-2xl text-xs font-semibold text-[#F46B5B] hover:bg-[#F46B5B]/10 flex items-center justify-center gap-1.5 transition-colors cursor-pointer touch-manipulation"
            >
              <Trash2 className="w-4 h-4" />
              <span>{t.deleteProperty}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 min-h-[44px] rounded-2xl bg-[#282A4A] text-xs font-semibold text-slate-200 cursor-pointer touch-manipulation"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(property.id);
                  setConfirmDelete(false);
                }}
                className="flex-1 min-h-[44px] rounded-2xl bg-[#F46B5B] text-xs font-semibold text-white cursor-pointer touch-manipulation"
              >
                {isVi ? 'Xác nhận xóa' : 'Confirm Delete'}
              </button>
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
