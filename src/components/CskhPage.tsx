import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AlertCircle, CheckCheck, ChevronLeft, ImagePlus, SendHorizontal, X } from 'lucide-react';
import { compressProjectImage } from '../lib/imageCompress';
import type { CskhChatImage, CskhChatMessage } from '../types';

import cskhSupportAvatar from '../assets/images/cskh_support_avatar_1798406948122.jpg';

const CSKH_AVATAR_URL = cskhSupportAvatar;

interface ChatImage {
  id: string;
  url: string;
  name: string;
}

interface ChatMessage {
  id: string | number;
  from: 'bot' | 'admin' | 'user';
  senderName?: string;
  text: string;
  images?: ChatImage[];
  time: string;
  timestamp?: number;
  delivery?: CskhChatMessage['delivery'];
}

export interface CskhSendPayload {
  text: string;
  images: ChatImage[];
}

interface CskhPageProps {
  open: boolean;
  onClose: () => void;
  initialMessage?: { id: number; text: string } | null;
  onConsumeInitialMessage?: () => void;
  liveMessages?: CskhChatMessage[];
  quickQuestions?: string[];
  onSendLiveMessage?: (payload: { text: string; images: CskhChatImage[] }) => void;
  onRetryLiveMessage?: (messageId: string) => void;
  onSend?: (payload: CskhSendPayload) => Promise<string>;
}

const MAX_IMAGES = 3;
const MAX_IMAGE_CHARS = 240_000;
const GROUP_GAP_MS = 5 * 60 * 1000;
const GREETING = 'Xin chào! CSKH VinClub trực tuyến 24/7 sẵn sàng hỗ trợ bạn ngay.';
const DEFAULT_QUICK_QUESTIONS = ['Nạp tiền VNĐ', 'Rút tiền VNĐ', 'Gặp tư vấn viên'];

const formatNow = () =>
  new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

