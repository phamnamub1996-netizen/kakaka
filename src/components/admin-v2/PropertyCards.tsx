import { useState } from 'react';
import {
  Bookmark,
  Building2,
  Clock,
  FileCheck2,
  MapPin,
  TrendingUp,
} from 'lucide-react';
import type { AppLanguage, PropertyItem } from './types';
import { COPY } from './i18n';
import { formatCompactVnd } from './vinclubAdapter';

interface CardProps {
  property: PropertyItem;
  language: AppLanguage;
  onSelect: (property: PropertyItem) => void;
  onToggleSave: (id: string) => void;
}

function PropertyPhoto({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-[#2E3056] to-[#1D1E36] flex flex-col items-center justify-center text-slate-400 p-3`}
      >
        <Building2 className="w-7 h-7 text-[#5D52FF] mb-1" />
        <span className="text-[11px] font-medium text-center line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function getStatusColor(status: PropertyItem['status']): string {
  switch (status) {
    case 'active':
      return 'text-[#1BB97D]';
    case 'pending':
      return 'text-[#FFA56B]';
    case 'rented':
      return 'text-[#38BDF8]';
    case 'draft':
      return 'text-slate-400';
  }
}

/**
 * Layout 1: Horizontal Carousel Card ("Tất cả dự án")
 */
export function CarouselPropertyCard({
  property,
  language,
  onSelect,
  onToggleSave,
}: CardProps) {
  const t = COPY[language];
  const durationMinutes = property.vinclub?.durationMinutes ?? property.sqft;
  const profitRate = property.vinclub?.profitRate ?? `+${property.beds}%`;
  const isOpen = property.status === 'active' || property.status === 'rented';

  return (
    <article
      onClick={() => onSelect(property)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(property);
        }
      }}
      className="w-[242px] sm:w-[258px] lg:w-full shrink-0 snap-start rounded-[22px] bg-[#252642] hover:bg-[#2B2D4E] p-3.5 transition-colors cursor-pointer touch-manipulation group relative"
    >
      <div className="relative mb-3">
        <PropertyPhoto
          src={property.imageUrl}
          alt={property.title}
          className="w-full h-[154px] rounded-[16px] object-cover"
        />
        <span
          className={`absolute top-2 left-2 px-2.5 py-1 rounded-xl text-[10px] font-bold backdrop-blur-md ${
            isOpen
              ? 'bg-[#1BB97D]/90 text-[#0B1726]'
              : property.status === 'pending'
                ? 'bg-[#FFA56B]/90 text-[#191930]'
                : 'bg-[#191930]/80 text-slate-300'
          }`}
        >
          {t.statuses[property.status]}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(property.id);
          }}
          aria-label="Toggle save project"
          className="absolute top-2 right-2 w-10 h-10 rounded-xl bg-[#191930]/75 backdrop-blur-sm flex items-center justify-center text-white hover:bg-[#584CF4] active:scale-95 transition-all cursor-pointer"
        >
          <Bookmark
            className={`w-4 h-4 ${
              property.saved ? 'fill-[#F46B5B] text-[#F46B5B]' : 'text-white'
            }`}
          />
        </button>
      </div>

      <div className="flex items-baseline justify-between gap-2 mb-2">
        <h3 className="text-[15px] font-bold text-white truncate">
          {property.title}
        </h3>
        <span className="text-[14px] font-bold text-[#7D74FF] font-mono tabular-nums shrink-0">
          {formatCompactVnd(property.price)}
        </span>
      </div>

      <div className="flex items-center gap-3 text-[12px] text-slate-300/85 font-mono tabular-nums">
        <span className="flex items-center gap-1 whitespace-nowrap">
          <TrendingUp className="w-3.5 h-3.5 text-[#1BB97D] shrink-0" />
          <span>{profitRate}</span>
        </span>
        <span className="flex items-center gap-1 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-[#F46B5B] shrink-0" />
          <span>
            {durationMinutes} {t.sqftUnit}
          </span>
        </span>
        {property.kitchens > 0 && (
          <span className="flex items-center gap-1 whitespace-nowrap">
            <FileCheck2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
            <span>{property.kitchens}</span>
          </span>
        )}
      </div>
    </article>
  );
}

/**
 * Layout 1: Featured Property Horizontal Row Card
 */
