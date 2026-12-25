import iconEntertainment from '../assets/icons/giai-tri.webp';
import iconVinfast from '../assets/icons/vinfast.webp';
import iconVinhomes from '../assets/icons/vinhomes.webp';
import iconVinpearl from '../assets/icons/vinpearl.webp';
import type { CardTier, Gift, LinkedCard, PersonalInfo, PointEntry, Voucher } from '../types';

// TOÀN BỘ FILE NÀY LÀ DỮ LIỆU MẪU, thay bằng dữ liệu từ máy chủ khi nối hệ thống thật.

// Số điện thoại và giấy tờ phải được máy chủ che sẵn, không gửi số đầy đủ xuống giao diện.
export const personalInfo: PersonalInfo = {
  birthday: '15/08/1990',
  gender: 'Nam',
  phone: '09•• ••• 566',
  cccd: '001094******',
  email: 'nam.nguyen@example.com',
  address: 'Quận Long Biên',
  province: 'Hà Nội',
  occupation: '',
};

export const linkedCards: LinkedCard[] = [];

export const vouchers: Voucher[] = [
  { id: 'v1', title: 'Giảm 20% phòng nghỉ', brand: 'Vinpearl', image: iconVinpearl, code: 'MAU-VPL20', expires: '2027-03-31', quantity: 4 },
  { id: 'v2', title: 'Miễn phí 5 lượt sạc', brand: 'VinFast', image: iconVinfast, code: 'MAU-SAC05', expires: '2027-02-28', quantity: 5 },
  { id: 'v3', title: 'Vé vui chơi cuối tuần', brand: 'Giải trí', image: iconEntertainment, code: 'MAU-VUI01', expires: '2027-01-31', quantity: 3 },
  { id: 'v4', title: 'Giảm 1 tháng phí quản lý', brand: 'Vinhomes', image: iconVinhomes, code: 'MAU-VHM01', expires: '2027-06-30', quantity: 2 },
];

export const gifts: Gift[] = [
  { id: 'g1', title: 'Buffet sáng cho 2 người', brand: 'Vinpearl', image: iconVinpearl, code: 'MAU-BUF02', expires: '2027-06-30', cost: 1_200_000 },
  { id: 'g2', title: 'Bảo dưỡng xe một lần', brand: 'VinFast', image: iconVinfast, code: 'MAU-BDX01', expires: '2027-06-30', cost: 3_500_000 },
  { id: 'g3', title: 'Cặp vé vui chơi cả ngày', brand: 'Giải trí', image: iconEntertainment, code: 'MAU-VUI02', expires: '2027-05-31', cost: 2_400_000 },
  { id: 'g4', title: 'Kỳ nghỉ 2 ngày 1 đêm', brand: 'Vinpearl', image: iconVinpearl, code: 'MAU-NGHI2', expires: '2027-12-31', cost: 15_000_000 },
];

