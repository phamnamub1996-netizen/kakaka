import { useCallback, useEffect, useRef, useState } from 'react';
import SignaturePad from 'signature_pad';
import {
  CheckCircle2,
  Download,
  Eraser,
  Trash2,
} from 'lucide-react';
import type {
  Member,
  SignatureData,
  SignatureFont,
  SignatureInk,
  SignatureMode,
} from '../../types';
import SubPage, { Segmented } from './SubPage';

interface SignaturePageProps {
  member: Member;
  signature: SignatureData | null;
  onSave: (data: SignatureData) => void;
  onClear: () => void;
  onNotify: (text: string) => void;
  onBack: () => void;
}

const INK_OPTIONS: { value: SignatureInk; label: string; dotClass: string }[] = [
  { value: '#111827', label: 'Đen', dotClass: 'bg-[#111827]' },
  { value: '#0A2E8A', label: 'Xanh dương', dotClass: 'bg-[#0A2E8A]' },
];

const FONT_OPTIONS: { value: SignatureFont; label: string }[] = [
  { value: 'Dancing Script', label: 'Mềm mại' },
  { value: 'Great Vibes', label: 'Cổ điển' },
];

const EXPORT_WIDTH = 900;
const EXPORT_HEIGHT = 450;

/** Render chữ ký văn bản bằng Google Font ra PNG nền trong suốt (tỷ lệ 2:1, độ phân giải cao). */
async function renderTypedSignaturePng(
  text: string,
  font: SignatureFont,
  color: SignatureInk,
): Promise<string> {
  const cleanText = text.trim();
  if (!cleanText) return '';

  if (typeof document !== 'undefined' && document.fonts?.load) {
    try {
      await document.fonts.load(`700 120px "${font}"`, cleanText);
      await document.fonts.ready;
    } catch {
      // Tiếp tục render nếu trình duyệt không hỗ trợ Fonts API.
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_WIDTH;
  canvas.height = EXPORT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.clearRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);

  const fontWeight = font === 'Dancing Script' ? '700' : '400';
  const maxWidth = EXPORT_WIDTH * 0.86;
  let fontSize = font === 'Great Vibes' ? 148 : 132;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  while (fontSize > 42) {
    ctx.font = `${fontWeight} ${fontSize}px "${font}", cursive`;
    if (ctx.measureText(cleanText).width <= maxWidth) break;
    fontSize -= 6;
  }

  ctx.fillStyle = color;
  ctx.fillText(cleanText, EXPORT_WIDTH / 2, EXPORT_HEIGHT * 0.65);

  return canvas.toDataURL('image/png');
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function SignaturePage({
  member,
  signature,
  onSave,
  onClear,
  onNotify,
  onBack,
}: SignaturePageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const previewRef = useRef<HTMLElement>(null);

  const [mode, setMode] = useState<SignatureMode>(signature?.mode ?? 'draw');
  const [ink, setInk] = useState<SignatureInk>(signature?.color ?? '#0A2E8A');
  const [font, setFont] = useState<SignatureFont>(signature?.font ?? 'Dancing Script');
  const [typedText, setTypedText] = useState(signature?.typedText ?? member.name);
  const [drawEmpty, setDrawEmpty] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!signature?.typedText) {
      setTypedText(member.name);
    }
  }, [member.name, signature?.typedText]);

  const inkRef = useRef(ink);
  inkRef.current = ink;

  const syncCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const pad = padRef.current;
    if (!canvas || !pad) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const savedData = pad.isEmpty() ? null : pad.toData();
    const prevWidth = canvas.width / (canvas.dataset.dpr ? Number(canvas.dataset.dpr) : ratio);
    const prevHeight = canvas.height / (canvas.dataset.dpr ? Number(canvas.dataset.dpr) : ratio);

    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    canvas.dataset.dpr = String(ratio);

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(ratio, ratio);
    }

    pad.penColor = inkRef.current;
    if (savedData && prevWidth > 0 && prevHeight > 0) {
      const sx = rect.width / prevWidth;
      const sy = rect.height / prevHeight;
      const scaled = savedData.map((group) => ({
        ...group,
        points: group.points.map((pt) => ({
          ...pt,
          x: pt.x * sx,
          y: pt.y * sy,
        })),
      }));
      pad.fromData(scaled);
      setDrawEmpty(pad.isEmpty());
    } else {
      pad.clear();
      setDrawEmpty(true);
    }
  }, []);

  useEffect(() => {
    if (mode !== 'draw') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const pad = new SignaturePad(canvas, {
      backgroundColor: 'rgba(0, 0, 0, 0)',
      penColor: inkRef.current,
      minWidth: 1.2,
      maxWidth: 3.1,
      throttle: 8,
      minDistance: 2,
      velocityFilterWeight: 0.7,
    });

    const handleBegin = () => setError('');
    const handleEnd = () => setDrawEmpty(pad.isEmpty());

    pad.addEventListener('beginStroke', handleBegin);
    pad.addEventListener('endStroke', handleEnd);
    padRef.current = pad;

    syncCanvasSize();

    const observer = new ResizeObserver(() => syncCanvasSize());
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      pad.removeEventListener('beginStroke', handleBegin);
      pad.removeEventListener('endStroke', handleEnd);
      pad.off();
      padRef.current = null;
    };
  }, [mode, syncCanvasSize]);

  const handleSelectInk = (nextInk: SignatureInk) => {
    setInk(nextInk);
    setError('');
    const pad = padRef.current;
    if (mode === 'draw' && pad) {
      pad.penColor = nextInk;
      if (!pad.isEmpty()) {
        pad.fromData(pad.toData().map((group) => ({ ...group, penColor: nextInk })));
      }
    }
  };

  const handleModeChange = (nextMode: SignatureMode) => {
    setMode(nextMode);
    setError('');
  };

  const buildCurrentPng = async (): Promise<string> => {
    if (mode === 'draw') {
      const pad = padRef.current;
      if (!pad || pad.isEmpty()) {
        setError('Vui lòng ký vào khung trước khi tiếp tục.');
        return '';
      }
      return pad.toDataURL('image/png');
    }

    if (!typedText.trim()) {
      setError('Vui lòng nhập họ tên.');
      return '';
    }
    return renderTypedSignaturePng(typedText, font, ink);
  };

  const handleReset = () => {
    setError('');
    if (mode === 'draw') {
      padRef.current?.clear();
      setDrawEmpty(true);
    } else {
      setTypedText('');
    }
  };

  const handleDownload = async () => {
    setExporting(true);
    try {
      const dataUrl = await buildCurrentPng();
      if (!dataUrl) return;
      downloadDataUrl(dataUrl, 'chu-ky-dien-tu-vinclub.png');
      onNotify('Đã tải ảnh chữ ký PNG');
    } finally {
      setExporting(false);
    }
  };

  const handleConfirm = async () => {
    setExporting(true);
    try {
      const dataUrl = await buildCurrentPng();
      if (!dataUrl) return;
      onSave({
        dataUrl,
        mode,
        color: ink,
        font: mode === 'text' ? font : undefined,
        typedText: mode === 'text' ? typedText.trim() : undefined,
        updatedAt: Date.now(),
      });
      setError('');
      onNotify('Đã lưu chữ ký điện tử');
      window.setTimeout(() => {
        previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    } finally {
      setExporting(false);
    }
  };

  const canAct = mode === 'draw' ? !drawEmpty : typedText.trim().length > 0;
  const formattedUpdatedAt = signature
    ? new Date(signature.updatedAt).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      }) +
      ' · ' +
      new Date(signature.updatedAt).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '';

  return (
    <SubPage title="Chữ ký điện tử" onBack={onBack}>
      <div className="flex shrink-0 flex-col gap-3 pb-4">
        <Segmented<SignatureMode>
          label="Chế độ tạo chữ ký"
          value={mode}
          onChange={handleModeChange}
          options={[
            { value: 'draw', label: 'Vẽ chữ ký' },
            { value: 'text', label: 'Tạo bằng văn bản' },
          ]}
        />

        {/* Khung tạo chữ ký gọn gàng */}
        <section className="rounded-2xl bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-muted">
              {mode === 'draw' ? 'Màu mực' : 'Tên chữ ký'}
            </span>
            <div role="group" aria-label="Chọn màu mực" className="flex items-center gap-2">
              {INK_OPTIONS.map((opt) => {
                const active = ink === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-label={`Mực ${opt.label}`}
                    aria-pressed={active}
                    onClick={() => handleSelectInk(opt.value)}
                    className={`grid size-7 place-items-center rounded-full transition active:scale-90 ${
                      active ? 'ring-2 ring-brand ring-offset-2' : 'ring-1 ring-black/15'
                    }`}
                  >
                    <span className={`size-5 rounded-full ${opt.dotClass}`} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          {mode === 'text' && (
            <div className="mt-2.5 flex flex-col gap-2">
              <input
                type="text"
                aria-label="Nhập tên chữ ký"
                value={typedText}
                maxLength={32}
                onChange={(e) => {
                  setTypedText(e.target.value);
                  setError('');
                }}
                placeholder="Nhập họ tên..."
                className="h-10.5 w-full rounded-xl bg-canvas px-3 text-[15px] text-ink ring-1 ring-brand/15 outline-none focus:ring-2 focus:ring-brand/40"
              />
              <div role="group" aria-label="Chọn kiểu chữ viết tay" className="grid grid-cols-2 gap-2">
                {FONT_OPTIONS.map((opt) => {
                  const active = font === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setFont(opt.value);
                        setError('');
                      }}
                      className={`flex h-10.5 items-center justify-between rounded-xl px-3 transition active:scale-[0.98] ${
                        active
                          ? 'bg-mint/70 ring-1.5 ring-brand'
                          : 'bg-canvas ring-1 ring-brand/10'
                      }`}
                    >
                      <span
                        className="truncate text-[19px] leading-none"
                        style={{
                          fontFamily: `"${opt.value}", cursive`,
                          fontWeight: opt.value === 'Dancing Script' ? 700 : 400,
                          color: ink,
                        }}
                      >
                        {typedText.trim().split(/\s+/).slice(-1)[0] || 'Nam'}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Vùng ký 2:1, viền nét đứt mảnh, kẻ ngang mờ 1/3 dưới + nhãn "Ký tại đây" */}
          <div className="relative mt-3 aspect-[2/1] w-full overflow-hidden rounded-xl border border-dashed border-brand/35 bg-canvas/35">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-5 bottom-1/3 h-px bg-brand/20"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-[16%] text-center text-[11.5px] text-muted/70"
            >
              Ký tại đây
            </span>

            {mode === 'draw' ? (
              <canvas
                ref={canvasRef}
                aria-label="Khung vẽ chữ ký điện tử"
                className="relative z-10 block size-full cursor-crosshair touch-none"
              />
            ) : (
              <div className="relative z-10 flex size-full items-center justify-center px-4 pb-6">
                {typedText.trim() && (
                  <p
                    className="max-w-full truncate text-center leading-tight select-none"
                    style={{
                      fontFamily: `"${font}", cursive`,
                      fontWeight: font === 'Dancing Script' ? 700 : 400,
                      fontSize:
                        typedText.trim().length > 22
                          ? '28px'
                          : typedText.trim().length > 15
                            ? '36px'
                            : '46px',
                      color: ink,
                    }}
                  >
                    {typedText.trim()}
                  </p>
                )}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-[12px] font-medium text-red-700">
              {error}
            </p>
          )}

          {/* 3 nút chức năng */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="flex h-10.5 items-center justify-center gap-1.5 rounded-xl bg-canvas text-[13px] font-medium text-ink ring-1 ring-brand/12 transition active:scale-[0.97]"
            >
              <Eraser size={15} strokeWidth={1.9} aria-hidden="true" />
              <span>Xóa</span>
            </button>
            <button
              type="button"
              disabled={!canAct || exporting}
              onClick={() => void handleDownload()}
              className="flex h-10.5 items-center justify-center gap-1.5 rounded-xl bg-mint text-[13px] font-semibold text-brand transition active:scale-[0.97] disabled:opacity-45"
            >
              <Download size={15} strokeWidth={1.9} aria-hidden="true" />
              <span>Tải ảnh</span>
            </button>
            <button
              type="button"
              disabled={!canAct || exporting}
              onClick={() => void handleConfirm()}
              className="flex h-10.5 items-center justify-center gap-1.5 rounded-xl bg-brand text-[13px] font-semibold text-white transition active:scale-[0.97] disabled:opacity-45"
            >
              <CheckCircle2 size={15} strokeWidth={1.9} aria-hidden="true" />
              <span>Xác nhận</span>
            </button>
          </div>
        </section>

        {/* Xem trước chữ ký đã lưu trên thẻ chứng từ gọn */}
        {signature && (
          <section
            ref={previewRef}
            aria-label="Chữ ký đã xác nhận"
            className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-brand/10"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 size={16} strokeWidth={2} className="text-emerald-600" aria-hidden="true" />
                <h2 className="text-[13.5px] font-semibold text-ink">Chữ ký đã lưu</h2>
              </div>
              <span className="text-[11.5px] text-muted tabular-nums">{formattedUpdatedAt}</span>
            </div>

            <div className="mt-2.5 flex flex-col items-center rounded-xl border border-dashed border-brand/20 bg-[#fcfaf4] px-4 py-2.5">
              <img
                src={signature.dataUrl}
                alt={`Chữ ký điện tử của ${member.name}`}
                className="h-20 w-full object-contain"
              />
              <div className="mt-1 h-px w-40 bg-brand/20" aria-hidden="true" />
              <p className="mt-1 text-[12px] font-medium text-ink">
                {member.name} · <span className="font-normal text-muted tabular-nums">{member.memberCode}</span>
              </p>
            </div>

            <div className="mt-2.5 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => downloadDataUrl(signature.dataUrl, 'chu-ky-dien-tu-vinclub.png')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-mint px-3 text-[12.5px] font-medium text-brand transition active:scale-[0.97]"
              >
                <Download size={14} strokeWidth={2} aria-hidden="true" />
                <span>Tải PNG</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClear();
                  onNotify('Đã gỡ chữ ký đã lưu');
                }}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-medium text-muted transition hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 size={14} strokeWidth={1.9} aria-hidden="true" />
                <span>Gỡ</span>
              </button>
            </div>
          </section>
        )}
      </div>
    </SubPage>
  );
}
