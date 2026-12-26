import type { PropertyItem } from './types';

export interface SvgTemplatePreset {
  id: string;
  name: string;
  description: string;
  buildSvg: (property?: PropertyItem | null) => string;
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatShortVnd(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(amount % 1_000_000_000 === 0 ? 0 : 1)} tỷ đ`;
  }
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(amount % 1_000_000 === 0 ? 0 : 1)} tr đ`;
  }
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
}

export const SVG_TEMPLATES: SvgTemplatePreset[] = [
  {
    id: 'floorplan',
    name: 'Mặt bằng dự án / Floorplan',
    description: 'Sơ đồ bố trí phân khu với các lớp tường, nội thất và thông số gói đầu tư',
    buildSvg: (property) => {
      const title = escapeXml(property?.title || 'Vinhomes Grand Park');
      const duration = property?.vinclub?.durationMinutes ?? property?.sqft ?? 10;
      const rate = property?.vinclub?.profitRate ?? `+${property?.beds ?? 18}%`;
      const price = property ? formatShortVnd(property.price) : '10 tr đ';
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 420" width="600" height="420">
  <g id="layer-backdrop" data-layer-name="Nền bản vẽ">
    <rect x="0" y="0" width="600" height="420" rx="24" fill="#1E1F38"/>
    <rect x="20" y="20" width="560" height="380" rx="16" fill="#252746" stroke="#3B3D68" stroke-width="1.5"/>
  </g>
  <g id="layer-grid" data-layer-name="Lưới kỹ thuật">
    <path d="M60 70 H540 M60 150 H540 M60 230 H540 M60 310 H540 M140 50 V350 M260 50 V350 M380 50 V350 M500 50 V350" stroke="#343660" stroke-width="1" stroke-dasharray="4 4"/>
  </g>
  <g id="layer-walls" data-layer-name="Phân khu & Không gian">
    <rect x="70" y="68" width="260" height="175" rx="6" fill="#2E3056" stroke="#584CF4" stroke-width="3"/>
    <rect x="330" y="68" width="200" height="120" rx="6" fill="#2A2C4E" stroke="#584CF4" stroke-width="3"/>
    <rect x="330" y="188" width="200" height="132" rx="6" fill="#2A2C4E" stroke="#584CF4" stroke-width="3"/>
    <rect x="70" y="243" width="260" height="77" rx="6" fill="#27294A" stroke="#1BB97D" stroke-width="2.5"/>
  </g>
  <g id="layer-furniture" data-layer-name="Hạ tầng & Tiện ích">
    <rect x="98" y="102" width="110" height="62" rx="8" fill="#3D3F73"/>
    <rect x="368" y="96" width="84" height="58" rx="6" fill="#3D3F73"/>
    <rect x="362" y="216" width="128" height="44" rx="6" fill="#3D3F73"/>
    <circle cx="274" cy="148" r="24" fill="#F46B5B" fill-opacity="0.22" stroke="#F46B5B" stroke-width="2"/>
  </g>
  <g id="layer-labels" data-layer-name="Nhãn thông số">
    <text x="86" y="48" fill="#FFFFFF" font-family="Plus Jakarta Sans, sans-serif" font-size="16" font-weight="700">${title}</text>
    <text x="430" y="48" fill="#5D52FF" font-family="JetBrains Mono, monospace" font-size="16" font-weight="700">${price}</text>
    <text x="108" y="196" fill="#CBD5E1" font-family="DM Sans, sans-serif" font-size="14" font-weight="600">Khu Trung Tâm</text>
    <text x="365" y="128" fill="#CBD5E1" font-family="DM Sans, sans-serif" font-size="13" font-weight="600">Lợi nhuận ${escapeXml(rate)}</text>
    <text x="365" y="286" fill="#CBD5E1" font-family="DM Sans, sans-serif" font-size="13" font-weight="600">Tiện ích VIP</text>
    <text x="88" y="286" fill="#1BB97D" font-family="JetBrains Mono, monospace" font-size="13" font-weight="700">Kỳ hạn · ${duration} phút</text>
    <text x="70" y="366" fill="#94A3B8" font-family="DM Sans, sans-serif" font-size="12">VinClub Ecosystem · Layer Editor</text>
  </g>
</svg>`;
    },
  },
  {
    id: 'promo-card',
    name: 'Thẻ truyền thông Dự án / Promo Card',
    description: 'Ấn phẩm giới thiệu gói đầu tư VinClub với mức vốn, lợi nhuận và kỳ hạn',
    buildSvg: (property) => {
      const title = escapeXml(property?.title || 'Gói Đầu Tư VinClub');
      const address = escapeXml(property?.address || 'Hệ sinh thái VinGroup');
      const duration = property?.vinclub?.durationMinutes ?? property?.sqft ?? 10;
      const rate = escapeXml(property?.vinclub?.profitRate ?? `+${property?.beds ?? 18}%`);
      const price = property ? formatShortVnd(property.price) : '10 tr đ';
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 420" width="600" height="420">
  <g id="layer-canvas" data-layer-name="Khung nền Card">
    <rect x="0" y="0" width="600" height="420" rx="28" fill="#191930"/>
    <rect x="24" y="24" width="552" height="372" rx="24" fill="#252642"/>
  </g>
  <g id="layer-accent-shapes" data-layer-name="Hình khối trang trí">
    <circle cx="495" cy="95" r="76" fill="#584CF4" fill-opacity="0.22"/>
    <circle cx="105" cy="340" r="64" fill="#F46B5B" fill-opacity="0.16"/>
    <rect x="48" y="54" width="152" height="32" rx="16" fill="#F46B5B"/>
  </g>
  <g id="layer-structure" data-layer-name="Khung thông tin chính">
    <rect x="48" y="114" width="504" height="168" rx="18" fill="#1E1F38" stroke="#3A3C66" stroke-width="1.5"/>
    <line x1="48" y1="312" x2="552" y2="312" stroke="#3A3C66" stroke-width="1.5"/>
  </g>
  <g id="layer-typography" data-layer-name="Văn bản &amp; Thông số">
    <text x="72" y="75" fill="#FFFFFF" font-family="Plus Jakarta Sans, sans-serif" font-size="13" font-weight="700">VINCLUB FEATURED</text>
    <text x="74" y="164" fill="#FFFFFF" font-family="Plus Jakarta Sans, sans-serif" font-size="24" font-weight="700">${title}</text>
    <text x="74" y="200" fill="#94A3B8" font-family="DM Sans, sans-serif" font-size="15">${address}</text>
    <text x="74" y="252" fill="#5D52FF" font-family="JetBrains Mono, monospace" font-size="26" font-weight="700">Từ ${price}</text>
    <text x="74" y="352" fill="#1BB97D" font-family="JetBrains Mono, monospace" font-size="16" font-weight="600">Lãi ${rate} · Kỳ hạn ${duration} phút</text>
  </g>
</svg>`;
    },
  },
];
