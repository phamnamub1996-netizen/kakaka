import React from 'react';
import { ArrowDown, ArrowUp, Download, Eye, EyeOff, RotateCcw, X } from 'lucide-react';
import { SvgLayerItem } from '../types/game';
import { buildSanitizedLayeredSvg, DEFAULT_SVG_LAYERS } from '../utils/svgBuilder';

interface SvgLayerStudioProps {
  open: boolean;
  onClose: () => void;
  layers: SvgLayerItem[];
  onLayersChange: (layers: SvgLayerItem[]) => void;
  messageText: string;
  onMessageChange: (msg: string) => void;
  subtitleText: string;
  onSubtitleChange: (sub: string) => void;
}

export const SvgLayerStudio: React.FC<SvgLayerStudioProps> = ({
  open,
  onClose,
  layers,
  onLayersChange,
  messageText,
  onMessageChange,
  subtitleText,
  onSubtitleChange,
}) => {
  if (!open) return null;

  const previewSvg = buildSanitizedLayeredSvg(layers, messageText, subtitleText, true);

  const toggleVisibility = (id: string) => {
    onLayersChange(
      layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))
    );
  };

  const updateColor = (id: string, color: string) => {
    onLayersChange(layers.map((l) => (l.id === id ? { ...l, color } : l)));
  };

  const updateOpacity = (id: string, opacity: number) => {
    onLayersChange(layers.map((l) => (l.id === id ? { ...l, opacity } : l)));
  };

  const moveLayer = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= layers.length) return;
    const next = [...layers];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    onLayersChange(next);
  };

  const handleExportSvg = () => {
    const exportMarkup = buildSanitizedLayeredSvg(layers, messageText, subtitleText, true);
    const blob = new Blob([exportMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'trai-tim-pha-le-layers.svg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090308]/85 safe-frame"
      role="dialog"
      aria-modal="true"
      aria-label="Trình chỉnh sửa lớp đồ họa SVG"
    >
      <div className="w-full max-w-4xl rounded-2xl border border-rose-300/20 bg-[#170914] text-rose-50 shadow-2xl overflow-hidden flex flex-col max-h-full">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 short:py-2 border-b border-rose-300/15 bg-[#1e0c1a]">
          <div>
            <h2 className="font-display-serif text-2xl font-bold text-rose-100">
              Sửa lời thơ và hình vẽ
            </h2>
            <p className="text-xs text-rose-200/70 short:hidden">
              Viết lời của bạn, đổi màu từng lớp hình rồi tải về.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onLayersChange(DEFAULT_SVG_LAYERS)}
              className="flex items-center gap-1.5 rounded-lg border border-rose-300/20 bg-rose-950/50 h-11 px-3 text-xs font-medium text-rose-200 hover:bg-rose-900/60 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Mặc định
            </button>
            <button
              type="button"
              onClick={handleExportSvg}
              className="flex items-center gap-1.5 rounded-lg bg-rose-500 h-11 px-3.5 text-xs font-semibold text-white hover:bg-rose-400 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Tải SVG
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng trình chỉnh sửa"
              className="rounded-lg p-3 text-rose-200/80 hover:bg-rose-900/50 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-4 sm:p-6 overflow-y-auto overscroll-contain min-h-0">
          {/* Live SVG Preview + Text Inputs */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="rounded-xl border border-rose-300/20 bg-[#0d040b] overflow-hidden">
              <div
                className="message-art"
                dangerouslySetInnerHTML={{ __html: previewSvg }}
              />
            </div>

            <div className="space-y-3 rounded-xl border border-rose-300/15 bg-[#1f0d1b] p-4">
              <div>
                <label className="block text-xs font-medium text-rose-200/80 mb-1">
                  Lời thơ hiện ra khi trái tim nổ
                </label>
                <textarea
                  rows={5}
                  value={messageText}
                  onChange={(e) => onMessageChange(e.target.value)}
                  maxLength={240}
                  aria-label="Lời thơ hiện ra khi trái tim nổ"
                  placeholder="Mỗi câu một dòng"
                  className="w-full rounded-lg border border-rose-300/25 bg-[#120610] resize-none px-3 py-2 text-base leading-relaxed text-rose-50 placeholder-rose-300/40 focus:border-rose-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-rose-200/80 mb-1">
                  Dòng ký tên (có thể để trống)
                </label>
                <input
                  type="text"
                  value={subtitleText}
                  onChange={(e) => onSubtitleChange(e.target.value)}
                  maxLength={40}
                  aria-label="Dòng ký tên"
                  placeholder="Ví dụ: Tặng em"
                  className="w-full rounded-lg border border-rose-300/25 bg-[#120610] px-3 py-2 text-base text-rose-100 placeholder-rose-300/40 focus:border-rose-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Layer Stack */}
          <div className="lg:col-span-6 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs text-rose-200/75 px-1">
              <span>Các lớp hình (lớp ở cuối nằm trên cùng)</span>
              <span>{layers.filter((l) => l.visible).length}/{layers.length} đang bật</span>
            </div>
            {layers.map((layer, index) => (
              <div
                key={layer.id}
                className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-rose-300/15 bg-[#1f0d1b] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0 basis-full sm:basis-auto">
                  <button
                    type="button"
                    onClick={() => toggleVisibility(layer.id)}
                    aria-label={layer.visible ? 'Ẩn lớp' : 'Hiện lớp'}
                    className="rounded-md p-3 text-rose-200 hover:bg-rose-900/50 transition-colors cursor-pointer"
                  >
                    {layer.visible ? (
                      <Eye className="w-4 h-4 text-rose-300" />
                    ) : (
                      <EyeOff className="w-4 h-4 text-rose-300/40" />
                    )}
                  </button>
                  <span
                    className={`text-sm font-medium truncate ${
                      layer.visible ? 'text-rose-50' : 'text-rose-200/40 line-through'
                    }`}
                  >
                    {layer.label}
                  </span>
                </div>

                <div className="flex w-full items-center gap-3 sm:w-auto sm:shrink-0">
                  <input
                    type="color"
                    value={layer.color}
                    onChange={(e) => updateColor(layer.id, e.target.value)}
                    aria-label={`Màu của ${layer.label}`}
                    className="h-10 w-10 sm:h-8 sm:w-8 rounded border border-rose-300/30 bg-transparent cursor-pointer"
                  />
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={layer.opacity}
                    onChange={(e) => updateOpacity(layer.id, parseFloat(e.target.value))}
                    aria-label={`Độ mờ của ${layer.label}`}
                    className="h-10 w-16 min-w-0 flex-1 sm:flex-none accent-rose-400 cursor-pointer"
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveLayer(index, -1)}
                      aria-label="Đưa lớp xuống"
                      className="rounded p-3 sm:p-2 text-rose-200/80 hover:bg-rose-900/50 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === layers.length - 1}
                      onClick={() => moveLayer(index, 1)}
                      aria-label="Đưa lớp lên"
                      className="rounded p-3 sm:p-2 text-rose-200/80 hover:bg-rose-900/50 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
