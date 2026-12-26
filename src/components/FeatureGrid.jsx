import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';

export default function FeatureGrid({ features, onAction }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const visibleFeatures = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return features;
    return features.filter((item) => item.label.toLowerCase().includes(q));
  }, [features, query]);

  return (
    <section aria-labelledby="features-title" className="mx-auto w-full max-w-4xl px-4 pt-3 sm:px-6 sm:pt-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="features-title" className="min-w-0 truncate text-[clamp(0.95rem,4vw,1.0625rem)] font-semibold">
          Chức năng ưa thích
        </h2>
        <button
          type="button"
          onClick={() => {
            setSearchOpen((prev) => {
              if (prev) setQuery('');
              return !prev;
            });
          }}
          aria-expanded={searchOpen}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-full text-[clamp(0.78rem,3.4vw,0.875rem)] font-medium whitespace-nowrap text-brand transition active:scale-95 sm:gap-2"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white shadow-sm">
            {searchOpen ? <X size={16} strokeWidth={1.9} /> : <Search size={17} strokeWidth={1.75} />}
          </span>
          <span>{searchOpen ? 'Đóng' : 'Tìm kiếm'}</span>
        </button>
      </div>

      {searchOpen && (
        <div className="relative mt-2 mb-2">
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm tính năng (Vinhomes, VinFast...)"
            autoFocus
            className="h-10 w-full rounded-xl border border-brand/20 bg-white pr-9 pl-9 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-ink"
            >
              <X size={15} />
            </button>
          )}
        </div>
      )}

      {visibleFeatures.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-white py-5 text-center text-[13px] text-muted shadow-xs">
          Không tìm thấy chức năng phù hợp với "{query}".
        </p>
      ) : (
        <ul className="mt-1 grid grid-cols-4 gap-x-1 gap-y-2.5 sm:mt-2 sm:gap-x-4 sm:gap-y-4">
          {visibleFeatures.map(({ id, label, icon: Icon, image, imageCrop }) => (
            <li key={id} className="min-w-0">
              <button
                type="button"
                onClick={() => onAction(label)}
                className="group flex w-full min-w-0 flex-col items-center gap-1 rounded-xl py-1"
              >
                {image && imageCrop ? (
                  <span className="relative -my-0.5 block size-12 overflow-hidden rounded-[18%] bg-[#eff8fa] shadow-sm ring-1 ring-inset ring-brand/25 transition group-active:scale-90 min-[390px]:size-13">
                    <img
                      src={image}
                      alt=""
                      draggable={false}
                      className="absolute max-w-none"
                      style={imageCrop}
                    />
                  </span>
                ) : image ? (
                  <img
                    src={image}
                    alt=""
                    draggable={false}
                    className="-my-0.5 size-12 rounded-[18%] object-cover shadow-sm transition group-active:scale-90 min-[390px]:size-13"
                  />
                ) : (
                  <span className="grid size-11 place-items-center rounded-full bg-white text-brand shadow-sm transition group-hover:bg-mint group-active:scale-90 min-[390px]:size-12">
                    <Icon size={22} strokeWidth={1.75} className="min-[390px]:size-6" />
                  </span>
                )}
                <span className="w-full break-words px-0.5 text-center text-[clamp(0.67rem,2.95vw,0.84rem)] leading-[1.24] font-medium">
                  {label}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
