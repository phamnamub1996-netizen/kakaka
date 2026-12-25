import { TIERS } from './tiers.js';
import type { CardTier } from '../types';

export interface Card3DTierTheme {
  id: CardTier;
  /** Tên hạng thẻ giữ nguyên theo chuẩn hệ thống: Member / Gold / Platinum / Diamond. */
  label: 'Member' | 'Gold' | 'Platinum' | 'Diamond';
  fullTitle: string;
  englishCode: 'MEMBER' | 'GOLD' | 'PLATINUM' | 'DIAMOND';
  tagline: string;
  /** Ảnh mặt trước gốc của từng hạng thẻ từ src/data/tiers.js. */
  fullArt: string;
  /** Màu nền dự phòng (trùng khớp tuyệt đối màu gốc trong tiers.js). */
  frontGradient: string;
  scrim: string;
  /** Màu nền mặt sau đồng bộ theo tông gốc từng hạng thẻ. */
  backGradient: string;
  /** Lớp ánh phản xạ di chuyển theo góc nghiêng 3D. */
  sheenColor: string;
  accentGlow: string;
  /** Màu chữ chính & phụ theo đúng thông số gốc trong tiers.js. */
  textColor: string;
  mutedTextColor: string;
  /** Viền cạnh, điểm nhấn và bóng đổ theo đúng màu thẻ gốc. */
  rimColor: string;
  accentColor: string;
  shadowColor: string;
  progressTrack: string;
  progressFill: string;
  /** Màu cho mặt sau và đĩa hologram của nút thẻ 3D ở thanh điều hướng. */
  fabBackGradient: string;
  fabBorder: string;
  fabGlow: string;
  fabDiscStroke: string;
  fabDiscCore: string;
  /** Dữ liệu điểm & tiến độ mẫu tách rời hoàn toàn khỏi số dư/Firestore. */
  samplePoints: number;
  sampleTargetPoints: number;
  sampleProgressPercent: number;
  sampleNextTierName: 'Gold' | 'Platinum' | 'Diamond' | null;
  sampleProgressNote: string;
  /** Tóm tắt quyền lợi hiển thị trên mặt sau khi lật thẻ. */
  backBenefits: string[];
}

export const CARD_3D_TIER_ORDER: CardTier[] = ['member', 'gold', 'platinum', 'diamond'];

