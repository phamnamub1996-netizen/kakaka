import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Ngăn kéo trượt từ đáy khung: giữ focus bên trong, đóng bằng Esc, nút X hoặc chạm nền. */
export default function Sheet({ title, onClose, children }: SheetProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    return () => previous?.focus();
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault(); // Chỉ đóng ngăn kéo, không thoát trang phía sau.
      onClose();
    }
    if (event.key !== 'Tab') return;
    const items = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input, select');
    const first = items[0];
    const last = items[items.length - 1];
    const current = document.activeElement;
    if (event.shiftKey && (current === first || current === event.currentTarget)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const content = (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-black/45 font-sans text-ink sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="max-h-[88dvh] w-full animate-rise overflow-x-hidden overflow-y-auto rounded-t-3xl bg-canvas px-3.5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none sm:max-w-lg sm:rounded-3xl sm:px-5 sm:shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 flex-1 truncate text-[clamp(1rem,4.4vw,1.125rem)] font-semibold">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="grid size-10 shrink-0 place-items-center rounded-full active:bg-mint sm:size-11"
          >
            <X size={21} strokeWidth={1.75} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
