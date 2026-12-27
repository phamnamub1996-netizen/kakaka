import { useMemo, useState } from 'react';
import {
  BellOff,
  Building2,
  Check,
  CheckCheck,
  ChevronRight,
  History,
  MailOpen,
  Megaphone,
  MessageCircle,
  Trash2,
  UserCheck,
  UserRound,
} from 'lucide-react';
import type {
  AdminNotification,
  AdminNotificationType,
  AppLanguage,
} from './types';

interface NotificationsViewProps {
  notifications: AdminNotification[];
  onSelectNotification: (notification: AdminNotification) => void;
  onOpenNewMemberChat?: (userId: string, notifId: string) => void;
  onApproveTx?: (userId: string, entryId: string) => void;
  onRejectTx?: (userId: string, entryId: string) => void;
  onOpenUpcomingNotice?: () => void;
  onMarkAllRead: () => void;
  onClearRead: () => void;
  language: AppLanguage;
}

type NotificationFilter = 'all' | 'chat' | 'account' | 'other';

function getTypeMeta(
  type: AdminNotificationType,
  isVi: boolean,
): {
  label: string;
  accentClass: string;
  Icon: typeof MessageCircle;
} {
  switch (type) {
    case 'chat_message':
      return {
        label: isVi ? 'Tin nhắn CSKH' : 'Support Chat',
        accentClass: 'text-[#5D52FF]',
        Icon: MessageCircle,
      };
    case 'account_registered':
      return {
        label: isVi ? 'Thành viên mới' : 'New Member',
        accentClass: 'text-[#1BB97D]',
        Icon: UserCheck,
      };
    case 'account_updated':
      return {
        label: isVi ? 'KYC / Hồ sơ' : 'KYC / Profile',
        accentClass: 'text-[#38BDF8]',
        Icon: UserCheck,
      };
    case 'mailbox_read':
      return {
        label: isVi ? 'Hòm thư' : 'Mailbox',
        accentClass: 'text-[#FFA56B]',
        Icon: MailOpen,
      };
    case 'history_activity':
      return {
        label: isVi ? 'Nạp / Rút & Lịch sử' : 'Finance & Activity',
        accentClass: 'text-[#FFA56B]',
        Icon: History,
      };
    case 'property_interest':
      return {
        label: isVi ? 'Hợp đồng dự án' : 'Investment',
        accentClass: 'text-[#1BB97D]',
        Icon: Building2,
      };
  }
}

function getDestinationHint(
  notification: AdminNotification,
  isVi: boolean,
): string {
  const { target } = notification;
  if (target.kind === 'chat') {
    return isVi ? 'Đi tới tin nhắn' : 'Open conversation';
  }
  if (target.kind === 'property') {
    return isVi ? 'Xem chi tiết dự án' : 'Open project details';
  }
  if (target.section === 'mailbox') {
    return isVi ? 'Mở hòm thư hội viên' : 'Open member mailbox';
  }
  if (target.section === 'history') {
    return isVi ? 'Xem lịch sử & duyệt' : 'Open history';
  }
  return isVi ? 'Chuyển tới Hội viên & Tin nhắn' : 'Open in Members & Messages';
}

