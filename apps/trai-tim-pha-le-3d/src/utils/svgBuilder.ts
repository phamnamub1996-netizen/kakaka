import DOMPurify from 'dompurify';
import { SvgLayerItem } from '../types/game';

export const DEFAULT_SVG_LAYERS: SvgLayerItem[] = [
  { id: 'halo', label: 'Vòng Hào Quang', visible: true, color: '#fb7185', opacity: 0.72 },
  { id: 'wreath', label: 'Nguyệt Quế Pha Lê', visible: true, color: '#fbbf24', opacity: 0.92 },
  { id: 'crownHeart', label: 'Biểu Tượng Trái Tim', visible: true, color: '#f43f5e', opacity: 0.95 },
  { id: 'sparkles', label: 'Tia Sáng Kim Cương', visible: true, color: '#fde047', opacity: 0.95 },
  { id: 'caption', label: 'Dòng Chữ Thông Điệp', visible: true, color: '#fff1f2', opacity: 1.0 },
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildLayerMarkup(
  layer: SvgLayerItem,
  messageText: string,
  subtitleText: string
): string {
  if (!layer.visible) return '';
  const op = layer.opacity.toFixed(2);
  const c = escapeXml(layer.color);

  switch (layer.id) {
    case 'halo':
      return `
        <g id="layer-halo" opacity="${op}">
          <circle cx="320" cy="140" r="108" fill="none" stroke="${c}" stroke-width="1.5" stroke-dasharray="6 6" />
          <circle cx="320" cy="140" r="92" fill="none" stroke="${c}" stroke-width="0.9" opacity="0.55" />
          <ellipse cx="320" cy="140" rx="190" ry="62" fill="none" stroke="${c}" stroke-width="0.85" opacity="0.4" />
        </g>`;
    case 'wreath':
      return `
        <g id="layer-wreath" opacity="${op}" stroke="${c}" fill="none" stroke-width="2" stroke-linecap="round">
          <path d="M196,178 C168,142 172,96 206,66" />
          <path d="M444,178 C472,142 468,96 434,66" />
          <path d="M180,136 C166,130 162,118 172,110 C180,118 184,126 180,136 Z" fill="${c}" fill-opacity="0.35" />
          <path d="M188,104 C174,98 172,86 184,78 C190,88 192,96 188,104 Z" fill="${c}" fill-opacity="0.35" />
          <path d="M460,136 C474,130 478,118 468,110 C460,118 456,126 460,136 Z" fill="${c}" fill-opacity="0.35" />
          <path d="M452,104 C466,98 468,86 456,78 C450,88 448,96 452,104 Z" fill="${c}" fill-opacity="0.35" />
          <line x1="120" y1="226" x2="255" y2="226" stroke-opacity="0.65" />
          <line x1="385" y1="226" x2="520" y2="226" stroke-opacity="0.65" />
          <polygon points="320,219 327,226 320,233 313,226" fill="${c}" />
        </g>`;
    case 'crownHeart':
      return `
        <g id="layer-crown-heart" opacity="${op}">
          <path d="M320,174 C320,174 268,140 268,105 C268,86 283,74 298,74 C308,74 316,80 320,88 C324,80 332,74 342,74 C357,74 372,86 372,105 C372,140 320,174 320,174 Z"
                fill="${c}" fill-opacity="0.28" stroke="${c}" stroke-width="2.5" />
          <path d="M320,156 C320,156 285,132 285,108 C285,96 294,89 304,89 C311,89 317,93 320,99 C323,93 329,89 336,89 C346,89 355,96 355,108 C355,132 320,156 320,156 Z"
                fill="${c}" fill-opacity="0.52" />
        </g>`;
    case 'sparkles':
      return `
        <g id="layer-sparkles" opacity="${op}" fill="${c}">
          <path d="M236,74 L240,86 L252,90 L240,94 L236,106 L232,94 L220,90 L232,86 Z" />
          <path d="M404,74 L408,86 L420,90 L408,94 L404,106 L400,94 L388,90 L400,86 Z" />
          <path d="M150,154 L152,160 L158,162 L152,164 L150,170 L148,164 L142,162 L148,160 Z" />
          <path d="M490,154 L492,160 L498,162 L492,164 L490,170 L488,164 L482,162 L488,160 Z" />
          <circle cx="268" cy="54" r="3" />
          <circle cx="372" cy="54" r="3" />
          <circle cx="212" cy="184" r="2.5" />
          <circle cx="428" cy="184" r="2.5" />
        </g>`;
    case 'caption': {
      const safeMain = escapeXml(messageText.trim() || 'Yêu thương lan tỏa muôn nơi ✨');
      const safeSub = escapeXml(subtitleText.trim() || 'NHỊP ĐẬP PHA LÊ 3D');
      return `
        <g id="layer-caption" opacity="${op}">
          <text x="320" y="206" text-anchor="middle" fill="${c}" font-family="'Cormorant Garamond', Georgia, serif" font-size="25" font-weight="700" letter-spacing="0.4">${safeMain}</text>
          <text x="320" y="252" text-anchor="middle" fill="${c}" fill-opacity="0.72" font-family="'Be Vietnam Pro', sans-serif" font-size="11" font-weight="600" letter-spacing="3.5">${safeSub}</text>
        </g>`;
    }
    default:
      return '';
  }
}

export function buildSanitizedLayeredSvg(
  layers: SvgLayerItem[],
  messageText: string,
  subtitleText: string,
  includeBackdrop = false
): string {
  const backdrop = includeBackdrop
    ? `<rect width="640" height="280" rx="20" fill="#140712" />`
    : '';

  const content = layers
    .map((layer) => buildLayerMarkup(layer, messageText, subtitleText))
    .join('\n');

  const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 280" width="100%" height="100%" role="img" aria-label="Biểu trưng lớp đồ họa Trái Tim Pha Lê">${backdrop}${content}</svg>`;

  return DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
}
