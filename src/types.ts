export type CardTier = 'member' | 'gold' | 'platinum' | 'diamond';

export interface Member {
  name: string;
  avatarUrl: string | null;
  tier: CardTier;
  memberCode: string;
  balance: string;
  vouchers: number;
  unread: string;
}

export interface PersonalInfo {
  birthday: string;
  gender: string;
  phone: string;
  cccd?: string;
  email: string;
  address: string;
  province?: string;
  occupation?: string;
}

export interface LinkedCard {
  id: string;
  bank: string;
  bankId?: string;
  bankCode?: string;
  bankFullName?: string;
  bankBin?: string;
  bankLogo?: string;
  holderName?: string;
  type: string;
  accountNumber?: string;
  last4: string;
  linkedAt?: string;
  isDefault: boolean;
}

export interface Voucher {
  id: string;
  title: string;
  brand: string;
  image: string;
  code: string;
  expires: string;
  quantity: number;
}

export interface Gift extends Omit<Voucher, 'quantity'> {
  cost: number;
}

export type PointTxKind = 'deposit' | 'withdraw' | 'other';
export type PointTxStatus = 'completed' | 'pending' | 'failed';

/** points dương là tích (nạp), âm là tiêu (rút). date dạng YYYY-MM-DD. */
export interface PointEntry {
  id: string;
  title: string;
  date: string;
  time?: string;
  points: number;
  kind?: PointTxKind;
  status?: PointTxStatus;
  txCode?: string;
  vndAmount?: number;
  channel?: string;
  note?: string;
  receiptImage?: string;
}

export type KycStatus = 'unverified' | 'pending' | 'verified';

export interface KycState {
  status: KycStatus;
  frontImage: string | null;
  backImage: string | null;
  submittedAt: number | null;
  approvedAt: number | null;
  rejectReason?: string | null;
}

export type SignatureMode = 'draw' | 'text';
export type SignatureInk = '#111827' | '#0A2E8A';
export type SignatureFont = 'Dancing Script' | 'Great Vibes';

export interface SignatureData {
  dataUrl: string;
  mode: SignatureMode;
  color: SignatureInk;
  font?: SignatureFont;
  typedText?: string;
  updatedAt: number;
}

export type InvestmentBrand = 'Vinhomes' | 'VinFast' | 'Vinpearl' | 'Quỹ VinGroup';
export type PaymentMethodType = 'vpoint' | 'wallet' | 'bank';

export interface InvestmentProject {
  id: string;
  brand: InvestmentBrand;
  name: string;
  location: string;
  scaleText: string;
  image: string;
  panoramaImage?: string;
  badge: string;
  profitRate: string;
  profitRateNum?: number;
  durationText: string;
  /** Kỳ hạn gói đầu tư tính theo phút. */
  durationMinutes?: number;
  /** Trường tương thích ngược (đồng bộ cùng durationMinutes). */
  durationDays: number;
  minInvestmentText: string;
  minInvestmentRaw: number;
  maxInvestmentRaw: number;
  /** Tổng quy mô vốn mục tiêu của gói dự án (VNĐ), dùng để đồng bộ tiến độ % và tổng vốn huy động */
  targetCapitalRaw?: number;
  projectValuation: string;
  paymentTerms: string;
  description: string;
  progressPercent: number;
  isOpen?: boolean;
  sortOrder?: number;
  /** UTC epoch ms thời điểm hẹn mở dự án */
  scheduledOpenAt?: number | null;
  /** UTC epoch ms thời điểm gói bắt đầu mở */
  openedAt?: number | null;
  /** UTC epoch ms thời điểm tự động đóng (openedAt + 30 phút) */
  autoCloseAt?: number | null;
  /** Tự động gửi thông báo kèm ảnh khi mở hoặc khi tự đóng sau 30 phút */
  autoNotifyOnToggle?: boolean;
  /** Khóa chống trùng khi hệ thống tự động gửi thông báo */
  lastAutoEventKey?: string;
}

export interface InvestmentProjectInput {
  brand: InvestmentBrand;
  name: string;
  location: string;
  scaleText: string;
  profitRateNum: number;
  /** Kỳ hạn gói đầu tư tính theo phút. */
  durationMinutes?: number;
  /** Trường tương thích ngược (đồng bộ cùng durationMinutes). */
  durationDays: number;
  minInvestmentRaw: number;
  maxInvestmentRaw?: number;
  isOpen: boolean;
  description: string;
  image: string;
  panoramaImage?: string;
  progressPercent?: number;
  paymentTerms?: string;
  projectValuation?: string;
  badge?: string;
}

export interface InvestmentRecord {
  id: string;
  contractCode: string;
  reconciliationCode: string;
  brand: InvestmentBrand;
  projectId: string;
  projectName: string;
  image: string;
  amount: number;
  expectedProfit: number;
  profitRateStr: string;
  durationText: string;
  /** Kỳ hạn gói đầu tư tính theo phút. */
  durationMinutes?: number;
  paymentMethod: PaymentMethodType;
  paymentTerms: string;
  startDate: string;
  maturityDate: string;
  /** Mốc thời gian đáo hạn chính xác (epoch ms). */
  maturityAt?: number;
  signedAt: number;
  settledAt?: number | null;
  status: 'active' | 'completed';
  reconciliationStatus: 'reconciled' | 'pending';
  signatureImage?: string;
}

export interface CskhChatImage {
  id: string;
  url: string;
  name: string;
}

