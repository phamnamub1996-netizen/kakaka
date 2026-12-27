import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Building2,
  Clock,
  Compass,
  Newspaper,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { news as homeNews } from '../data/content.js';
import {
  clearCloudSearchHistory,
  deleteCloudSearchHistoryItem,
  fetchCloudUnifiedSearch,
  recordCloudSearchHistory,
  type CloudSearchCategory,
  type CloudSearchHistoryEntry,
  type CloudSearchItem,
} from '../lib/cloudSearchApi';

interface LocalCatalogEntry {
  itemKey: string;
  category: CloudSearchCategory;
  label: string;
  subtitle: string;
  keywords: string;
  action: string;
  badge: string | null;
}

const BASE_LOCAL_CATALOG: LocalCatalogEntry[] = [
  {
    itemKey: 'feature:uu-dai',
    category: 'feature',
    label: 'Ưu đãi đặc quyền',
    subtitle: 'Voucher & đặc quyền hội viên VinClub',
    keywords: 'uu dai dac quyen voucher qua tang khuyen mai chuc nang ua thich',
    action: 'Ưu đãi đặc quyền',
    badge: 'Đặc quyền',
  },
  {
    itemKey: 'feature:vinhomes',
    category: 'feature',
    label: 'Vinhomes',
    subtitle: 'Dự án Đại đô thị & Bất động sản cao cấp',
    keywords: 'vinhomes bat dong san do thi ha long can gio global centre saigon park hai van bay',
    action: 'Vinhomes',
    badge: 'Hệ sinh thái',
  },
  {
    itemKey: 'feature:vinpearl',
    category: 'feature',
    label: 'Vinpearl',
    subtitle: 'Nghỉ dưỡng 5 sao Phú Quốc, Nha Trang & Mỹ Lâm',
    keywords: 'vinpearl nghi duong du lich phu quoc nha trang hon tre tuyen quang onsen',
    action: 'Vinpearl',
    badge: 'Hệ sinh thái',
  },
  {
    itemKey: 'feature:vinfast',
    category: 'feature',
    label: 'VinFast',
    subtitle: 'Hạ tầng Trạm sạc V-Green & Xe điện thông minh',
    keywords: 'vinfast xe dien tram sac vgreen hai phong pin robotaxi green sm',
    action: 'VinFast',
    badge: 'Hệ sinh thái',
  },
  {
    itemKey: 'feature:cam-nang',
    category: 'feature',
    label: 'Cẩm nang',
    subtitle: 'Đặc quyền hạng thẻ & hướng dẫn hội viên VinClub',
    keywords: 'cam nang dac quyen the hang the member gold platinum diamond huong dan',
    action: 'Cẩm nang',
    badge: 'Hội viên',
  },
  {
    itemKey: 'feature:vong-quay',
    category: 'feature',
    label: 'Vòng quay may mắn',
    subtitle: 'Tham gia vòng quay nhận quà mỗi ngày',
    keywords: 'vong quay may man qua thuong diem danh nhan qua',
    action: 'Vòng quay may mắn',
    badge: 'Sự kiện',
  },
  {
    itemKey: 'feature:quy-vingroup',
    category: 'feature',
    label: 'Quỹ Vingroup',
    subtitle: 'Quỹ Đầu tư Hệ sinh thái & Tăng trưởng bền vững',
    keywords: 'quy vingroup dau tu esg thanh khoan nav chung chi quy tich luy',
    action: 'Quỹ Vingroup',
    badge: 'Đầu tư',
  },
  {
    itemKey: 'feature:ve-chung-toi',
    category: 'feature',
    label: 'Về chúng tôi',
    subtitle: 'Giới thiệu hệ sinh thái VinClub & Tập đoàn Vingroup',
    keywords: 've chung toi gioi thieu vinclub vingroup tap doan lich su',
    action: 'Về chúng tôi',
    badge: 'Giới thiệu',
  },
  {
    itemKey: 'utility:topup',
    category: 'utility',
    label: 'Nạp tiền',
    subtitle: 'Nạp VNĐ vào tài khoản hội viên nhanh chóng',
    keywords: 'nap tien chuyen khoan qr ngan hang so du vi',
    action: 'Nạp tiền',
    badge: 'Giao dịch',
  },
  {
    itemKey: 'utility:withdraw',
    category: 'utility',
    label: 'Rút tiền',
    subtitle: 'Rút VNĐ về thẻ ngân hàng cá nhân liên kết',
    keywords: 'rut tien ngan hang the lien ket chuyen khoan ve vi',
    action: 'Rút tiền',
    badge: 'Giao dịch',
  },
  {
    itemKey: 'utility:notifications',
    category: 'utility',
    label: 'Thông báo',
    subtitle: 'Biến động số dư & thông báo mở vốn dự án',
    keywords: 'thong bao bien dong so du du an chuong bao moi',
    action: 'Thông báo',
    badge: 'Cập nhật',
  },
  {
    itemKey: 'utility:inbox',
    category: 'utility',
    label: 'Hộp thư',
    subtitle: 'Hợp đồng điện tử & tin nhắn từ hệ thống VinClub',
    keywords: 'hop thu hom thu hop dong ky dien tu tin nhan',
    action: 'Hộp thư',
    badge: 'Hội viên',
  },
  {
    itemKey: 'utility:cskh',
    category: 'utility',
    label: 'Trợ lý CSKH 24/7',
    subtitle: 'Hỗ trợ nạp rút, CCCD, hợp đồng & quyền lợi hạng thẻ',
    keywords: 'cskh ho tro tro ly tu van chat 24/7 cham soc khach hang',
    action: 'CSKH',
    badge: 'Hỗ trợ 24/7',
  },
];