export const CARD_3D_CONFIG: Record<CardTier, Card3DTierTheme> = {
  member: {
    id: 'member',
    label: 'Member',
    fullTitle: TIERS.member.title,
    englishCode: 'MEMBER',
    tagline: 'Khởi đầu trọn vẹn cùng hệ sinh thái Vingroup',
    fullArt: TIERS.member.fullArt,
    frontGradient: TIERS.member.face,
    scrim: TIERS.member.scrim,
    backGradient: 'linear-gradient(142deg, #4a4235 0%, #2f2920 54%, #5c5140 100%)',
    sheenColor: 'rgba(255, 250, 240, 0.72)',
    accentGlow: 'rgba(217, 199, 163, 0.42)',
    textColor: TIERS.member.ink,
    mutedTextColor: 'rgba(74, 66, 53, 0.76)',
    rimColor: TIERS.member.rim,
    accentColor: TIERS.member.accent,
    shadowColor: 'rgba(74, 66, 53, 0.3)',
    progressTrack: 'rgba(74, 66, 53, 0.14)',
    progressFill: 'linear-gradient(90deg, #9c7a48 0%, #c9a56a 100%)',
    fabBackGradient: 'linear-gradient(135deg, #4a4235 0%, #2d271e 56%, #615543 100%)',
    fabBorder: TIERS.member.rim,
    fabGlow: 'rgba(201, 165, 106, 0.42)',
    fabDiscStroke: '#d9c7a3',
    fabDiscCore: '#f7efe0',
    samplePoints: 370_000_000,
    sampleTargetPoints: 1_000_000_000,
    sampleProgressPercent: 37,
    sampleNextTierName: 'Gold',
    sampleProgressNote: 'Hạng Member (0 – dưới 1.000.000.000 đ) · Còn 630.000.000 đ mẫu để lên hạng Gold',
    backBenefits: [
      'Lãi suất tham chiếu 0,2% theo chính sách hội viên hiện hành',
      'Giảm 5% giá phòng Vinpearl & 10% vé tiêu chuẩn VinKE, Thủy cung',
      'Giảm 20% chi phí gói khám sức khỏe tại hệ thống Vinmec',
      'Tích lũy điểm gắn kết tự động trên mọi dịch vụ liên kết',
    ],
  },
  gold: {
    id: 'gold',
    label: 'Gold',
    fullTitle: TIERS.gold.title,
    englishCode: 'GOLD',
    tagline: 'Đặc quyền mở rộng cho kỳ nghỉ và gia đình',
    fullArt: TIERS.gold.fullArt,
    frontGradient: TIERS.gold.face,
    scrim: TIERS.gold.scrim,
    backGradient: 'linear-gradient(142deg, #4a3a0e 0%, #2b2106 54%, #634e14 100%)',
    sheenColor: 'rgba(255, 248, 206, 0.78)',
    accentGlow: 'rgba(240, 207, 78, 0.45)',
    textColor: TIERS.gold.ink,
    mutedTextColor: 'rgba(51, 41, 10, 0.76)',
    rimColor: TIERS.gold.rim,
    accentColor: TIERS.gold.accent,
    shadowColor: 'rgba(130, 106, 28, 0.34)',
    progressTrack: 'rgba(51, 41, 10, 0.16)',
    progressFill: 'linear-gradient(90deg, #947e30 0%, #dcc873 100%)',
    fabBackGradient: 'linear-gradient(135deg, #4b3b0f 0%, #2b2106 56%, #665115 100%)',
    fabBorder: TIERS.gold.accent,
    fabGlow: 'rgba(240, 207, 78, 0.48)',
    fabDiscStroke: '#f0cf4e',
    fabDiscCore: '#fff3ba',
    samplePoints: 2_240_000_000,
    sampleTargetPoints: 3_000_000_000,
    sampleProgressPercent: 62,
    sampleNextTierName: 'Platinum',
    sampleProgressNote: 'Hạng Gold (1.000.000.000 – dưới 3.000.000.000 đ) · Còn 760.000.000 đ mẫu để lên hạng Platinum',
    backBenefits: [
      'Giảm 10% giá phòng tốt nhất Vinpearl kèm quà sinh nhật 1 triệu đ',
      'Giảm 20% khám bệnh & 10% chi phí điều trị tại Vinmec',
      'Giảm 20% học phí Vinschool trong 3 năm đầu cho con em',
      'Ưu đãi tài chính tham khảo 5% khi mua căn hộ Vinhomes',
    ],
  },
  platinum: {
    id: 'platinum',
    label: 'Platinum',
    fullTitle: TIERS.platinum.title,
    englishCode: 'PLATINUM',
    tagline: 'Ưu tiên xuyên suốt từ lưu trú 5 sao đến di chuyển xanh',
    fullArt: TIERS.platinum.fullArt,
    frontGradient: TIERS.platinum.face,
    scrim: TIERS.platinum.scrim,
    backGradient: 'linear-gradient(142deg, #3c3a40 0%, #242327 54%, #4e4b52 100%)',
    sheenColor: 'rgba(255, 255, 255, 0.8)',
    accentGlow: 'rgba(230, 224, 229, 0.48)',
    textColor: TIERS.platinum.ink,
    mutedTextColor: 'rgba(58, 58, 63, 0.74)',
    rimColor: TIERS.platinum.rim,
    accentColor: TIERS.platinum.accent,
    shadowColor: 'rgba(58, 58, 63, 0.3)',
    progressTrack: 'rgba(58, 58, 63, 0.14)',
    progressFill: 'linear-gradient(90deg, #7f7882 0%, #b9a48c 100%)',
    fabBackGradient: 'linear-gradient(135deg, #424047 0%, #242328 56%, #56525b 100%)',
    fabBorder: TIERS.platinum.rim,
    fabGlow: 'rgba(207, 199, 205, 0.5)',
    fabDiscStroke: '#d5ced4',
    fabDiscCore: '#f6f3f5',
    samplePoints: 6_700_000_000,
    sampleTargetPoints: 8_000_000_000,
    sampleProgressPercent: 74,
    sampleNextTierName: 'Diamond',
    sampleProgressNote: 'Hạng Platinum (3.000.000.000 – dưới 8.000.000.000 đ) · Còn 1.300.000.000 đ mẫu để lên hạng Diamond',
    backBenefits: [
      'Miễn phí khám bệnh & giảm 20% chi phí điều trị tại Vinmec',
      'Giảm 25% ẩm thực 5 sao Vinpearl & quà sinh nhật 3 triệu đ',
      'Giảm 30% học phí Vinschool trong 5 năm đầu',
      'Ưu đãi giảm 10% mua xe ô tô VinFast & 13% bất động sản Vinhomes',
    ],
  },
  diamond: {
    id: 'diamond',
    label: 'Diamond',
    fullTitle: TIERS.diamond.title,
    englishCode: 'DIAMOND',
    tagline: 'Đặc quyền cá nhân hóa đỉnh cao toàn hệ sinh thái',
    fullArt: TIERS.diamond.fullArt,
    frontGradient: TIERS.diamond.face,
    scrim: TIERS.diamond.scrim,
    backGradient: 'linear-gradient(142deg, #25262b 0%, #0b0b0d 54%, #1e1f24 100%)',
    sheenColor: 'rgba(255, 244, 214, 0.42)',
    accentGlow: 'rgba(201, 164, 105, 0.34)',
    textColor: TIERS.diamond.ink,
    mutedTextColor: 'rgba(255, 255, 255, 0.72)',
    rimColor: TIERS.diamond.rim,
    accentColor: TIERS.diamond.accent,
    shadowColor: 'rgba(8, 8, 10, 0.58)',
    progressTrack: 'rgba(255, 255, 255, 0.16)',
    progressFill: 'linear-gradient(90deg, #b58934 0%, #d8b27a 100%)',
    fabBackGradient: 'linear-gradient(135deg, #2e2f35 0%, #0d0d0f 56%, #232429 100%)',
    fabBorder: TIERS.diamond.rim,
    fabGlow: 'rgba(216, 178, 122, 0.45)',
    fabDiscStroke: '#d8b27a',
    fabDiscCore: '#f6e7c8',
    samplePoints: 9_200_000_000,
    sampleTargetPoints: 8_000_000_000,
    sampleProgressPercent: 100,
    sampleNextTierName: null,
    sampleProgressNote: 'Hạng Diamond (từ 8.000.000.000 đ trở lên) · Toàn bộ đặc quyền đã mở',
    backBenefits: [
      'Bác sĩ riêng Vinmec thăm khám tại nhà miễn phí & giảm 30% điều trị',
      'Giảm 30% ẩm thực & Spa Vinpearl, quà sinh nhật 8 triệu đ',
      'Giảm 40% học phí Vinschool trong 5 năm đầu',
      'Ưu đãi giảm 15% mua xe VinFast & 20% bất động sản Vinhomes',
    ],
  },
};

export function getCard3DTheme(tier?: CardTier | string | null): Card3DTierTheme {
  if (tier && tier in CARD_3D_CONFIG) {
    return CARD_3D_CONFIG[tier as CardTier];
  }
  return CARD_3D_CONFIG.member;
}

export function formatSampleCardNumber(memberCode: string): string {
  const digits = memberCode.replace(/\D/g, '');
  const tail = (digits.slice(-4) || '5566').padStart(4, '0');
  return `VC 9988  ••••  ••••  ${tail}`;
}
