import { House, UserRound } from 'lucide-react';
import CenterCardFab3D from './CenterCardFab3D';

const tabs = {
  home: { label: 'Trang chủ', icon: House },
  profile: { label: 'Cá nhân', icon: UserRound },
};

function Tab({ id, active, onSelect, badgeCount = 0 }) {
  const { label, icon: Icon } = tabs[id];
  const badgeText = badgeCount > 99 ? '99+' : badgeCount > 0 ? String(badgeCount) : null;
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      aria-label={badgeText ? `${label}, ${badgeText} mục chưa đọc` : label}
      onClick={() => onSelect(id)}
      className={`flex h-full min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-1.5 text-[clamp(0.74rem,3.3vw,0.875rem)] whitespace-nowrap transition active:scale-95 min-[390px]:gap-1.5 min-[390px]:px-2 sm:gap-2 ${
        active ? 'font-semibold text-brand' : 'font-medium text-muted'
      }`}
    >
      <span
        className={`relative grid size-8 shrink-0 place-items-center rounded-full sm:size-9 ${
          active ? 'bg-ocean-cta text-white shadow-sm shadow-brand-deep/20' : ''
        }`}
      >
        <Icon size={active ? 17 : 19} strokeWidth={1.8} />
        {badgeText && (
          <span className="absolute -top-0.5 -right-1 rounded-full bg-red-600 px-1 text-[9.5px] leading-[14px] font-bold text-white tabular-nums ring-1 ring-white">
            {badgeText}
          </span>
        )}
      </span>
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}

export default function BottomNav({
  active = 'home',
  onSelect,
  onWallet,
  walletOpen = false,
  cardTier = 'member',
  profileBadgeCount = 0,
}) {
  return (
    <nav
      aria-label="Điều hướng chính"
      className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-40 h-15 w-[calc(100%-1.25rem)] max-w-md -translate-x-1/2 min-[390px]:h-16 sm:w-[calc(100%-2rem)]"
    >
      {/* Lớp nền tách riêng để không ảnh hưởng đến hiệu ứng 3D của nút thẻ ở giữa. */}
      <div className="absolute inset-0 rounded-full border border-aqua/25 bg-white/90 shadow-xl shadow-brand-deep/15 backdrop-blur-md" />
      <div className="relative flex h-full items-center gap-0.5 px-1.5 min-[390px]:gap-1 min-[390px]:px-2">
        <Tab id="home" active={active === 'home'} onSelect={onSelect} />
        <CenterCardFab3D onClick={onWallet} isActive={walletOpen} cardTier={cardTier} />
        <Tab id="profile" active={active === 'profile'} onSelect={onSelect} badgeCount={profileBadgeCount} />
      </div>
    </nav>
  );
}
