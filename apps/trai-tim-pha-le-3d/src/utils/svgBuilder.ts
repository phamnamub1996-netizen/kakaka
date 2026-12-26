import DOMPurify from 'dompurify';
import { DEFAULT_POEM, SvgLayerItem } from '../types/game';

export const DEFAULT_SVG_LAYERS: SvgLayerItem[] = [
  { id: 'halo', label: 'Quầng sáng', visible: true, color: '#fb7185', opacity: 0.6 },
  { id: 'wreath', label: 'Cành nguyệt quế', visible: true, color: '#e8c58a', opacity: 0.9 },
  { id: 'crownHeart', label: 'Trái tim', visible: true, color: '#fb7185', opacity: 1 },
  { id: 'sparkles', label: 'Tia sáng', visible: true, color: '#fff1d6', opacity: 0.9 },
  { id: 'caption', label: 'Lời thơ', visible: true, color: '#fff4f1', opacity: 1 },
];

const WIDTH = 560;
const CENTER = WIDTH / 2;
const CREST_Y = 66;
const FIRST_LINE_Y = 182;
const LINE_HEIGHT = 52;
const MAX_LINE_CHARS = 38;
const MAX_LINES = 8;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Keeps the author's line breaks and only wraps a line too long for the artwork. */
function toLines(message: string): string[] {
  const source = message.trim() || DEFAULT_POEM;
  const lines: string[] = [];
  for (const raw of source.split('\n')) {
    let current = '';
    for (const word of raw.trim().split(/\s+/)) {
      if (current && current.length + word.length + 1 > MAX_LINE_CHARS) {
        lines.push(current);
        current = word;
      } else {
        current = current ? `${current} ${word}` : word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.slice(0, MAX_LINES);
}

/** One laurel branch, leaves following an arc around the heart; mirrored for the other side. */
function buildBranch(color: string): string {
  const radius = 58;
  const leaves: string[] = [];
  for (let i = 0; i < 7; i++) {
    const angle = 108 + i * 17;
    const rad = (angle * Math.PI) / 180;
    const x = Math.cos(rad) * radius;
    const y = Math.sin(rad) * radius;
    const size = 1 - i * 0.07;
    for (const tilt of [48, 132]) {
      leaves.push(
        `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle + tilt}) scale(${size.toFixed(2)})" d="M0,0 C4,-5 12,-5 17,0 C12,4 4,4 0,0 Z" fill="${color}" />`
      );
    }
  }
  return `<path d="M-17.9,55.2 A58,58 0 0 1 -39.6,-42.4" fill="none" stroke="${color}" stroke-width="1.2" stroke-linecap="round" />${leaves.join('')}`;
}

function buildLayerMarkup(layer: SvgLayerItem, lines: string[], signature: string): string {
  if (!layer.visible) return '';
  const op = layer.opacity.toFixed(2);
  const c = escapeXml(layer.color);
  const crest = `translate(${CENTER} ${CREST_Y})`;

  switch (layer.id) {
    case 'halo':
      return `
        <g id="layer-halo" opacity="${op}">
          <defs>
            <radialGradient id="halo-light">
              <stop offset="0" stop-color="${c}" stop-opacity="0.75" />
              <stop offset="0.5" stop-color="${c}" stop-opacity="0.2" />
              <stop offset="1" stop-color="${c}" stop-opacity="0" />
            </radialGradient>
          </defs>
          <circle cx="${CENTER}" cy="${CREST_Y}" r="66" fill="url(#halo-light)" />
        </g>`;
    case 'wreath': {
      const branch = buildBranch(c);
      return `
        <g id="layer-wreath" opacity="${op}" transform="${crest}">
          <g>${branch}</g>
          <g transform="scale(-1 1)">${branch}</g>
        </g>`;
    }
    case 'crownHeart':
      // Faceted like a cut stone: one outline, flat facets in different strengths
      return `
        <g id="layer-crown-heart" opacity="${op}" transform="${crest}" fill="${c}" stroke="${c}" stroke-width="1" stroke-linejoin="round">
          <path d="M0,-14 L-14,-26 L-28,-20 L-32,-6 L0,30 L32,-6 L28,-20 L14,-26 Z" fill-opacity="0.35" />
          <path d="M0,-14 L-14,-26 L-14,-7 Z" fill-opacity="0.85" />
          <path d="M-14,-26 L-28,-20 L-14,-7 Z" fill-opacity="0.6" />
          <path d="M-32,-6 L-14,-7 L0,30 Z" fill-opacity="0.45" />
          <path d="M0,-14 L-14,-7 L0,30 L14,-7 Z" fill-opacity="0.95" />
          <path d="M14,-26 L28,-20 L14,-7 Z" fill-opacity="0.3" />
          <path d="M32,-6 L14,-7 L0,30 Z" fill-opacity="0.2" />
        </g>`;
    case 'sparkles':
      return `
        <g id="layer-sparkles" opacity="${op}" transform="${crest}" fill="${c}">
          <path d="M20,-42 L22,-34 L30,-32 L22,-30 L20,-22 L18,-30 L10,-32 L18,-34 Z" />
          <path d="M-96,2 L-95,7 L-90,8 L-95,9 L-96,14 L-97,9 L-102,8 L-97,7 Z" />
          <path d="M96,-22 L97,-17 L102,-16 L97,-15 L96,-10 L95,-15 L90,-16 L95,-17 Z" />
        </g>`;
    case 'caption': {
      const text = lines
        .map(
          (line, i) =>
            `<text class="poem-line" style="animation-delay:${(0.9 + i * 0.95).toFixed(2)}s" x="${CENTER}" y="${FIRST_LINE_Y + i * LINE_HEIGHT}">${escapeXml(line)}</text>`
        )
        .join('');
      const sign = signature
        ? `<text class="poem-line" style="animation-delay:${(0.9 + lines.length * 0.95).toFixed(2)}s" x="${CENTER}" y="${FIRST_LINE_Y + lines.length * LINE_HEIGHT - 4}" fill-opacity="0.8" font-family="'Be Vietnam Pro', sans-serif" font-size="17" font-weight="500">${escapeXml(signature)}</text>`
        : '';
      return `
        <g id="layer-caption" opacity="${op}" text-anchor="middle" fill="${c}" font-family="'Cormorant Garamond', Georgia, serif" font-size="36" font-weight="600">${text}${sign}</g>`;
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
  const lines = toLines(messageText);
  const signature = subtitleText.trim();
  const height = FIRST_LINE_Y + (lines.length - 1) * LINE_HEIGHT + (signature ? 76 : 32);

  const backdrop = includeBackdrop
    ? `<rect width="${WIDTH}" height="${height}" rx="20" fill="#1c0813" />`
    : '';
  const content = layers.map((layer) => buildLayerMarkup(layer, lines, signature)).join('\n');

  const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}" width="${WIDTH}" height="${height}" role="img" aria-label="${escapeXml(lines.join(' '))}">${backdrop}${content}</svg>`;

  return DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
}
