import * as seed from './account';
import { member as baseMember } from './content.js';
import { DEFAULT_PROJECTS } from './projects';
import type {
  AdminAuditLogRecord,
  AdminUserRecord,
  CskhChatMessage,
  DirectInboxMessage,
  InvestmentProject,
  PointEntry,
  ReferralConfig,
} from '../types';

export const DEFAULT_REFERRAL_CONFIG: ReferralConfig = {
  codes: ['V-ECU'],
  required: true,
};

export const DEFAULT_CUSTOMER_CSKH_QUICK_REPLIES: string[] = [
  'Nạp tiền VNĐ',
  'Rút tiền VNĐ',
  'Gặp tư vấn viên',
];

export const DEFAULT_ADMIN_CSKH_QUICK_REPLIES: string[] = [
  'Yêu cầu nạp tiền VNĐ của bạn đã được tiếp nhận và đang kiểm tra.',
  'Admin đã phê duyệt giao dịch VNĐ của bạn, vui lòng kiểm tra lại số dư.',
  'Nhờ bạn gửi thêm ảnh biên lai chuyển khoản để bộ phận đối soát xử lý ngay.',
];

export interface VinClubSharedState {
  currency?: 'VND';
  fundPackagesSeeded?: boolean;
  activeUserId: string;
  users: AdminUserRecord[];
  deletedUserIds?: string[];
  projects: InvestmentProject[];
  projectsInitialized: boolean;
  projectStatuses: Record<string, boolean>;
  cskhMessages: CskhChatMessage[];
  cskhUnreadByAdmin: Record<string, number>;
  cskhClearedAt?: Record<string, number>;
  deletedCskhMessageIds?: string[];
  customerCskhQuickReplies: string[];
  adminCskhQuickReplies: string[];
  referralConfig: ReferralConfig;
  adminAuditLogs: AdminAuditLogRecord[];
  directMessages: DirectInboxMessage[];
  /** Cấu hình & ghi chú giao diện Quản trị viên đồng bộ giữa mọi thiết bị của Admin */
  adminPrefs?: Record<string, unknown> | null;
  /** Tùy chọn cá nhân từng hội viên (thông báo, ẩn số dư) đồng bộ đa thiết bị */
  userSettingsById?: Record<
    string,
    { notifyOffers: boolean; notifyTransactions: boolean; hideBalanceByDefault: boolean }
  >;
  /** Trạng thái vòng quay may mắn từng hội viên đồng bộ đa thiết bị */
  wheelStateByUserId?: Record<
    string,
    { dateKey: string; spinsUsed: number; history: unknown[] }
  >;
}

export function buildDefaultProjectStatuses(
  projects: InvestmentProject[] = DEFAULT_PROJECTS,
): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  projects.forEach((p) => {
    map[p.id] = p.isOpen ?? true;
  });
  return map;
}

const namPendingDeposit: PointEntry = {
  id: 'h0-pending',
  txCode: 'NAP-261223',
  kind: 'deposit',
  status: 'pending',
  title: 'Yêu cầu nạp tiền',
  date: '2026-12-23',
  time: '10:15',
  points: 500_000,
  vndAmount: 500_000,
  channel: 'Hỗ trợ CSKH 24/7',
  note: 'Chờ quản trị viên xác nhận chuyển khoản 500.000 đ',
};

