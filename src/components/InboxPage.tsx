import { useEffect, useMemo, useRef, useState } from 'react';
import SignaturePad from 'signature_pad';
import {
  ArrowRight,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Eraser,
  FileSignature,
  Lock,
  Mail,
  MailOpen,
  PenTool,
  Search,
  X,
} from 'lucide-react';
import { formatDate } from '../lib/format';
import { PROJECT_EVENT_META } from '../lib/projectSchedule';
import type { DirectInboxMessage, SignatureData } from '../types';
import SubPage from './profile/SubPage';

interface InboxPageProps {
  activeUserId: string;
  memberName?: string;
  messages: DirectInboxMessage[];
  savedSignature?: SignatureData | null;
  onSaveSignature?: (data: SignatureData) => void;
  onSignContract?: (
    messageId: string,
    signatureDataUrl: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onOpenProject?: (projectId: string) => void;
  onNotify?: (text: string) => void;
  onBack: () => void;
}

type MailFilter = 'all' | 'unread' | 'contracts';

function formatSignedTime(ts?: number | null): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

/** Trang Hòm thư riêng biệt (thư 1 chiều & hợp đồng điện tử cần ký từ Ban Quản trị VinClub). */
export default function InboxPage({
  activeUserId,
  memberName,
  messages,
  savedSignature,
  onSaveSignature,
  onSignContract,
  onMarkRead,
  onMarkAllRead,
  onOpenProject,
  onNotify,
  onBack,
}: InboxPageProps) {
  const [filter, setFilter] = useState<MailFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Trạng thái ký điện tử trực tiếp tại Hòm thư
  const [signSource, setSignSource] = useState<'saved' | 'draw'>(() =>
    savedSignature?.dataUrl ? 'saved' : 'draw',
  );
  const [agreeSign, setAgreeSign] = useState(false);
  const [signingBusy, setSigningBusy] = useState(false);
  const [signError, setSignError] = useState('');
  const [padEmpty, setPadEmpty] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const padRef = useRef<SignaturePad | null>(null);

  const inboxList = useMemo(
    () => messages.filter((m) => m.kind === 'inbox'),
    [messages],
  );

  const unreadCount = useMemo(
    () => inboxList.filter((m) => !m.readByUserIds.includes(activeUserId)).length,
    [inboxList, activeUserId],
  );

  const pendingContractsCount = useMemo(
    () =>
      inboxList.filter(
        (m) => m.requiresSignature && m.contractStatus !== 'signed',
      ).length,
    [inboxList],
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inboxList.filter((m) => {
      if (filter === 'unread' && m.readByUserIds.includes(activeUserId)) {
        return false;
      }
      if (filter === 'contracts' && !m.requiresSignature) {
        return false;
      }
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        (m.contractCode?.toLowerCase().includes(q) ?? false) ||
        (m.projectName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [inboxList, filter, search, activeUserId]);

  const selectedMessage = useMemo(
    () => inboxList.find((m) => m.id === selectedId) ?? null,
    [inboxList, selectedId],
  );

  const isSelectedPendingContract = Boolean(
    selectedMessage?.requiresSignature && selectedMessage.contractStatus !== 'signed',
  );

  // Khởi tạo khung ký tay trực tiếp khi mở hợp đồng cần ký ở chế độ 'draw'
  useEffect(() => {
    if (!isSelectedPendingContract || signSource !== 'draw') {
      padRef.current?.off();
      padRef.current = null;
      return undefined;
    }
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(260, Math.round(rect.width || 320));
    const height = Math.max(130, Math.round(rect.height || 140));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(ratio, ratio);
    }

    const pad = new SignaturePad(canvas, {
      penColor: '#0A2E8A',
      minWidth: 1.4,
      maxWidth: 3.1,
      backgroundColor: 'rgba(255,255,255,0)',
    });
    pad.addEventListener('endStroke', () => {
      setPadEmpty(pad.isEmpty());
      setSignError('');
    });
    padRef.current = pad;
    setPadEmpty(true);

    return () => {
      pad.off();
      padRef.current = null;
    };
  }, [isSelectedPendingContract, signSource, selectedId]);

  const handleOpenMail = (msg: DirectInboxMessage) => {
    if (!msg.readByUserIds.includes(activeUserId)) {
      onMarkRead(msg.id);
    }
    setAgreeSign(false);
    setSignError('');
    setSignSource(savedSignature?.dataUrl ? 'saved' : 'draw');
    setSelectedId(msg.id);
  };

  const handleConfirmSignContract = async () => {
    if (!selectedMessage || !onSignContract || signingBusy) return;
    if (!agreeSign) {
      setSignError('Vui lòng đánh dấu đồng ý trước khi ký xác nhận bản hợp đồng.');
      return;
    }

    let finalSignatureUrl = '';
    if (signSource === 'saved' && savedSignature?.dataUrl) {
      finalSignatureUrl = savedSignature.dataUrl;
    } else {
      const pad = padRef.current;
      const canvas = canvasRef.current;
      if (!pad || !canvas || pad.isEmpty()) {
        setSignError('Vui lòng ký tay vào khung chữ ký trước khi xác nhận.');
        return;
      }
      // Xuất PNG gọn nhẹ nền trắng để đồng bộ Firestore nhanh & sắc nét
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = 640;
      exportCanvas.height = 280;
      const ectx = exportCanvas.getContext('2d');
      if (ectx) {
        ectx.fillStyle = '#ffffff';
        ectx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        ectx.drawImage(canvas, 0, 0, exportCanvas.width, exportCanvas.height);
        finalSignatureUrl = exportCanvas.toDataURL('image/png');
      } else {
        finalSignatureUrl = canvas.toDataURL('image/png');
      }

      // Lưu đồng bộ luôn vào Chữ ký điện tử cá nhân của hội viên
      onSaveSignature?.({
        dataUrl: finalSignatureUrl,
        mode: 'draw',
        color: '#0A2E8A',
        updatedAt: Date.now(),
      });
    }

    setSigningBusy(true);
    setSignError('');
    try {
      const res = await onSignContract(selectedMessage.id, finalSignatureUrl);
      if (res.ok) {
        onNotify?.('Đã ký xác nhận bản hợp đồng điện tử thành công');
      } else {
        setSignError(res.error ?? 'Không thể hoàn tất ký hợp đồng. Vui lòng thử lại.');
      }
    } finally {
      setSigningBusy(false);
    }
  };

  return (
    <SubPage title="Hòm thư" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-3 pb-6">
        {/* Thông tin Hòm thư & bộ lọc */}
        <section className="rounded-2xl bg-white p-3.5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-mint text-brand">
                <Mail size={17} strokeWidth={1.9} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-ink">
                  Hòm thư & Hợp đồng điện tử
                </h2>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                  Thư chính thức từ Ban Quản trị và bản hợp đồng cần ký xác nhận trực tiếp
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
                placeholder="Tìm thư, mã hợp đồng, người gửi..."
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
              className="grid shrink-0 grid-cols-3 gap-1 rounded-xl bg-canvas p-1 sm:w-72"
            >
              <button
                type="button"
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
                className={`h-9 min-w-0 truncate rounded-lg px-1.5 text-[clamp(0.68rem,3vw,0.75rem)] font-semibold transition tabular-nums sm:px-2 ${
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
                className={`h-9 min-w-0 truncate rounded-lg px-1.5 text-[clamp(0.68rem,3vw,0.75rem)] font-semibold transition tabular-nums sm:px-2 ${
                  filter === 'unread'
                    ? 'bg-white text-brand shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Chưa đọc ({unreadCount})
              </button>
              <button
                type="button"
                aria-pressed={filter === 'contracts'}
                onClick={() => setFilter('contracts')}
                className={`h-9 min-w-0 truncate rounded-lg px-1.5 text-[clamp(0.68rem,3vw,0.75rem)] font-semibold transition tabular-nums sm:px-2 ${
                  filter === 'contracts'
                    ? 'bg-white text-brand shadow-xs'
                    : pendingContractsCount > 0
                      ? 'text-amber-700 hover:text-amber-800'
                      : 'text-muted hover:text-ink'
                }`}
              >
                Hợp đồng ({pendingContractsCount})
              </button>
            </div>
          </div>
        </section>

        {/* Danh sách thư */}
        {filteredList.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {filteredList.map((msg) => {
              const isRead = msg.readByUserIds.includes(activeUserId);
              const isContract = Boolean(msg.requiresSignature);
              const isSigned = isContract && msg.contractStatus === 'signed';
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
                      isContract && !isSigned
                        ? 'ring-1.5 ring-amber-400/70'
                        : isRead
                          ? 'opacity-90'
                          : 'ring-1.5 ring-brand/25'
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl ${
                        isContract
                          ? isSigned
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                          : isRead
                            ? 'bg-canvas text-muted'
                            : 'bg-brand text-white'
                      }`}
                    >
                      {isContract ? (
                        <FileSignature size={18} strokeWidth={1.85} aria-hidden="true" />
                      ) : isRead ? (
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

                      {isContract && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isSigned
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-800 ring-1 ring-amber-300/70'
                            }`}
                          >
                            {isSigned ? (
                              <>
                                <CheckCircle2 size={12} />
                                <span>Đã ký điện tử</span>
                              </>
                            ) : (
                              <>
                                <PenTool size={11} />
                                <span>Cần ký xác nhận ngay</span>
                              </>
                            )}
                          </span>
                          {msg.contractCode && (
                            <span className="text-[11px] font-medium text-muted tabular-nums">
                              Mã: {msg.contractCode}
                            </span>
                          )}
                        </div>
                      )}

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
                : filter === 'contracts'
                  ? 'Chưa có bản hợp đồng nào trong hòm thư'
                  : filter === 'unread'
                    ? 'Bạn đã đọc hết thư trong hòm thư'
                    : 'Hòm thư đang trống'}
            </p>
            <p className="mt-1 text-[12.5px] text-muted">
              {search.trim()
                ? 'Thử nhập từ khóa khác hoặc xóa bộ lọc tìm kiếm.'
                : 'Thư điện tử chính thức và bản hợp đồng cần ký từ Ban Quản trị sẽ hiển thị tại đây.'}
            </p>
          </div>
        )}
      </div>

      {/* Chi tiết bức thư & Khu vực ký điện tử trực tiếp */}
      {selectedMessage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedMessage.title}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-2 sm:items-center sm:p-6"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="flex max-h-[90dvh] w-full animate-rise flex-col overflow-hidden rounded-3xl bg-white shadow-2xl sm:max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedMessage.image && (
              <div className="relative aspect-video w-full shrink-0 bg-[#083a56]">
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

            <div className="no-scrollbar flex-1 overflow-y-auto p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-brand">
                    {selectedMessage.requiresSignature
                      ? `Bản hợp đồng điện tử${selectedMessage.contractCode ? ` · ${selectedMessage.contractCode}` : ''}`
                      : 'Hòm thư 1 chiều · VinClub'}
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

              <div className="mt-3.5 rounded-2xl bg-canvas/55 p-3.5 text-[14px] leading-relaxed whitespace-pre-line text-ink">
                {selectedMessage.body}
              </div>

              {/* KHU VỰC KÝ ĐIỆN TỬ TRỰC TIẾP KHI LÀ BẢN HỢP ĐỒNG */}
              {selectedMessage.requiresSignature && (
                <div className="mt-4 rounded-2xl border border-brand/20 bg-white p-4">
                  {selectedMessage.contractStatus === 'signed' ? (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-emerald-700">
                        <CheckCircle2 size={18} />
                        <p className="text-[14px] font-bold">Đã ký xác nhận điện tử</p>
                      </div>
                      <dl className="grid grid-cols-2 gap-2 rounded-xl bg-emerald-50/70 p-3 text-[12px]">
                        <div>
                          <dt className="text-slate-500">Người ký</dt>
                          <dd className="font-semibold text-slate-900">
                            {selectedMessage.signedByName || memberName || 'Hội viên VinClub'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Thời gian ký</dt>
                          <dd className="font-semibold text-slate-900 tabular-nums">
                            {formatSignedTime(selectedMessage.signedAt)}
                          </dd>
                        </div>
                      </dl>
                      {selectedMessage.signatureDataUrl && (
                        <div className="rounded-xl border border-emerald-200 bg-white p-3 text-center">
                          <img
                            src={selectedMessage.signatureDataUrl}
                            alt="Chữ ký điện tử đã xác nhận"
                            className="mx-auto max-h-24 object-contain"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-[13.5px] font-bold text-brand-deep">
                          <FileSignature size={16} />
                          <span>Ký điện tử trực tiếp</span>
                        </p>
                        {savedSignature?.dataUrl && (
                          <div className="flex gap-1 rounded-lg bg-canvas p-0.5 text-[11.5px] font-semibold">
                            <button
                              type="button"
                              onClick={() => {
                                setSignSource('saved');
                                setSignError('');
                              }}
                              className={`rounded-md px-2.5 py-1 transition ${
                                signSource === 'saved'
                                  ? 'bg-white text-brand shadow-xs'
                                  : 'text-muted'
                              }`}
                            >
                              Chữ ký đã lưu
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSignSource('draw');
                                setSignError('');
                              }}
                              className={`rounded-md px-2.5 py-1 transition ${
                                signSource === 'draw'
                                  ? 'bg-white text-brand shadow-xs'
                                  : 'text-muted'
                              }`}
                            >
                              Ký tay mới
                            </button>
                          </div>
                        )}
                      </div>

                      {signSource === 'saved' && savedSignature?.dataUrl ? (
                        <div className="rounded-xl border border-brand/15 bg-canvas/40 p-3 text-center">
                          <img
                            src={savedSignature.dataUrl}
                            alt="Chữ ký điện tử đã lưu"
                            className="mx-auto max-h-24 object-contain"
                          />
                          <p className="mt-1.5 text-[11.5px] text-muted">
                            Sử dụng chữ ký điện tử đã lưu của <strong>{memberName}</strong>
                          </p>
                        </div>
                      ) : (
                        <div>
                          <div className="relative overflow-hidden rounded-xl border-2 border-dashed border-brand/25 bg-[#fafcfd]">
                            <canvas
                              ref={canvasRef}
                              className="block h-36 w-full touch-none cursor-crosshair"
                            />
                            {padEmpty && (
                              <span className="pointer-events-none absolute inset-0 grid place-items-center text-[12.5px] text-muted/70">
                                Ký tay trực tiếp vào khung này
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-muted">
                            <span>Chữ ký sẽ đồng bộ vào hồ sơ chữ ký điện tử của bạn</span>
                            <button
                              type="button"
                              onClick={() => {
                                padRef.current?.clear();
                                setPadEmpty(true);
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                            >
                              <Eraser size={12} />
                              <span>Xóa nét</span>
                            </button>
                          </div>
                        </div>
                      )}

                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-canvas/70 p-2.5 text-[12.5px] leading-snug text-ink select-none">
                        <input
                          type="checkbox"
                          checked={agreeSign}
                          onChange={(e) => {
                            setAgreeSign(e.target.checked);
                            setSignError('');
                          }}
                          className="mt-0.5 size-4.5 shrink-0 accent-[#077d8e]"
                        />
                        <span>
                          Tôi đã đọc kỹ toàn bộ nội dung bản hợp đồng và đồng ý xác nhận bằng chữ ký điện tử.
                        </span>
                      </label>

                      {signError && (
                        <p className="text-[12px] font-semibold text-red-600">{signError}</p>
                      )}

                      <button
                        type="button"
                        disabled={signingBusy}
                        onClick={() => void handleConfirmSignContract()}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-deep text-[13.5px] font-semibold text-white transition hover:bg-brand active:scale-[0.98] disabled:opacity-50"
                      >
                        <FileSignature size={16} />
                        <span>{signingBusy ? 'Đang xác nhận chữ ký...' : 'Ký xác nhận hợp đồng'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {!selectedMessage.requiresSignature && (
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-canvas px-3 py-2.5 text-[12px] text-muted">
                  <Lock size={14} className="shrink-0 text-brand" aria-hidden="true" />
                  <span>
                    Đây là thư thông báo 1 chiều từ Ban Quản trị VinClub, không hỗ trợ trả lời trực tiếp.
                  </span>
                </div>
              )}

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