export interface CskhChatMessage {
  id: string;
  userId: string;
  from: 'user' | 'admin';
  senderName: string;
  text: string;
  images?: CskhChatImage[];
  timestamp: number;
  timeLabel: string;
  /** Trạng thái gửi phía máy người gửi (không lưu Firestore); bỏ trống = đã gửi */
  delivery?: 'sending' | 'failed';
}

export type DirectMessageKind = 'notification' | 'inbox';
export type ProjectNotificationEventType =
  | 'project_open'
  | 'project_closing_soon'
  | 'project_closed'
  | 'general';

export interface DirectInboxMessage {
  id: string;
  kind: DirectMessageKind;
  targetUserId: 'all' | string;
  targetUserName?: string;
  title: string;
  body: string;
  sender: string;
  createdAt: number;
  date: string;
  time: string;
  readByUserIds: string[];
  image?: string;
  eventType?: ProjectNotificationEventType;
  projectId?: string;
  projectName?: string;
  /** Thư là bản hợp đồng yêu cầu hội viên ký điện tử trực tiếp trong Hòm thư */
  requiresSignature?: boolean;
  contractCode?: string;
  contractStatus?: 'pending_signature' | 'signed';
  signedAt?: number | null;
  signedByUserId?: string | null;
  signedByName?: string | null;
  signatureDataUrl?: string | null;
}

export interface InterestLogRecord {
  id: string;
  userId: string;
  idempotencyKey: string;
  /** Ngày chốt lãi YYYY-MM-DD theo múi giờ Asia/Ho_Chi_Minh */
  date: string;
  tier: CardTier;
  /** Số dư khả dụng dùng để tính lãi (không gồm vốn khóa gói dự án) */
  baseBalance: number;
  /** Tỷ lệ lãi ngày theo hạng thẻ (0.2 | 0.4 | 0.8 | 1.2) */
  rate: number;
  /** Số tiền lãi làm tròn xuống VNĐ */
  amount: number;
  status: 'paid' | 'skipped';
  triggeredBy?: 'cron' | 'admin' | 'member_sync';
  scheduledAt?: string;
  createdAt: number;
}

export interface AdminUserRecord {
  id: string;
  fullName: string;
  username: string;
  phone: string;
  passwordMask?: string;
  passwordHash?: string | null;
  referralCode?: string;
  registeredAt: string;
  /** Mốc thời gian đăng ký chính xác (epoch ms) để xếp thứ tự thành viên mới và chuông thông báo */
  createdAtMs?: number;
  memberCode: string;
  avatarUrl: string | null;
  points: number;
  tier?: CardTier;
  /** Khi bật = true, hạng thẻ do Admin ấn định trực tiếp và áp dụng lãi suất 09:00 theo đúng hạng thẻ đó */
  tierLockedByAdmin?: boolean;
  /** Khóa toàn bộ tài khoản hội viên (chặn đăng nhập & mọi thao tác) */
  accountLocked?: boolean;
  accountLockReason?: string | null;
  /** Khóa riêng tính năng rút tiền VNĐ */
  withdrawLocked?: boolean;
  withdrawLockReason?: string | null;
  /** Số dư khả dụng (VNĐ) — tách biệt hoàn toàn với vốn khóa ở gói dự án */
  availableBalance?: number;
  /** Tổng vốn gốc đang khóa trong các hợp đồng đầu tư đang hoạt động */
  lockedProjectBalance?: number;
  /** Tổng lợi nhuận/lãi lũy kế đã ghi nhận (VNĐ) */
  totalProfitAccumulated?: number;
  /** Ngày chốt lãi gần nhất (YYYY-MM-DD theo Asia/Ho_Chi_Minh) */
  lastInterestDate?: string | null;
  /** Bật/tắt tự động tính lãi lúc 09:00 mỗi ngày (do Quản trị viên kiểm soát) */
  dailyInterestEnabled?: boolean;
  info: PersonalInfo;
  infoLocked: boolean;
  hasWithdrawPin: boolean;
  withdrawPinHash?: string | null;
  kyc: KycState;
  cards: LinkedCard[];
  vouchers: Voucher[];
  history: PointEntry[];
  investments: InvestmentRecord[];
  interestLogs?: InterestLogRecord[];
  signature: SignatureData | null;
  signedContractIds: string[];
  /** Trạng thái hội viên đang hoạt động trực tuyến trên ứng dụng */
  isOnline?: boolean;
  /** Mốc thời gian hoạt động gần nhất (epoch ms) để hiển thị đèn sáng avatar theo thời gian thực */
  lastActiveAt?: number | null;
}

export interface ReferralConfig {
  codes: string[];
  required: boolean;
}

export type AdminAuditAction =
  | 'approve_tx'
  | 'reject_tx'
  | 'adjust_balance'
  | 'approve_kyc'
  | 'reject_kyc'
  | 'settle_contract'
  | 'toggle_interest'
  | 'run_interest_batch'
  | 'update_tier'
  | 'toggle_account_lock'
  | 'toggle_withdraw_lock'
  | 'reset_user_password'
  | 'delete_user'
  | 'project_update'
  | 'broadcast_message'
  | 'quick_replies_update'
  | 'referral_config_update';

export interface AdminAuditLogRecord {
  id: string;
  action: AdminAuditAction | string;
  actorName: string;
  actorEmail: string;
  targetUserId?: string | null;
  targetLabel?: string | null;
  summary: string;
  timestamp: number;
}