const initialUsers: AdminUserRecord[] = [
  {
    id: 'u-nam',
    fullName: baseMember.name,
    username: 'nam.nguyen',
    phone: '0987654566',
    passwordMask: '••••••••',
    referralCode: 'VIN888',
    registeredAt: '2026-10-12 09:15',
    memberCode: baseMember.memberCode,
    avatarUrl: baseMember.avatarUrl,
    points: baseMember.points,
    dailyInterestEnabled: true,
    info: { ...seed.personalInfo },
    infoLocked: false,
    hasWithdrawPin: false,
    kyc: {
      status: 'unverified',
      frontImage: null,
      backImage: null,
      submittedAt: null,
      approvedAt: null,
    },
    cards: [...seed.linkedCards],
    vouchers: [...seed.vouchers],
    history: [namPendingDeposit, ...seed.pointHistory],
    investments: [],
    signature: null,
    signedContractIds: [],
  },
  {
    id: 'u-linh',
    fullName: 'TRẦN THÙY LINH',
    username: 'linh.tran',
    phone: '0912483901',
    passwordMask: '••••••••',
    referralCode: 'VC-99885566',
    registeredAt: '2026-11-05 14:20',
    memberCode: 'VC-88210499',
    avatarUrl: null,
    points: 245_000_000,
    dailyInterestEnabled: true,
    info: {
      birthday: '22/04/1995',
      gender: 'Nữ',
      phone: '0912 483 901',
      cccd: '079195008214',
      email: 'linh.tran@example.com',
      address: 'Phường Thảo Điền, TP. Thủ Đức',
      province: 'TP. Hồ Chí Minh',
      occupation: 'Quản lý tài chính',
    },
    infoLocked: true,
    hasWithdrawPin: true,
    kyc: {
      status: 'verified',
      frontImage: null,
      backImage: null,
      submittedAt: Date.now() - 86400_000 * 10,
      approvedAt: Date.now() - 86400_000 * 9,
    },
    cards: [
      {
        id: 'card-linh-1',
        bank: 'Techcombank',
        bankId: 'tcb',
        bankCode: 'TCB',
        bankFullName: 'Ngân hàng TMCP Kỹ thương Việt Nam',
        bankBin: '970407',
        type: 'Thẻ ghi nợ nội địa',
        accountNumber: '19036888996824',
        last4: '6824',
        holderName: 'TRẦN THÙY LINH',
        linkedAt: '2026-10-05 14:25',
        isDefault: true,
      },
    ],
    vouchers: [...seed.vouchers.slice(0, 2)],
    history: [
      {
        id: 'hl-1',
        txCode: 'NAP-231201',
        kind: 'deposit',
        status: 'pending',
        title: 'Yêu cầu nạp tiền',
        date: '2026-12-23',
        time: '11:40',
        points: 50_000_000,
        vndAmount: 50_000_000,
        channel: 'Chuyển khoản Techcombank',
        note: 'Chờ phê duyệt nạp 50.000.000 đ để tham gia gói Vinhomes',
      },
      {
        id: 'hl-2',
        txCode: 'NAP-261212',
        kind: 'deposit',
        status: 'completed',
        title: 'Nạp tiền qua chuyển khoản',
        date: '2026-12-12',
        time: '15:10',
        points: 120_000_000,
        vndAmount: 120_000_000,
        channel: 'Techcombank 19036888996824',
        note: 'Đã cộng 120.000.000 đ thành công',
      },
    ],
    investments: [],
    signature: null,
    signedContractIds: ['hd-vinhomes-sample'],
  },
  {
    id: 'u-hung',
    fullName: 'LÊ MINH HÙNG',
    username: 'hung.le',
    phone: '0905772318',
    passwordMask: '••••••••',
    referralCode: 'VIP2026',
    registeredAt: '2026-09-18 11:02',
    memberCode: 'VC-77412088',
    avatarUrl: null,
    points: 562_000_000,
    dailyInterestEnabled: true,
    info: {
      birthday: '08/11/1988',
      gender: 'Nam',
      phone: '0905 772 318',
      cccd: '048088002190',
      email: 'hung.le@example.com',
      address: 'Quận Hải Châu',
      province: 'Đà Nẵng',
      occupation: 'Giám đốc điều hành',
    },
    infoLocked: true,
    hasWithdrawPin: true,
    kyc: {
      status: 'verified',
      frontImage: null,
      backImage: null,
      submittedAt: Date.now() - 86400_000 * 30,
      approvedAt: Date.now() - 86400_000 * 29,
    },
    cards: [
      {
        id: 'card-hung-1',
        bank: 'Vietcombank',
        bankId: 'vcb',
        bankCode: 'VCB',
        bankFullName: 'Ngân hàng TMCP Ngoại thương Việt Nam',
        bankBin: '970436',
        type: 'Thẻ thanh toán quốc tế',
        accountNumber: '10248855903912',
        last4: '3912',
        holderName: 'LÊ MINH HÙNG',
        linkedAt: '2026-09-18 11:15',
        isDefault: true,
      },
    ],
    vouchers: [...seed.vouchers],
    history: [
      {
        id: 'hh-1',
        txCode: 'RUT-221209',
        kind: 'withdraw',
        status: 'pending',
        title: 'Rút tiền về Vietcombank',
        date: '2026-12-23',
        time: '09:05',
        points: -10_000_000,
        vndAmount: 10_000_000,
        channel: 'Vietcombank 10248855903912',
        note: 'Yêu cầu rút 10.000.000 đ về tài khoản ngân hàng liên kết',
      },
    ],
    investments: [],
    signature: null,
    signedContractIds: ['hd-quy-vingroup', 'hd-vinfast-sample'],
  },
  {
    id: 'u-anh',
    fullName: 'PHẠM NGỌC ÁNH',
    username: 'anh.pham',
    phone: '0973119842',
    passwordMask: '••••••••',
    referralCode: '',
    registeredAt: '2026-12-01 17:45',
    memberCode: 'VC-66194205',
    avatarUrl: null,
    points: 65_000_000,
    dailyInterestEnabled: false,
    info: {
      birthday: '19/09/1997',
      gender: 'Nữ',
      phone: '0973 119 842',
      cccd: '031197004512',
      email: 'anh.pham@example.com',
      address: 'Quận Ngô Quyền',
      province: 'Hải Phòng',
      occupation: 'Kiến trúc sư',
    },
    infoLocked: false,
    hasWithdrawPin: false,
    kyc: {
      status: 'pending',
      frontImage: null,
      backImage: null,
      submittedAt: Date.now() - 30_000,
      approvedAt: null,
    },
    cards: [],
    vouchers: [...seed.vouchers.slice(1, 3)],
    history: [
      {
        id: 'ha-1',
        txCode: 'NAP-151203',
        kind: 'deposit',
        status: 'completed',
        title: 'Nạp tiền qua chuyển khoản',
        date: '2026-12-15',
        time: '13:22',
        points: 25_000_000,
        vndAmount: 25_000_000,
        channel: 'MB Bank',
        note: 'Đã duyệt nạp 25.000.000 đ',
      },
    ],
    investments: [],
    signature: null,
    signedContractIds: [],
  },
];