type CategoryFilterId = 'all' | CloudSearchCategory;

const CATEGORY_TABS: Array<{ id: CategoryFilterId; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'feature', label: 'Tính năng' },
  { id: 'project', label: 'Dự án' },
  { id: 'utility', label: 'Tiện ích' },
  { id: 'news', label: 'Tin tức' },
];

function stripVietnameseTones(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

/**
 * Điều kiện bắt buộc để mở trang tách biệt Trái Tim Pha Lê 3D:
 * người dùng phải nhập đúng chính xác cụm từ "tú yêu nhi".
 */
function isExactCrystalHeartSecret(raw: string): boolean {
  const normalized = raw
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('vi-VN')
    .normalize('NFC');
  return normalized === 'tú yêu nhi';
}

function resolveProjectAction(brandRaw?: string): string {
  const brand = (brandRaw || '').toLowerCase();
  if (brand.includes('vinhomes')) return 'Vinhomes';
  if (brand.includes('vinfast')) return 'VinFast';
  if (brand.includes('vinpearl')) return 'Vinpearl';
  if (brand.includes('quỹ') || brand.includes('quy') || brand.includes('vingroup')) {
    return 'Quỹ Vingroup';
  }
  return 'Vinhomes';
}

function getCategoryIcon(category: CloudSearchCategory) {
  switch (category) {
    case 'project':
      return Building2;
    case 'news':
      return Newspaper;
    case 'utility':
      return Wallet;
    case 'feature':
    default:
      return Compass;
  }
}

export interface SearchableProjectSummary {
  id: string;
  name: string;
  brand?: string;
  location?: string;
  profitRate?: string;
  rateLabel?: string;
  minInvestmentText?: string;
  minAmountLabel?: string;
}

interface HomeSearchBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  projects?: SearchableProjectSummary[];
  isFirebaseSignedIn?: boolean;
  onNavigate: (action: string) => void;
  onOpenCrystalHeart: () => void;
}

