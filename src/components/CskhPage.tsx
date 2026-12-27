import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ChevronLeft, ImagePlus, Send, X } from 'lucide-react';
import { compressProjectImage } from '../lib/imageCompress';
import type { CskhChatImage, CskhChatMessage } from '../types';

import cskhSupportAvatar from '../assets/images/cskh_support_avatar_1798406948122.jpg';

const THEME_WAVE_ART = '/assets/aistudio/0B1E7CB3-9131-453B-8E4D-CC8333EAD6C7_4205455e.jpeg';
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
  onSend?: (payload: CskhSendPayload) => Promise<string>;
}

const MAX_IMAGES = 3;
const GREETING = 'Xin chào! CSKH trực tuyến 24/7 sẵn sàng hỗ trợ bạn ngay.';
const DEFAULT_QUICK_QUESTIONS = ['Nạp tiền VNĐ', 'Rút tiền VNĐ', 'Gặp tư vấn viên'];

const formatNow = () =>
  new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

export default function CskhPage({
  open,
  onClose,
  initialMessage,
  onConsumeInitialMessage,
  liveMessages,
  quickQuestions,
  onSendLiveMessage,
  onSend,
}: CskhPageProps) {
  const activeQuickQuestions =
    Array.isArray(quickQuestions) && quickQuestions.length > 0
      ? quickQuestions
      : DEFAULT_QUICK_QUESTIONS;
  const isLiveMode = typeof onSendLiveMessage === 'function';
  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastInitialIdRef = useRef<number | null>(null);

  const [localMessages, setLocalMessages] = useState<ChatMessage[]>(() => [
    { id: 'local-0', from: 'bot', text: GREETING, time: formatNow() },
  ]);
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<ChatImage[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [sending, setSending] = useState(false);
  const [previewImage, setPreviewImage] = useState<ChatImage | null>(null);

  const renderedMessages: ChatMessage[] = isLiveMode
    ? [
        ...(liveMessages && liveMessages.length > 0
          ? liveMessages.map((m) => ({
              id: m.id,
              from: m.from,
              senderName: m.senderName,
              text: m.text,
              images: m.images,
              time: m.timeLabel,
            }))
          : [{ id: 'live-greeting', from: 'admin' as const, senderName: 'CSKH VinClub', text: GREETING, time: formatNow() }]),
      ]
    : localMessages;

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement as HTMLElement | null;
    headingRef.current?.focus();
    return () => previous?.focus();
  }, [open]);

  const lastRenderedMsg = renderedMessages[renderedMessages.length - 1];
  const lastRenderedKey = lastRenderedMsg
    ? `${lastRenderedMsg.id}:${lastRenderedMsg.text}:${lastRenderedMsg.images?.length ?? 0}`
    : 'empty';
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      return undefined;
    }
    const listEl = listRef.current;
    if (!listEl) return undefined;
    const isInitialOpen = !prevOpenRef.current;
    prevOpenRef.current = true;
    listEl.scrollTo({
      top: listEl.scrollHeight,
      behavior: isInitialOpen ? 'auto' : 'smooth',
    });

    const vv = window.visualViewport;
    if (!vv) return undefined;
    const handleViewportResize = () => {
      listRef.current?.scrollTo({
        top: listRef.current.scrollHeight,
        behavior: 'auto',
      });
    };
    vv.addEventListener('resize', handleViewportResize);
    return () => vv.removeEventListener('resize', handleViewportResize);
  }, [lastRenderedKey, renderedMessages.length, attachments.length, sending, open]);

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
      { id: `u-${Date.now()}`, from: 'user', text, time: formatNow() },
    ]);
    if (onSend) {
      setSending(true);
      onSend({ text, images: [] })
        .then((reply) => {
          setLocalMessages((prev) => [
            ...prev,
            { id: `b-${Date.now()}`, from: 'bot', text: reply, time: formatNow() },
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
            },
          ]);
        })
        .finally(() => setSending(false));
    }
  }, [open, initialMessage, onConsumeInitialMessage, isLiveMode, onSendLiveMessage, onSend]);

  if (!open) return null;

  const canSend = (draft.trim().length > 0 || attachments.length > 0) && !sending;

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
            return readFileAsDataUrl(file);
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
      setUploadError('Không thể đọc hình ảnh vừa chọn.');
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

    if (isLiveMode && onSendLiveMessage) {
      onSendLiveMessage({ text, images: imagesToSend });
      return;
    }

    setLocalMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        from: 'user',
        text,
        images: imagesToSend.length > 0 ? imagesToSend : undefined,
        time: formatNow(),
      },
    ]);

    if (!onSend) return;
    setSending(true);
    try {
      const reply = await onSend({ text, images: imagesToSend });
      setLocalMessages((prev) => [
        ...prev,
        { id: `b-${Date.now()}`, from: 'bot', text: reply, time: formatNow() },
      ]);
    } catch {
      setLocalMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          from: 'bot',
          text: 'Tin nhắn chưa gửi được. Hãy kiểm tra kết nối mạng rồi gửi lại.',
          time: formatNow(),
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

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/35 backdrop-blur-[2px] md:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="relative flex size-full animate-rise flex-col bg-canvas outline-none md:h-[min(86dvh,780px)] md:max-w-3xl md:overflow-hidden md:rounded-3xl md:shadow-2xl md:ring-1 md:ring-brand/15"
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
        <header className="relative shrink-0 overflow-hidden bg-ocean-gradient px-2 pt-[calc(env(safe-area-inset-top,0px)+0.875rem)] pb-3 text-white sm:px-4">
          <img src={THEME_WAVE_ART} alt="" className="absolute inset-0 size-full object-cover object-center opacity-90" />
          <div className="absolute inset-0 bg-linear-to-r from-[#083a56]/72 via-[#06697f]/45 to-[#0bb8c4]/25" />

          <div className="relative mx-auto flex w-full max-w-4xl items-center gap-2">
            <button
              type="button"
              aria-label="Quay lại"
              onClick={onClose}
              className="grid size-10 shrink-0 place-items-center rounded-full transition active:bg-white/15 focus-visible:outline-white sm:size-11"
            >
              <ChevronLeft size={23} strokeWidth={1.75} />
            </button>

            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-white shadow-sm ring-1 ring-white/40">
                <img
                  src={CSKH_AVATAR_URL}
                  alt="Chăm sóc khách hàng"
                  referrerPolicy="no-referrer"
                  className="size-full object-cover object-top"
                />
              </span>
              <div className="min-w-0 flex-1">
                <h1
                  ref={headingRef}
                  tabIndex={-1}
                  className="truncate text-[clamp(0.92rem,4vw,1.02rem)] leading-tight font-semibold outline-none"
                >
                  Chăm sóc khách hàng
                </h1>
                <p className="truncate text-[clamp(0.68rem,2.9vw,0.75rem)] leading-tight text-white/85">
                  Trực tuyến 24/7
                </p>
              </div>
            </div>
          </div>
        </header>

      <ul
        ref={listRef}
        aria-live="polite"
        className="no-scrollbar flex flex-1 flex-col overflow-x-hidden overflow-y-auto px-3.5 py-3 text-[clamp(0.84rem,3.6vw,0.9rem)] leading-5 sm:px-6 sm:py-4"
      >
        <div className="mx-auto mt-auto flex w-full max-w-3xl min-w-0 flex-col gap-2.5">
          {renderedMessages.map((message) => {
            const isUser = message.from === 'user';
            const images = message.images ?? [];
            return (
              <li
                key={message.id}
                className={`flex min-w-0 max-w-[88%] flex-col gap-1 sm:max-w-[70%] ${
                  isUser ? 'self-end items-end' : 'self-start items-start'
                }`}
              >
                {!isUser && message.senderName && (
                  <span className="px-1 text-[11px] font-semibold text-brand">
                    {message.senderName}
                  </span>
                )}

                {images.length > 0 && (
                  <div
                    className={`grid w-full max-w-full gap-1.5 ${
                      images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {images.map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setPreviewImage(img)}
                        aria-label={`Xem hình ảnh ${img.name}`}
                        className="min-w-0 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 transition active:scale-[0.98]"
                      >
                        <img
                          src={img.url}
                          alt={img.name}
                          className={`block object-cover ${
                            images.length === 1
                              ? 'max-h-56 w-full max-w-[260px]'
                              : 'aspect-square w-full max-w-[128px]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                )}

                {message.text && (
                  <div
                    className={`max-w-full rounded-2xl px-3.5 py-2.5 break-words whitespace-pre-line ${
                      isUser
                        ? 'bg-brand text-white shadow-sm'
                        : 'bg-white text-ink shadow-sm'
                    }`}
                  >
                    {message.text}
                  </div>
                )}

                <span className="px-1 text-[11px] text-muted tabular-nums">
                  {message.time}
                </span>
              </li>
            );
          })}

          {sending && (
            <li className="self-start rounded-2xl bg-white px-3.5 py-2 text-[13px] text-muted shadow-sm">
              Đang phản hồi…
            </li>
          )}
        </div>
      </ul>

      <div className="shrink-0 border-t border-brand/10 bg-white px-3.5 pt-2.5 pb-1 sm:px-6">
        <div className="no-scrollbar mx-auto flex w-full max-w-3xl gap-2 overflow-x-auto">
          {activeQuickQuestions.map((question, idx) => (
            <button
              key={`${idx}-${question}`}
              type="button"
              disabled={sending}
              onClick={() => void sendPayload(question, [])}
              className="h-9 shrink-0 rounded-full bg-mint px-3 text-[clamp(0.74rem,3.2vw,0.82rem)] font-medium whitespace-nowrap text-brand transition active:scale-95 disabled:opacity-50 sm:px-3.5"
            >
              {question}
            </button>
          ))}
        </div>
      </div>

      {(attachments.length > 0 || uploadError) && (
        <div className="shrink-0 bg-white px-3.5 pt-2 sm:px-6">
          <div className="mx-auto w-full max-w-3xl">
            {attachments.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[12px] text-muted tabular-nums">
                  <span>Ảnh đính kèm ({attachments.length}/{MAX_IMAGES})</span>
                </div>
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                  {attachments.map((item) => (
                    <div key={item.id} className="relative size-16 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewImage(item)}
                        aria-label={`Xem trước ${item.name}`}
                        className="size-full overflow-hidden rounded-xl bg-canvas ring-1 ring-brand/15"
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
                        className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-ink text-white shadow-sm transition active:scale-90"
                      >
                        <X size={13} strokeWidth={2.25} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {uploadError && (
              <p role="alert" className="pt-1 text-[12px] text-red-700">
                {uploadError}
              </p>
            )}
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="shrink-0 bg-white px-3 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6"
      >
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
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
            className="grid size-10 shrink-0 place-items-center rounded-full bg-canvas text-brand transition hover:bg-mint active:scale-95 disabled:opacity-40 sm:size-11"
          >
            <ImagePlus size={19} strokeWidth={1.85} />
          </button>

          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-label="Nội dung tin nhắn"
            placeholder="Nhập tin nhắn hoặc đính kèm ảnh"
            className="h-10 min-w-0 flex-1 rounded-full bg-canvas px-3.5 text-[15px] text-ink placeholder:text-muted sm:h-11 sm:px-4"
          />

          <button
            type="submit"
            aria-label="Gửi"
            disabled={!canSend}
            className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-white transition active:scale-95 disabled:opacity-40 sm:size-11"
          >
            <Send size={18} strokeWidth={1.75} />
          </button>
        </div>
      </form>

      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem hình ảnh ${previewImage.name}`}
          className="absolute inset-0 z-70 flex flex-col bg-black/95"
          onClick={() => setPreviewImage(null)}
        >
          <div className="flex shrink-0 justify-end p-3 pt-5">
            <button
              type="button"
              autoFocus
              aria-label="Đóng xem ảnh"
              onClick={() => setPreviewImage(null)}
              className="grid size-11 place-items-center rounded-full bg-white/15 text-white transition active:bg-white/25 focus-visible:outline-white"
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
