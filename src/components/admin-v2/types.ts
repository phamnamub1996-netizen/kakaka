import type {
  AdminUserRecord,
  CardTier,
  InvestmentBrand,
  InvestmentProject,
  PointTxKind,
  PointTxStatus,
} from '../../types';

export type PropertyCategory = 'all' | 'house' | 'apartment' | 'office' | 'land';

export type PropertyType = Exclude<PropertyCategory, 'all'>;

export type PropertyStatus = 'active' | 'pending' | 'rented' | 'draft';

export type NavTab = 'home' | 'qr' | 'notifications' | 'messages' | 'settings';

export type HomeLayoutMode = 'overview' | 'feed';

export type AppLanguage = 'vi' | 'en';

export interface PropertyItem {
  id: string;
  title: string;
  category: PropertyType;
  /** Số tiền đầu tư tối thiểu (VNĐ) */
  price: number;
  address: string;
  /** Kỳ hạn đầu tư tính theo phút */
  sqft: number;
  /** Tỷ lệ lợi nhuận (%) */
  beds: number;
  /** Tiến độ giải ngân (%) */
  baths: number;
  /** Số hợp đồng đang hoạt động trên gói */
  kitchens: number;
  imageUrl: string;
  featured: boolean;
  saved: boolean;
  status: PropertyStatus;
  inquiriesCount: number;
  monthlyYield: number;
  updatedAt: string;
  notes: string;
  /** Dữ liệu đầy đủ của gói dự án VinClub */
  vinclub?: {
    brand: InvestmentBrand;
    scaleText: string;
    profitRate: string;
    profitRateNum: number;
    durationMinutes: number;
    durationText: string;
    minInvestmentRaw: number;
    maxInvestmentRaw: number;
    progressPercent: number;
    isOpen: boolean;
    scheduledOpenAt?: number | null;
    openedAt?: number | null;
    autoCloseAt?: number | null;
    autoNotifyOnToggle?: boolean;
    panoramaImage?: string;
    paymentTerms?: string;
    projectValuation?: string;
    badge?: string;
    rawProject?: InvestmentProject;
  };
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'admin';
  text?: string;
  imageUrl?: string;
  images?: { id: string; url: string; name: string }[];
  timestamp: string;
  createdAt?: number;
  /** Trạng thái gửi của tin Admin; bỏ trống = đã gửi */
  delivery?: 'sending' | 'failed';
}

export type CatalogSyncChannelKey =
  | 'fund'
  | 'apartment'
  | 'complex'
  | 'automotive';

export type SyncChannelKey =
  | 'chat'
  | 'account'
  | 'history'
  | 'mailbox'
  | CatalogSyncChannelKey
  | 'notifications';

export interface UserHistoryEntry {
  id: string;
  type:
    | 'registered'
    | 'viewed_property'
    | 'saved_property'
    | 'chat_message'
    | 'mailbox_received'
    | 'account_updated';
  title: string;
  detail?: string;
  timestamp: string;
  /** Thông tin giao dịch thực tế để Admin duyệt/từ chối trực tiếp */
  txMeta?: {
    entryId: string;
    userId: string;
    kind: PointTxKind;
    status: PointTxStatus;
    points: number;
    vndAmount: number;
    txCode?: string;
    channel?: string;
    receiptImage?: string;
  };
}

export interface UserMailItem {
  id: string;
  templateId?: string;
  title: string;
  pdfFileName: string;
  fileSize: string;
  sentAt: string;
  senderName: string;
  content: string;
  logoUrl?: string;
  logoScale?: number;
  /** Ảnh con dấu (kèm chữ ký đại diện) */
  sealUrl?: string;
  sealScale?: number;
  bgImageUrl?: string;
  status: 'sent' | 'delivered' | 'read';
  /** Thông tin hợp đồng ký điện tử tích hợp Hòm thư VinClub */
  requiresSignature?: boolean;
  contractCode?: string;
  contractStatus?: 'pending_signature' | 'signed';
  signedAt?: number | null;
  signedByName?: string | null;
  signatureDataUrl?: string | null;
  isBroadcastAll?: boolean;
}