export default function HomeSearchBar({
  query,
  onQueryChange,
  projects = [],
  isFirebaseSignedIn = false,
  onNavigate,
  onOpenCrystalHeart,
}: HomeSearchBarProps) {
  const [focused, setFocused] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryFilterId>('all');
  const [cloudItems, setCloudItems] = useState<CloudSearchItem[] | null>(null);
  const [popularItems, setPopularItems] = useState<CloudSearchItem[]>([]);
  const [recentHistory, setRecentHistory] = useState<CloudSearchHistoryEntry[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const containerRef = useRef<HTMLElement | null>(null);

  const secretUnlocked = useMemo(() => isExactCrystalHeartSecret(query), [query]);

  // Danh mục dự phòng cục bộ (khi chưa có phiên Firebase hoặc khi đang tải dữ liệu lần đầu)
  const localCatalog = useMemo<LocalCatalogEntry[]>(() => {
    const projectEntries: LocalCatalogEntry[] = projects.map((p) => {
      const brand = p.brand || 'Vinhomes';
      const rateLabel = p.profitRate || p.rateLabel || '';
      const minAmountLabel = p.minInvestmentText
        ? `${p.minInvestmentText} đ`
        : p.minAmountLabel || '';
      const subtitleParts = [
        p.location || `Dự án ${brand}`,
        rateLabel ? `Lợi nhuận ${rateLabel}` : '',
        minAmountLabel ? `Từ ${minAmountLabel}` : '',
      ].filter(Boolean);
      return {
        itemKey: `project:${p.id}`,
        category: 'project',
        label: p.name,
        subtitle: subtitleParts.join(' · '),
        keywords: stripVietnameseTones(`du an dau tu ${brand} ${p.name} ${p.location || ''} ${p.id}`),
        action: resolveProjectAction(brand),
        badge: 'Dự án',
      };
    });

    const newsEntries: LocalCatalogEntry[] = homeNews.map((item) => ({
      itemKey: `news:${item.id}`,
      category: 'news',
      label: item.title,
      subtitle: `${item.categoryLabel} · ${item.date}`,
      keywords: stripVietnameseTones(
        `${item.title} ${item.summary || ''} ${item.categoryLabel} ${item.targetBrand || ''}`,
      ),
      action: item.opensChat ? 'CSKH' : item.targetBrand || 'Quỹ Vingroup',
      badge: 'Tin tức',
    }));

    return [...BASE_LOCAL_CATALOG, ...projectEntries, ...newsEntries];
  }, [projects]);

  const localMatches = useMemo<LocalCatalogEntry[]>(() => {
    const filteredByCat =
      activeCategory === 'all'
        ? localCatalog
        : localCatalog.filter((item) => item.category === activeCategory);

    const trimmed = query.trim();
    if (!trimmed) {
      return filteredByCat.slice(0, 6);
    }
    if (secretUnlocked) return [];

    const tokens = stripVietnameseTones(trimmed)
      .split(/\s+/)
      .filter(Boolean);

    return filteredByCat
      .filter((item) => {
        const haystack = stripVietnameseTones(
          `${item.label} ${item.subtitle} ${item.keywords}`,
        );
        return tokens.every((token) => haystack.includes(token));
      })
      .slice(0, 8);
  }, [activeCategory, localCatalog, query, secretUnlocked]);

  // Đóng dropdown khi bấm ra ngoài khu vực tìm kiếm
  useEffect(() => {
    if (!focused) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [focused]);

  // Truy vấn Cloud SQL khi ô tìm kiếm được mở hoặc thay đổi từ khóa/danh mục
  useEffect(() => {
    if (!focused || !isFirebaseSignedIn || secretUnlocked) {
      return;
    }

    const controller = new AbortController();
    const delayMs = query.trim().length > 0 ? 180 : 0;

    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const result = await fetchCloudUnifiedSearch({
          query,
          category: activeCategory,
          limit: 10,
          signal: controller.signal,
        });
        if (!controller.signal.aborted && result) {
          setCloudItems(result.items);
          setRecentHistory(result.recentHistory);
          setPopularItems(result.popularItems);
        }
      } catch {
        // Fallback mượt về danh mục cục bộ nếu tạm gián đoạn mạng
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeCategory, focused, isFirebaseSignedIn, query, secretUnlocked]);

  const displayedResults = useMemo<LocalCatalogEntry[]>(() => {
    if (secretUnlocked) return [];
    if (cloudItems !== null) {
      return cloudItems.map((item) => ({
        itemKey: item.itemKey,
        category: item.category,
        label: item.label,
        subtitle: item.subtitle,
        keywords: item.keywords,
        action: item.action,
        badge: item.badge,
      }));
    }
    return localMatches;
  }, [cloudItems, localMatches, secretUnlocked]);

  const triggerCrystalHeart = useCallback(() => {
    onQueryChange('');
    setFocused(false);
    onOpenCrystalHeart();
  }, [onOpenCrystalHeart, onQueryChange]);

  const handleSelectItem = useCallback(
    (item: LocalCatalogEntry) => {
      const recordedQuery = query.trim() || item.label;
      if (isFirebaseSignedIn && !isExactCrystalHeartSecret(recordedQuery)) {
        void recordCloudSearchHistory({
          query: recordedQuery,
          selectedItemKey: item.itemKey,
          selectedLabel: item.label,
          selectedAction: item.action,
        }).then((saved) => {
          if (saved) {
            setRecentHistory((prev) => [
              saved,
              ...prev.filter((entry) => entry.id !== saved.id && entry.query !== saved.query),
            ].slice(0, 8));
          }
        });
      }
      onQueryChange('');
      setFocused(false);
      onNavigate(item.action);
    },
    [isFirebaseSignedIn, onNavigate, onQueryChange, query],
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isExactCrystalHeartSecret(query)) {
      triggerCrystalHeart();
      return;
    }
    const trimmed = query.trim();
    if (!trimmed) {
      setFocused(true);
      return;
    }
    if (displayedResults.length > 0) {
      handleSelectItem(displayedResults[0]);
      return;
    }
    if (isFirebaseSignedIn) {
      void recordCloudSearchHistory({ query: trimmed }).then((saved) => {
        if (saved) {
          setRecentHistory((prev) => [
            saved,
            ...prev.filter((entry) => entry.id !== saved.id && entry.query !== saved.query),
          ].slice(0, 8));
        }
      });
    }
  };

  const handleDeleteHistory = async (historyId: number) => {
    setRecentHistory((prev) => prev.filter((item) => item.id !== historyId));
    await deleteCloudSearchHistoryItem(historyId);
  };

  const handleClearAllHistory = async () => {
    setRecentHistory([]);
    await clearCloudSearchHistory();
  };

  const showDropdown = focused;
  const hasQuery = query.trim().length > 0;

  return (
    <section
      ref={containerRef}
      aria-label="Tìm kiếm hợp nhất trên trang chủ"
      className="relative z-20 mx-auto w-full max-w-4xl px-4 pt-3.5 sm:px-6"
    >
      <form
        onSubmit={handleSubmit}
        className="flex min-h-[44px] flex-nowrap items-center gap-1.5 rounded-2xl bg-white px-2.5 py-1 shadow-sm ring-1 ring-brand/15 transition focus-within:ring-2 focus-within:ring-brand/45 sm:gap-2 sm:px-3"
      >
        <Search size={17} strokeWidth={2} className="shrink-0 text-brand" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onFocus={() => setFocused(true)}
          onChange={(event) => {
            onQueryChange(event.target.value);
            if (!focused) setFocused(true);
          }}
          placeholder="Tìm tính năng, dự án, ưu đãi, tin tức..."
          aria-label="Thanh tìm kiếm trang chủ"
          autoComplete="off"
          className="h-9 min-w-0 flex-1 bg-transparent text-[16px] leading-normal text-ink placeholder:text-[14px] placeholder:text-muted focus:outline-none"
        />
        {query.length > 0 && (
          <button
            type="button"
            aria-label="Xóa nội dung tìm kiếm"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onQueryChange('')}
            className="grid size-7 shrink-0 place-items-center rounded-full text-muted transition hover:bg-canvas"
          >
            <X size={15} />
          </button>
        )}
        <button
          type="submit"
          className="h-8.5 shrink-0 rounded-xl bg-brand px-3 text-[12px] font-semibold whitespace-nowrap text-white transition hover:bg-brand-deep active:scale-95"
        >
          Tìm kiếm
        </button>
      </form>

      {showDropdown && (
        <div className="absolute inset-x-4 top-[calc(100%+6px)] z-30 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-brand/14 sm:inset-x-6">
          {secretUnlocked ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={triggerCrystalHeart}
              className="flex w-full items-center justify-between gap-3 bg-gradient-to-r from-[#23091c] via-[#3d0d2e] to-[#23091c] px-4 py-3 text-left text-rose-50 transition hover:brightness-110 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-400/20 text-amber-300 ring-1 ring-rose-300/30">
                  <Sparkles size={17} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-bold text-white">
                    Trái Tim Pha Lê 3D
                  </p>
                  <p className="truncate text-[11.5px] text-rose-200/85">
                    Chạm hoặc nhấn Enter để mở không gian đặc biệt
                  </p>
                </div>
              </div>
              <ArrowRight size={16} className="shrink-0 text-amber-300" />
            </button>
          ) : (
            <>
              {/* Bộ lọc nhóm nhanh */}
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-brand/10 px-3 py-2">
                {CATEGORY_TABS.map((tabItem) => {
                  const active = activeCategory === tabItem.id;
                  return (
                    <button
                      key={tabItem.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setActiveCategory(tabItem.id)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition ${
                        active
                          ? 'bg-brand text-white shadow-xs'
                          : 'bg-canvas text-muted hover:bg-mint/50 hover:text-ink'
                      }`}
                    >
                      {tabItem.label}
                    </button>
                  );
                })}
              </div>

              {/* Lịch sử tìm kiếm gần đây khi chưa nhập từ khóa */}
              {!hasQuery && recentHistory.length > 0 && (
                <div className="border-b border-brand/10 px-3.5 py-2.5">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
                      <Clock size={12.5} className="text-brand" />
                      Tìm kiếm gần đây
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleClearAllHistory}
                      className="flex items-center gap-1 text-[11px] font-medium text-muted transition hover:text-rose-600"
                    >
                      <Trash2 size={11.5} />
                      Xóa tất cả
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentHistory.slice(0, 6).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex max-w-full items-center overflow-hidden rounded-lg bg-canvas ring-1 ring-brand/10"
                      >
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            if (entry.selectedAction) {
                              onQueryChange('');
                              setFocused(false);
                              onNavigate(entry.selectedAction);
                            } else {
                              onQueryChange(entry.query);
                            }
                          }}
                          className="truncate px-2.5 py-1 text-[12px] font-medium text-ink transition hover:bg-mint/40"
                        >
                          {entry.selectedLabel || entry.query}
                        </button>
                        <button
                          type="button"
                          aria-label={`Xóa "${entry.query}" khỏi lịch sử`}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleDeleteHistory(entry.id)}
                          className="grid size-6 shrink-0 place-items-center text-muted transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <X size={11.5} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Danh sách kết quả hoặc gợi ý nổi bật */}
              <div className="max-h-[300px] overflow-y-auto">
                {!hasQuery && (
                  <div className="flex items-center gap-1.5 px-3.5 pt-2.5 pb-1 text-[11.5px] font-semibold text-muted">
                    <TrendingUp size={12.5} className="text-brand" />
                    Gợi ý nhanh
                  </div>
                )}

                {displayedResults.length > 0 ? (
                  <ul className="divide-y divide-brand/8 py-1">
                    {displayedResults.map((item) => {
                      const ItemIcon = getCategoryIcon(item.category);
                      return (
                        <li key={item.itemKey}>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handleSelectItem(item)}
                            className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-mint/35"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-mint/60 text-brand">
                                <ItemIcon size={15} strokeWidth={1.9} />
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="truncate text-[13px] font-semibold text-ink">
                                    {item.label}
                                  </p>
                                  {item.badge && (
                                    <span className="shrink-0 rounded-md bg-brand/8 px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                                      {item.badge}
                                    </span>
                                  )}
                                </div>
                                <p className="truncate text-[11.5px] text-muted">{item.subtitle}</p>
                              </div>
                            </div>
                            <ArrowRight size={14} className="shrink-0 text-brand" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : isSearching ? (
                  <p className="px-4 py-4 text-center text-[12.5px] text-muted">
                    Đang tìm kiếm...
                  </p>
                ) : (
                  <div className="px-4 py-3.5 text-center">
                    <p className="text-[12.5px] text-muted">
                      Không tìm thấy kết quả phù hợp cho “{query.trim()}”.
                    </p>
                    {popularItems.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                        {popularItems.slice(0, 4).map((item) => (
                          <button
                            key={item.itemKey}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() =>
                              handleSelectItem({
                                itemKey: item.itemKey,
                                category: item.category,
                                label: item.label,
                                subtitle: item.subtitle,
                                keywords: item.keywords,
                                action: item.action,
                                badge: item.badge,
                              })
                            }
                            className="rounded-lg bg-canvas px-2.5 py-1 text-[11.5px] font-medium text-brand ring-1 ring-brand/15 transition hover:bg-mint/50"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
