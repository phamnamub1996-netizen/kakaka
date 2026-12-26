import iconVinpearl from '../assets/icons/vinpearl.webp';
import iconVinhomes from '../assets/icons/vinhomes.webp';
import iconVinfast from '../assets/icons/vinfast.webp';
import newsVinfast from '../assets/news-vinfast.jpg';

// Tài khoản đang đăng nhập, dùng chung cho mọi trang.
export const member = {
  name: 'NGUYỄN THÀNH NAM',
  avatarUrl: null, // Có URL thì hiện ảnh, không có thì hiện chữ cái đầu của tên.
  tier: 'member', // Tự động tính theo số dư VNĐ: Member / Gold / Platinum / Diamond
  memberCode: 'VC-99885566',
  points: 12_850_000, // Số dư VNĐ ban đầu
  unread: '0',
};

export const heroSlides = [
  {
    id: 'vinclub-360',
    src: '/assets/banners/hero-banner-1.png',
    alt: 'VinClub Đặc quyền 360° — Trọn vẹn trải nghiệm, kết nối hệ sinh thái',
    objectPosition: 'object-[center_20%]',
  },
  {
    id: 'vinclub-connect',
    src: '/assets/banners/hero-banner-2.png',
    alt: 'VinClub Kết nối nhà đầu tư — Gắn kết thân thiết, đồng hành bền vững',
    objectPosition: 'object-[center_25%]',
  },
  {
    id: 'vinclub-ecosystem',
    src: '/assets/banners/hero-banner-3.png',
    alt: 'VinClub Tâm điểm kết nối đầu tư — Hệ sinh thái đặc quyền Vingroup',
    objectPosition: 'object-center',
  },
];

// Mỗi mục dùng icon (lucide) hoặc image (ảnh thương hiệu).
export const features = [
  {
    id: 'uu-dai',
    label: 'Ưu đãi đặc quyền',
    image: '/assets/aistudio/IMG_1851_dd471175.jpeg',
    imageCrop: { width: '145%', height: '145%', left: '-22.5%', top: '-12.2%' },
  },
  { id: 'vinhomes', label: 'Vinhomes', image: iconVinhomes },
  { id: 'vinpearl', label: 'Vinpearl', image: iconVinpearl },
  { id: 'vinfast', label: 'VinFast', image: iconVinfast },
  {
    id: 'cam-nang',
    label: 'Cẩm nang',
    image: '/assets/aistudio/0600CF79-B7CB-480C-90CB-2B5F66A94FB7_07f0bf6b.png',
    imageCrop: { width: '145%', height: '145%', left: '-22.5%', top: '-12.2%' },
  },
  {
    id: 'vong-quay',
    label: 'Vòng quay may mắn',
    image: '/assets/aistudio/IMG_1849_72e40677.jpeg',
    imageCrop: { width: '145%', height: '145%', left: '-22.5%', top: '-12.2%' },
  },
  {
    id: 'du-an',
    label: 'Quỹ Vingroup',
    image: '/assets/aistudio/2DAD7507-8626-4F27-8E47-9FE4D9073012_24ace5e4.png',
    imageCrop: { width: '143%', height: '143%', left: '-21.5%', top: '-21.5%' },
  },
  {
    id: 've-chung-toi',
    label: 'Về chúng tôi',
    image: '/assets/aistudio/IMG_1850_f309f733.jpeg',
    imageCrop: { width: '145%', height: '145%', left: '-22.5%', top: '-22.5%' },
  },
];

export const news = [
  {
    id: 'vinfast-ban-giao',
    title: 'VinFast bàn giao lô xe điện thông minh mới',
    source: 'Tin tức VinGroup',
    date: 'Hôm nay',
    image: newsVinfast,
    targetBrand: 'VinFast',
    summary:
      'VinFast tiếp tục mở rộng hệ sinh thái giao thông xanh với lô xe điện thông minh thế hệ mới, tích hợp trạm sạc nhanh toàn quốc cùng đặc quyền ưu tiên dành riêng cho hội viên VinClub.',
  },
  {
    id: 'tro-ly-cskh',
    title: 'Trợ lý CSKH giải đáp thắc mắc ngay trong ứng dụng',
    source: 'Tin tức VinGroup',
    date: 'Hôm nay',
    image: null, // Không có ảnh thì hiện robot CSKH.
    opensChat: true,
    summary:
      'Đội ngũ CSKH VinClub trực tuyến 24/7 sẵn sàng hỗ trợ hội viên về nạp rút VNĐ, định danh CCCD, hợp đồng dự án và mọi quyền lợi hạng thẻ.',
  },
];
