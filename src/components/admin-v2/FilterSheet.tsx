import { RotateCcw } from 'lucide-react';
import type { AppLanguage, FilterState, PropertyStatus } from './types';
import { COPY } from './i18n';
import { formatCompactVnd } from './vinclubAdapter';
import { BottomSheet } from './BottomSheet';

interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  filters: FilterState;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  language: AppLanguage;
}

export function FilterSheet({
  open,
  onClose,
  filters,
  onChange,
  onReset,
  language,
}: FilterSheetProps) {
  const t = COPY[language];
  const isVi = language === 'vi';

  const statusOptions: { value: PropertyStatus | 'all'; label: string }[] = [
    { value: 'all', label: t.categories.all },
    { value: 'active', label: t.statuses.active },
    { value: 'pending', label: t.statuses.pending },
    { value: 'draft', label: t.statuses.draft },
  ];

  const sortOptions: { value: FilterState['sortBy']; label: string }[] = [
    { value: 'newest', label: isVi ? 'Mặc định' : 'Default' },
    { value: 'price_asc', label: isVi ? 'Vốn thấp → cao' : 'Min Capital: Low → High' },
    { value: 'price_desc', label: isVi ? 'Vốn cao → thấp' : 'Min Capital: High → Low' },
    { value: 'sqft_desc', label: isVi ? 'Lợi nhuận cao nhất' : 'Highest Return %' },
  ];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t.filters}
      subtitle={
        isVi
          ? 'Tinh chỉnh danh sách gói dự án VinClub theo vốn đầu tư & trạng thái'
          : 'Refine VinClub project portfolio view'
      }
    >
      <div className="space-y-6">
        {/* Max Min-Investment Slider (VND) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor="max-price-range" className="text-sm font-semibold text-white">
              {isVi ? 'Mức vốn tối thiểu tối đa (VNĐ)' : 'Max Min-Investment (VND)'}
            </label>
            <span className="font-mono tabular-nums text-sm font-bold text-[#5D52FF]">
              {filters.maxPrice >= 500_000_000
                ? isVi
                  ? 'Không giới hạn'
                  : 'Any'
                : formatCompactVnd(filters.maxPrice)}
            </span>
          </div>
          <input
            id="max-price-range"
            type="range"
            min={5_000_000}
            max={500_000_000}
            step={5_000_000}
            value={filters.maxPrice}
            onChange={(e) =>
              onChange({ ...filters, maxPrice: Number(e.target.value) })
            }
            className="w-full h-2.5 bg-[#2D2F54] rounded-lg appearance-none cursor-pointer accent-[#584CF4]"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400 mt-1.5">
            <span>5 tr</span>
            <span>250 tr</span>
            <span>500 tr+</span>
          </div>
        </div>

        {/* Min Profit Rate % */}
        <div>
          <p className="text-sm font-semibold text-white mb-2.5">
            {isVi ? 'Lợi nhuận tối thiểu (%)' : 'Minimum Profit Rate (%)'}
          </p>
          <div className="grid grid-cols-5 gap-2">
            {[0, 10, 15, 20, 25].map((rate) => {
              const active = filters.minBeds === rate;
              return (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onChange({ ...filters, minBeds: rate })}
                  className={`min-h-[44px] rounded-2xl text-sm font-semibold font-mono tabular-nums transition-colors cursor-pointer touch-manipulation ${
                    active
                      ? 'bg-[#584CF4] text-white'
                      : 'bg-[#282A4A] text-slate-300 hover:bg-[#31335A]'
                  }`}
                >
                  {rate === 0 ? (isVi ? 'Tất cả' : 'Any') : `${rate}%+`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Status */}
        <div>
          <p className="text-sm font-semibold text-white mb-2.5">
            {isVi ? 'Trạng thái gói đầu tư' : 'Package Status'}
          </p>
          <div className="flex flex-wrap gap-2">
            {statusOptions.map((opt) => {
              const active = filters.status === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...filters, status: opt.value })}
                  className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                    active
                      ? 'bg-[#F46B5B] text-white'
                      : 'bg-[#282A4A] text-slate-300 hover:bg-[#31335A]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sort */}
        <div>
          <p className="text-sm font-semibold text-white mb-2.5">
            {isVi ? 'Sắp xếp theo' : 'Sort By'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {sortOptions.map((opt) => {
              const active = filters.sortBy === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...filters, sortBy: opt.value })}
                  className={`min-h-[44px] px-3 rounded-2xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap touch-manipulation ${
                    active
                      ? 'bg-[#1BB97D] text-[#111629]'
                      : 'bg-[#282A4A] text-slate-300 hover:bg-[#31335A]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onReset}
            className="min-h-[48px] px-4 rounded-2xl bg-[#282A4A] hover:bg-[#33365E] text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isVi ? 'Đặt lại' : 'Reset'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] active:scale-[0.99] text-white text-sm font-semibold cursor-pointer touch-manipulation"
          >
            {isVi ? 'Áp dụng bộ lọc' : 'Apply Filters'}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