const initialCskhMessages: CskhChatMessage[] = [
  {
    id: 'cskh-init-nam-1',
    userId: 'u-nam',
    from: 'admin',
    senderName: 'CSKH VinClub',
    text: 'Xin chào! Cảm ơn bạn đã liên hệ CSKH. Cho mình biết vấn đề bạn đang gặp phải tụi mình sẽ kiểm tra và phản hồi ngay ạ.',
    timestamp: Date.now() - 3600_000,
    timeLabel: '09:30',
  },
  {
    id: 'cskh-init-linh-1',
    userId: 'u-linh',
    from: 'user',
    senderName: 'TRẦN THÙY LINH',
    text: 'Chào admin, mình vừa gửi yêu cầu nạp 50.000.000 đ mã NAP-231201, nhờ admin kiểm tra duyệt giúp mình nhé.',
    timestamp: Date.now() - 1800_000,
    timeLabel: '11:42',
  },
];

const initialDirectMessages: DirectInboxMessage[] = [
  {
    id: 'dm-welcome-1',
    kind: 'notification',
    targetUserId: 'all',
    targetUserName: 'Toàn bộ hội viên',
    title: 'Cập nhật đặc quyền đầu tư hệ sinh thái Q4/2026',
    body: 'VinClub đã mở rộng hạn mức ưu đãi cho các dự án Vinhomes, VinFast và Vinpearl kèm quy trình đối soát hợp đồng điện tử tự động.',
    sender: 'Ban Quản trị VinClub',
    createdAt: Date.now() - 7200_000,
    date: '2026-12-23',
    time: '08:30',
    readByUserIds: [],
  },
  {
    id: 'dm-inbox-1',
    kind: 'inbox',
    targetUserId: 'all',
    targetUserName: 'Toàn bộ hội viên',
    title: 'Thư chào mừng hội viên VinClub chính thức',
    body: 'Kính gửi Quý hội viên, đây là hòm thư thông báo chính thức một chiều từ Hệ thống Quản trị VinClub. Mọi biến động số dư VNĐ, kết quả phê duyệt nạp/rút và văn bản quan trọng sẽ được gửi trực tiếp tại đây.',
    sender: 'Trung tâm Hội viên VinClub',
    createdAt: Date.now() - 86400_000,
    date: '2026-12-22',
    time: '14:00',
    readByUserIds: [],
  },
];

export function createInitialSharedState(): VinClubSharedState {
  const seededProjects = DEFAULT_PROJECTS.map((p) => ({ ...p }));
  return {
    currency: 'VND',
    fundPackagesSeeded: true,
    activeUserId: 'u-nam',
    users: initialUsers,
    deletedUserIds: [],
    projects: seededProjects,
    projectsInitialized: false,
    projectStatuses: buildDefaultProjectStatuses(seededProjects),
    cskhMessages: initialCskhMessages,
    cskhUnreadByAdmin: { 'u-linh': 1 },
    customerCskhQuickReplies: [...DEFAULT_CUSTOMER_CSKH_QUICK_REPLIES],
    adminCskhQuickReplies: [...DEFAULT_ADMIN_CSKH_QUICK_REPLIES],
    referralConfig: {
      codes: [...DEFAULT_REFERRAL_CONFIG.codes],
      required: DEFAULT_REFERRAL_CONFIG.required,
    },
    adminAuditLogs: [],
    directMessages: initialDirectMessages,
  };
}
