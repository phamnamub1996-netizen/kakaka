import { useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import CskhRobot from './CskhRobot.jsx';

const GREETING = 'Xin chào! Mình là trợ lý CSKH của VinClub. Bạn cần hỗ trợ gì?';
const QUICK_QUESTIONS = ['Nạp tiền VNĐ', 'Rút tiền VNĐ', 'Gặp tư vấn viên'];

/** Mặc định trả lời mẫu. Truyền onSend(text) => Promise<string> để nối dịch vụ chat thật. */
const demoReply = async () => 'Đây là câu trả lời mẫu. Khung chat chưa kết nối với tổng đài hỗ trợ.';

export default function ChatSheet({ open, onClose, onSend = demoReply }) {
  const dialogRef = useRef(null);
  const listRef = useRef(null);
  const [messages, setMessages] = useState([{ id: 0, from: 'bot', text: GREETING }]);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    dialogRef.current.focus();
    return () => previous?.focus();
  }, [open]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, open]);

  if (!open) return null;

  const add = (from, text) => setMessages((list) => [...list, { id: list.length, from, text }]);

  const send = async (raw) => {
    const text = raw.trim();
    if (!text) return;
    add('user', text);
    setDraft('');
    try {
      add('bot', await onSend(text));
    } catch {
      add('bot', 'Tin nhắn chưa gửi được. Hãy kiểm tra kết nối mạng rồi gửi lại.');
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') onClose();
    if (event.key !== 'Tab') return;
    const items = dialogRef.current.querySelectorAll('button:not(:disabled), input');
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="absolute inset-0 z-60 flex items-end bg-black/40" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Chăm sóc khách hàng"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="flex h-[70%] w-full animate-rise flex-col overflow-hidden rounded-t-3xl bg-white outline-none"
      >
        <div className="flex items-center gap-3 bg-linear-to-r from-brand to-brand-deep py-3 pr-2 pl-4 text-white">
          <span className="grid size-10 place-items-center overflow-hidden rounded-full bg-white">
            <CskhRobot className="size-9" />
          </span>
          <h2 className="flex-1 font-semibold">Chăm sóc khách hàng</h2>
          <button type="button" aria-label="Đóng" onClick={onClose} className="grid size-11 place-items-center rounded-full active:bg-white/15 focus-visible:outline-white">
            <X size={22} strokeWidth={1.75} />
          </button>
        </div>

        <ul ref={listRef} aria-live="polite" className="flex flex-1 flex-col gap-2 overflow-y-auto bg-canvas p-4 text-sm leading-5">
          {messages.map((message) => (
            <li
              key={message.id}
              className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 break-words ${
                message.from === 'user' ? 'self-end bg-brand text-white' : 'self-start bg-white shadow-sm'
              }`}
            >
              {message.text}
            </li>
          ))}
        </ul>

        <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto px-4 pt-3">
          {QUICK_QUESTIONS.map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => send(question)}
              className="h-9 shrink-0 rounded-full bg-mint px-3 text-[13px] font-medium text-brand active:scale-95"
            >
              {question}
            </button>
          ))}
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            send(draft);
          }}
          className="flex items-center gap-2 p-4 pt-3"
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-label="Nội dung tin nhắn"
            placeholder="Nhập tin nhắn"
            className="h-11 min-w-0 flex-1 rounded-full bg-canvas px-4 text-base placeholder:text-muted"
          />
          <button type="submit" aria-label="Gửi" disabled={!draft.trim()} className="grid size-11 place-items-center rounded-full bg-brand text-white transition disabled:opacity-40">
            <Send size={19} strokeWidth={1.75} />
          </button>
        </form>
      </div>
    </div>
  );
}