export const pointHistory: PointEntry[] = [
  {
    id: 'h1',
    txCode: 'NAP-261220',
    kind: 'deposit',
    status: 'completed',
    title: 'Nạp tiền qua chuyển khoản',
    date: '2026-12-20',
    time: '14:32',
    points: 5_000_000,
    vndAmount: 5_000_000,
    channel: 'Chuyển khoản Vietcombank',
    note: 'Đã nạp 5.000.000 đ vào tài khoản VinClub',
  },
  {
    id: 'h2',
    txCode: 'RUT-261218',
    kind: 'withdraw',
    status: 'completed',
    title: 'Rút tiền về Techcombank',
    date: '2026-12-18',
    time: '09:15',
    points: -1_500_000,
    vndAmount: 1_500_000,
    channel: 'Techcombank •••• 6824',
    note: 'Chuyển 1.500.000 đ về tài khoản ngân hàng liên kết',
  },
  {
    id: 'h3',
    txCode: 'NAP-261210',
    kind: 'deposit',
    status: 'completed',
    title: 'Nạp tiền qua chuyển khoản',
    date: '2026-12-10',
    time: '16:48',
    points: 3_000_000,
    vndAmount: 3_000_000,
    channel: 'Chuyển khoản MB Bank',
    note: 'Đã nạp 3.000.000 đ vào tài khoản VinClub',
  },
  {
    id: 'h4',
    txCode: 'RUT-261128',
    kind: 'withdraw',
    status: 'completed',
    title: 'Rút tiền về Vietcombank',
    date: '2026-11-28',
    time: '11:05',
    points: -850_000,
    vndAmount: 850_000,
    channel: 'Vietcombank •••• 3912',
    note: 'Chuyển 850.000 đ về tài khoản ngân hàng liên kết',
  },
  {
    id: 'h5',
    txCode: 'NAP-261116',
    kind: 'deposit',
    status: 'completed',
    title: 'Nạp tiền qua hỗ trợ CSKH',
    date: '2026-11-16',
    time: '10:20',
    points: 2_000_000,
    vndAmount: 2_000_000,
    channel: 'Hỗ trợ CSKH 24/7',
    note: 'Đã xác nhận nạp 2.000.000 đ vào số dư tài khoản',
  },
  {
    id: 'h6',
    txCode: 'RUT-261104',
    kind: 'withdraw',
    status: 'completed',
    title: 'Rút tiền về Techcombank',
    date: '2026-11-04',
    time: '19:40',
    points: -1_200_000,
    vndAmount: 1_200_000,
    channel: 'Techcombank •••• 6824',
    note: 'Chuyển 1.200.000 đ về tài khoản ngân hàng liên kết',
  },
];

export const TIER_ORDER: CardTier[] = ['member', 'gold', 'platinum', 'diamond'];

export const TIER_THRESHOLDS: Record<CardTier, { min: number; max: number | null }> = {
  member: { min: 0, max: 1_000_000_000 },
  gold: { min: 1_000_000_000, max: 3_000_000_000 },
  platinum: { min: 3_000_000_000, max: 8_000_000_000 },
  diamond: { min: 8_000_000_000, max: null },
};

export const TIER_LABELS_VI: Record<CardTier, string> = {
  member: 'Member (Cơ bản)',
  gold: 'Gold (Vàng)',
  platinum: 'Platinum (Bạch Kim)',
  diamond: 'Diamond (Kim Cương)',
};

export const getTierForPoints = (points: number): CardTier => {
  if (points >= TIER_THRESHOLDS.diamond.min) return 'diamond';
  if (points >= TIER_THRESHOLDS.platinum.min) return 'platinum';
  if (points >= TIER_THRESHOLDS.gold.min) return 'gold';
  return 'member';
};

export const LUCKY_WHEEL_MILESTONES: { amount: number; spins: number }[] = [
  { amount: 500_000, spins: 2 },
  { amount: 2_000_000, spins: 4 },
  { amount: 5_000_000, spins: 6 },
];

export const getDailySpinsForTopUp = (dailyTopUpAmount: number): number => {
  let spins = 0;
  for (const milestone of LUCKY_WHEEL_MILESTONES) {
    if (dailyTopUpAmount >= milestone.amount) spins = milestone.spins;
  }
  return spins;
};

