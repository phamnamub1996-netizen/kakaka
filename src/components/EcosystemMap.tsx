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
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Route as RouteIcon,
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

interface RouteSummary {
  destinationId: string;
  destinationName: string;
  distanceMeters: number;
  durationMillis: number;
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

function formatRouteDuration(ms: number): string {
  const totalMins = Math.max(1, Math.round(ms / 60000));
  if (totalMins < 60) return `${totalMins} phút`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
}

function PlaceMarker({
  place,
  selected,
  routeLoading,
  onSelect,
  onCloseInfo,
  onRequestRoute,
}: {
  place: PlaceEntry;
  selected: boolean;
  routeLoading: boolean;
  onSelect: (place: PlaceEntry) => void;
  onCloseInfo: () => void;
  onRequestRoute: (place: PlaceEntry) => void;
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
        <InfoWindow anchor={marker} maxWidth={270} onCloseClick={onCloseInfo}>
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
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={routeLoading}
                onClick={() => onRequestRoute(place)}
                className="inline-flex items-center gap-1 rounded-md bg-brand-deep px-2 py-1 text-[11px] font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
              >
                {routeLoading ? (
                  <Loader2 size={11} className="animate-spin" />
                ) : (
                  <RouteIcon size={11} />
                )}
                <span>Chỉ đường</span>
              </button>
              {place.googleMapsURI && (
                <a
                  href={place.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand hover:underline"
                >
                  <span>Google Maps</span>
                  <ExternalLink size={11} />
                </a>
              )}
            </div>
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
  const routesLib = useMapsLibrary('routes');

  const [category, setCategory] = useState<EcosystemMapCategory>(initialCategory);
  const [places, setPlaces] = useState<PlaceEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [retrySeq, setRetrySeq] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);

  const [userOrigin, setUserOrigin] = useState<google.maps.LatLngLiteral | null>(null);
  const [routeTarget, setRouteTarget] = useState<PlaceEntry | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);

  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const coreLibRef = useRef(coreLib);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastRouteKeyRef = useRef<string | null>(null);
  const routeInFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);

