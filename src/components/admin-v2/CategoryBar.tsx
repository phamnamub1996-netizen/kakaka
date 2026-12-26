import type { ReactNode } from 'react';
import type { AppLanguage, HomeLayoutMode, PropertyCategory } from './types';
import { COPY } from './i18n';

interface CategoryBarProps {
  selectedCategory: PropertyCategory;
  onSelectCategory: (category: PropertyCategory) => void;
  layoutMode: HomeLayoutMode;
  language: AppLanguage;
}

function AllTilesSvg() {
  return (
    <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect x="10.5" y="4" width="7" height="7" rx="1.5" fill="#38BDF8" />
      <rect x="4" y="14" width="7" height="7" rx="1.5" fill="#1BB97D" />
      <rect x="17" y="14" width="7" height="7" rx="1.5" fill="#584CF4" />
    </svg>
  );
}

function ApartmentSvg() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect x="5" y="5" width="9" height="19" rx="1.5" fill="#0EA5E9" />
      <rect x="14" y="9" width="9" height="15" rx="1.5" fill="#E2E8F0" />
      <rect x="7" y="8" width="2" height="2" fill="#E0F2FE" />
      <rect x="10.5" y="8" width="2" height="2" fill="#E0F2FE" />
      <rect x="7" y="12" width="2" height="2" fill="#E0F2FE" />
      <rect x="10.5" y="12" width="2" height="2" fill="#E0F2FE" />
      <rect x="16" y="12" width="2" height="2" fill="#475569" />
      <rect x="19.5" y="12" width="2" height="2" fill="#475569" />
      <rect x="16" y="16" width="2" height="2" fill="#475569" />
      <rect x="19.5" y="16" width="2" height="2" fill="#475569" />
    </svg>
  );
}

function OfficeSvg() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M10 6L14 4L18 6V22H10V6Z" fill="#64748B" />
      <rect x="12" y="8" width="1.5" height="2" fill="#CBD5E1" />
      <rect x="14.5" y="8" width="1.5" height="2" fill="#CBD5E1" />
      <rect x="12" y="12" width="1.5" height="2" fill="#CBD5E1" />
      <rect x="14.5" y="12" width="1.5" height="2" fill="#CBD5E1" />
      <circle cx="6.5" cy="18" r="2.5" fill="#1BB97D" />
      <circle cx="21.5" cy="18" r="2.5" fill="#FFA56B" />
      <path d="M8 23L14 25L20 23" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function HouseSvg() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <rect x="4" y="8" width="20" height="14" rx="3" fill="#F46B5B" />
      <path d="M4 12H24" stroke="#191930" strokeWidth="1.5" strokeOpacity="0.25" />
      <rect x="16.5" y="13.5" width="7.5" height="4.5" rx="1.5" fill="#F8FAFC" />
      <circle cx="19" cy="15.75" r="1.1" fill="#584CF4" />
      <path d="M8 8V6.5C8 5.67 8.67 5 9.5 5H18.5C19.33 5 20 5.67 20 6.5V8" stroke="#FFA56B" strokeWidth="2" />
    </svg>
  );
}

function LandSvg() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M6.5 14L8.8 9.2C9.2 8.4 10 8 10.9 8H17.1C18 8 18.8 8.4 19.2 9.2L21.5 14H6.5Z" fill="#38BDF8" />
      <rect x="4.5" y="13.5" width="19" height="6" rx="2.2" fill="#E2E8F0" />
      <circle cx="9" cy="19.5" r="2.2" fill="#1E293B" stroke="#94A3B8" strokeWidth="1" />
      <circle cx="19" cy="19.5" r="2.2" fill="#1E293B" stroke="#94A3B8" strokeWidth="1" />
      <rect x="6.5" y="15.5" width="3" height="1.5" rx="0.75" fill="#F46B5B" />
      <rect x="18.5" y="15.5" width="3" height="1.5" rx="0.75" fill="#FFA56B" />
    </svg>
  );
}

