import Sheet from './Sheet';

interface ConfirmSheetProps {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export default function ConfirmSheet({ title, message, confirmLabel, danger, onConfirm, onClose }: ConfirmSheetProps) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="mt-1 text-sm leading-6 text-muted">{message}</p>
      <div className="mt-5 grid grid-cols-2 gap-3 text-sm font-semibold">
        <button type="button" onClick={onClose} className="h-12 rounded-full bg-white text-ink shadow-sm transition active:scale-[0.98]">
          Để sau
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`h-12 rounded-full text-white transition active:scale-[0.98] ${danger ? 'bg-red-600' : 'bg-brand'}`}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
