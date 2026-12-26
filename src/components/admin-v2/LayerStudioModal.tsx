import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Palette,
  RotateCcw,
  Type,
} from 'lucide-react';
import type { AppLanguage, PropertyItem } from './types';
import { SVG_TEMPLATES } from './svgTemplates';
import { BottomSheet } from './BottomSheet';

interface LayerStudioModalProps {
  open: boolean;
  onClose: () => void;
  property: PropertyItem | null;
  language: AppLanguage;
}

interface ParsedLayer {
  id: string;
  name: string;
  visible: boolean;
}

interface ParsedTextNode {
  index: number;
  text: string;
}

const ACCENT_SWATCHES = ['#584CF4', '#F46B5B', '#1BB97D', '#38BDF8', '#FFA56B', '#FFFFFF'];

export function LayerStudioModal({
  open,
  onClose,
  property,
  language,
}: LayerStudioModalProps) {
  const isVi = language === 'vi';
  const [templateId, setTemplateId] = useState(SVG_TEMPLATES[0].id);
  const [rawSvg, setRawSvg] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'layers' | 'text' | 'color'>('layers');
  const [selectedLayerId, setSelectedLayerId] = useState<string>('');

  const selectedTemplate = useMemo(
    () => SVG_TEMPLATES.find((item) => item.id === templateId) ?? SVG_TEMPLATES[0],
    [templateId],
  );

  useEffect(() => {
    if (!open) return;
    const generated = selectedTemplate.buildSvg(property);
    setRawSvg(DOMPurify.sanitize(generated, { USE_PROFILES: { svg: true } }));
  }, [open, selectedTemplate, property]);

  const { layers, textNodes, sanitizedPreview } = useMemo(() => {
    if (!rawSvg) {
      return {
        layers: [] as ParsedLayer[],
        textNodes: [] as ParsedTextNode[],
        sanitizedPreview: '',
      };
    }
    const clean = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) {
      return { layers: [], textNodes: [], sanitizedPreview: clean };
    }

    const groupEls = Array.from(svgEl.children).filter(
      (el) => el.tagName.toLowerCase() === 'g',
    );
    const parsedLayers: ParsedLayer[] = groupEls.map((g, idx) => ({
      id: g.getAttribute('id') || `layer-${idx}`,
      name: g.getAttribute('data-layer-name') || g.getAttribute('id') || `Layer ${idx + 1}`,
      visible: g.getAttribute('display') !== 'none',
    }));

    const tEls = Array.from(svgEl.querySelectorAll('text'));
    const parsedTexts: ParsedTextNode[] = tEls.map((node, index) => ({
      index,
      text: node.textContent || '',
    }));

    return {
      layers: parsedLayers,
      textNodes: parsedTexts,
      sanitizedPreview: clean,
    };
  }, [rawSvg]);

  useEffect(() => {
    if (layers.length > 0 && !layers.some((l) => l.id === selectedLayerId)) {
      setSelectedLayerId(layers[0].id);
    }
  }, [layers, selectedLayerId]);

  const mutateSvg = (mutator: (svgEl: SVGSVGElement) => void) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(sanitizedPreview, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(svgEl);
    const serializer = new XMLSerializer();
    const updated = serializer.serializeToString(svgEl);
    setRawSvg(DOMPurify.sanitize(updated, { USE_PROFILES: { svg: true } }));
  };

  const toggleLayerVisibility = (layerId: string) => {
    mutateSvg((svgEl) => {
      const target = Array.from(svgEl.children).find(
        (el) => el.tagName.toLowerCase() === 'g' && el.getAttribute('id') === layerId,
      );
      if (!target) return;
      if (target.getAttribute('display') === 'none') {
        target.removeAttribute('display');
      } else {
        target.setAttribute('display', 'none');
      }
    });
  };

  const moveLayer = (index: number, direction: -1 | 1) => {
    mutateSvg((svgEl) => {
      const groups = Array.from(svgEl.children).filter(
        (el) => el.tagName.toLowerCase() === 'g',
      );
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= groups.length) return;
      const current = groups[index];
      const sibling = groups[targetIdx];
      if (direction === -1) {
        svgEl.insertBefore(current, sibling);
      } else {
        svgEl.insertBefore(sibling, current);
      }
    });
  };

  const updateTextNode = (nodeIndex: number, value: string) => {
    mutateSvg((svgEl) => {
      const textEls = Array.from(svgEl.querySelectorAll('text'));
      if (textEls[nodeIndex]) {
        textEls[nodeIndex].textContent = value;
      }
    });
  };

  const recolorLayer = (layerId: string, color: string) => {
    mutateSvg((svgEl) => {
      const group = Array.from(svgEl.children).find(
        (el) => el.tagName.toLowerCase() === 'g' && el.getAttribute('id') === layerId,
      );
      if (!group) return;
      const shapes = Array.from(
        group.querySelectorAll('rect, path, circle, line, polygon, text'),
      );
      shapes.forEach((shape) => {
        if (shape.getAttribute('stroke') && shape.getAttribute('stroke') !== 'none') {
          shape.setAttribute('stroke', color);
        } else if (shape.tagName.toLowerCase() === 'text') {
          shape.setAttribute('fill', color);
        } else if (shape.getAttribute('fill') && shape.getAttribute('fill') !== 'none') {
          shape.setAttribute('fill', color);
        }
      });
    });
  };

  const handleExportSvg = () => {
    const blob = new Blob([sanitizedPreview], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const baseName = (property?.title || 'vinclub-project').toLowerCase().replace(/\s+/g, '-');
    link.download = `${baseName}-${templateId}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    const fresh = selectedTemplate.buildSvg(property);
    setRawSvg(DOMPurify.sanitize(fresh, { USE_PROFILES: { svg: true } }));
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={isVi ? 'Studio Lớp Đồ Họa SVG' : 'Editable SVG Layer Studio'}
      subtitle={property ? property.title : selectedTemplate.name}
      maxWidthClass="md:max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 touch-pan-x">
          {SVG_TEMPLATES.map((tpl) => {
            const active = tpl.id === templateId;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setTemplateId(tpl.id)}
                className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer touch-manipulation transition-colors ${
                  active
                    ? 'bg-[#584CF4] text-white'
                    : 'bg-[#272846] text-slate-300 hover:bg-[#32345A]'
                }`}
              >
                {tpl.name}
              </button>
            );
          })}
        </div>

        <div className="rounded-[22px] bg-[#16172A] border border-white/8 p-3 overflow-hidden">
          <div
            className="w-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-auto [&>svg]:max-h-[260px]"
            dangerouslySetInnerHTML={{ __html: sanitizedPreview }}
          />
        </div>

        <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-[#191930]">
          <button
            type="button"
            onClick={() => setActiveSubTab('layers')}
            className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
              activeSubTab === 'layers' ? 'bg-[#2B2D4E] text-white' : 'text-slate-400'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isVi ? 'Lớp (<g>)' : 'Layers'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('text')}
            className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
              activeSubTab === 'text' ? 'bg-[#2B2D4E] text-white' : 'text-slate-400'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>{isVi ? 'Chữ (<text>)' : 'Text Copy'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('color')}
            className={`min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
              activeSubTab === 'color' ? 'bg-[#2B2D4E] text-white' : 'text-slate-400'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>{isVi ? 'Màu sắc' : 'Colors'}</span>
          </button>
        </div>

        {activeSubTab === 'layers' && (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {layers.map((layer, idx) => (
              <div
                key={layer.id}
                className="min-h-[50px] px-3.5 py-2 rounded-2xl bg-[#272846] flex items-center justify-between gap-2"
              >
                <span className="text-xs font-semibold text-white truncate">
                  {layer.name}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveLayer(idx, -1)}
                    aria-label="Move layer up"
                    className="w-9 h-9 rounded-xl bg-[#32345B] disabled:opacity-35 text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === layers.length - 1}
                    onClick={() => moveLayer(idx, 1)}
                    aria-label="Move layer down"
                    className="w-9 h-9 rounded-xl bg-[#32345B] disabled:opacity-35 text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleLayerVisibility(layer.id)}
                    aria-label="Toggle layer visibility"
                    className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                      layer.visible
                        ? 'bg-[#584CF4] text-white'
                        : 'bg-[#1D1E36] text-slate-500'
                    }`}
                  >
                    {layer.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeSubTab === 'text' && (
          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {textNodes.map((node) => (
              <div key={node.index}>
                <input
                  type="text"
                  value={node.text}
                  onChange={(e) => updateTextNode(node.index, e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[#272846] text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                />
              </div>
            ))}
          </div>
        )}

        {activeSubTab === 'color' && (
          <div className="space-y-3 rounded-2xl bg-[#272846] p-4">
            <div>
              <p className="text-xs font-semibold text-slate-300 mb-2">
                {isVi ? 'Chọn lớp cần đổi màu' : 'Target Layer'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {layers.map((layer) => (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => setSelectedLayerId(layer.id)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-medium cursor-pointer ${
                      selectedLayerId === layer.id
                        ? 'bg-[#584CF4] text-white'
                        : 'bg-[#1E1F38] text-slate-300'
                    }`}
                  >
                    {layer.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-300 mb-2">
                {isVi ? 'Bảng màu nhanh' : 'Color Swatches'}
              </p>
              <div className="flex items-center gap-3 flex-wrap">
                {ACCENT_SWATCHES.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => recolorLayer(selectedLayerId, swatch)}
                    aria-label={`Apply color ${swatch}`}
                    style={{ backgroundColor: swatch }}
                    className="w-10 h-10 rounded-full ring-2 ring-white/20 hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[48px] px-4 rounded-2xl bg-[#272846] hover:bg-[#32345A] text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isVi ? 'Khôi phục' : 'Reset'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportSvg}
            className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[#1BB97D] hover:bg-[#22CE8C] active:scale-[0.99] text-[#0E1726] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
          >
            <Download className="w-4 h-4" />
            <span>{isVi ? 'Tải xuống .SVG' : 'Export .SVG'}</span>
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
