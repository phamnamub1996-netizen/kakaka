import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCheck,
  ChevronRight,
  Lock,
  Mail,
  MailOpen,
  Search,
  X,
} from 'lucide-react';
import { formatDate } from '../lib/format';
import { PROJECT_EVENT_META } from '../lib/projectSchedule';
import type { DirectInboxMessage } from '../types';
import SubPage from './profile/SubPage';

interface InboxPageProps {
  activeUserId: string;
  messages: DirectInboxMessage[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenProject?: (projectId: string) => void;
  onBack: () => void;
}

type MailFilter = 'all' | 'unread';

/** Trang Hòm thư riêng biệt (thư 1 chiều từ Ban Quản trị & Hệ thống VinClub). */
export default function InboxPage({
  activeUserId,
  messages,
  onMarkRead,
  onMarkAllRead,
  onOpenProject,
  onBack,
}: InboxPageProps) {
  const [filter, setFilter] = useState<MailFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const inboxList = useMemo(
    () => messages.filter((m) => m.kind === 'inbox'),
    [messages],
  );

  const unreadCount = useMemo(
    () => inboxList.filter((m) => !m.readByUserIds.includes(activeUserId)).length,
    [inboxList, activeUserId],
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inboxList.filter((m) => {
      if (filter === 'unread' && m.readByUserIds.includes(activeUserId)) {
        return false;
      }
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        (m.projectName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [inboxList, filter, search, activeUserId]);

  const selectedMessage = useMemo(
    () => inboxList.find((m) => m.id === selectedId) ?? null,
    [inboxList, selectedId],
  );

  const handleOpenMail = (msg: DirectInboxMessage) => {
    if (!msg.readByUserIds.includes(activeUserId)) {
      onMarkRead(msg.id);
    }
    setSelectedId(msg.id);
  };

  return (
    <SubPage title="Hòm thư" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-3 pb-6">
        {/* Thông tin Hòm thư chính thức 1 chiều */}
        <section className="rounded-2xl bg-white p-3.5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-mint text-brand">
                <Lock size={17} strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-ink">
                  Hòm thư chính thức 1 chiều
                </h2>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                  Văn bản xác nhận, quyết định và thư gửi trực tiếp từ Ban Quản trị VinClub · Chỉ đọc
                </p>
              </div>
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

          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm thư theo tiêu đề, người gửi..."
                aria-label="Tìm thư trong hòm thư"
                className="h-11 w-full rounded-xl border border-brand/15 bg-canvas/70 pr-9 pl-9 text-[13.5px] text-ink placeholder:text-muted focus:border-brand focus:bg-white focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => setSearch('')}
                  className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-white"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Lọc trạng thái thư"
              className="grid shrink-0 grid-cols-2 gap-1 rounded-xl bg-canvas p-1 sm:w-52"
            >
              <button
                type="button"
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
                className={`h-9 rounded-lg px-3 text-[12.5px] font-semibold whitespace-nowrap transition tabular-nums ${
                  filter === 'all'
                    ? 'bg-white text-brand shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Tất cả ({inboxList.length})
              </button>
              <button
                type="button"
                aria-pressed={filter === 'unread'}
                onClick={() => setFilter('unread')}
                className={`h-9 rounded-lg px-3 text-[12.5px] font-semibold whitespace-nowrap transition tabular-nums ${
                  filter === 'unread'
                    ? 'bg-white text-brand shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Chưa đọc ({unreadCount})
              </button>
            </div>
          </div>
        </section>

        {/* Danh sách thư */}
        {filteredList.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {filteredList.map((msg) => {
              const isRead = msg.readByUserIds.includes(activeUserId);
              const evMeta =
                msg.eventType && msg.eventType !== 'general'
                  ? PROJECT_EVENT_META[msg.eventType]
                  : null;
              return (
                <li key={msg.id}>
                  <button
                    type="button"
                    onClick={() => handleOpenMail(msg)}
                    className={`flex w-full items-start gap-3 rounded-2xl bg-white p-3.5 text-left shadow-sm transition active:scale-[0.99] ${
                      isRead ? 'opacity-85' : 'ring-1.5 ring-brand/25'
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl ${
                        isRead ? 'bg-canvas text-muted' : 'bg-brand text-white'
                      }`}
                    >
                      {isRead ? (
                        <MailOpen size={18} strokeWidth={1.85} aria-hidden="true" />
                      ) : (
                        <Mail size={18} strokeWidth={1.85} aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted tabular-nums">
                        <span className="truncate font-semibold text-brand">{msg.sender}</span>
                        <span className="shrink-0">
                          {msg.time} · {formatDate(msg.date)}
                        </span>
                      </div>

                      <div className="mt-1 flex items-start justify-between gap-2">
                        <p
                          className={`text-[14px] leading-snug text-ink ${
                            isRead ? 'font-medium' : 'font-bold'
                          }`}
                        >
                          {msg.title}
                        </p>
                        {!isRead && (
                          <span
                            aria-label="Thư chưa đọc"
                            className="mt-1.5 size-2 shrink-0 rounded-full bg-red-600"
                          />
                        )}
                      </div>

                      <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-muted">
                        {msg.body}
                      </p>

                      {evMeta && (
                        <p className="mt-1.5 text-[11px] font-semibold text-brand-deep">
                          {evMeta.shortLabel}
                          {msg.projectName ? ` · ${msg.projectName}` : ''}
                        </p>
                      )}
                    </div>

                    {msg.image ? (
                      <img
                        src={msg.image}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="mt-1 h-14 w-20 shrink-0 rounded-xl bg-[#083a56] object-cover"
                      />
                    ) : (
                      <ChevronRight
                        size={17}
                        className="mt-2 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-2xl bg-white px-4 py-12 text-center shadow-sm">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-canvas text-brand">
              <MailOpen size={22} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <p className="mt-3 text-[14.5px] font-semibold text-ink">
              {search.trim()
                ? 'Không tìm thấy thư phù hợp'
                : filter === 'unread'
                  ? 'Bạn đã đọc hết thư trong hòm thư'
                  : 'Hòm thư đang trống'}
            </p>
            <p className="mt-1 text-[12.5px] text-muted">
              {search.trim()
                ? 'Thử nhập từ khóa khác hoặc xóa bộ lọc tìm kiếm.'
                : 'Các thư điện tử chính thức, xác nhận hợp đồng và văn bản từ Ban Quản trị sẽ hiển thị tại đây.'}
            </p>
          </div>
        )}
      </div>

      {/* Chi tiết bức thư 1 chiều */}
      {selectedMessage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedMessage.title}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-6"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="w-full animate-rise overflow-hidden rounded-3xl bg-white shadow-2xl sm:max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedMessage.image && (
              <div className="relative aspect-video w-full bg-[#083a56]">
                <img
                  src={selectedMessage.image}
                  alt={selectedMessage.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  aria-label="Đóng"
                  onClick={() => setSelectedId(null)}
                  className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/65"
                >
                  <X size={18} />
                </button>
              </div>
            )}

            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-brand">
                    Hòm thư 1 chiều · VinClub
                  </p>
                  <h2 className="mt-1 text-[17px] leading-snug font-bold text-ink">
                    {selectedMessage.title}
                  </h2>
                </div>
                {!selectedMessage.image && (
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
                  Từ: <strong className="text-ink">{selectedMessage.sender}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {selectedMessage.time} · {formatDate(selectedMessage.date)}
                </span>
              </div>

              <div className="mt-3.5 max-h-[38vh] overflow-y-auto text-[14px] leading-relaxed whitespace-pre-line text-ink">
                {selectedMessage.body}
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-xl bg-canvas px-3 py-2.5 text-[12px] text-muted">
                <Lock size={14} className="shrink-0 text-brand" aria-hidden="true" />
                <span>
                  Đây là thư thông báo 1 chiều từ Ban Quản trị VinClub, không hỗ trợ trả lời trực tiếp.
                </span>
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
        </div>
      )}
    </SubPage>
  );
}
