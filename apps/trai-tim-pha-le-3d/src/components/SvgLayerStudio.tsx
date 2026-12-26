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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090308]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Trình chỉnh sửa lớp đồ họa SVG"
    >
      <div className="w-full max-w-4xl rounded-2xl border border-rose-300/20 bg-[#170914] text-rose-50 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-rose-300/15 bg-[#1e0c1a]">
          <div>
            <h2 className="font-display-serif text-2xl font-bold text-rose-100">
              Chỉnh Sửa Lớp Đồ Họa SVG
            </h2>
            <p className="text-xs text-rose-200/70">
              Sắp xếp thứ tự các lớp &lt;g&gt;, chỉnh màu sắc, nội dung chữ hiển thị khi trái tim phát nổ và xuất tệp .svg
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onLayersChange(DEFAULT_SVG_LAYERS)}
              className="flex items-center gap-1.5 rounded-lg border border-rose-300/20 bg-rose-950/50 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-900/60 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Mặc định
            </button>
            <button
              type="button"
              onClick={handleExportSvg}
              className="flex items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Xuất .SVG
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng trình chỉnh sửa"
              className="rounded-lg p-1.5 text-rose-200/80 hover:bg-rose-900/50 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-6 overflow-y-auto">
          {/* Live SVG Preview + Text Inputs */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="rounded-xl border border-rose-300/20 bg-[#0d040b] p-3 aspect-[640/280] flex items-center justify-center overflow-hidden">
              <div
                className="w-full h-full"
                dangerouslySetInnerHTML={{ __html: previewSvg }}
              />
            </div>

            <div className="space-y-3 rounded-xl border border-rose-300/15 bg-[#1f0d1b] p-4">
              <div>
                <label className="block text-xs font-medium text-rose-200/80 mb-1">
                  Dòng chữ chính (hiển thị khi nổ)
                </label>
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => onMessageChange(e.target.value)}
                  maxLength={64}
                  placeholder="Nhập dòng chữ thông điệp..."
                  className="w-full rounded-lg border border-rose-300/25 bg-[#120610] px-3 py-2 text-sm text-rose-50 placeholder-rose-300/40 focus:border-rose-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-rose-200/80 mb-1">
                  Dòng phụ đề
                </label>
                <input
                  type="text"
                  value={subtitleText}
                  onChange={(e) => onSubtitleChange(e.target.value)}
                  maxLength={40}
                  placeholder="NHỊP ĐẬP PHA LÊ 3D"
                  className="w-full rounded-lg border border-rose-300/25 bg-[#120610] px-3 py-2 text-xs tracking-wider text-rose-100 placeholder-rose-300/40 focus:border-rose-400 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Layer Stack */}
          <div className="lg:col-span-6 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs text-rose-200/75 px-1">
              <span>Thứ tự các lớp &lt;g&gt; (từ dưới lên trên)</span>
              <span>{layers.filter((l) => l.visible).length}/{layers.length} đang bật</span>
            </div>
            {layers.map((layer, index) => (
              <div
                key={layer.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-rose-300/15 bg-[#1f0d1b] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleVisibility(layer.id)}
                    aria-label={layer.visible ? 'Ẩn lớp' : 'Hiện lớp'}
                    className="rounded-md p-1.5 text-rose-200 hover:bg-rose-900/50 transition-colors cursor-pointer"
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

                <div className="flex items-center gap-2.5 shrink-0">
                  <input
                    type="color"
                    value={layer.color}
                    onChange={(e) => updateColor(layer.id, e.target.value)}
                    aria-label={`Màu của ${layer.label}`}
                    className="h-7 w-7 rounded border border-rose-300/30 bg-transparent cursor-pointer"
                  />
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={layer.opacity}
                    onChange={(e) => updateOpacity(layer.id, parseFloat(e.target.value))}
                    aria-label={`Độ mờ của ${layer.label}`}
                    className="w-16 accent-rose-400 cursor-pointer"
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveLayer(index, -1)}
                      aria-label="Đưa lớp xuống"
                      className="rounded p-1 text-rose-200/80 hover:bg-rose-900/50 disabled:opacity-25 cursor-pointer disabled:cursor-default"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === layers.length - 1}
                      onClick={() => moveLayer(index, 1)}
                      aria-label="Đưa lớp lên"
                      className="rounded p-1 text-rose-200/80 hover:bg-rose-900/50 disabled:opacity-25 cursor-pointer disabled:cursor-default"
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
