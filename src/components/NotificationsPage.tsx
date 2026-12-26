import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  CheckCheck,
  ChevronRight,
  Landmark,
  X,
} from 'lucide-react';
import { formatDate } from '../lib/format';
import { PROJECT_EVENT_META } from '../lib/projectSchedule';
import type { DirectInboxMessage } from '../types';
import SubPage from './profile/SubPage';

interface NotificationsPageProps {
  activeUserId: string;
  messages: DirectInboxMessage[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenProject?: (projectId: string) => void;
  onBack: () => void;
}

type NotificationFilter = 'all' | 'unread' | 'project' | 'system';

function getBalanceAlertMeta(msg: DirectInboxMessage): { isBalance: boolean; isDebit: boolean } {
  const isBalance =
    msg.id.startsWith('dm-adj-') ||
    msg.id.startsWith('dm-approve-') ||
    msg.id.startsWith('dm-reject-') ||
    msg.title.startsWith('Biến động số dư') ||
    msg.sender.includes('Biến động số dư');
  const isDebit =
    isBalance &&
    (msg.title.includes('-') ||
      msg.body.includes('Biến động: -') ||
      msg.title.includes('khấu trừ'));
  return { isBalance, isDebit };
}

/** Trang Thông báo riêng biệt (biến động số dư kiểu ngân hàng, thông báo dự án nền ảnh gọn nhẹ & hệ thống). */
export default function NotificationsPage({
  activeUserId,
  messages,
  onMarkRead,
  onMarkAllRead,
  onOpenProject,
  onBack,
}: NotificationsPageProps) {
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const notifList = useMemo(
    () => messages.filter((m) => m.kind === 'notification'),
    [messages],
  );

  const unreadCount = useMemo(
    () => notifList.filter((m) => !m.readByUserIds.includes(activeUserId)).length,
    [notifList, activeUserId],
  );

  const filteredList = useMemo(() => {
    return notifList.filter((m) => {
      const isProject = Boolean(m.projectId) || (m.eventType != null && m.eventType !== 'general');
      if (filter === 'unread') return !m.readByUserIds.includes(activeUserId);
      if (filter === 'project') return isProject;
      if (filter === 'system') return !isProject;
      return true;
    });
  }, [notifList, filter, activeUserId]);

  const selectedMessage = useMemo(
    () => notifList.find((m) => m.id === selectedId) ?? null,
    [notifList, selectedId],
  );

  const handleOpenNotification = (msg: DirectInboxMessage) => {
    if (!msg.readByUserIds.includes(activeUserId)) {
      onMarkRead(msg.id);
    }
    setSelectedId(msg.id);
  };

  const filterTabs: { id: NotificationFilter; label: string }[] = [
    { id: 'all', label: `Tất cả (${notifList.length})` },
    { id: 'unread', label: `Chưa đọc (${unreadCount})` },
    { id: 'project', label: 'Dự án' },
    { id: 'system', label: 'Biến động & Hệ thống' },
  ];

  return (
    <SubPage title="Thông báo" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-3 pb-6">
        {/* Thanh tóm tắt & bộ lọc danh mục thông báo */}
        <section className="rounded-2xl bg-white p-3.5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[12.5px] text-muted tabular-nums">
              <span>Cập nhật biến động số dư, lịch mở dự án & hệ thống</span>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-mint px-3 text-[12px] font-semibold whitespace-nowrap text-brand transition active:scale-95"
              >
                <CheckCheck size={14} aria-hidden="true" />
                <span>Đọc tất cả</span>
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Phân loại thông báo"
            className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto rounded-xl bg-canvas p-1"
          >
            {filterTabs.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item.id)}
                  className={`h-9 shrink-0 rounded-lg px-3 text-[12.5px] font-semibold whitespace-nowrap transition tabular-nums ${
                    active
                      ? 'bg-white text-brand shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Danh sách thông báo */}
        {filteredList.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {filteredList.map((msg) => {
              const isRead = msg.readByUserIds.includes(activeUserId);
              const evMeta =
                msg.eventType && msg.eventType !== 'general'
                  ? PROJECT_EVENT_META[msg.eventType]
                  : null;
              const isProject = Boolean(msg.projectId) || Boolean(evMeta);
              const { isBalance, isDebit } = getBalanceAlertMeta(msg);

              // Thông báo dự án có ảnh: chữ nội dung nằm đè lên trước ảnh để gọn diện tích
              if (msg.image) {
                return (
                  <li key={msg.id}>
                    <button
                      type="button"
                      onClick={() => handleOpenNotification(msg)}
                      className={`relative flex h-40 w-full flex-col justify-between overflow-hidden rounded-2xl bg-[#083a56] p-3.5 text-left text-white shadow-sm transition active:scale-[0.99] sm:h-44 ${
                        isRead ? 'opacity-90' : 'ring-2 ring-brand/45'
                      }`}
                    >
                      <img
                        src={msg.image}
                        alt={msg.title}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-slate-950/92 via-slate-950/55 to-slate-950/25" />

                      <div className="relative z-10 flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          {evMeta && (
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10.5px] font-bold shadow-xs ${evMeta.badgeBg} ${evMeta.badgeText} ${evMeta.borderColor}`}
                            >
                              {evMeta.shortLabel}
                            </span>
                          )}
                          {msg.projectName && (
                            <span className="max-w-[160px] truncate rounded-md bg-black/45 px-2 py-0.5 font-semibold text-white/95 backdrop-blur-xs">
                              {msg.projectName}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 rounded-md bg-black/40 px-2 py-0.5 text-white/90 tabular-nums backdrop-blur-xs">
                          <span>
                            {msg.time} · {formatDate(msg.date)}
                          </span>
                          {!isRead && (
                            <span
                              aria-label="Chưa đọc"
                              className="size-2 shrink-0 rounded-full bg-red-500"
                            />
                          )}
                        </div>
                      </div>

                      <div className="relative z-10 min-w-0">
                        <p className="line-clamp-1 text-[14.5px] leading-snug font-bold text-white drop-shadow-xs">
                          {msg.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-white/85">
                          {msg.body}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              }

              return (
                <li key={msg.id}>
                  <button
                    type="button"
                    onClick={() => handleOpenNotification(msg)}
                    className={`flex w-full items-start gap-3 overflow-hidden rounded-2xl bg-white p-3.5 text-left shadow-sm transition active:scale-[0.99] ${
                      isBalance
                        ? isDebit
                          ? 'border-l-4 border-l-rose-500'
                          : 'border-l-4 border-l-emerald-500'
                        : ''
                    } ${isRead ? 'opacity-85' : 'ring-1.5 ring-brand/25'}`}
                  >
                    <span
                      className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl ${
                        isBalance
                          ? isDebit
                            ? 'bg-rose-50 text-rose-600'
                            : 'bg-emerald-50 text-emerald-600'
                          : isRead
                            ? 'bg-canvas text-muted'
                            : 'bg-brand text-white'
                      }`}
                    >
                      {isBalance ? (
                        isDebit ? (
                          <ArrowUpRight size={18} strokeWidth={2} aria-hidden="true" />
                        ) : (
                          <ArrowDownLeft size={18} strokeWidth={2} aria-hidden="true" />
                        )
                      ) : isProject ? (
                        <Building2 size={17} strokeWidth={1.85} aria-hidden="true" />
                      ) : (
                        <Bell size={17} strokeWidth={1.85} aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted tabular-nums">
                        <span className="inline-flex min-w-0 items-center gap-1 truncate font-semibold text-brand">
                          {isBalance && <Landmark size={11.5} className="shrink-0" />}
                          <span className="truncate">
                            {evMeta
                              ? `${evMeta.shortLabel}${msg.projectName ? ` · ${msg.projectName}` : ''}`
                              : msg.projectName || msg.sender}
                          </span>
                        </span>
                        <span className="shrink-0">
                          {msg.time} · {formatDate(msg.date)}
                        </span>
                      </div>

                      <div className="mt-1 flex items-start justify-between gap-2">
                        <p
                          className={`text-[14px] leading-snug tabular-nums ${
                            isBalance
                              ? isDebit
                                ? 'font-bold text-rose-700'
                                : 'font-bold text-emerald-700'
                              : isRead
                                ? 'font-medium text-ink'
                                : 'font-bold text-ink'
                          }`}
                        >
                          {msg.title}
                        </p>
                        {!isRead && (
                          <span
                            aria-label="Chưa đọc"
                            className="mt-1.5 size-2 shrink-0 rounded-full bg-red-600"
                          />
                        )}
                      </div>

                      <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed whitespace-pre-line text-muted">
                        {msg.body}
                      </p>
                    </div>

                    <ChevronRight
                      size={16}
                      className="mt-2 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-2xl bg-white px-4 py-12 text-center shadow-sm">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-canvas text-brand">
              <Bell size={22} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <p className="mt-3 text-[14.5px] font-semibold text-ink">
              {filter === 'unread'
                ? 'Không có thông báo chưa đọc'
                : filter === 'project'
                  ? 'Chưa có thông báo gói dự án'
                  : 'Chưa có thông báo mới'}
            </p>
            <p className="mt-1 text-[12.5px] text-muted">
              Các thông báo biến động số dư, lịch mở dự án và cập nhật hệ thống VinClub sẽ hiển thị tại đây.
            </p>
          </div>
        )}
      </div>

      {/* Chi tiết thông báo */}
      {selectedMessage && (() => {
        const { isBalance, isDebit } = getBalanceAlertMeta(selectedMessage);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedMessage.title}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-6"
            onClick={() => setSelectedId(null)}
          >
            {selectedMessage.image ? (
              <div
                className="relative flex min-h-[290px] w-full animate-rise flex-col justify-between overflow-hidden rounded-3xl bg-[#083a56] text-white shadow-2xl sm:max-w-lg"
                onClick={(e) => e.stopPropagation()}
              >
                <img
                  src={selectedMessage.image}
                  alt={selectedMessage.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-slate-950/95 via-slate-950/70 to-slate-950/25" />

                <div className="relative z-10 flex items-center justify-between gap-2 p-4">
                  {selectedMessage.eventType && selectedMessage.eventType !== 'general' ? (
                    <span
                      className={`rounded-md border px-2.5 py-0.5 text-[11px] font-bold shadow-sm ${PROJECT_EVENT_META[selectedMessage.eventType].badgeBg} ${PROJECT_EVENT_META[selectedMessage.eventType].badgeText} ${PROJECT_EVENT_META[selectedMessage.eventType].borderColor}`}
                    >
                      {PROJECT_EVENT_META[selectedMessage.eventType].shortLabel}
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    aria-label="Đóng"
                    onClick={() => setSelectedId(null)}
                    className="grid size-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/65"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="relative z-10 mt-10 p-5 pt-0">
                  <p className="text-[12px] font-semibold text-cyan-200">
                    {selectedMessage.projectName
                      ? `Dự án · ${selectedMessage.projectName}`
                      : selectedMessage.sender}{' '}
                    · <span className="tabular-nums">{selectedMessage.time} {formatDate(selectedMessage.date)}</span>
                  </p>
                  <h2 className="mt-1 text-[17px] leading-snug font-bold text-white">
                    {selectedMessage.title}
                  </h2>
                  <div className="mt-2 max-h-[30vh] overflow-y-auto text-[13.5px] leading-relaxed whitespace-pre-line text-white/90">
                    {selectedMessage.body}
                  </div>
                  <div className="mt-4 flex gap-2.5">
                    {selectedMessage.projectId && onOpenProject && (
                      <button
                        type="button"
                        onClick={() => {
                          const pid = selectedMessage.projectId;
                          setSelectedId(null);
                          if (pid) onOpenProject(pid);
                        }}
                        className="flex h-10.5 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ocean-cta text-[13.5px] font-semibold text-white shadow-md transition active:scale-[0.98]"
                      >
                        <span>Xem gói dự án</span>
                        <ArrowRight size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className={`h-10.5 rounded-xl text-[13.5px] font-semibold transition active:scale-[0.98] ${
                        selectedMessage.projectId && onOpenProject
                          ? 'border border-white/30 bg-white/15 px-5 text-white backdrop-blur-xs'
                          : 'w-full bg-white text-slate-900'
                      }`}
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="w-full animate-rise overflow-hidden rounded-3xl bg-white shadow-2xl sm:max-w-lg"
                onClick={(e) => e.stopPropagation()}
              >
                {isBalance && (
                  <div
                    className={`flex items-center justify-between px-5 py-3 text-white ${
                      isDebit ? 'bg-rose-600' : 'bg-emerald-600'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[13px] font-bold">
                      <Landmark size={16} />
                      <span>Thông báo biến động số dư VinClub</span>
                    </div>
                    <button
                      type="button"
                      aria-label="Đóng"
                      onClick={() => setSelectedId(null)}
                      className="grid size-8 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[12px] font-semibold text-brand">
                        {selectedMessage.projectName
                          ? `Dự án · ${selectedMessage.projectName}`
                          : selectedMessage.sender}
                      </p>
                      <h2
                        className={`mt-1 text-[17px] leading-snug font-bold tabular-nums ${
                          isBalance
                            ? isDebit
                              ? 'text-rose-700'
                              : 'text-emerald-700'
                            : 'text-ink'
                        }`}
                      >
                        {selectedMessage.title}
                      </h2>
                    </div>
                    {!isBalance && (
                      <button
                        type="button"
                        aria-label="Đóng"
                        onClick={() => setSelectedId(null)}
                        className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-canvas"
                      >
                        <X size={18} />
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-brand/10 pb-3 text-[12px] text-muted tabular-nums">
                    <span>
                      Nguồn: <strong className="text-ink">{selectedMessage.sender}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {selectedMessage.time} · {formatDate(selectedMessage.date)}
                    </span>
                  </div>

                  <div
                    className={`mt-3.5 max-h-[38vh] overflow-y-auto text-[14px] leading-relaxed whitespace-pre-line text-ink ${
                      isBalance ? 'rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 font-medium tabular-nums' : ''
                    }`}
                  >
                    {selectedMessage.body}
                  </div>

                  <div className="mt-4 flex gap-2.5">
                    {selectedMessage.projectId && onOpenProject && (
                      <button
                        type="button"
                        onClick={() => {
                          const pid = selectedMessage.projectId;
                          setSelectedId(null);
                          if (pid) onOpenProject(pid);
                        }}
                        className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ocean-cta text-[13.5px] font-semibold text-white transition active:scale-[0.98]"
                      >
                        <span>Xem gói dự án</span>
                        <ArrowRight size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className={`h-11 rounded-xl text-[14px] font-semibold transition active:scale-[0.98] ${
                        selectedMessage.projectId && onOpenProject
                          ? 'border border-brand/20 bg-white px-5 text-brand-deep'
                          : 'w-full bg-brand text-white'
                      }`}
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </SubPage>
  );
}
