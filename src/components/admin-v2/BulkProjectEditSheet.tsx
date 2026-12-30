import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  PencilLine,
  Power,
  PowerOff,
  Square,
  X,
} from 'lucide-react';
import {
  validateBulkProjectPatch,
  type BulkProjectUpdatePatch,
} from '../../lib/bulkProjectOps';
import type { AppLanguage, PropertyItem } from './types';

interface BulkProjectEditSheetProps {
  open: boolean;
  properties: PropertyItem[];
  initialSelectedIds: string[];
  language: AppLanguage;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (
    projectIds: string[],
    patch: BulkProjectUpdatePatch,
  ) => Promise<{ ok: boolean; error?: string }>;
}

function formatGroupedDigits(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  return new Intl.NumberFormat('vi-VN').format(Number(digits));
}

function parseDigits(raw: string): number | undefined {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return undefined;
  const num = Number(digits);
  return Number.isFinite(num) ? num : undefined;
}

export function BulkProjectEditSheet({
  open,
  properties,
  initialSelectedIds,
  language,
  busy = false,
  onClose,
  onSubmit,
}: BulkProjectEditSheetProps) {
  const isVi = language === 'vi';
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [statusMode, setStatusMode] = useState<'keep' | 'open' | 'close'>('keep');
  const [profitRate, setProfitRate] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [progressPercent, setProgressPercent] = useState('');
  const [minInvestment, setMinInvestment] = useState('');
  const [maxInvestment, setMaxInvestment] = useState('');
  const [location, setLocation] = useState('');
  const [projectValuation, setProjectValuation] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const validInitial = initialSelectedIds.filter((id) =>
      properties.some((p) => p.id === id),
    );
    setSelectedIds(
      validInitial.length > 0 ? validInitial : properties.map((p) => p.id),
    );
    setStatusMode('keep');
    setProfitRate('');
    setDurationMinutes('');
    setProgressPercent('');
    setMinInvestment('');
    setMaxInvestment('');
    setLocation('');
    setProjectValuation('');
    setPaymentTerms('');
    setError(null);
  }, [open, initialSelectedIds, properties]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allSelected =
    properties.length > 0 && selectedIds.length === properties.length;

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    setError(null);
  };

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : properties.map((p) => p.id));
    setError(null);
  };

  const buildPatch = (): BulkProjectUpdatePatch => {
    const patch: BulkProjectUpdatePatch = {};
    if (statusMode === 'open') patch.isOpen = true;
    if (statusMode === 'close') patch.isOpen = false;
    if (profitRate.trim()) {
      patch.profitRateNum = Number(profitRate.replace(',', '.'));
    }
    if (durationMinutes.trim()) {
      patch.durationMinutes = Number(durationMinutes.replace(/[^\d]/g, ''));
    }
    if (progressPercent.trim()) {
      patch.progressPercent = Number(progressPercent.replace(/[^\d]/g, ''));
    }
    const minVal = parseDigits(minInvestment);
    if (minVal !== undefined) patch.minInvestmentRaw = minVal;
    const maxVal = parseDigits(maxInvestment);
    if (maxVal !== undefined) patch.maxInvestmentRaw = maxVal;
    if (location.trim()) patch.location = location.trim();
    if (projectValuation.trim()) patch.projectValuation = projectValuation.trim();
    if (paymentTerms.trim()) patch.paymentTerms = paymentTerms.trim();
    return patch;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (selectedIds.length === 0) {
      setError(
        isVi
          ? 'Vui lòng chọn ít nhất 1 dự án cần sửa.'
          : 'Please select at least 1 project.',
      );
      return;
    }
    const patch = buildPatch();
    const validation = validateBulkProjectPatch(patch);
    if (!validation.ok) {
      setError(validation.error ?? 'Dữ liệu chỉnh sửa chưa hợp lệ.');
      return;
    }
    setError(null);
    const res = await onSubmit(selectedIds, patch);
    if (!res.ok) {
      setError(res.error || 'Không thể cập nhật dự án hàng loạt.');
      return;
    }
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Sửa thông tin dự án hàng loạt' : 'Bulk Edit Projects'}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#20213B] border border-white/10 shadow-2xl overflow-hidden"
      >
        <header className="px-5 py-4 border-b border-white/8 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#584CF4]/20 text-[#9B94FF] flex items-center justify-center shrink-0">
              <PencilLine className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white truncate">
                {isVi ? 'Sửa thông tin dự án hàng loạt' : 'Bulk Edit Projects'}
              </h3>
              <p className="text-xs text-slate-400 truncate">
                {isVi
                  ? 'Chỉ các trường bạn nhập/chọn mới được cập nhật; ô để trống sẽ giữ nguyên theo từng dự án.'
                  : 'Only filled fields will be updated; blank fields remain unchanged.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-xl bg-[#2B2D4E] hover:bg-[#383A64] text-slate-300 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4 overscroll-contain"
        >
          {/* Danh sách dự án áp dụng */}
          <div className="rounded-2xl bg-[#191930] border border-white/8 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-white">
                {isVi
                  ? `Chọn dự án áp dụng (${selectedIds.length}/${properties.length})`
                  : `Target Projects (${selectedIds.length}/${properties.length})`}
              </p>
              <button
                type="button"
                onClick={toggleAll}
                className="text-xs font-semibold text-[#38BDF8] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                {allSelected ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Bỏ chọn tất cả' : 'Deselect all'}</span>
                  </>
                ) : (
                  <>
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Chọn tất cả' : 'Select all'}</span>
                  </>
                )}
              </button>
            </div>

            <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 pr-1">
              {properties.map((p) => {
                const active = selectedSet.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleId(p.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#584CF4] text-white'
                        : 'bg-[#252642] text-slate-400 hover:text-white'
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center ${
                        active ? 'bg-white/20' : 'border border-white/20'
                      }`}
                    >
                      {active && <Check className="w-2.5 h-2.5" />}
                    </span>
                    <span className="truncate max-w-[170px]">{p.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Trạng thái mở / đóng hàng loạt */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">
              {isVi ? 'Trạng thái mở / đóng dự án' : 'Open / Close Status'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setStatusMode('keep')}
                className={`h-10 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  statusMode === 'keep'
                    ? 'bg-[#584CF4] border-[#584CF4] text-white'
                    : 'bg-[#191930] border-white/10 text-slate-300 hover:bg-[#252642]'
                }`}
              >
                {isVi ? 'Giữ nguyên' : 'Keep current'}
              </button>
              <button
                type="button"
                onClick={() => setStatusMode('open')}
                className={`h-10 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  statusMode === 'open'
                    ? 'bg-[#1BB97D] border-[#1BB97D] text-[#0B1726]'
                    : 'bg-[#191930] border-[#1BB97D]/35 text-[#1BB97D] hover:bg-[#1BB97D]/15'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{isVi ? 'Mở tất cả' : 'Open all'}</span>
              </button>
              <button
                type="button"
                onClick={() => setStatusMode('close')}
                className={`h-10 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  statusMode === 'close'
                    ? 'bg-[#F46B5B] border-[#F46B5B] text-white'
                    : 'bg-[#191930] border-[#F46B5B]/35 text-[#F46B5B] hover:bg-[#F46B5B]/15'
                }`}
              >
                <PowerOff className="w-3.5 h-3.5" />
                <span>{isVi ? 'Đóng tất cả' : 'Close all'}</span>
              </button>
            </div>
          </div>

          {/* Các chỉ số tài chính & kỳ hạn */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">
                {isVi ? 'Lợi nhuận / Lãi suất (%)' : 'Profit Rate (%)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={profitRate}
                onChange={(e) => {
                  setProfitRate(e.target.value);
                  setError(null);
                }}
                placeholder={isVi ? 'VD: 15.5 (để trống = giữ)' : 'e.g. 15.5'}
                className="w-full h-10 px-3 rounded-xl bg-[#191930] border border-white/10 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">
                {isVi ? 'Kỳ hạn (phút)' : 'Duration (minutes)'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={durationMinutes}
                onChange={(e) => {
                  setDurationMinutes(e.target.value.replace(/[^\d]/g, ''));
                  setError(null);
                }}
                placeholder={isVi ? 'VD: 10 (để trống = giữ)' : 'e.g. 10'}
                className="w-full h-10 px-3 rounded-xl bg-[#191930] border border-white/10 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">
                {isVi ? 'Tiến độ huy động (%)' : 'Progress (%)'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={progressPercent}
                onChange={(e) => {
                  setProgressPercent(e.target.value.replace(/[^\d]/g, '').slice(0, 3));
                  setError(null);
                }}
                placeholder={isVi ? '1 – 100 (để trống = giữ)' : '1 - 100'}
                className="w-full h-10 px-3 rounded-xl bg-[#191930] border border-white/10 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">
                {isVi ? 'Đầu tư tối thiểu (VNĐ)' : 'Min Investment (VND)'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={minInvestment}
                onChange={(e) => {
                  setMinInvestment(formatGroupedDigits(e.target.value));
                  setError(null);
                }}
                placeholder={isVi ? 'VD: 1.000.000' : 'e.g. 1,000,000'}
                className="w-full h-10 px-3 rounded-xl bg-[#191930] border border-white/10 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">
                {isVi ? 'Đầu tư tối đa (VNĐ)' : 'Max Investment (VND)'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={maxInvestment}
                onChange={(e) => {
                  setMaxInvestment(formatGroupedDigits(e.target.value));
                  setError(null);
                }}
                placeholder={isVi ? 'VD: 500.000.000' : 'e.g. 500,000,000'}
                className="w-full h-10 px-3 rounded-xl bg-[#191930] border border-white/10 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">
                {isVi ? 'Khu vực / Địa điểm' : 'Location'}
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setError(null);
                }}
                placeholder={isVi ? 'Để trống nếu giữ nguyên' : 'Leave blank to keep'}
                className="w-full h-10 px-3 rounded-xl bg-[#191930] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">
                {isVi ? 'Định giá dự án' : 'Project Valuation'}
              </label>
              <input
                type="text"
                value={projectValuation}
                onChange={(e) => {
                  setProjectValuation(e.target.value);
                  setError(null);
                }}
                placeholder={isVi ? 'Để trống nếu giữ nguyên' : 'Leave blank to keep'}
                className="w-full h-10 px-3 rounded-xl bg-[#191930] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">
              {isVi ? 'Điều khoản thanh toán' : 'Payment Terms'}
            </label>
            <textarea
              rows={2}
              value={paymentTerms}
              onChange={(e) => {
                setPaymentTerms(e.target.value);
                setError(null);
              }}
              placeholder={
                isVi
                  ? 'Để trống nếu giữ nguyên (tự động cập nhật số phút nếu đổi kỳ hạn)...'
                  : 'Leave blank to keep existing terms...'
              }
              className="w-full p-3 rounded-xl bg-[#191930] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#584CF4]"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#F46B5B]/15 border border-[#F46B5B]/35 px-3 py-2 text-xs font-medium text-[#F46B5B]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-2xl bg-[#2B2D4E] hover:bg-[#383A64] text-xs font-bold text-slate-200 cursor-pointer"
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={busy || selectedIds.length === 0}
              className="h-11 px-5 rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] disabled:opacity-50 text-xs font-bold text-white shadow-lg shadow-[#584CF4]/30 cursor-pointer"
            >
              {busy
                ? isVi
                  ? 'Đang cập nhật...'
                  : 'Updating...'
                : isVi
                  ? `Áp dụng cho ${selectedIds.length} dự án`
                  : `Apply to ${selectedIds.length} projects`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