  useEffect(() => {
    coreLibRef.current = coreLib;
  }, [coreLib]);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (searchWrapperRef.current && target && !searchWrapperRef.current.contains(target)) {
        setAutocompleteOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAutocompleteOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const clearRouteOverlay = useCallback(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    lastRouteKeyRef.current = null;
    routeInFlightRef.current = null;
    setRouteTarget(null);
    setRouteSummary(null);
    setRouteError(null);
    setRouteLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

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

  const originKey = userOrigin ? `${userOrigin.lat.toFixed(5)},${userOrigin.lng.toFixed(5)}` : '';
  const targetKey = routeTarget
    ? `${routeTarget.id}@${routeTarget.position.lat.toFixed(5)},${routeTarget.position.lng.toFixed(5)}`
    : '';

  useEffect(() => {
    if (!originKey || !targetKey || !userOrigin || !routeTarget) {
      return undefined;
    }
    if (!routesLib || !map) {
      return undefined;
    }

    const requestKey = `${originKey}->${targetKey}:DRIVING`;
    if (lastRouteKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      setRouteLoading(false);
      return undefined;
    }

    let cancelled = false;
    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;

    if (routeInFlightRef.current?.key === requestKey) {
      activePromise = routeInFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastRouteKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: userOrigin,
        destination: routeTarget.position,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      routeInFlightRef.current = { key: requestKey, promise: activePromise };
    }

    setRouteError(null);
    setRouteLoading(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (routeInFlightRef.current?.key === requestKey) {
          routeInFlightRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        setRouteLoading(false);

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          setRouteSummary(null);
          setRouteError('Không tìm thấy tuyến đường phù hợp từ vị trí của bạn.');
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#077d8e',
            strokeWeight: 6,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        setRouteSummary({
          destinationId: routeTarget.id,
          destinationName: routeTarget.name,
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (routeInFlightRef.current?.key === requestKey) {
          routeInFlightRef.current = null;
        }
        lastRouteKeyRef.current = requestKey;
        setRouteLoading(false);
        setRouteSummary(null);
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setRouteError('Đã đạt giới hạn truy vấn chỉ đường Google Maps.');
        } else {
          setRouteError('Không thể tính lộ trình từ vị trí hiện tại. Bạn có thể mở trực tiếp trên Google Maps.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, targetKey, userOrigin, routeTarget]);

  const handleRequestRoute = useCallback(
    (destination: PlaceEntry) => {
      setSelectedId(destination.id);
      setRouteError(null);

      if (userOrigin) {
        setRouteTarget(destination);
        return;
      }

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setRouteError('Trình duyệt không hỗ trợ định vị GPS. Vui lòng mở trực tiếp trên Google Maps.');
        return;
      }

      setRouteLoading(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserOrigin({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          setRouteTarget(destination);
        },
        () => {
          setRouteLoading(false);
          setRouteError('Chưa được cấp quyền vị trí để tính lộ trình nội bộ. Bạn có thể bấm "Google Maps" để xem chỉ đường.');
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
      );
    },
    [userOrigin],
  );

  const handleLocateMe = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setRouteError('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }
    setRouteError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextOrigin = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserOrigin(nextOrigin);
        if (map) {
          map.panTo(nextOrigin);
          map.setZoom(13);
        }
      },
      () => {
        setRouteError('Không thể lấy vị trí hiện tại. Vui lòng kiểm tra quyền vị trí trên thiết bị.');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  }, [map]);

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
          <div className="flex items-center gap-2">
            {loadingPlaces && (
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-brand">
                <Loader2 size={13} className="animate-spin" />
                <span>Đang tải</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleLocateMe}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-brand/20 bg-canvas px-2.5 text-[11.5px] font-semibold text-brand-deep transition hover:bg-mint/60"
            >
              <Compass size={13} className="text-brand" />
              <span>Vị trí của tôi</span>
            </button>
          </div>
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
                onClick={() => {
                  clearRouteOverlay();
                  setCategory(item.id);
                }}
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
        <div ref={searchWrapperRef} className="relative mt-3">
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
            {userOrigin && (
              <AdvancedMarker position={userOrigin} title="Vị trí hiện tại của bạn" zIndex={25}>
                <Pin background="#0ea5e9" borderColor="#0369a1" glyphColor="#ffffff" scale={0.95} />
              </AdvancedMarker>
            )}
            {places.map((place) => (
              <PlaceMarker
                key={place.id}
                place={place}
                selected={selectedPlace?.id === place.id}
                routeLoading={routeLoading && routeTarget?.id === place.id}
                onSelect={handleSelectPlace}
                onCloseInfo={() => setSelectedId(null)}
                onRequestRoute={handleRequestRoute}
              />
            ))}
          </GoogleMap>
        )}
      </div>

      {/* Thanh thông tin lộ trình Google Routes API */}
      {(routeSummary || routeError) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t border-brand/10 px-4 py-2.5 text-[12px] ${
            routeError ? 'bg-amber-50/80 text-amber-900' : 'bg-mint/45 text-brand-deep'
          }`}
        >
          {routeError ? (
            <span className="min-w-0 flex-1">{routeError}</span>
          ) : (
            routeSummary && (
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
                <RouteIcon size={14} className="shrink-0 text-brand" />
                <span className="truncate font-semibold">{routeSummary.destinationName}:</span>
                <span className="tabular-nums font-bold">
                  {(routeSummary.distanceMeters / 1000).toFixed(1)} km ·{' '}
                  {formatRouteDuration(routeSummary.durationMillis)}
                </span>
              </div>
            )
          )}
          <button
            type="button"
            onClick={clearRouteOverlay}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand hover:underline"
          >
            <X size={12} />
            <span>Đóng</span>
          </button>
        </div>
      )}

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
                  <div
                    className={`flex items-center justify-between gap-2 px-4 py-2.5 transition ${
                      active ? 'bg-mint/50' : 'hover:bg-canvas/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectPlace(entry)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-[13px] font-semibold text-brand-deep">
                        {entry.name}
                      </p>
                      {entry.address && (
                        <p className="mt-0.5 truncate text-[11.5px] text-muted">
                          {entry.address}
                        </p>
                      )}
                    </button>
                    <div className="flex shrink-0 items-center gap-2">
                      {typeof entry.rating === 'number' && (
                        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-amber-700 tabular-nums">
                          <Star size={12} className="fill-amber-400 text-amber-500" />
                          <span>{entry.rating.toFixed(1)}</span>
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={routeLoading && routeTarget?.id === entry.id}
                        onClick={() => handleRequestRoute(entry)}
                        title="Chỉ đường tới điểm này"
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-brand/20 bg-white px-2 text-[11px] font-semibold text-brand-deep transition hover:bg-mint/60 disabled:opacity-60"
                      >
                        <RouteIcon size={11} className="text-brand" />
                        <span>Chỉ đường</span>
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