export function NotificationsView({
  notifications,
  onSelectNotification,
  onOpenNewMemberChat,
  onApproveTx,
  onRejectTx,
  onOpenUpcomingNotice,
  onMarkAllRead,
  onClearRead,
  language,
}: NotificationsViewProps) {
  const isVi = language === 'vi';
  const [filter, setFilter] = useState<NotificationFilter>('all');

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications],
  );

  const readCount = notifications.length - unreadCount;

  const filteredNotifications = useMemo(() => {
    if (filter === 'all') return notifications;
    if (filter === 'chat') {
      return notifications.filter((item) => item.type === 'chat_message');
    }
    if (filter === 'account') {
      return notifications.filter(
        (item) =>
          item.type === 'account_registered' || item.type === 'account_updated',
      );
    }
    return notifications.filter(
      (item) =>
        item.type === 'mailbox_read' ||
        item.type === 'history_activity' ||
        item.type === 'property_interest',
    );
  }, [notifications, filter]);

  const tabs: { id: NotificationFilter; label: string }[] = [
    { id: 'all', label: isVi ? 'Tất cả' : 'All' },
    { id: 'chat', label: isVi ? 'Tin nhắn' : 'Messages' },
    { id: 'account', label: isVi ? 'Thành viên & KYC' : 'Members & KYC' },
    { id: 'other', label: isVi ? 'Nạp/Rút & Dự án' : 'Finance & More' },
  ];

  return (
    <section
      data-sync-hook="notifications"
      className="max-w-3xl mx-auto space-y-4 animate-fade-in"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">
            {isVi ? 'Thông báo hoạt động' : 'Activity Notifications'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {unreadCount > 0
              ? isVi
                ? `${unreadCount} việc cần xử lý / chưa đọc · Chạm để đi tới ngay`
                : `${unreadCount} pending / unread · Tap to open`
              : isVi
                ? 'Mọi yêu cầu nạp rút, KYC, CSKH và đầu tư mới sẽ hiển thị tức thì tại đây'
                : 'All member requests and alerts appear immediately here'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenUpcomingNotice && (
            <button
              type="button"
              onClick={onOpenUpcomingNotice}
              className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-[#E8C56C] via-[#F59E0B] to-[#D97706] hover:brightness-110 text-xs font-extrabold text-[#0A0A0C] inline-flex items-center gap-1.5 shadow-md transition-all cursor-pointer whitespace-nowrap touch-manipulation"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>{isVi ? 'Thông báo dự án sắp mở' : 'Upcoming Project Notice'}</span>
            </button>
          )}
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="min-h-[38px] px-3 rounded-xl bg-[#252642] hover:bg-[#303256] text-xs font-semibold text-[#7D75FF] hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap touch-manipulation"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{isVi ? 'Đọc tất cả' : 'Mark all read'}</span>
            </button>
          )}
          {readCount > 0 && (
            <button
              type="button"
              onClick={onClearRead}
              className="min-h-[38px] px-3 rounded-xl bg-[#252642] hover:bg-[#303256] text-xs font-medium text-slate-400 hover:text-[#F46B5B] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap touch-manipulation"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isVi ? 'Xóa đã đọc' : 'Clear read'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Segmented Control */}
      <div
        role="tablist"
        aria-label={isVi ? 'Lọc thông báo' : 'Filter notifications'}
        className="flex items-center gap-1 p-1 rounded-2xl bg-[#252642] overflow-x-auto no-scrollbar"
      >
        {tabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`flex-1 min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 touch-manipulation ${
                active
                  ? 'bg-[#584CF4] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {filteredNotifications.length === 0 ? (
        <div className="rounded-[24px] bg-[#252642] py-14 px-6 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-[#1D1E36] text-slate-400 mx-auto flex items-center justify-center">
            <BellOff className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-white">
            {isVi ? 'Chưa có thông báo nào' : 'No notifications yet'}
          </p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
            {isVi
              ? 'Khi hội viên gửi lệnh nạp/rút, gửi CCCD KYC, nhắn CSKH hoặc ký hợp đồng, thông báo sẽ lập tức hiển thị tại đây.'
              : 'Member deposits, withdrawals, KYC submissions, and chat messages will show up here live.'}
          </p>
        </div>
      ) : (
        <div className="rounded-[24px] bg-[#252642] overflow-hidden divide-y divide-white/8">
          {filteredNotifications.map((item) => {
            const { label, accentClass, Icon } = getTypeMeta(item.type, isVi);
            const destinationHint = getDestinationHint(item, isVi);

            return (
              <div
                key={item.id}
                onClick={() => onSelectNotification(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNotification(item);
                  }
                }}
                className={`w-full px-4 sm:px-5 py-4 flex items-start gap-3.5 text-left transition-colors cursor-pointer touch-manipulation group ${
                  item.read
                    ? 'bg-transparent hover:bg-white/[0.03]'
                    : 'bg-[#584CF4]/[0.10] hover:bg-[#584CF4]/[0.16]'
                }`}
              >
                <div className="relative shrink-0 mt-0.5">
                  <span
                    style={{ backgroundColor: item.avatarColor }}
                    className={`w-11 h-11 rounded-full flex items-center justify-center text-xs font-bold text-white overflow-hidden transition-all duration-300 ${
                      item.online
                        ? 'ring-2 ring-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.75)]'
                        : 'ring-1 ring-white/10'
                    }`}
                  >
                    {item.avatarUrl ? (
                      <img
                        src={item.avatarUrl}
                        alt={item.userName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      item.userInitials
                    )}
                  </span>
                  {item.online && (
                    <span
                      className="absolute -top-0.5 -right-0.5 flex w-3 h-3"
                      aria-label={isVi ? 'Đang hoạt động' : 'Active now'}
                      title={isVi ? 'Đang hoạt động trên ứng dụng' : 'Active in app'}
                    >
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" />
                      <span className="relative inline-flex w-3 h-3 rounded-full bg-[#22c55e] ring-2 ring-[#252642] shadow-[0_0_8px_rgba(34,197,94,0.95)]" />
                    </span>
                  )}
                  <span
                    className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#252642] ring-2 ring-[#252642] flex items-center justify-center ${accentClass}`}
                    aria-hidden="true"
                  >
                    <Icon className="w-3 h-3" />
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-sm line-clamp-2 leading-snug ${
                        item.read
                          ? 'font-semibold text-slate-200'
                          : 'font-bold text-white'
                      }`}
                    >
                      {item.title}
                    </p>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0 pt-0.5">
                      {item.timestamp}
                    </span>
                  </div>

                  <p
                    className={`text-xs line-clamp-2 leading-relaxed ${
                      item.read ? 'text-slate-400' : 'text-slate-200'
                    }`}
                  >
                    {item.preview}
                  </p>

                  {item.pendingTx && onApproveTx && onRejectTx && (
                    <div
                      className="flex items-center gap-2 pt-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onApproveTx(item.pendingTx!.userId, item.pendingTx!.entryId)
                        }
                        className="h-8 px-3 rounded-xl bg-[#1BB97D] hover:bg-[#22CE8D] text-[#0E1726] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Duyệt ngay' : 'Approve'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRejectTx(item.pendingTx!.userId, item.pendingTx!.entryId)
                        }
                        className="h-8 px-3 rounded-xl bg-[#F46B5B]/20 hover:bg-[#F46B5B]/30 text-[#F46B5B] text-xs font-bold cursor-pointer"
                      >
                        {isVi ? 'Từ chối' : 'Reject'}
                      </button>
                    </div>
                  )}

                  {item.type === 'account_registered' && item.newMemberUserId && (
                    <div
                      className="flex flex-wrap items-center gap-2 pt-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectNotification(item)}
                        className="h-8 px-3 rounded-xl bg-[#1BB97D] hover:bg-[#22CE8D] text-[#0E1726] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
                      >
                        <UserRound className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Hồ sơ hội viên' : 'Member Profile'}</span>
                      </button>
                      {onOpenNewMemberChat && (
                        <button
                          type="button"
                          onClick={() => onOpenNewMemberChat(item.newMemberUserId!, item.id)}
                          className="h-8 px-3 rounded-xl bg-[#584CF4]/25 hover:bg-[#584CF4]/40 border border-[#584CF4]/40 text-[#C4C0FF] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap touch-manipulation"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{isVi ? 'Nhắn tin ngay' : 'Chat Now'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 text-[11px] pt-0.5">
                    {!item.read && (
                      <>
                        <span className="font-semibold text-[#F46B5B]">
                          {isVi ? 'Mới' : 'New'}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                      </>
                    )}
                    <span className={`font-medium ${accentClass}`}>{label}</span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-400 group-hover:text-white transition-colors truncate">
                      {destinationHint}
                    </span>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0 mt-3" />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
