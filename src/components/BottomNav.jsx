import { House, UserRound } from 'lucide-react';
import CenterCardFab3D from './CenterCardFab3D';

const tabs = {
  home: { label: 'Trang chủ', icon: House },
  profile: { label: 'Cá nhân', icon: UserRound },
};

function Tab({ id, active, onSelect }) {
  const { label, icon: Icon } = tabs[id];
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={() => onSelect(id)}
      className={`flex h-full min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] whitespace-nowrap transition active:scale-95 sm:gap-2 sm:text-sm ${
        active ? 'font-semibold text-brand' : 'font-medium text-muted'
      }`}
    >
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-full sm:size-9 ${
          active ? 'bg-ocean-cta text-white shadow-sm shadow-brand-deep/20' : ''
        }`}
      >
        <Icon size={active ? 18 : 20} strokeWidth={1.8} />
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}

export default function BottomNav({ active = 'home', onSelect, onWallet, walletOpen = false, cardTier = 'member' }) {
  return (
    <nav
      aria-label="Điều hướng chính"
      className="absolute bottom-4 left-1/2 z-40 h-16 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 sm:w-[calc(100%-2rem)]"
    >
      {/* Lớp nền tách riêng để không ảnh hưởng đến hiệu ứng 3D của nút thẻ ở giữa. */}
      <div className="absolute inset-0 rounded-full border border-aqua/25 bg-white/90 shadow-xl shadow-brand-deep/15 backdrop-blur-md" />
      <div className="relative flex h-full items-center gap-1 px-2">
        <Tab id="home" active={active === 'home'} onSelect={onSelect} />
        <CenterCardFab3D onClick={onWallet} isActive={walletOpen} cardTier={cardTier} />
        <Tab id="profile" active={active === 'profile'} onSelect={onSelect} />
      </div>
    </nav>
  );
}