export interface PdfLetterTemplate {
  id: string;
  title: string;
  pdfFileName: string;
  fileSize: string;
  description: string;
  defaultMessage: string;
  requiresSignature?: boolean;
  isCustom?: boolean;
}

export interface RegisteredUserProfile {
  userCode: string;
  email: string;
  address: string;
  registeredAt: string;
  verified: boolean;
  verifiedTickActive?: boolean;
  balance?: number;
  accountDisabled?: boolean;
  bankName?: string;
  bankAccountNumber?: string;
  mailbox?: UserMailItem[];
  historyEntries?: UserHistoryEntry[];
  preferredCategory: PropertyType;
  budgetRange: string;
  preferredArea: string;
  purpose: string;
  viewedPropertiesCount: number;
  savedPropertiesCount: number;
  adminNote: string;
  /** Trạng thái mở rộng từ hồ sơ VinClub thực tế */
  effectiveTier?: CardTier;
  tierLockedByAdmin?: boolean;
  dailyInterestEnabled?: boolean;
  withdrawLocked?: boolean;
  withdrawLockReason?: string | null;
  accountLockReason?: string | null;
  lockedProjectBalance?: number;
  totalProfitAccumulated?: number;
}

export interface ChatConversation {
  id: string;
  userName: string;
  userPhone: string;
  userInitials: string;
  avatarColor: string;
  avatarUrl?: string | null;
  propertyId?: string;
  propertyTitle: string;
  online: boolean;
  lastActiveAt?: number | null;
  needsSupport: boolean;
  unreadCount: number;
  status: 'open' | 'scheduled' | 'resolved';
  lastUpdated: string;
  lastActivityTs?: number;
  /** Mốc thời gian đăng ký (epoch ms) */
  registeredAtMs?: number;
  /** True khi là thành viên mới đăng ký chưa được Admin đánh dấu đã xem */
  isNewMember?: boolean;
  profile: RegisteredUserProfile;
  messages: ChatMessage[];
  /** Bản ghi hội viên VinClub đầy đủ */
  vinclubUser?: AdminUserRecord;
}

export interface FilterState {
  search: string;
  category: PropertyCategory;
  minPrice: number;
  maxPrice: number;
  minBeds: number;
  status: PropertyStatus | 'all';
  sortBy: 'newest' | 'price_asc' | 'price_desc' | 'sqft_desc';
}

export type AdminNotificationType =
  | 'chat_message'
  | 'account_registered'
  | 'account_updated'
  | 'mailbox_read'
  | 'history_activity'
  | 'property_interest';

export type UserProfileSection = 'account' | 'history' | 'mailbox';

export type AdminNotificationTarget =
  | {
      kind: 'chat';
      conversationId: string;
    }
  | {
      kind: 'user_profile';
      conversationId: string;
      section?: UserProfileSection;
    }
  | {
      kind: 'property';
      propertyId: string;
    };

export interface AdminNotification {
  id: string;
  type: AdminNotificationType;
  userName: string;
  userInitials: string;
  avatarColor: string;
  avatarUrl?: string | null;
  online?: boolean;
  title: string;
  preview: string;
  timestamp: string;
  createdAt?: number;
  read: boolean;
  target: AdminNotificationTarget;
  /** Cho phép Admin duyệt / từ chối nhanh giao dịch nạp/rút hoặc KYC ngay từ Thông báo */
  pendingTx?: {
    userId: string;
    entryId: string;
    kind: PointTxKind;
    amount: number;
    txCode?: string;
    channel?: string;
  };
  pendingKyc?: {
    userId: string;
  };
  /** Gắn ID thành viên mới đăng ký để mở nhanh Hồ sơ hội viên hoặc Nhắn tin CSKH */
  newMemberUserId?: string;
}

export interface ServerCronStatus {
  timezone: string;
  cutoffHour: number;
  lastRunDate: string | null;
  lastRunAt: number | null;
  lastSummary: {
    dateKey: string;
    creditedCount: number;
    alreadyProcessedCount: number;
    skippedCount: number;
    failedCount: number;
    totalInterestPaid: number;
  } | null;
}