const SYNC_HOOK_MAP: Record<PropertyCategory, string> = {
  all: 'catalog_all',
  house: 'fund',
  apartment: 'apartment',
  office: 'complex',
  land: 'automotive',
};

export function CategoryBar({
  selectedCategory,
  onSelectCategory,
  layoutMode,
  language,
}: CategoryBarProps) {
  const t = COPY[language];

  if (layoutMode === 'feed') {
    const iconTiles: {
      id: PropertyCategory;
      label: string;
      renderIcon: () => ReactNode;
    }[] = [
      { id: 'all', label: t.categories.all, renderIcon: () => <AllTilesSvg /> },
      { id: 'house', label: t.categories.house, renderIcon: () => <HouseSvg /> },
      { id: 'apartment', label: t.categories.apartment, renderIcon: () => <ApartmentSvg /> },
      { id: 'office', label: t.categories.office, renderIcon: () => <OfficeSvg /> },
      { id: 'land', label: t.categories.land, renderIcon: () => <LandSvg /> },
    ];

    return (
      <div
        className="flex items-start gap-3.5 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 touch-pan-x"
        role="tablist"
        aria-label="Project Categories"
      >
        {iconTiles.map((tile) => {
          const active = selectedCategory === tile.id;
          return (
            <button
              key={tile.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-sync-hook={SYNC_HOOK_MAP[tile.id]}
              onClick={() => onSelectCategory(tile.id)}
              className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer touch-manipulation group"
            >
              <span
                className={`w-[66px] h-[66px] rounded-[20px] flex items-center justify-center transition-all active:scale-95 ${
                  active
                    ? 'bg-[#2E3054] ring-1 ring-white/15 shadow-lg shadow-black/25'
                    : 'bg-[#252642] hover:bg-[#2C2E50]'
                }`}
              >
                {tile.renderIcon()}
              </span>
              <span className="text-[11px] font-medium text-slate-300/90 whitespace-nowrap">
                {tile.label}
              </span>
              <span
                className={`w-2 h-2 rounded-full transition-opacity ${
                  active ? 'bg-[#2B95FF] opacity-100' : 'opacity-0'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
    );
  }

  const textTabs: {
    id: PropertyCategory;
    label: string;
    inactiveColor: string;
    activeBg: string;
  }[] = [
    {
      id: 'house',
      label: t.categories.house,
      inactiveColor: 'text-[#F46B5B]',
      activeBg: 'bg-[#F46B5B] text-white shadow-lg shadow-[#F46B5B]/25',
    },
    {
      id: 'apartment',
      label: t.categories.apartment,
      inactiveColor: 'text-[#FFA56B]',
      activeBg: 'bg-[#FFA56B] text-[#191930] shadow-lg shadow-[#FFA56B]/20',
    },
    {
      id: 'office',
      label: t.categories.office,
      inactiveColor: 'text-[#1BB97D]',
      activeBg: 'bg-[#1BB97D] text-[#121629] shadow-lg shadow-[#1BB97D]/20',
    },
    {
      id: 'land',
      label: t.categories.land,
      inactiveColor: 'text-[#38BDF8]',
      activeBg: 'bg-[#38BDF8] text-[#121629] shadow-lg shadow-[#38BDF8]/20',
    },
    {
      id: 'all',
      label: t.categories.all,
      inactiveColor: 'text-slate-300',
      activeBg: 'bg-[#584CF4] text-white shadow-lg shadow-[#584CF4]/25',
    },
  ];

  return (
    <div
      className="flex items-center gap-2.5 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 touch-pan-x"
      role="tablist"
      aria-label="Project Categories"
    >
      {textTabs.map((tab) => {
        const active = selectedCategory === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-sync-hook={SYNC_HOOK_MAP[tab.id]}
            onClick={() => onSelectCategory(tab.id)}
            className={`min-h-[44px] px-5 rounded-[14px] text-[15px] font-semibold transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 touch-manipulation ${
              active
                ? tab.activeBg
                : `bg-transparent hover:bg-[#252642] ${tab.inactiveColor}`
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
