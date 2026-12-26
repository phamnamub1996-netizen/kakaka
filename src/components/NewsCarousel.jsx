import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  Clock,
  Headset,
  Newspaper,
  Search,
  Sparkles,
} from 'lucide-react';
import { newsCategories } from '../data/content.js';
import CskhRobot from './CskhRobot.jsx';
import Sheet from './Sheet';

const CATEGORY_BADGE_STYLES = {
  tech: 'bg-cyan-50 text-[#077d8e] ring-cyan-200/80',
  property: 'bg-amber-50 text-amber-800 ring-amber-200/80',
  group: 'bg-indigo-50 text-indigo-800 ring-indigo-200/80',
  community: 'bg-emerald-50 text-emerald-800 ring-emerald-200/80',
};

export default function NewsCarousel({ items, onOpenBrand, onOpenChat }) {
  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedNews, setSelectedNews] = useState(null);
  const [showAllNews, setShowAllNews] = useState(false);
  const [allCategory, setAllCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const articleItems = useMemo(
    () => items.filter((item) => !item.opensChat),
    [items],
  );
  const cskhItem = useMemo(
    () => items.find((item) => item.opensChat) ?? null,
    [items],
  );

  const filteredHomeArticles = useMemo(() => {
    if (activeCategory === 'all') return articleItems;
    return articleItems.filter((item) => item.category === activeCategory);
  }, [articleItems, activeCategory]);

  const featuredArticle = filteredHomeArticles[0] ?? null;
  const secondaryArticles = filteredHomeArticles.slice(1);

  const filteredAllItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articleItems.filter((item) => {
      if (allCategory !== 'all' && item.category !== allCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.summary && item.summary.toLowerCase().includes(q)) ||
        (item.categoryLabel && item.categoryLabel.toLowerCase().includes(q)) ||
        (item.source && item.source.toLowerCase().includes(q))
      );
    });
  }, [articleItems, allCategory, searchQuery]);

  const relatedArticles = useMemo(() => {
    if (!selectedNews) return [];
    const sameCategory = articleItems.filter(
      (item) => item.id !== selectedNews.id && item.category === selectedNews.category,
    );
    const others = articleItems.filter(
      (item) => item.id !== selectedNews.id && item.category !== selectedNews.category,
    );
    return [...sameCategory, ...others].slice(0, 2);
  }, [articleItems, selectedNews]);

  const handleOpenItem = (item) => {
    if (item.opensChat) {
      setShowAllNews(false);
      onOpenChat();
      return;
    }
    setShowAllNews(false);
    setSelectedNews(item);
  };

  const openAllDrawer = () => {
    setAllCategory(activeCategory);
    setSearchQuery('');
    setShowAllNews(true);
  };

  return (
    <section aria-labelledby="news-title" className="mx-auto w-full max-w-4xl pt-2 pb-6 sm:pt-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2
              id="news-title"
              className="truncate text-[clamp(0.95rem,4vw,1.0625rem)] font-bold tracking-tight text-ink"
            >
              Tin tức Vingroup
            </h2>
            <span className="shrink-0 rounded-full bg-mint px-2 py-0.5 text-[10.5px] font-bold text-brand-deep tabular-nums">
              {articleItems.length} bản tin
            </span>
          </div>
          <p className="truncate text-[clamp(0.7rem,3vw,0.75rem)] text-muted">
            Cập nhật mới nhất từ hệ sinh thái Vingroup
          </p>
        </div>
        <button
          type="button"
          onClick={openAllDrawer}
          className="flex h-9 shrink-0 items-center gap-0.5 rounded-full bg-white/85 px-2.5 text-[clamp(0.74rem,3.2vw,0.82rem)] font-semibold whitespace-nowrap text-brand shadow-2xs ring-1 ring-brand/15 transition hover:bg-mint/60 active:scale-95 sm:px-3"
        >
          <span>Xem tất cả</span>
          <ChevronRight size={15} strokeWidth={2} className="shrink-0" />
        </button>
      </div>

      {/* Bộ lọc chuyên mục cuộn ngang 1 dòng */}
      <div
        role="tablist"
        aria-label="Chuyên mục tin tức Vingroup"
        className="no-scrollbar mt-3 flex flex-nowrap gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1 sm:px-6"
      >
        {newsCategories.map((cat) => {
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveCategory(cat.id)}
              className={`h-8.5 shrink-0 rounded-full px-3 text-[clamp(0.72rem,3.1vw,0.78rem)] font-semibold whitespace-nowrap transition active:scale-95 sm:px-3.5 ${
                isActive
                  ? 'bg-brand text-white shadow-sm'
                  : 'bg-white text-muted ring-1 ring-brand/12 hover:bg-mint/40 hover:text-ink'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Tin Tiêu Điểm (Featured Editorial Card — tỷ lệ ảnh 16:9) */}
      {featuredArticle && (
        <div className="mt-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => handleOpenItem(featuredArticle)}
            className="group relative block w-full overflow-hidden rounded-2xl bg-brand-deep text-left shadow-md ring-1 ring-brand/10 transition active:scale-[0.99]"
          >
            <div className="relative aspect-video w-full overflow-hidden">
              <img
                src={featuredArticle.image}
                alt={featuredArticle.title}
                loading="lazy"
                className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/42 to-slate-950/10" />

              {/* Badges góc trên */}
              <div className="absolute top-2.5 right-2.5 left-2.5 flex items-start justify-between gap-2 sm:top-3 sm:right-3 sm:left-3">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-brand/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur-xs sm:px-2.5 sm:py-1 sm:text-[10.5px]">
                    <Sparkles size={10.5} className="shrink-0" />
                    <span className="truncate">{featuredArticle.badge || 'Tiêu điểm'}</span>
                  </span>
                  {featuredArticle.categoryLabel && (
                    <span className="max-w-full truncate rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white/95 backdrop-blur-xs sm:px-2.5 sm:py-1 sm:text-[10.5px]">
                      {featuredArticle.categoryLabel}
                    </span>
                  )}
                </div>
                {featuredArticle.readTime && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-white/90 backdrop-blur-xs sm:text-[10.5px]">
                    <Clock size={10.5} className="shrink-0" />
                    <span>{featuredArticle.readTime}</span>
                  </span>
                )}
              </div>

              {/* Tiêu đề & tóm tắt đè trên ảnh */}
              <div className="absolute inset-x-0 bottom-0 p-3 sm:p-5">
                <h3 className="line-clamp-2 text-[clamp(0.9rem,4vw,1.125rem)] leading-snug font-bold text-white drop-shadow-xs">
                  {featuredArticle.title}
                </h3>
                <p className="mt-1 line-clamp-2 hidden text-[12.5px] leading-relaxed text-white/85 sm:block">
                  {featuredArticle.summary}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[clamp(0.68rem,3vw,0.75rem)] text-white/80 sm:mt-2">
                  <span className="min-w-0 truncate font-medium">
                    {featuredArticle.source} · {featuredArticle.date}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold whitespace-nowrap text-cyan-200">
                    <span>Đọc bài</span>
                    <ArrowRight size={13} className="shrink-0" />
                  </span>
                </div>
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Danh sách tin tức tiếp theo (Thẻ ảnh 16:9 cuộn ngang trên mobile, lưới 3 cột trên desktop) */}
      {secondaryArticles.length > 0 && (
        <ul className="no-scrollbar mt-3 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-2 sm:px-6 md:grid md:grid-cols-3 md:gap-3.5 md:overflow-visible">
          {secondaryArticles.map((item) => {
            const catCls =
              CATEGORY_BADGE_STYLES[item.category] ?? 'bg-mint text-brand-deep ring-brand/15';
            return (
              <li key={item.id} className="w-[min(238px,74vw)] shrink-0 snap-start md:w-full">
                <button
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-brand/8 transition hover:shadow-md active:scale-[0.98]"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/45 to-transparent" />
                    {item.badge && (
                      <span className="absolute top-2 left-2 rounded-full bg-slate-950/70 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                        {item.badge}
                      </span>
                    )}
                    <span className="absolute right-2 bottom-1.5 text-[10.5px] font-medium text-white/95 drop-shadow-xs tabular-nums">
                      {item.date}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-3">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`inline-block max-w-full truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${catCls}`}
                      >
                        {item.categoryLabel || 'Tin Vingroup'}
                      </span>
                      {item.readTime && (
                        <span className="shrink-0 text-[10.5px] text-muted">
                          {item.readTime}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2 line-clamp-2 text-[13.5px] leading-5 font-bold text-ink">
                      {item.title}
                    </h3>

                    <p className="mt-1 line-clamp-2 flex-1 text-[12px] leading-relaxed text-muted">
                      {item.summary}
                    </p>

                    <div className="mt-2.5 flex items-center justify-between border-t border-brand/8 pt-2 text-[11px]">
                      <span className="truncate font-medium text-muted">{item.source}</span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-brand">
                        Chi tiết
                        <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Banner gọn Trợ lý CSKH 24/7 */}
      {cskhItem && (
        <div className="mt-2 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => handleOpenItem(cskhItem)}
            className="flex w-full items-center gap-3 rounded-2xl border border-brand/15 bg-gradient-to-r from-white via-mint/35 to-white px-3 py-2.5 text-left shadow-xs transition hover:border-brand/30 active:scale-[0.99]"
          >
            <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-white ring-1 ring-brand/12">
              <CskhRobot className="size-11" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="inline-block size-2 rounded-full bg-emerald-500" />
                <span className="text-[11px] font-bold text-brand">CSKH VinClub 24/7</span>
              </div>
              <p className="truncate text-[13.5px] font-semibold text-ink">{cskhItem.title}</p>
            </div>
            <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-brand px-3 text-[12px] font-semibold text-white">
              <Headset size={13} />
              <span>Chat ngay</span>
            </span>
          </button>
        </div>
      )}

      {/* Trình đọc bài viết chi tiết */}
      {selectedNews && (
        <Sheet
          title={selectedNews.categoryLabel || 'Tin tức Vingroup'}
          onClose={() => setSelectedNews(null)}
        >
          <article className="mt-2 space-y-3.5">
            {selectedNews.image && (
              <figure>
                <img
                  src={selectedNews.image}
                  alt={selectedNews.title}
                  className="aspect-video w-full rounded-2xl object-cover shadow-xs"
                />
                {selectedNews.imageCaption && (
                  <figcaption className="mt-1.5 text-center text-[11.5px] italic text-muted">
                    {selectedNews.imageCaption}
                  </figcaption>
                )}
              </figure>
            )}

            <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
              <span
                className={`rounded-md px-2 py-0.5 font-semibold ring-1 ${
                  CATEGORY_BADGE_STYLES[selectedNews.category] ??
                  'bg-mint text-brand-deep ring-brand/15'
                }`}
              >
                {selectedNews.categoryLabel || 'Tin Vingroup'}
              </span>
              <span className="font-medium text-ink/80">{selectedNews.source}</span>
              <span>·</span>
              <span className="tabular-nums">{selectedNews.date}</span>
              {selectedNews.readTime && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={12} />
                    {selectedNews.readTime}
                  </span>
                </>
              )}
            </div>

            <h3 className="text-[17.5px] leading-snug font-bold text-ink">
              {selectedNews.title}
            </h3>

            <p className="rounded-xl border-l-3 border-brand bg-white px-3.5 py-2.5 text-[13.5px] leading-relaxed font-medium text-ink/90 shadow-2xs">
              {selectedNews.summary}
            </p>

            {Array.isArray(selectedNews.highlights) && selectedNews.highlights.length > 0 && (
              <div className="rounded-2xl bg-mint/45 p-3.5 ring-1 ring-brand/12">
                <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-brand-deep">
                  <Sparkles size={13} className="text-brand" />
                  <span>Điểm nhấn nổi bật</span>
                </p>
                <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-ink">
                  {selectedNews.highlights.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {Array.isArray(selectedNews.content) && selectedNews.content.length > 0 && (
              <div className="space-y-2.5 text-[13.5px] leading-relaxed text-ink/90">
                {selectedNews.content.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
            )}

            {/* Hành động */}
            <div className="flex flex-wrap gap-2 pt-2">
              {selectedNews.targetBrand && onOpenBrand && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedNews.targetBrand;
                    setSelectedNews(null);
                    onOpenBrand(target);
                  }}
                  className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-[13.5px] font-semibold text-white shadow-xs transition hover:bg-brand-deep active:scale-[0.98]"
                >
                  <span>Khám phá {selectedNews.targetBrand}</span>
                  <ArrowRight size={15} />
                </button>
              )}
              {onOpenChat && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNews(null);
                    onOpenChat(`Tôi muốn tìm hiểu thêm về tin tức: "${selectedNews.title}"`);
                  }}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-brand/20 bg-white px-3.5 text-[13px] font-semibold text-brand-deep transition hover:bg-mint/40"
                >
                  <Headset size={15} />
                  <span>Hỏi CSKH</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-[13px] font-semibold text-muted"
              >
                Đóng
              </button>
            </div>

            {/* Tin liên quan */}
            {relatedArticles.length > 0 && (
              <div className="border-t border-brand/10 pt-3.5">
                <p className="text-[12.5px] font-bold text-ink">Tin tức liên quan</p>
                <div className="mt-2 space-y-2">
                  {relatedArticles.map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => setSelectedNews(rel)}
                      className="flex w-full items-center gap-2.5 rounded-xl bg-white p-2 text-left ring-1 ring-brand/10 transition hover:bg-mint/30 active:scale-[0.99]"
                    >
                      <img
                        src={rel.image}
                        alt=""
                        className="h-14 w-22 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[12.5px] leading-snug font-semibold text-ink">
                          {rel.title}
                        </p>
                        <p className="mt-1 text-[11px] text-muted">
                          {rel.categoryLabel} · {rel.date}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </article>
        </Sheet>
      )}

      {/* Danh sách toàn bộ Tin tức Vingroup có tìm kiếm & lọc */}
      {showAllNews && (
        <Sheet title="Tin tức Vingroup" onClose={() => setShowAllNews(false)}>
          <div className="mt-2 space-y-3">
            <div className="relative">
              <Search
                size={16}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tin VinFast, Vinhomes, Vinpearl, V-Green..."
                aria-label="Tìm kiếm tin tức Vingroup"
                className="h-10 w-full rounded-xl bg-white pr-3 pl-9 text-[13.5px] text-ink ring-1 ring-brand/15 placeholder:text-muted focus:ring-2 focus:ring-brand focus:outline-none"
              />
            </div>

            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {newsCategories.map((cat) => {
                const isActive = allCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setAllCategory(cat.id)}
                    className={`h-7.5 shrink-0 rounded-full px-3 text-[11.5px] font-semibold transition ${
                      isActive
                        ? 'bg-brand text-white'
                        : 'bg-white text-muted ring-1 ring-brand/12 hover:bg-mint/40'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {filteredAllItems.length > 0 ? (
              <ul className="space-y-2.5">
                {filteredAllItems.map((item) => {
                  const catCls =
                    CATEGORY_BADGE_STYLES[item.category] ?? 'bg-mint text-brand-deep ring-brand/15';
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleOpenItem(item)}
                        className="flex w-full items-start gap-3 rounded-2xl bg-white p-2.5 text-left shadow-2xs ring-1 ring-brand/10 transition hover:bg-mint/25 active:scale-[0.99]"
                      >
                        {item.image ? (
                          <img
                            src={item.image}
                            alt=""
                            className="h-20 w-28 shrink-0 rounded-xl object-cover"
                          />
                        ) : (
                          <span className="grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-xl bg-canvas ring-1 ring-brand/10">
                            <CskhRobot className="size-14" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${catCls}`}
                            >
                              {item.categoryLabel || 'Tin Vingroup'}
                            </span>
                            <span className="text-[11px] text-muted tabular-nums">
                              {item.date}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[13.5px] leading-snug font-bold text-ink">
                            {item.title}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted">
                            {item.summary}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-white py-8 text-center ring-1 ring-brand/10">
                <Newspaper size={24} className="text-muted" />
                <p className="text-[13px] font-medium text-ink">
                  Không tìm thấy bài viết phù hợp.
                </p>
                <p className="text-[12px] text-muted">
                  Thử chọn chuyên mục khác hoặc xóa từ khóa tìm kiếm.
                </p>
              </div>
            )}
          </div>
        </Sheet>
      )}
    </section>
  );
}
