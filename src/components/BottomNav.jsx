import { CreditCard, Headset, House, UserRound } from 'lucide-react';
import { getCard3DTheme } from '../data/card3dConfig';

function NavItem({ label, active, icon: Icon, badge = 0, cardTheme, onClick }) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={`relative flex min-h-[50px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 transition active:scale-95 ${
        active ? 'font-semibold text-brand-deep' : 'font-medium text-muted hover:text-brand-deep'
      }`}
    >
      <span
        className={`relative grid size-8 shrink-0 place-items-center rounded-xl transition ${
          cardTheme
            ? 'shadow-sm ring-1'
            : active
              ? 'bg-ocean-cta text-white shadow-sm shadow-brand-deep/20'
              : 'bg-transparent'
        }`}
        style={
          cardTheme
            ? {
                background: cardTheme.frontGradient,
                color: cardTheme.textColor,
                borderColor: cardTheme.rimColor,
                boxShadow: active
                  ? `0 0 0 2px #077d8e, 0 4px 10px ${cardTheme.shadowColor}`
                  : `inset 0 0 0 1px ${cardTheme.rimColor}`,
              }
            : undefined
        }
      >
        <Icon size={17} strokeWidth={active ? 2.1 : 1.85} />
        {badge > 0 && (
          <span className="absolute -top-1 -right-1.5 min-w-[16px] rounded-full bg-red-600 px-1 text-center text-[10px] leading-[16px] font-bold text-white tabular-nums shadow-xs">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </span>
      <span className="w-full truncate text-center text-[clamp(0.6rem,2.7vw,0.72rem)] leading-tight">
        {label}
      </span>
    </button>
  );
}

/**
 * Thanh điều hướng dưới chuẩn mobile-first (320px–430px) với 4 mục cố định:
 * Trang chủ · VinClub Member · Cá nhân · CSKH, tôn trọng env(safe-area-inset-*).
 */
export default function BottomNav({
  active = 'home',
  onSelect,
  onWallet,
  onOpenChat,
  walletOpen = false,
  chatOpen = false,
  cskhUnread = 0,
  cardTier = 'member',
}) {
  const memberTheme = getCard3DTheme(cardTier);

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-aqua/20 bg-white/95 pb-[max(0.35rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-1 shadow-[0_-8px_28px_rgba(8,58,86,0.1)] backdrop-blur-md"
    >
      <div className="mx-auto grid w-full max-w-md grid-cols-4 items-center gap-0.5">
        <NavItem
          label="Trang chủ"
          icon={House}
          active={active === 'home' && !walletOpen && !chatOpen}
          onClick={() => onSelect('home')}
        />
        <NavItem
          label="VinClub Member"
          icon={CreditCard}
          cardTheme={memberTheme}
          active={walletOpen}
          onClick={onWallet}
        />
        <NavItem
          label="Cá nhân"
          icon={UserRound}
          active={active === 'profile' && !walletOpen && !chatOpen}
          onClick={() => onSelect('profile')}
        />
        <NavItem
          label="CSKH"
          icon={Headset}
          active={chatOpen}
          badge={cskhUnread}
          onClick={() => onOpenChat?.()}
        />
      </div>
    </nav>
  );
}
