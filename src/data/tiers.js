import member from '../assets/cards/member.webp';
import memberFull from '../assets/cards/member-full.webp';
import gold from '../assets/cards/gold.webp';
import goldFull from '../assets/cards/gold-full.webp';
import platinum from '../assets/cards/platinum.webp';
import platinumFull from '../assets/cards/platinum-full.webp';
import diamond from '../assets/cards/diamond.webp';
import diamondFull from '../assets/cards/diamond-full.webp';

// Dáng cánh chim lấy theo đường viền của ảnh Icon-Vinpearl. viewBox: 0 4 90 92.
export const WING_PATH =
  'M87.9 5.5L81.2 6.3L73.1 7.9L66.7 9.7L62.5 11.1L59.4 12.3L53.8 15.2L49.4 18.2L47.4 19.8L45.0 22.2L42.6 25.3L41.2 27.5L40.1 29.8L38.7 33.8L38.0 36.8L37.5 41.4L37.5 45.3L38.0 50.3L39.2 56.0L40.9 60.9L42.8 65.3L44.0 67.9L43.9 68.1L41.8 66.1L39.2 63.9L34.1 60.2L31.1 58.5L28.1 57.0L24.4 55.5L18.4 53.8L13.1 52.8L9.0 52.5L4.2 52.5L0.8 52.8L6.8 54.7L11.4 56.4L15.4 58.2L21.1 61.1L24.7 63.2L28.9 66.2L32.5 69.3L35.2 72.2L37.0 75.0L37.5 76.1L37.9 77.7L37.9 79.0L37.8 79.7L37.2 80.6L36.5 81.3L35.0 82.2L32.0 82.8L30.1 83.0L23.6 83.1L27.2 84.6L36.7 89.0L41.8 91.1L47.0 92.8L52.8 94.0L55.7 94.3L58.9 94.5L61.5 94.4L63.8 94.1L65.5 93.6L67.5 92.7L68.8 91.8L70.3 90.3L71.2 89.1L72.0 87.7L72.8 84.8L73.0 81.3L72.7 78.2L71.7 73.5L70.3 69.2L68.9 65.3L63.3 51.7L61.9 47.5L60.8 43.6L59.8 38.2L59.5 34.0L59.6 30.5L60.2 26.5L61.1 23.3L63.0 19.4L64.3 17.5L65.8 15.8L68.5 13.3L71.7 11.2L76.2 8.9L81.9 6.9z';

/**
 * Giao diện theo hạng cho thẻ trang Cá nhân, ngăn kéo ví, nút thẻ 3D và logo hạng.
 * Thẻ số dư ở trang chủ luôn dùng nền xanh ngọc (assets/member-card.webp).
 * - art / fullArt: nền thẻ không có logo / ảnh thẻ nguyên bản có logo
 * - ink: màu chữ trên thẻ; scrim: lớp phủ sau chữ; rim: viền thẻ
 * - badge: gradient logo hạng [sáng, giữa, đậm]; onDark là bản cho nền tối
 * - face, accent: mặt thẻ và viền sáng của nút thẻ 3D
 */
export const TIERS = {
  member: {
    label: 'Member',
    title: 'Hội viên VinClub - Member',
    status: 'Member',
    art: member,
    fullArt: memberFull,
    ink: '#4a4235',
    scrim: '#f3e9d6',
    rim: '#d9c7a3',
    badge: { colors: ['#c98756', '#9c5f35', '#74411f'], onDark: ['#e9b48c', '#c98756', '#9c5f35'] },
    face: 'linear-gradient(125deg, #f3ead8, #dccdb0 50%, #bfab86)',
    accent: '#c9a56a',
  },
  gold: {
    label: 'Gold',
    title: 'Hội viên Vàng - Gold Member',
    status: 'Gold',
    art: gold,
    fullArt: goldFull,
    ink: '#33290a',
    scrim: '#dcc873',
    rim: '#a78f35',
    badge: { colors: ['#8f6a0c', '#6b4d05', '#452f00'], onDark: ['#fff0a3', '#f2c838', '#c9971a'] },
    face: 'linear-gradient(125deg, #dfce82, #c2ac4e 50%, #947e30)',
    accent: '#f0cf4e',
  },
  platinum: {
    label: 'Platinum',
    title: 'Hội viên Bạch Kim - Platinum Member',
    status: 'Platinum',
    art: platinum,
    fullArt: platinumFull,
    ink: '#3a3a3f',
    scrim: '#e6e0e5',
    rim: '#b9a48c',
    badge: { colors: ['#2f8a94', '#17606a', '#0b3d45'], onDark: ['#ffffff', '#d5d8dd', '#a3a9b3'] },
    face: 'linear-gradient(125deg, #f1edf0, #cfc7cd 50%, #a59ba3)',
    accent: '#c3b8c2',
  },
  diamond: {
    label: 'Diamond',
    title: 'Hội viên Kim Cương - Diamond Member',
    status: 'Diamond VIP',
    art: diamond,
    fullArt: diamondFull,
    ink: '#ffffff',
    scrim: '#0d0d0f',
    rim: '#c9a469',
    // Đen than lấp lánh: viền sáng mảnh giúp logo đen không chìm vào nền thẻ đen.
    badge: { colors: ['#a3abb8', '#4a4f5a', '#15171b'], rim: '#dfe9f1', sparkle: true },
    face: 'linear-gradient(125deg, #3f4046, #1c1c1f 50%, #08080a)',
    accent: '#d8b27a',
  },
};

export const getTier = (tier) => TIERS[tier] ?? TIERS.member;