function formatDividerTime(ts?: number, fallback?: string): string {
  if (!ts) return fallback || '';
  const d = new Date(ts);
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const timeStr = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  if (isToday) return timeStr;
  const dateStr = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
  return `${dateStr} · ${timeStr}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

function getBubbleRadius(isUser: boolean, isFirst: boolean, isLast: boolean): string {
  if (isFirst && isLast) return 'rounded-[20px]';
  if (isUser) {
    if (isFirst) return 'rounded-[20px] rounded-br-[6px]';
    if (isLast) return 'rounded-[20px] rounded-tr-[6px]';
    return 'rounded-[20px] rounded-r-[6px]';
  }
  if (isFirst) return 'rounded-[20px] rounded-bl-[6px]';
  if (isLast) return 'rounded-[20px] rounded-tl-[6px]';
  return 'rounded-[20px] rounded-l-[6px]';
}

export default function CskhPage({
  open,
  onClose,
  initialMessage,
  onConsumeInitialMessage,
  liveMessages,
  quickQuestions,
  onSendLiveMessage,
  onRetryLiveMessage,
  onSend,
}: CskhPageProps) {
  const activeQuickQuestions =
    Array.isArray(quickQuestions) && quickQuestions.length > 0
      ? quickQuestions
      : DEFAULT_QUICK_QUESTIONS;
  const isLiveMode = typeof onSendLiveMessage === 'function';

  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastInitialIdRef = useRef<number | null>(null);
  const prevOpenRef = useRef(false);

  const [localMessages, setLocalMessages] = useState<ChatMessage[]>(() => [
    { id: 'local-0', from: 'bot', text: GREETING, time: formatNow(), timestamp: Date.now() },
  ]);
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<ChatImage[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [sending, setSending] = useState(false);
  const [previewImage, setPreviewImage] = useState<ChatImage | null>(null);
  const [expandedTimeId, setExpandedTimeId] = useState<string | number | null>(null);
  const [viewportBox, setViewportBox] = useState<{
    top: number;
    height: number;
    keyboardOpen: boolean;
    isMobile: boolean;
  } | null>(null);

  const renderedMessages: ChatMessage[] = useMemo(() => {
    if (!isLiveMode) return localMessages;
    if (liveMessages && liveMessages.length > 0) {
      return liveMessages.map((m) => ({
        id: m.id,
        from: m.from,
        senderName: m.senderName,
        text: m.text,
        images: m.images,
        time: m.timeLabel,
        timestamp: m.timestamp,
        delivery: m.delivery,
      }));
    }
    return [
      {
        id: 'live-greeting',
        from: 'admin' as const,
        senderName: 'CSKH VinClub',
        text: GREETING,
        time: formatNow(),
        timestamp: undefined,
      },
    ];
  }, [isLiveMode, liveMessages, localMessages]);

  const lastUserMessageIndex = useMemo(() => {
    for (let i = renderedMessages.length - 1; i >= 0; i -= 1) {
      if (renderedMessages[i].from === 'user') return i;
    }
    return -1;
  }, [renderedMessages]);

  // Focus heading on open for accessibility
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement as HTMLElement | null;
    headingRef.current?.focus();
    return () => previous?.focus();
  }, [open]);

  // Sync mobile standalone PWA overlay precisely with visualViewport so the
  // composer stays above the soft keyboard and never hides typed characters.
  useEffect(() => {
    if (!open) {
      setViewportBox(null);
      return undefined;
    }
    const syncViewport = () => {
      const vv = window.visualViewport;
      const isMobile = window.innerWidth < 768;
      if (!vv) {
        setViewportBox(null);
        return;
      }
      const keyboardOpen = window.innerHeight - vv.height > 120;
      setViewportBox({
        top: Math.max(0, Math.round(vv.offsetTop)),
        height: Math.max(220, Math.round(vv.height)),
        keyboardOpen,
        isMobile,
      });
    };
    syncViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, [open]);

  // Auto-grow composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [draft, open]);

  // Auto-scroll to newest message & whenever the keyboard opens/resizes
  const lastRenderedMsg = renderedMessages[renderedMessages.length - 1];
  const lastRenderedKey = lastRenderedMsg
    ? `${lastRenderedMsg.id}:${lastRenderedMsg.text}:${lastRenderedMsg.images?.length ?? 0}`
    : 'empty';

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      return undefined;
    }
    const listEl = listRef.current;
    if (!listEl) return undefined;
    const isInitialOpen = !prevOpenRef.current;
    prevOpenRef.current = true;
    const raf = requestAnimationFrame(() => {
      listEl.scrollTo({
        top: listEl.scrollHeight,
        behavior: isInitialOpen || viewportBox?.keyboardOpen ? 'auto' : 'smooth',
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [lastRenderedKey, renderedMessages.length, attachments.length, sending, open, viewportBox?.height, viewportBox?.keyboardOpen]);

  // Clear expanded timestamp if the message was deleted by Admin
  useEffect(() => {
    if (expandedTimeId === null) return;
    if (!renderedMessages.some((m) => m.id === expandedTimeId)) {
      setExpandedTimeId(null);
    }
  }, [renderedMessages, expandedTimeId]);

  // Tự động gửi tin nhắn chuyển tiếp (ví dụ từ trang Nạp tiền) đúng 1 lần theo id.
  useEffect(() => {
    if (!open || !initialMessage) return;
    if (lastInitialIdRef.current === initialMessage.id) return;
    lastInitialIdRef.current = initialMessage.id;

    const text = initialMessage.text.trim();
    if (!text) {
      onConsumeInitialMessage?.();
      return;
    }

    onConsumeInitialMessage?.();

    if (isLiveMode && onSendLiveMessage) {
      onSendLiveMessage({ text, images: [] });
      return;
    }

    setLocalMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, from: 'user', text, time: formatNow(), timestamp: Date.now() },
    ]);
    if (onSend) {
      setSending(true);
      onSend({ text, images: [] })
        .then((reply) => {
          setLocalMessages((prev) => [
            ...prev,
            { id: `b-${Date.now()}`, from: 'bot', text: reply, time: formatNow(), timestamp: Date.now() },
          ]);
        })
        .catch(() => {
          setLocalMessages((prev) => [
            ...prev,
            {
              id: `e-${Date.now()}`,
              from: 'bot',
              text: 'Tin nhắn chưa gửi được. Hãy kiểm tra kết nối mạng rồi gửi lại.',
              time: formatNow(),
              timestamp: Date.now(),
            },
          ]);
        })
        .finally(() => setSending(false));
    }
  }, [open, initialMessage, onConsumeInitialMessage, isLiveMode, onSendLiveMessage, onSend]);

  if (!open) return null;

  const canSend = (draft.trim().length > 0 || attachments.length > 0) && !sending;
  const isKeyboardOpen = Boolean(viewportBox?.isMobile && viewportBox?.keyboardOpen);
  const mobileViewportStyle =
    viewportBox?.isMobile
      ? {
          top: `${viewportBox.top}px`,
          height: `${viewportBox.height}px`,
          bottom: 'auto',
        }
      : undefined;

  const handleFilesChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    const imageFiles = files.filter((file) => file.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setUploadError('Vui lòng chọn tệp hình ảnh (PNG, JPG, WEBP...).');
      return;
    }

    const remaining = MAX_IMAGES - attachments.length;
    if (remaining <= 0) {
      setUploadError(`Mỗi tin nhắn chỉ gửi tối đa ${MAX_IMAGES} hình ảnh.`);
      return;
    }

    const selected = imageFiles.slice(0, remaining);
    try {
      const urls = await Promise.all(
        selected.map(async (file) => {
          try {
            const compressed = await compressProjectImage(file, {
              maxWidth: 960,
              maxHeight: 960,
              maxChars: 160_000,
            });
            return compressed.dataUrl;
          } catch {
            const raw = await readFileAsDataUrl(file);
            if (raw.length > MAX_IMAGE_CHARS) throw new Error('Ảnh vượt dung lượng cho phép');
            return raw;
          }
        }),
      );
      const next: ChatImage[] = selected.map((file, idx) => ({
        id: `${Date.now()}-${idx}-${file.name.slice(0, 32)}`,
        url: urls[idx],
        name: file.name,
      }));
      setAttachments((prev) => [...prev, ...next]);
      if (imageFiles.length > remaining) {
        setUploadError(`Đã chọn ${remaining} ảnh đầu tiên (tối đa ${MAX_IMAGES} ảnh mỗi lần gửi).`);
      } else if (imageFiles.length < files.length) {
        setUploadError('Một số tệp không phải hình ảnh đã được bỏ qua.');
      } else {
        setUploadError('');
      }
    } catch {
      setUploadError('Không thể đọc hình ảnh vừa chọn hoặc ảnh quá lớn.');
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
    setUploadError('');
  };

  const sendPayload = async (rawText: string, imagesToSend: ChatImage[]) => {
    const text = rawText.trim();
    if ((!text && imagesToSend.length === 0) || sending) return;

    setDraft('');
    setAttachments([]);
    setUploadError('');

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    if (isLiveMode && onSendLiveMessage) {
      onSendLiveMessage({ text, images: imagesToSend });
      return;
    }

    const now = Date.now();
    setLocalMessages((prev) => [
      ...prev,
      {
        id: `u-${now}`,
        from: 'user',
        text,
        images: imagesToSend.length > 0 ? imagesToSend : undefined,
        time: formatNow(),
        timestamp: now,
      },
    ]);

    if (!onSend) return;
    setSending(true);
    try {
      const reply = await onSend({ text, images: imagesToSend });
      setLocalMessages((prev) => [
        ...prev,
        { id: `b-${Date.now()}`, from: 'bot', text: reply, time: formatNow(), timestamp: Date.now() },
      ]);
    } catch {
      setLocalMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          from: 'bot',
          text: 'Tin nhắn chưa gửi được. Hãy kiểm tra kết nối mạng rồi gửi lại.',
          time: formatNow(),
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendPayload(draft, attachments);
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) {
        void sendPayload(draft, attachments);
      }
    }
  };

  const showWelcomeProfile =
    renderedMessages.length <= 1 && renderedMessages[0]?.id === 'live-greeting';

  return (
    <div
      style={mobileViewportStyle}
      className="fixed inset-x-0 top-0 bottom-0 z-60 flex items-center justify-center bg-slate-950/35 backdrop-blur-[2px] md:inset-0 md:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="relative flex size-full animate-rise flex-col overflow-hidden bg-white text-[#050505] outline-none md:h-[min(86dvh,780px)] md:max-w-2xl md:rounded-[28px] md:shadow-2xl md:ring-1 md:ring-black/10"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.defaultPrevented) {
            if (previewImage) {
              event.preventDefault();
              setPreviewImage(null);
            } else {
              onClose();
            }
          }
        }}
      >
        {/* Messenger-style Top Bar */}
        <header className="relative z-10 flex shrink-0 items-center gap-2 border-b border-[#E4E6EB] bg-white/95 px-2 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-md sm:px-3.5">
          <button
            type="button"
            aria-label="Quay lại"
            onClick={onClose}
            className="grid size-10 shrink-0 place-items-center rounded-full text-[#0084FF] transition hover:bg-[#F0F2F5] active:scale-95 focus-visible:outline-[#0084FF]"
          >
            <ChevronLeft size={26} strokeWidth={2.1} />
          </button>

          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-[#F0F2F5]">
              <img
                src={CSKH_AVATAR_URL}
                alt="CSKH VinClub"
                referrerPolicy="no-referrer"
                className="size-full rounded-full object-cover object-top"
              />
              <span
                aria-hidden="true"
                className="absolute right-0 bottom-0 size-3 rounded-full bg-[#31A24C] ring-2 ring-white"
              />
            </span>

            <div className="min-w-0 flex-1">
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="truncate text-[16px] leading-tight font-bold text-[#050505] outline-none"
              >
                CSKH VinClub
              </h1>
              <p className="truncate text-[12px] leading-tight font-medium text-[#65676B]">
                Đang hoạt động · Trực tuyến 24/7
              </p>
            </div>
          </div>
        </header>

        {/* Message Feed */}
        <div
          ref={listRef}
          aria-live="polite"
          className="flex-1 overflow-x-hidden overflow-y-auto overscroll-contain bg-white px-3 py-3 sm:px-4"
        >
          <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-end">
            {/* Messenger Conversation Intro Card */}
            {showWelcomeProfile && (
              <div className="mb-5 flex flex-col items-center px-6 pt-6 pb-2 text-center">
                <span className="relative mb-3 block size-16 overflow-hidden rounded-full bg-[#F0F2F5] ring-2 ring-[#E4E6EB]">
                  <img
                    src={CSKH_AVATAR_URL}
                    alt="CSKH VinClub"
                    referrerPolicy="no-referrer"
                    className="size-full object-cover object-top"
                  />
                </span>
                <p className="text-[17px] font-bold text-[#050505]">CSKH VinClub</p>
                <p className="mt-0.5 text-[13px] text-[#65676B]">
                  Kênh hỗ trợ hội viên trực tuyến 24/7
                </p>
                <p className="mt-1 text-[12px] text-[#8A8D91]">
                  Bạn có thể nhắn tin hoặc gửi ảnh chứng từ để được xử lý ngay.
                </p>
              </div>
            )}

            <ul className="flex flex-col">
              {renderedMessages.map((message, idx) => {
                const prev = renderedMessages[idx - 1];
                const next = renderedMessages[idx + 1];
                const isUser = message.from === 'user';
                const prevSameSide = prev ? (prev.from === 'user') === isUser : false;
                const nextSameSide = next ? (next.from === 'user') === isUser : false;

                const gapFromPrev =
                  prev && message.timestamp && prev.timestamp
                    ? message.timestamp - prev.timestamp
                    : 0;
                const gapToNext =
                  next && message.timestamp && next.timestamp
                    ? next.timestamp - message.timestamp
                    : 0;

                const showTimeDivider =
                  idx === 0 || (message.timestamp && prev?.timestamp && gapFromPrev > GROUP_GAP_MS);
                const breakNextGroup =
                  !nextSameSide || Boolean(next?.timestamp && message.timestamp && gapToNext > GROUP_GAP_MS);

                const isFirstInGroup = !prevSameSide || Boolean(showTimeDivider);
                const isLastInGroup = breakNextGroup;

                const images = message.images ?? [];
                const bubbleRadius = getBubbleRadius(isUser, isFirstInGroup, isLastInGroup);
                const showExactTime = expandedTimeId === message.id;
                const showSentReceipt = isUser && idx === lastUserMessageIndex;

                return (
                  <li
                    key={message.id}
                    className={`flex flex-col ${
                      showTimeDivider ? 'mt-3 first:mt-0' : isFirstInGroup ? 'mt-3' : 'mt-0.5'
                    }`}
                  >
                    {showTimeDivider && (message.timestamp || message.time) && (
                      <div className="mb-2.5 flex justify-center">
                        <span className="text-[11px] font-medium text-[#65676B] tabular-nums">
                          {formatDividerTime(message.timestamp, message.time)}
                        </span>
                      </div>
                    )}

                    {!isUser && isFirstInGroup && message.senderName && (
                      <span className="mb-1 ml-10 text-[11px] font-medium text-[#65676B]">
                        {message.senderName}
                      </span>
                    )}

                    <div
                      className={`flex items-end gap-2 ${
                        isUser ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {!isUser &&
                        (isLastInGroup ? (
                          <img
                            src={CSKH_AVATAR_URL}
                            alt="CSKH VinClub"
                            referrerPolicy="no-referrer"
                            className="size-7 shrink-0 rounded-full object-cover object-top"
                          />
                        ) : (
                          <span className="w-7 shrink-0" aria-hidden="true" />
                        ))}

                      <div
                        className={`flex max-w-[78%] min-w-0 flex-col gap-1 sm:max-w-[68%] ${
                          isUser ? 'items-end' : 'items-start'
                        }`}
                      >
                        {images.length > 0 && (
                          <div
                            className={`grid max-w-full gap-1 ${
                              images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                            }`}
                          >
                            {images.map((img) => (
                              <button
                                key={img.id}
                                type="button"
                                onClick={() => setPreviewImage(img)}
                                aria-label={`Xem hình ảnh ${img.name}`}
                                className={`overflow-hidden border border-[#E4E6EB] bg-[#F0F2F5] transition active:scale-[0.98] ${
                                  images.length === 1 ? 'rounded-[18px]' : 'rounded-[14px]'
                                }`}
                              >
                                <img
                                  src={img.url}
                                  alt={img.name}
                                  className={`block object-cover ${
                                    images.length === 1
                                      ? 'max-h-60 w-full max-w-[240px]'
                                      : 'aspect-square w-full max-w-[116px]'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        )}

                        {message.text && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedTimeId((prevId) =>
                                prevId === message.id ? null : message.id,
                              )
                            }
                            className={`max-w-full cursor-pointer px-3.5 py-2 text-left text-[15px] leading-[1.38] break-words whitespace-pre-wrap transition active:opacity-85 ${bubbleRadius} ${
                              isUser
                                ? 'bg-gradient-to-br from-[#0099FF] to-[#006AFF] text-white'
                                : 'bg-[#F0F2F5] text-[#050505]'
                            }`}
                          >
                            {message.text}
                          </button>
                        )}
                      </div>
                    </div>

                    {showExactTime && (
                      <span
                        className={`mt-1 text-[11px] font-medium text-[#65676B] tabular-nums ${
                          isUser ? 'self-end pr-1' : 'self-start pl-10'
                        }`}
                      >
                        {formatDividerTime(message.timestamp, message.time)}
                      </span>
                    )}

                    {isUser && message.delivery === 'failed' && (
                      <button
                        type="button"
                        onClick={() => onRetryLiveMessage?.(String(message.id))}
                        className="mt-1 flex items-center gap-1 self-end pr-1 text-[11px] font-semibold text-red-600"
                      >
                        <AlertCircle size={13} strokeWidth={2.2} />
                        <span>Chưa gửi được · Gửi lại</span>
                      </button>
                    )}

                    {isUser && message.delivery === 'sending' && (
                      <span className="mt-1 self-end pr-1 text-[11px] font-medium text-[#65676B]">
                        Đang gửi…
                      </span>
                    )}

                    {showSentReceipt && !message.delivery && !showExactTime && (
                      <span className="mt-1 flex items-center justify-end gap-1 pr-1 text-[11px] font-medium text-[#65676B]">
                        <CheckCheck size={13} strokeWidth={2.2} className="text-[#0084FF]" />
                        <span>Đã gửi{message.time ? ` · ${message.time}` : ''}</span>
                      </span>
                    )}
                  </li>
                );
              })}

              {sending && (
                <li className="mt-3 flex items-end gap-2">
                  <img
                    src={CSKH_AVATAR_URL}
                    alt="CSKH VinClub"
                    referrerPolicy="no-referrer"
                    className="size-7 shrink-0 rounded-full object-cover object-top"
                  />
                  <div
                    aria-label="Đang nhập phản hồi"
                    className="flex h-9 items-center gap-1 rounded-[20px] bg-[#F0F2F5] px-4"
                  >
                    <span className="size-2 animate-bounce rounded-full bg-[#8A8D91] [animation-delay:-0.25s]" />
                    <span className="size-2 animate-bounce rounded-full bg-[#8A8D91] [animation-delay:-0.12s]" />
                    <span className="size-2 animate-bounce rounded-full bg-[#8A8D91]" />
                  </div>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Quick Reply Chips (hidden when typing to keep mobile view roomy) */}
        {draft.trim().length === 0 && activeQuickQuestions.length > 0 && (
          <div className="shrink-0 border-t border-[#E4E6EB]/70 bg-white px-3 py-2 sm:px-4">
            <div className="no-scrollbar mx-auto flex w-full max-w-2xl gap-1.5 overflow-x-auto">
              {activeQuickQuestions.map((question, idx) => (
                <button
                  key={`${idx}-${question}`}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendPayload(question, [])}
                  className="h-8 shrink-0 rounded-full bg-[#E7F3FF] px-3.5 text-[13px] font-semibold whitespace-nowrap text-[#0084FF] transition hover:bg-[#D8ECFF] active:scale-95 disabled:opacity-50"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Attachment Preview Strip */}
        {(attachments.length > 0 || uploadError) && (
          <div className="shrink-0 border-t border-[#E4E6EB]/70 bg-white px-3 pt-2 pb-1 sm:px-4">
            <div className="mx-auto w-full max-w-2xl">
              {attachments.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[12px] font-medium text-[#65676B] tabular-nums">
                    <span>Ảnh đính kèm ({attachments.length}/{MAX_IMAGES})</span>
                  </div>
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {attachments.map((item) => (
                      <div key={item.id} className="relative size-16 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewImage(item)}
                          aria-label={`Xem trước ${item.name}`}
                          className="size-full overflow-hidden rounded-xl bg-[#F0F2F5] ring-1 ring-[#E4E6EB]"
                        >
                          <img
                            src={item.url}
                            alt={item.name}
                            className="size-full object-cover"
                          />
                        </button>
                        <button
                          type="button"
                          aria-label={`Xóa ảnh ${item.name}`}
                          onClick={() => removeAttachment(item.id)}
                          className="absolute -top-1.5 -right-1.5 grid size-5.5 place-items-center rounded-full bg-[#050505] text-white shadow-sm transition active:scale-90"
                        >
                          <X size={12} strokeWidth={2.5} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {uploadError && (
                <p role="alert" className="pt-1 text-[12px] font-medium text-red-600">
                  {uploadError}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Messenger-style Composer Bar */}
        <form
          onSubmit={handleSubmit}
          className={`shrink-0 border-t border-[#E4E6EB]/70 bg-white px-2.5 pt-2 sm:px-3.5 ${
            isKeyboardOpen
              ? 'pb-2'
              : 'pb-[max(0.625rem,env(safe-area-inset-bottom))]'
          }`}
        >
          <div className="mx-auto flex w-full max-w-2xl items-end gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => void handleFilesChange(e)}
              className="hidden"
              aria-hidden="true"
            />
            <button
              type="button"
              aria-label="Chọn hình ảnh để gửi"
              disabled={sending || attachments.length >= MAX_IMAGES}
              onClick={() => fileInputRef.current?.click()}
              className="grid size-10 shrink-0 place-items-center rounded-full text-[#0084FF] transition hover:bg-[#F0F2F5] active:scale-95 disabled:opacity-40"
            >
              <ImagePlus size={22} strokeWidth={1.9} />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              enterKeyHint="send"
              maxLength={2000}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleComposerKeyDown}
              aria-label="Nội dung tin nhắn"
              placeholder="Nhắn tin..."
              style={{ colorScheme: 'light', WebkitTextFillColor: '#050505' }}
              className="min-h-[40px] max-h-[112px] min-w-0 flex-1 resize-none overflow-y-auto rounded-[22px] bg-[#F0F2F5] px-4 py-2 text-[16px] leading-5 text-[#050505] caret-[#0084FF] placeholder:text-[#65676B] focus:outline-none focus:ring-2 focus:ring-[#0084FF]/30"
            />

            <button
              type="submit"
              aria-label="Gửi tin nhắn"
              disabled={!canSend}
              className="grid size-10 shrink-0 place-items-center rounded-full text-[#0084FF] transition hover:bg-[#E7F3FF] active:scale-90 disabled:opacity-35"
            >
              <SendHorizontal size={22} strokeWidth={2.1} />
            </button>
          </div>
        </form>

        {/* Fullscreen Image Lightbox */}
        {previewImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Xem hình ảnh ${previewImage.name}`}
            className="absolute inset-0 z-70 flex flex-col bg-black/95"
            onClick={() => setPreviewImage(null)}
          >
            <div className="flex shrink-0 justify-end p-3 pt-[max(1rem,env(safe-area-inset-top))]">
              <button
                type="button"
                autoFocus
                aria-label="Đóng xem ảnh"
                onClick={() => setPreviewImage(null)}
                className="grid size-10 place-items-center rounded-full bg-white/15 text-white transition active:bg-white/25 focus-visible:outline-white"
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center p-4 pb-8">
              <img
                src={previewImage.url}
                alt={previewImage.name}
                className="max-h-full max-w-full rounded-lg object-contain"
                onClick={(event) => event.stopPropagation()}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
