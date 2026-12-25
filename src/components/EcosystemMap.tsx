import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { isMapsQuotaError, useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';

export type EcosystemMapCategory = 'all' | 'Vinhomes' | 'VinFast' | 'Vinpearl';

interface PlaceEntry {
  id: string;
  name: string;
  address: string;
  position: google.maps.LatLngLiteral;
  category: Exclude<EcosystemMapCategory, 'all'> | 'custom';
  rating?: number | null;
  userRatingCount?: number | null;
  googleMapsURI?: string | null;
}

interface EcosystemMapProps {
  initialCategory?: EcosystemMapCategory;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}

const CATEGORY_CONFIG: {
  id: EcosystemMapCategory;
  label: string;
  query: string;
  pinBg: string;
  pinBorder: string;
  pinGlyph: string;
}[] = [
  {
    id: 'all',
    label: 'Toàn hệ sinh thái',
    query: 'Vinhomes Vinpearl VinFast Việt Nam',
    pinBg: '#083a56',
    pinBorder: '#05273a',
    pinGlyph: '#7ef0f2',
  },
  {
    id: 'Vinhomes',
    label: 'Vinhomes',
    query: 'Vinhomes Đại đô thị Việt Nam',
    pinBg: '#083a56',
    pinBorder: '#05273a',
    pinGlyph: '#ffffff',
  },
  {
    id: 'VinFast',
    label: 'VinFast & V-Green',
    query: 'VinFast Showroom Trạm sạc Việt Nam',
    pinBg: '#077d8e',
    pinBorder: '#055966',
    pinGlyph: '#ffffff',
  },
  {
    id: 'Vinpearl',
    label: 'Vinpearl',
    query: 'Vinpearl Resort Việt Nam',
    pinBg: '#0bb8c4',
    pinBorder: '#077d8e',
    pinGlyph: '#ffffff',
  },
];

const DEFAULT_CENTER: google.maps.LatLngLiteral = { lat: 16.4637, lng: 107.5909 };

const AUTOCOMPLETE_OPTS: Partial<google.maps.places.AutocompleteRequest> = {
  includedRegionCodes: ['vn'],
  language: 'vi',
  region: 'vn',
};

function PlaceMarker({
  place,
  selected,
  onSelect,
  onCloseInfo,
}: {
  place: PlaceEntry;
  selected: boolean;
  onSelect: (place: PlaceEntry) => void;
  onCloseInfo: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const cfg = CATEGORY_CONFIG.find((c) => c.id === place.category) ?? CATEGORY_CONFIG[0];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.position}
        title={place.name}
        zIndex={selected ? 20 : 1}
        onClick={() => onSelect(place)}
      >
        <Pin
          background={selected ? '#f59e0b' : cfg.pinBg}
          borderColor={selected ? '#b45309' : cfg.pinBorder}
          glyphColor={selected ? '#ffffff' : cfg.pinGlyph}
          scale={selected ? 1.25 : 1}
        />
      </AdvancedMarker>

      {selected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onCloseInfo}>
          <div className="space-y-1.5 pr-1 text-[12.5px] text-ink">
            <p className="font-bold text-brand-deep">{place.name}</p>
            {place.address && (
              <p className="text-[11.5px] leading-snug text-muted">{place.address}</p>
            )}
            {typeof place.rating === 'number' && (
              <p className="flex items-center gap-1 text-[11.5px] font-semibold text-amber-700 tabular-nums">
                <Star size={12} className="fill-amber-400 text-amber-500" />
                <span>{place.rating.toFixed(1)}</span>
                {typeof place.userRatingCount === 'number' && (
                  <span className="font-normal text-muted">
                    ({place.userRatingCount.toLocaleString('vi-VN')} đánh giá)
                  </span>
                )}
              </p>
            )}
            {place.googleMapsURI && (
              <a
                href={place.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 pt-0.5 text-[11.5px] font-semibold text-brand hover:underline"
              >
                <span>Mở trên Google Maps</span>
                <ExternalLink size={11} />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export default function EcosystemMap({
  initialCategory = 'all',
  title = 'Bản đồ Địa điểm Hệ sinh thái VinGroup',
  subtitle = 'Dữ liệu địa điểm thực tế từ Google Maps Places API (New)',
  compact = false,
}: EcosystemMapProps) {
  const apiStatus = useApiLoadingStatus();
  const map = useMap('vinclub-ecosystem-map');
  const placesLib = useMapsLibrary('places');
  const coreLib = useMapsLibrary('core');

  const [category, setCategory] = useState<EcosystemMapCategory>(initialCategory);
  const [places, setPlaces] = useState<PlaceEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);

  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const coreLibRef = useRef(coreLib);
  useEffect(() => {
    coreLibRef.current = coreLib;
  }, [coreLib]);

  const {
    suggestions,
    isLoading: autocompleteLoading,
    error: autocompleteError,
    retry: retryAutocomplete,
    resetSession,
  } = useAutocompleteSuggestions(searchInput, AUTOCOMPLETE_OPTS);

  const selectedPlace = useMemo(
    () => places.find((p) => p.id === selectedId) ?? null,
    [places, selectedId],
  );

  const fitMapToPlaces = useCallback(
    (entries: PlaceEntry[]) => {
      if (!map || entries.length === 0) return;
      if (entries.length === 1) {
        map.panTo(entries[0].position);
        map.setZoom(14);
        return;
      }
      const CoreLatLngBounds = coreLibRef.current?.LatLngBounds;
      if (!CoreLatLngBounds) {
        map.panTo(entries[0].position);
        return;
      }
      const bounds = new CoreLatLngBounds();
      entries.forEach((entry) => bounds.extend(entry.position));
      map.fitBounds(bounds, 42);
    },
    [map],
  );

  useEffect(() => {
    if (!import.meta.env.VITE_GOOGLE_MAPS_API_KEY) return undefined;
    if (!placesLib) return undefined;
    if (apiStatus === APILoadingStatus.AUTH_FAILURE || apiStatus === APILoadingStatus.FAILED) {
      return undefined;
    }

    const requestKey = `${category}::${retrySeq}`;
    if (lastFetchedKeyRef.current === requestKey) return undefined;

    let cancelled = false;
    const activeCat = CATEGORY_CONFIG.find((c) => c.id === category) ?? CATEGORY_CONFIG[0];

    const runSearch = async () => {
      setLoadingPlaces(true);
      setPlacesError(null);

      try {
        const res = await placesLib.Place.searchByText({
          textQuery: activeCat.query,
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'rating',
            'userRatingCount',
            'googleMapsURI',
          ],
          language: 'vi',
          region: 'VN',
          maxResultCount: 6,
        });

        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;

        const mapped: PlaceEntry[] = (res.places ?? [])
          .filter((p) => Boolean(p.location))
          .map((p) => ({
            id: p.id || `${p.displayName}-${p.location!.lat()}-${p.location!.lng()}`,
            name: p.displayName ?? 'Địa điểm hệ sinh thái',
            address: p.formattedAddress ?? '',
            position: {
              lat: p.location!.lat(),
              lng: p.location!.lng(),
            },
            category: category === 'all' ? 'Vinhomes' : category,
            rating: p.rating ?? null,
            userRatingCount: p.userRatingCount ?? null,
            googleMapsURI: p.googleMapsURI ?? null,
          }));

        setPlaces(mapped);
        setSelectedId(mapped[0]?.id ?? null);
        fitMapToPlaces(mapped);
      } catch (err: unknown) {
        if (cancelled) return;
        // Latch on failure to prevent automatic retry loops
        lastFetchedKeyRef.current = requestKey;
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setPlacesError('Đã đạt giới hạn truy vấn bản đồ. Vui lòng thử lại sau.');
        } else {
          setPlacesError('Không thể tải danh sách địa điểm từ Google Maps.');
        }
      } finally {
        if (!cancelled) {
          setLoadingPlaces(false);
        }
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
      }
    };

    if (inFlightRef.current?.key === requestKey) {
      void inFlightRef.current.promise;
    } else {
      const promise = runSearch();
      inFlightRef.current = { key: requestKey, promise };
    }

    return () => {
      cancelled = true;
    };
  }, [placesLib, apiStatus, category, retrySeq, fitMapToPlaces]);

  const handleSelectPlace = useCallback(
    (entry: PlaceEntry) => {
      setSelectedId(entry.id);
      if (map) {
        map.panTo(entry.position);
        const currentZoom = map.getZoom() ?? 6;
        if (currentZoom < 12) map.setZoom(13);
      }
    },
    [map],
  );

  const handleSuggestionPick = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      try {
        await place.fetchFields({
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'viewport',
            'rating',
            'userRatingCount',
            'googleMapsURI',
          ],
        });

        if (!place.location) {
          setPlacesError('Địa điểm đã chọn không có tọa độ bản đồ.');
          return;
        }

        const customEntry: PlaceEntry = {
          id: place.id || `custom-${Date.now()}`,
          name: place.displayName ?? suggestion.placePrediction.text.text,
          address: place.formattedAddress ?? '',
          position: {
            lat: place.location.lat(),
            lng: place.location.lng(),
          },
          category: 'custom',
          rating: place.rating ?? null,
          userRatingCount: place.userRatingCount ?? null,
          googleMapsURI: place.googleMapsURI ?? null,
        };

        setPlaces((prev) => [customEntry, ...prev.filter((p) => p.id !== customEntry.id)]);
        setSelectedId(customEntry.id);
        setSearchInput('');
        setAutocompleteOpen(false);
        resetSession();

        if (map) {
          if (place.viewport) {
            map.fitBounds(place.viewport);
          } else {
            map.panTo(customEntry.position);
            map.setZoom(14);
          }
        }
      } catch (err: unknown) {
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setPlacesError('Không thể lấy chi tiết địa điểm vừa chọn.');
      }
    },
    [placesLib, map, resetSession],
  );

  const mapUnavailable =
    !import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
    apiStatus === APILoadingStatus.AUTH_FAILURE ||
    apiStatus === APILoadingStatus.FAILED;

  return (
    <section className="overflow-hidden rounded-2xl border border-brand/15 bg-white shadow-xs">
      <div className="border-b border-brand/10 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-[15.5px] font-semibold text-brand-deep">
              <MapPin size={17} className="shrink-0 text-brand" aria-hidden="true" />
              <span>{title}</span>
            </h3>
            <p className="mt-0.5 text-[12px] text-muted">{subtitle}</p>
          </div>
          {loadingPlaces && (
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-brand">
              <Loader2 size={13} className="animate-spin" />
              <span>Đang tải địa điểm</span>
            </span>
          )}
        </div>

        {/* Bộ lọc theo trụ cột hệ sinh thái */}
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
          {CATEGORY_CONFIG.map((item) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(item.id)}
                className={`h-9 shrink-0 rounded-lg px-3 text-[12px] font-semibold whitespace-nowrap transition ${
                  active
                    ? 'bg-brand-deep text-white shadow-xs'
                    : 'bg-canvas text-brand-deep hover:bg-mint/70'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Thanh tìm kiếm địa điểm trực tiếp bằng Places Autocomplete (New) */}
        <div className="relative mt-3">
          <div className="flex h-10 items-center gap-2 rounded-xl border border-brand/20 bg-canvas/70 px-3 focus-within:border-aqua focus-within:bg-white">
            <Search size={15} className="shrink-0 text-muted" aria-hidden="true" />
            <input
              type="text"
              value={searchInput}
              onFocus={() => setAutocompleteOpen(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setAutocompleteOpen(true);
              }}
              placeholder="Tìm khu đô thị Vinhomes, trạm sạc V-Green, Vinpearl..."
              aria-label="Tìm kiếm địa điểm trên Google Maps"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted/80"
            />
            {autocompleteLoading && <Loader2 size={14} className="shrink-0 animate-spin text-brand" />}
            {searchInput && (
              <button
                type="button"
                aria-label="Xóa tìm kiếm"
                onClick={() => {
                  setSearchInput('');
                  setAutocompleteOpen(false);
                  resetSession();
                }}
                className="grid size-6 shrink-0 place-items-center rounded-full text-muted hover:bg-brand/10"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {autocompleteOpen && (suggestions.length > 0 || autocompleteError) && (
            <div className="absolute inset-x-0 top-11 z-30 overflow-hidden rounded-xl border border-brand/20 bg-white shadow-lg">
              {autocompleteError ? (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[12px] text-red-700">
                  <span>Không thể gợi ý địa điểm lúc này.</span>
                  <button
                    type="button"
                    onClick={retryAutocomplete}
                    className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                  >
                    <RefreshCw size={12} />
                    <span>Thử lại</span>
                  </button>
                </div>
              ) : (
                <ul className="max-h-56 divide-y divide-brand/10 overflow-y-auto">
                  {suggestions.map((suggestion) => {
                    const pred = suggestion.placePrediction;
                    if (!pred) return null;
                    return (
                      <li key={pred.placeId || pred.text.text}>
                        <button
                          type="button"
                          onClick={() => void handleSuggestionPick(suggestion)}
                          className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-[12.5px] transition hover:bg-mint/45"
                        >
                          <MapPin size={14} className="mt-0.5 shrink-0 text-brand" />
                          <span className="min-w-0 flex-1 leading-snug text-ink">
                            {pred.text.text}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Khung bản đồ Google Maps có chiều cao cố định (tránh lỗi 0x0) */}
      <div className={`relative w-full bg-canvas ${compact ? 'h-[280px] sm:h-[320px]' : 'h-[340px] sm:h-[400px]'}`}>
        {mapUnavailable ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
            <AlertCircle size={26} className="text-amber-600" />
            <p className="text-[13.5px] font-semibold text-brand-deep">
              Chưa thể khởi tạo bản đồ Google Maps
            </p>
            <p className="max-w-xs text-[12px] text-muted">
              Vui lòng kiểm tra cấu hình khóa API Google Maps hoặc hạn mức sử dụng hiện tại.
            </p>
          </div>
        ) : (
          <GoogleMap
            id="vinclub-ecosystem-map"
            mapId="DEMO_MAP_ID"
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={6}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            className="h-full w-full"
          >
            {places.map((place) => (
              <PlaceMarker
                key={place.id}
                place={place}
                selected={selectedPlace?.id === place.id}
                onSelect={handleSelectPlace}
                onCloseInfo={() => setSelectedId(null)}
              />
            ))}
          </GoogleMap>
        )}
      </div>

      {/* Lỗi hoặc danh sách địa điểm tương tác bên dưới bản đồ */}
      {placesError ? (
        <div className="flex items-center justify-between gap-2 border-t border-brand/10 bg-amber-50/70 px-4 py-3 text-[12.5px] text-amber-900">
          <span>{placesError}</span>
          <button
            type="button"
            onClick={() => {
              lastFetchedKeyRef.current = null;
              setRetrySeq((s) => s + 1);
            }}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand hover:underline"
          >
            <RefreshCw size={13} />
            <span>Tải lại</span>
          </button>
        </div>
      ) : places.length > 0 ? (
        <div className="border-t border-brand/10 bg-white">
          <div className="flex items-center justify-between px-4 pt-3 pb-1 text-[11.5px] text-muted">
            <span>Kết quả từ Google Places ({places.length})</span>
            {selectedPlace && (
              <button
                type="button"
                onClick={() => fitMapToPlaces(places)}
                className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
              >
                <Navigation size={11} />
                <span>Xem toàn bộ ghim</span>
              </button>
            )}
          </div>
          <ul className="divide-y divide-brand/10">
            {places.slice(0, compact ? 3 : 5).map((entry) => {
              const active = selectedPlace?.id === entry.id;
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectPlace(entry)}
                    className={`flex w-full items-start justify-between gap-3 px-4 py-2.5 text-left transition ${
                      active ? 'bg-mint/50' : 'hover:bg-canvas/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-brand-deep">
                        {entry.name}
                      </p>
                      {entry.address && (
                        <p className="mt-0.5 truncate text-[11.5px] text-muted">
                          {entry.address}
                        </p>
                      )}
                    </div>
                    {typeof entry.rating === 'number' && (
                      <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-[12px] font-semibold text-amber-700 tabular-nums">
                        <Star size={12} className="fill-amber-400 text-amber-500" />
                        <span>{entry.rating.toFixed(1)}</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
