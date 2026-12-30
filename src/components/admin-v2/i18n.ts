import type { AppLanguage, PropertyStatus, PropertyType } from './types';

export const ADMIN_NAME = 'Anh Leo';
export const ADMIN_AVATAR_URL = '/assets/admin-v2/admin-avatar.jpg';
export const STANDARD_LETTER_BG_URL = '/assets/admin-v2/official-letter-bg.jpeg';

export const PROPERTY_IMAGE_PRESETS = [
  {
    id: 'cabin',
    label: 'Quỹ VinGroup',
    url: '/assets/admin-v2/preset-cabin.jpg',
  },
  {
    id: 'apartment',
    label: 'Vinhomes Căn hộ',
    url: '/assets/admin-v2/preset-apartment.jpg',
  },
  {
    id: 'villa',
    label: 'Vinpearl Nghỉ dưỡng',
    url: '/assets/admin-v2/preset-villa.jpg',
  },
  {
    id: 'duplex',
    label: 'Vinhomes Duplex',
    url: '/assets/admin-v2/preset-duplex.jpg',
  },
  {
    id: 'office',
    label: 'VinFast & Tổ hợp',
    url: '/assets/admin-v2/preset-office.jpg',
  },
];

export const COPY: Record<
  AppLanguage,
  {
    greeting: string;
    adminRole: string;
    searchPlaceholder: string;
    filters: string;
    allProperty: string;
    seeAll: string;
    showLess: string;
    featuredProperty: string;
    savedTitle: string;
    savedSubtitle: string;
    messagesTitle: string;
    messagesSubtitle: string;
    settingsTitle: string;
    settingsSubtitle: string;
    categories: Record<'all' | PropertyType, string>;
    statuses: Record<PropertyStatus, string>;
    bed: string;
    bath: string;
    kitchen: string;
    sqftUnit: string;
    nav: {
      home: string;
      qr: string;
      notifications: string;
      studio: string;
      messages: string;
      settings: string;
    };
    layoutOverview: string;
    layoutFeed: string;
    addProperty: string;
    editProperty: string;
    deleteProperty: string;
    openLayerStudio: string;
    exportCsv: string;
    emptyTitle: string;
    emptyHint: string;
    resetFilters: string;
    kpiTotal: string;
    kpiValue: string;
    kpiActive: string;
    kpiInquiries: string;
    quickActionsTitle: string;
    quickActionsSubtitle: string;
    notificationsTitle: string;
    notificationsSubtitle: string;
  }
> = {
  vi: {
    greeting: 'Xin chào!',
    adminRole: 'Super Admin · Toàn quyền hệ thống (leo1102)',
    searchPlaceholder: 'Tìm dự án, khu vực, thương hiệu...',
    filters: 'Bộ lọc',
    allProperty: 'Tất cả dự án',
    seeAll: 'Xem tất cả',
    showLess: 'Thu gọn',
    featuredProperty: 'Dự án nổi bật',
    savedTitle: 'Đã lưu theo dõi',
    savedSubtitle: 'Danh sách gói dự án ưu tiên theo dõi',
    messagesTitle: 'Hội viên & CSKH',
    messagesSubtitle: 'Chat trực tiếp thời gian thực & quản trị hồ sơ từng hội viên',
    settingsTitle: 'Cài đặt quản trị',
    settingsSubtitle: 'Đồng bộ ứng dụng hội viên, mã giới thiệu & chốt lãi 09:00',
    categories: {
      all: 'Tất cả',
      house: 'Quỹ',
      apartment: 'Căn hộ',
      office: 'Quần thể',
      land: 'Ô tô',
    },
    statuses: {
      active: 'Đang mở đầu tư',
      pending: 'Hẹn giờ mở',
      rented: 'Hoàn tất gọi vốn',
      draft: 'Tạm đóng',
    },
    bed: 'Lợi nhuận',
    bath: 'Tiến độ',
    kitchen: 'Hợp đồng',
    sqftUnit: 'phút',
    nav: {
      home: 'Trang chủ',
      qr: 'Quét mã QR',
      notifications: 'Thông báo',
      studio: 'Tác vụ',
      messages: 'Tin nhắn',
      settings: 'Cài đặt',
    },
    layoutOverview: 'Thẻ ngang',
    layoutFeed: 'Thẻ lớn',
    addProperty: 'Thêm dự án mới',
    editProperty: 'Chỉnh sửa dự án',
    deleteProperty: 'Xóa dự án',
    openLayerStudio: 'Studio Mặt bằng SVG',
    exportCsv: 'Xuất báo cáo CSV',
    emptyTitle: 'Không tìm thấy dự án phù hợp',
    emptyHint: 'Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc.',
    resetFilters: 'Đặt lại bộ lọc',
    kpiTotal: 'Tổng Hội viên',
    kpiValue: 'Tổng số dư ví',
    kpiActive: 'Gói đang mở',
    kpiInquiries: 'Chờ xử lý',
    quickActionsTitle: 'Bảng điều khiển nhanh',
    quickActionsSubtitle: 'Thao tác quản trị VinClub một chạm',
    notificationsTitle: 'Thông báo hoạt động',
    notificationsSubtitle: 'Chạm vào thông báo để đi tới ngay vị trí tương ứng',
  },
  en: {
    greeting: 'Hello!',
    adminRole: 'Super Admin · Supreme Authority (leo1102)',
    searchPlaceholder: 'Search projects, locations, brands...',
    filters: 'Filters',
    allProperty: 'All Projects',
    seeAll: 'See All',
    showLess: 'Collapse',
    featuredProperty: 'Featured Projects',
    savedTitle: 'Saved Watchlist',
    savedSubtitle: 'Priority projects flagged for admin action',
    messagesTitle: 'Members & Support',
    messagesSubtitle: 'Real-time member chat & account administration',
    settingsTitle: 'Admin Settings',
    settingsSubtitle: 'Configure live member sync, referral codes & 09:00 interest',
    categories: {
      all: 'All',
      house: 'Fund',
      apartment: 'Apartment',
      office: 'Complex',
      land: 'Automotive',
    },
    statuses: {
      active: 'Open Now',
      pending: 'Scheduled',
      rented: 'Fully Funded',
      draft: 'Closed',
    },
    bed: 'Return',
    bath: 'Progress',
    kitchen: 'Contracts',
    sqftUnit: 'min',
    nav: {
      home: 'Home',
      qr: 'QR Studio',
      notifications: 'Alerts',
      studio: 'Actions',
      messages: 'Messages',
      settings: 'Settings',
    },
    layoutOverview: 'Carousel',
    layoutFeed: 'Showcase',
    addProperty: 'Add New Project',
    editProperty: 'Edit Project',
    deleteProperty: 'Delete Project',
    openLayerStudio: 'SVG Layer Studio',
    exportCsv: 'Export CSV',
    emptyTitle: 'No matching projects found',
    emptyHint: 'Try adjusting your search query or resetting active filters.',
    resetFilters: 'Reset Filters',
    kpiTotal: 'Total Members',
    kpiValue: 'Total Wallet',
    kpiActive: 'Open Packages',
    kpiInquiries: 'Pending Items',
    quickActionsTitle: 'Admin Quick Grid',
    quickActionsSubtitle: 'One-tap VinClub management actions',
    notificationsTitle: 'Activity Notifications',
    notificationsSubtitle: 'Tap any alert to jump straight to its destination',
  },
};
