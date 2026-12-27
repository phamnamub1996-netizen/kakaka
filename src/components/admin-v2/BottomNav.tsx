import { Bell, Home, Layers, MessageCircle, Plus, QrCode, Settings } from 'lucide-react';
import type { AppLanguage, NavTab } from './types';
import { ADMIN_AVATAR_URL, ADMIN_NAME, COPY } from './i18n';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenQuickMenu: () => void;
  onAddProperty: () => void;
  onOpenLayerStudio: () => void;
  unreadCount: number;
  unreadNotificationsCount: number;
  language: AppLanguage;
}

function GridDotsIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="5" r="2.1" />
      <circle cx="12" cy="5" r="2.1" />
      <circle cx="19" cy="5" r="2.1" />
      <circle cx="5" cy="12" r="2.1" />
      <circle cx="12" cy="12" r="2.1" />
      <circle cx="19" cy="12" r="2.1" />
      <circle cx="5" cy="19" r="2.1" />
      <circle cx="12" cy="19" r="2.1" />
      <circle cx="19" cy="19" r="2.1" />
    </svg>
  );
}

export function BottomNav({
  activeTab,
  onSelectTab,
  onOpenQuickMenu,
  onAddProperty,
  onOpenLayerStudio,
  unreadCount,
  unreadNotificationsCount,
  language,
}: BottomNavProps) {
  const t = COPY[language];

  const navItems: { id: NavTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'qr', label: t.nav.qr, icon: QrCode },
    { id: 'notifications', label: t.nav.notifications, icon: Bell },
    { id: 'messages', label: t.nav.messages, icon: MessageCircle },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <>
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:h-full lg:bg-[#20213A]/95 lg:border-r lg:border-white/6 lg:p-5 lg:justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2 py-1">
            <img
              src={ADMIN_AVATAR_URL}
              alt={ADMIN_NAME}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover ring-2 ring-[#584CF4]/50 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs text-slate-400 truncate">{t.greeting}</p>
              <p className="text-sm font-bold text-white truncate">{ADMIN_NAME}</p>
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="Primary Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full min-h-[46px] px-3.5 rounded-2xl flex items-center justify-between text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#35365C] text-white'
                      : 'text-slate-300/80 hover:bg-[#282946] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`w-5 h-5 ${active ? 'text-[#7367FF]' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'notifications' && unreadNotificationsCount > 0 && (
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#F46B5B]">
                      {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                    </span>
                  )}
                  {item.id === 'messages' && unreadCount > 0 && (
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#F46B5B]">
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-white/8 space-y-2">
            <button
              type="button"
              onClick={onAddProperty}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-[#584CF4]/25 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addProperty}</span>
            </button>

            <button
              type="button"
              onClick={onOpenLayerStudio}
              className="w-full min-h-[44px] px-4 rounded-2xl bg-[#272846] hover:bg-[#313358] active:scale-[0.98] text-slate-200 text-sm font-medium flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-4 h-4 text-[#1BB97D]" />
              <span>{t.openLayerStudio}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenQuickMenu}
          className="w-full min-h-[46px] px-4 rounded-2xl bg-[#252642] hover:bg-[#2F3154] text-slate-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <GridDotsIcon />
          <span>{t.quickActionsTitle}</span>
        </button>
      </aside>

      {/* Mobile Fixed Bottom Dock */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#23243E]/95 backdrop-blur-md border-t border-white/6 rounded-t-[24px] px-3 pt-2 pb-safe shadow-[0_-8px_32px_rgba(0,0,0,0.35)]"
      >
        <div className="max-w-md mx-auto grid grid-cols-5 items-center h-[58px]">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            aria-label={t.nav.home}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center mx-auto cursor-pointer touch-manipulation"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                activeTab === 'home'
                  ? 'bg-[#35365C] text-[#7D74FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Home className="w-5 h-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('notifications')}
            aria-label={t.nav.notifications}
            className="relative min-h-[48px] min-w-[48px] flex items-center justify-center mx-auto cursor-pointer touch-manipulation"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                activeTab === 'notifications'
                  ? 'bg-[#35365C] text-[#7D74FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Bell className="w-5 h-5" />
            </span>
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F46B5B] text-[10px] font-mono font-bold text-white flex items-center justify-center tabular-nums">
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </span>
            )}
          </button>

          {/* Raised Center Electric Indigo 9-dot Action Button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickMenu}
              aria-label={t.nav.studio}
              className="-mt-7 w-14 h-14 rounded-full bg-[#584CF4] hover:bg-[#675CFF] active:scale-95 text-white flex items-center justify-center shadow-[0_10px_28px_rgba(88,76,244,0.5)] ring-4 ring-[#191930] transition-transform cursor-pointer touch-manipulation"
            >
              <GridDotsIcon />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('messages')}
            aria-label={t.nav.messages}
            className="relative min-h-[48px] min-w-[48px] flex items-center justify-center mx-auto cursor-pointer touch-manipulation"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                activeTab === 'messages'
                  ? 'bg-[#35365C] text-[#7D74FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <MessageCircle className="w-5 h-5" />
            </span>
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F46B5B] text-[10px] font-mono font-bold text-white flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            aria-label={t.nav.settings}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center mx-auto cursor-pointer touch-manipulation"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors ${
                activeTab === 'settings'
                  ? 'bg-[#35365C] text-[#7D74FF]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Settings className="w-5 h-5" />
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
