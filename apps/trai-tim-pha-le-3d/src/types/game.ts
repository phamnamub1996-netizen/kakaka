export type GamePhase = 'title' | 'playing' | 'paused';

export type BurstMode = 'instant' | 'charge';

export type HeartThemeId = 'ruby' | 'amethyst' | 'gold' | 'aurora';

export interface HeartTheme {
  id: HeartThemeId;
  name: string;
  primaryHex: number;
  emissiveHex: number;
  accentMetalHex: number;
  particleColors: number[];
  fogHex: number;
  bgHex: number;
  badgeColor: string;
}

export interface SvgLayerItem {
  id: string;
  label: string;
  visible: boolean;
  color: string;
  opacity: number;
}

export interface GameStats {
  explosions: number;
  particlesBurst: number;
  shimmerScore: number;
  combo: number;
  chargeProgress: number; // 0 to 1 in charge mode
  isExploded: boolean;
  reformCountdown: number;
}

export const HEART_THEMES: Record<HeartThemeId, HeartTheme> = {
  ruby: {
    id: 'ruby',
    name: 'Hồng Ngọc',
    primaryHex: 0xf43f5e,
    emissiveHex: 0x9f1239,
    accentMetalHex: 0xfbbf24,
    particleColors: [0xfb7185, 0xf43f5e, 0xfde047, 0xfff1f2, 0xfda4af],
    fogHex: 0x160711,
    bgHex: 0x0d050c,
    badgeColor: '#f43f5e',
  },
  amethyst: {
    id: 'amethyst',
    name: 'Thạch Anh Tím',
    primaryHex: 0xc084fc,
    emissiveHex: 0x6b21a8,
    accentMetalHex: 0xe2e8f0,
    particleColors: [0xe879f9, 0xa855f7, 0xf0abfc, 0xffffff, 0x38bdf8],
    fogHex: 0x12081c,
    bgHex: 0x090412,
    badgeColor: '#c084fc',
  },
  gold: {
    id: 'gold',
    name: 'Hoàng Kim',
    primaryHex: 0xf59e0b,
    emissiveHex: 0x92400e,
    accentMetalHex: 0xfef08a,
    particleColors: [0xfbbf24, 0xfde047, 0xfb923c, 0xffffff, 0xfef3c7],
    fogHex: 0x181006,
    bgHex: 0x0e0803,
    badgeColor: '#f59e0b',
  },
  aurora: {
    id: 'aurora',
    name: 'Cực Quang',
    primaryHex: 0x2dd4bf,
    emissiveHex: 0x0f766e,
    accentMetalHex: 0xf472b6,
    particleColors: [0x2dd4bf, 0x38bdf8, 0xf472b6, 0xfef08a, 0xffffff],
    fogHex: 0x061518,
    bgHex: 0x030b0e,
    badgeColor: '#2dd4bf',
  },
};

export const DEFAULT_POEM = [
  'Chẳng còn nông nổi buổi ban đầu,',
  'Thương nhau lặng lẽ, nghĩa bền lâu.',
  'Tóc dẫu pha sương theo năm tháng,',
  'Chạm tay vẫn ấm trọn đêm sâu',
].join('\n');

export const PRESET_MESSAGES: string[] = [
  DEFAULT_POEM,
  'Yêu thương lan tỏa muôn nơi ✨',
  'Chạm nhẹ một nhịp, vỡ òa ngàn ánh sáng',
  'Trái tim rực rỡ như triệu vì sao ♥',
  'Gửi trọn vẹn yêu thương đến bạn',
  'Mỗi khoảnh khắc đều tỏa sáng lấp lánh',
];