export function FeaturedPropertyRowCard({
  property,
  language,
  onSelect,
  onToggleSave,
}: CardProps) {
  const t = COPY[language];
  const durationMinutes = property.vinclub?.durationMinutes ?? property.sqft;
  const profitRate = property.vinclub?.profitRate ?? `+${property.beds}%`;

  return (
    <article
      onClick={() => onSelect(property)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(property);
        }
      }}
      className="rounded-[22px] bg-[#252642] hover:bg-[#2B2D4E] p-3.5 flex items-center gap-3.5 transition-colors cursor-pointer touch-manipulation"
    >
      <PropertyPhoto
        src={property.imageUrl}
        alt={property.title}
        className="w-[84px] h-[84px] sm:w-[92px] sm:h-[92px] rounded-[16px] object-cover shrink-0"
      />

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[15px] font-bold text-white truncate">
            {property.title}
          </h3>
          <span className="text-[14px] font-bold text-[#7D74FF] font-mono tabular-nums shrink-0">
            {formatCompactVnd(property.price)}
          </span>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-slate-300/80 truncate">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{property.address}</span>
        </p>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-3 text-[12px] text-slate-300/85 font-mono tabular-nums overflow-hidden">
            <span className="flex items-center gap-1 whitespace-nowrap">
              <TrendingUp className="w-3 h-3 text-[#1BB97D]" />
              <span>{profitRate}</span>
            </span>
            <span className="flex items-center gap-1 whitespace-nowrap">
              <Clock className="w-3 h-3 text-[#F46B5B]" />
              <span>
                {durationMinutes} {t.sqftUnit}
              </span>
            </span>
            <span className={`text-[11px] font-sans font-semibold whitespace-nowrap ${getStatusColor(property.status)}`}>
              {t.statuses[property.status]}
            </span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(property.id);
            }}
            aria-label="Toggle save project"
            className="w-9 h-9 -mr-1 rounded-xl flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <Bookmark
              className={`w-4 h-4 ${
                property.saved ? 'fill-[#F46B5B] text-[#F46B5B]' : 'text-slate-400'
              }`}
            />
          </button>
        </div>
      </div>
    </article>
  );
}

/**
 * Layout 2: Large Showcase Feed Card
 */
export function ShowcasePropertyCard({
  property,
  language,
  onSelect,
  onToggleSave,
}: CardProps) {
  const t = COPY[language];
  const durationMinutes = property.vinclub?.durationMinutes ?? property.sqft;
  const profitRate = property.vinclub?.profitRate ?? `+${property.beds}%`;
  const brandLabel = property.vinclub?.brand || t.categories[property.category];

  return (
    <article
      onClick={() => onSelect(property)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(property);
        }
      }}
      className="rounded-[26px] bg-[#252642] hover:bg-[#2B2D4E] p-4 transition-colors cursor-pointer touch-manipulation"
    >
      <div className="relative mb-3.5">
        <PropertyPhoto
          src={property.imageUrl}
          alt={property.title}
          className="w-full aspect-[16/10] rounded-[20px] object-cover"
        />
        <span className="absolute top-3 left-3 px-3 py-1 rounded-xl bg-[#191930]/80 backdrop-blur-md text-[11px] font-bold text-white">
          {brandLabel}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(property.id);
          }}
          aria-label="Toggle save project"
          className="absolute top-3 right-3 w-11 h-11 rounded-2xl bg-[#191930]/75 backdrop-blur-md flex items-center justify-center text-white hover:bg-[#584CF4] active:scale-95 transition-all cursor-pointer"
        >
          <Bookmark
            className={`w-5 h-5 ${
              property.saved ? 'fill-[#F46B5B] text-[#F46B5B]' : 'text-white'
            }`}
          />
        </button>
      </div>

      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h3 className="text-[18px] font-bold text-white truncate">
          {property.title}
        </h3>
        <span className="text-[17px] font-bold text-[#7D74FF] font-mono tabular-nums shrink-0">
          {formatCompactVnd(property.price)}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 text-[13px] text-slate-300/80 mb-3.5">
        <span className="flex items-center gap-1.5 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">{property.address}</span>
        </span>
        <span className="font-mono tabular-nums text-slate-300/90 shrink-0">
          {property.baths}%
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/6 text-[13px] text-slate-200/90">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1.5 whitespace-nowrap font-medium">
            <TrendingUp className="w-4 h-4 text-[#1BB97D]" />
            <span className="tabular-nums">{profitRate}</span>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap font-medium">
            <Clock className="w-4 h-4 text-[#F46B5B]" />
            <span className="tabular-nums">
              {durationMinutes} {t.sqftUnit}
            </span>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap font-medium">
            <FileCheck2 className="w-4 h-4 text-[#38BDF8]" />
            <span className="tabular-nums">
              {property.kitchens} {t.kitchen}
            </span>
          </span>
        </div>

        <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${getStatusColor(property.status)}`}>
          {t.statuses[property.status]}
        </span>
      </div>
    </article>
  );
}