/** Chi tiết quyền lợi riêng theo từng hạng thẻ. */
export const benefits: { from: CardTier; title: string; detail: string }[] = [
  // 1. Member (Đăng ký miễn phí)
  {
    from: 'member',
    title: 'Tích lũy & lãi suất',
    detail: 'Lãi suất tham chiếu 0,2% theo quy định hiện hành của chương trình.',
  },
  {
    from: 'member',
    title: 'Nghỉ dưỡng & vui chơi (Vinpearl)',
    detail:
      'Ưu đãi cơ bản khi đặt phòng/vé vui chơi (tham khảo: giảm 5% giá phòng, 2% VinWonders/Safari, 10% vé tiêu chuẩn VinKE & Vinpearl Aquarium hoặc theo từng đợt ưu đãi).',
  },
  {
    from: 'member',
    title: 'Y tế (Vinmec)',
    detail: 'Giảm 20% gói khám bệnh.',
  },

  // 2. Gold (Vàng)
  {
    from: 'gold',
    title: 'Giá trị chào mừng & tích lũy',
    detail:
      'Nhận 50.000.000 VNĐ giá trị tiền mặt (theo điều kiện kích hoạt hạng); lãi suất tham chiếu 0,4%.',
  },
  {
    from: 'gold',
    title: 'Nghỉ dưỡng & ưu đãi sinh nhật (Vinpearl)',
    detail:
      'Giảm 10% giá phòng tốt nhất; voucher nâng hạng phòng và quà sinh nhật 1.000.000 VNĐ (hiệu lực 3 tháng).',
  },
  {
    from: 'gold',
    title: 'Y tế (Vinmec)',
    detail: 'Giảm 20% chi phí khám bệnh và 10% chi phí điều trị/chữa bệnh.',
  },
  {
    from: 'gold',
    title: 'Bất động sản (Vinhomes)',
    detail: 'Ưu đãi tài chính tham khảo giảm 5% khi mua căn hộ tại các dự án trên toàn quốc.',
  },
  {
    from: 'gold',
    title: 'Giáo dục (Vinschool)',
    detail: 'Giảm trực tiếp 20% học phí khi đăng ký cho con em theo học trong 3 năm đầu.',
  },

  // 3. Platinum (Bạch Kim)
  {
    from: 'platinum',
    title: 'Giá trị chào mừng & tích lũy',
    detail: 'Nhận 150.000.000 VNĐ giá trị tiền mặt; lãi suất tham chiếu 0,8%.',
  },
  {
    from: 'platinum',
    title: 'Nghỉ dưỡng & ẩm thực (Vinpearl)',
    detail:
      'Ưu đãi đặt phòng (ví dụ: mã PLATINUM7 giảm 7% giá phòng tốt nhất); giảm 25% ẩm thực 5 sao (nhóm 1–3 khách); voucher nâng hạng và sinh nhật 3.000.000 VNĐ.',
  },
  {
    from: 'platinum',
    title: 'Y tế (Vinmec)',
    detail: 'Miễn phí khám bệnh; giảm 20% chi phí chữa bệnh.',
  },
  {
    from: 'platinum',
    title: 'Bất động sản (Vinhomes)',
    detail: 'Ưu đãi tài chính tham khảo 13% khi mua căn hộ trên toàn quốc.',
  },
  {
    from: 'platinum',
    title: 'Giáo dục (Vinschool)',
    detail: 'Giảm trực tiếp 30% học phí cho con em trong 5 năm đầu.',
  },
  {
    from: 'platinum',
    title: 'Di chuyển (VinFast)',
    detail: 'Ưu đãi giảm 10% khi mua xe ô tô.',
  },

  // 4. Diamond (Kim Cương)
  {
    from: 'diamond',
    title: 'Giá trị chào mừng & tích lũy',
    detail: 'Nhận 300.000.000 VNĐ giá trị tiền mặt; lãi suất tham chiếu 1,2%.',
  },
  {
    from: 'diamond',
    title: 'Nghỉ dưỡng, ẩm thực & Spa (Vinpearl)',
    detail:
      'Giảm 10% giá phòng; giảm 30% ẩm thực 5 sao (bàn 1–3 khách) hoặc miễn phí 1 suất (bàn từ 4 khách); giảm 30% dịch vụ Spa; voucher nâng hạng và sinh nhật 8.000.000 VNĐ.',
  },
  {
    from: 'diamond',
    title: 'Y tế (Vinmec)',
    detail: 'Bác sĩ riêng đến tận nhà khám và tư vấn miễn phí; giảm 30% chi phí chữa bệnh.',
  },
  {
    from: 'diamond',
    title: 'Bất động sản (Vinhomes)',
    detail: 'Ưu đãi tài chính tham khảo 20% khi mua bất động sản bất kỳ.',
  },
  {
    from: 'diamond',
    title: 'Giáo dục (Vinschool)',
    detail: 'Giảm trực tiếp 40% học phí cho con em trong 5 năm đầu.',
  },
  {
    from: 'diamond',
    title: 'Di chuyển (VinFast)',
    detail: 'Ưu đãi giảm 15% khi mua xe tại hệ thống phân phối toàn quốc.',
  },
];
