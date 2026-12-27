import { useMemo } from 'react';
import { X } from 'lucide-react';

function stripVietnameseTones(text = '') {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

export default function FeatureGrid({ features, onAction, filterQuery = '', onClearFilter }) {
  const { visibleFeatures, isFiltered } = useMemo(() => {
    const needle = stripVietnameseTones(filterQuery.trim());
    if (!needle) {
      return { visibleFeatures: features, isFiltered: false };
    }
    const matched = features.filter((item) =>
      stripVietnameseTones(item.label).includes(needle),
    );
    // Nếu đang tìm kiếm dự án/tin tức ngoài 8 biểu tượng ưa thích thì vẫn giữ nguyên lưới tính năng bên dưới.
    if (matched.length === 0) {
      return { visibleFeatures: features, isFiltered: false };
    }
    return { visibleFeatures: matched, isFiltered: matched.length < features.length };
  }, [features, filterQuery]);

  return (
    <section aria-labelledby="features-title" className="mx-auto w-full max-w-4xl px-4 pt-3 sm:px-6 sm:pt-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="features-title" className="min-w-0 truncate text-[clamp(0.95rem,4vw,1.0625rem)] font-semibold">
          Chức năng ưa thích
        </h2>
        {isFiltered && onClearFilter && (
          <button
            type="button"
            onClick={onClearFilter}
            className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-white px-2.5 text-[12px] font-medium text-brand shadow-xs ring-1 ring-brand/15 transition hover:bg-mint/40 active:scale-95"
          >
            <span>
              {visibleFeatures.length}/{features.length} mục
            </span>
            <X size={13} strokeWidth={2} />
          </button>
        )}
      </div>

      <ul className="mt-1.5 grid grid-cols-4 gap-x-1 gap-y-2.5 sm:mt-2.5 sm:gap-x-4 sm:gap-y-4">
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
    </section>
  );
}
