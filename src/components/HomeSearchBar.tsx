import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Search, Sparkles, X } from 'lucide-react';

interface SearchShortcut {
  id: string;
  label: string;
  subtitle: string;
  keywords: string;
  action: string;
}

const HOME_SEARCH_SHORTCUTS: SearchShortcut[] = [
  {
    id: 'vinhomes',
    label: 'Vinhomes',
    subtitle: 'Dự án Đại đô thị & Bất động sản',
    keywords: 'vinhomes bat dong san do thi ha long can gio global centre saigon park',
    action: 'Vinhomes',
  },
  {
    id: 'vinfast',
    label: 'VinFast',
    subtitle: 'Hạ tầng Trạm sạc V-Green & Xe điện',
    keywords: 'vinfast xe dien tram sac vgreen hai phong pin',
    action: 'VinFast',
  },
  {
    id: 'vinpearl',
    label: 'Vinpearl',
    subtitle: 'Nghỉ dưỡng 5 sao Phú Quốc & Nha Trang',
    keywords: 'vinpearl nghi duong du lich phu quoc nha trang hon tre',
    action: 'Vinpearl',
  },
  {
    id: 'fund',
    label: 'Quỹ Vingroup',
    subtitle: 'Quỹ Đầu tư Hệ sinh thái & Tăng trưởng',
    keywords: 'quy vingroup dau tu esg thanh khoan nav chung chi quy',
    action: 'Quỹ Vingroup',
  },
  {
    id: 'offers',
    label: 'Ưu đãi đặc quyền',
    subtitle: 'Voucher & đặc quyền hội viên VinClub',
    keywords: 'uu dai dac quyen voucher qua tang',
    action: 'Ưu đãi đặc quyền',
  },
  {
    id: 'handbook',
    label: 'Cẩm nang',
    subtitle: 'Đặc quyền hạng thẻ & hướng dẫn hội viên',
    keywords: 'cam nang dac quyen the hang the gold platinum diamond',
    action: 'Cẩm nang',
  },
  {
    id: 'wheel',
    label: 'Vòng quay may mắn',
    subtitle: 'Tham gia vòng quay nhận quà mỗi ngày',
    keywords: 'vong quay may man qua thuong',
    action: 'Vòng quay may mắn',
  },
  {
    id: 'topup',
    label: 'Nạp tiền',
    subtitle: 'Nạp VNĐ vào tài khoản hội viên',
    keywords: 'nap tien chuyen khoan qr ngan hang',
    action: 'Nạp tiền',
  },
  {
    id: 'withdraw',
    label: 'Rút tiền',
    subtitle: 'Rút VNĐ về thẻ ngân hàng liên kết',
    keywords: 'rut tien ngan hang the lien ket',
    action: 'Rút tiền',
  },
  {
    id: 'notifications',
    label: 'Thông báo',
    subtitle: 'Biến động số dư & thông báo dự án',
    keywords: 'thong bao bien dong so du du an',
    action: 'Thông báo',
  },
  {
    id: 'inbox',
    label: 'Hộp thư',
    subtitle: 'Hợp đồng điện tử & tin nhắn từ hệ thống',
    keywords: 'hop thu hom thu hop dong ky dien tu',
    action: 'Hộp thư',
  },
  {
    id: 'about',
    label: 'Về chúng tôi',
    subtitle: 'Giới thiệu hệ sinh thái VinClub & Vingroup',
    keywords: 've chung toi gioi thieu vinclub vingroup',
    action: 'Về chúng tôi',
  },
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

interface HomeSearchBarProps {
  onNavigate: (action: string) => void;
  onOpenCrystalHeart: () => void;
}

export default function HomeSearchBar({
  onNavigate,
  onOpenCrystalHeart,
}: HomeSearchBarProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);

  const secretUnlocked = useMemo(() => isExactCrystalHeartSecret(query), [query]);

  const matches = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed || secretUnlocked) return [];
    const needle = stripVietnameseTones(trimmed);
    return HOME_SEARCH_SHORTCUTS.filter(
      (item) =>
        stripVietnameseTones(item.label).includes(needle) ||
        stripVietnameseTones(item.subtitle).includes(needle) ||
        item.keywords.includes(needle),
    ).slice(0, 5);
  }, [query, secretUnlocked]);

  const triggerCrystalHeart = () => {
    setQuery('');
    setFocused(false);
    onOpenCrystalHeart();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isExactCrystalHeartSecret(query)) {
      triggerCrystalHeart();
      return;
    }
    if (matches.length > 0) {
      const target = matches[0].action;
      setQuery('');
      setFocused(false);
      onNavigate(target);
    }
  };

  const showDropdown = focused && query.trim().length > 0;

  return (
    <section
      aria-label="Tìm kiếm trên trang chủ"
      className="relative z-20 mx-auto w-full max-w-4xl px-4 pt-3.5 sm:px-6"
    >
      <form
        onSubmit={handleSubmit}
        className="flex min-h-[44px] flex-nowrap items-center gap-1.5 rounded-2xl bg-white px-2.5 py-1 shadow-sm ring-1 ring-brand/12 transition focus-within:ring-2 focus-within:ring-brand/45 sm:gap-2 sm:px-3"
      >
        <Search size={17} strokeWidth={2} className="shrink-0 text-brand" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            window.setTimeout(() => setFocused(false), 160);
          }}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Tìm dự án, tiện ích, ưu đãi..."
          aria-label="Thanh tìm kiếm trang chủ"
          autoComplete="off"
          className="h-9 min-w-0 flex-1 bg-transparent text-[16px] leading-normal text-ink placeholder:text-[14px] placeholder:text-muted focus:outline-none"
        />
        {query.length > 0 && (
          <button
            type="button"
            aria-label="Xóa nội dung tìm kiếm"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setQuery('')}
            className="grid size-7 shrink-0 place-items-center rounded-full text-muted transition hover:bg-canvas"
          >
            <X size={15} />
          </button>
        )}
        <button
          type="submit"
          className="h-8.5 shrink-0 rounded-xl bg-brand px-3 text-[12px] font-semibold whitespace-nowrap text-white transition hover:bg-brand-deep active:scale-95"
        >
          Tìm
        </button>
      </form>

      {showDropdown && (
        <div className="absolute inset-x-4 top-[calc(100%+6px)] z-30 overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-brand/12 sm:inset-x-6">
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
          ) : matches.length > 0 ? (
            <ul className="divide-y divide-brand/8 py-1">
              {matches.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery('');
                      setFocused(false);
                      onNavigate(item.action);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition hover:bg-mint/35"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-ink">{item.label}</p>
                      <p className="truncate text-[11.5px] text-muted">{item.subtitle}</p>
                    </div>
                    <ArrowRight size={14} className="shrink-0 text-brand" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-center text-[12.5px] text-muted">
              Không tìm thấy kết quả phù hợp cho “{query.trim()}”.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
