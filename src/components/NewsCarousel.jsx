import { useState } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import CskhRobot from './CskhRobot.jsx';
import Sheet from './Sheet';

export default function NewsCarousel({ items, onOpenBrand, onOpenChat }) {
  const [selectedNews, setSelectedNews] = useState(null);
  const [showAllNews, setShowAllNews] = useState(false);

  const handleOpenItem = (item) => {
    if (item.opensChat) {
      setShowAllNews(false);
      onOpenChat();
      return;
    }
    setShowAllNews(false);
    setSelectedNews(item);
  };

  return (
    <section aria-labelledby="news-title" className="mx-auto w-full max-w-4xl pt-2 pb-4 sm:pt-4">
      <div className="flex items-center justify-between px-4 sm:px-6">
        <h2 id="news-title" className="text-base font-semibold">Tin tức VinGroup</h2>
        <button
          type="button"
          onClick={() => setShowAllNews(true)}
          className="flex h-10 items-center gap-0.5 text-sm font-medium text-brand transition active:scale-95"
        >
          Xem thêm
          <ChevronRight size={18} strokeWidth={1.75} />
        </button>
      </div>

      <ul className="no-scrollbar flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:px-6 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible">
        {items.map((item) => (
          <li key={item.id} className="w-[min(290px,82vw)] shrink-0 snap-start md:w-full">
            <button
              type="button"
              onClick={() => handleOpenItem(item)}
              className="flex w-full items-center gap-3 rounded-2xl bg-white p-2.5 text-left shadow-sm transition active:scale-[0.98]"
            >
              {item.image ? (
                <img src={item.image} alt="" className="h-[68px] w-24 shrink-0 rounded-xl object-cover" />
              ) : (
                <span className="grid h-[68px] w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-white ring-1 ring-brand/10">
                  <CskhRobot className="size-16" />
                </span>
              )}
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm leading-5 font-semibold">{item.title}</span>
                <span className="mt-1 block truncate text-xs text-muted">
                  {item.source} · {item.date}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {selectedNews && (
        <Sheet title={selectedNews.source} onClose={() => setSelectedNews(null)}>
          <div className="mt-2 space-y-3">
            {selectedNews.image && (
              <img
                src={selectedNews.image}
                alt={selectedNews.title}
                className="aspect-video w-full rounded-2xl object-cover"
              />
            )}
            <div>
              <p className="text-[12px] text-muted">{selectedNews.date}</p>
              <h3 className="mt-1 text-[16px] leading-snug font-bold text-ink">
                {selectedNews.title}
              </h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                {selectedNews.summary}
              </p>
            </div>
            <div className="flex gap-2 pt-1">
              {selectedNews.targetBrand && onOpenBrand && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedNews.targetBrand;
                    setSelectedNews(null);
                    onOpenBrand(target);
                  }}
                  className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand text-[13.5px] font-semibold text-white transition hover:bg-brand-deep"
                >
                  <span>Khám phá {selectedNews.targetBrand}</span>
                  <ArrowRight size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="h-11 rounded-xl border border-brand/20 bg-white px-4 text-[13.5px] font-semibold text-brand-deep"
              >
                Đóng
              </button>
            </div>
          </div>
        </Sheet>
      )}

      {showAllNews && (
        <Sheet title="Tin tức VinGroup" onClose={() => setShowAllNews(false)}>
          <ul className="mt-2 divide-y divide-brand/10">
            {items.map((item) => (
              <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => handleOpenItem(item)}
                  className="flex w-full items-center gap-3 text-left transition active:opacity-80"
                >
                  {item.image ? (
                    <img src={item.image} alt="" className="h-16 w-22 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="grid h-16 w-22 shrink-0 place-items-center overflow-hidden rounded-xl bg-canvas ring-1 ring-brand/10">
                      <CskhRobot className="size-13" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[14px] font-semibold text-ink">{item.title}</p>
                    <p className="mt-1 text-[12px] text-muted">
                      {item.source} · {item.date}
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </section>
  );
}
