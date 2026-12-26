import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Bell,
  BellRing,
  Building2,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Eye,
  EyeOff,
  FileCheck2,
  FileSignature,
  Headset,
  ImagePlus,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Minus,
  Pencil,
  Plus,
  Receipt,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { getTierForPoints } from '../data/account';
import type { Account } from '../hooks/useAccount';
import { copyText } from '../lib/copyText.js';
import { formatDate, formatVnd } from '../lib/format';
import { compressProjectImage } from '../lib/imageCompress';
import {
  PROJECT_EVENT_META,
  formatCountdownMmSs,
  formatScheduleShort,
  getEffectiveProjectTiming,
} from '../lib/projectSchedule';
import { playSoftNotificationChime } from '../lib/soundAlert';
import {
  computeDailyInterest,
  computeLockedProjectBalance,
  DAILY_INTEREST_RATES,
  DAILY_INTEREST_TIER_LABELS,
  getVietnamTimeInfo,
  type DailyInterestBatchSummary,
} from '../services/dailyInterestService';
import {
  computeContractSchedule,
  type ContractAutoPayoutSummary,
} from '../services/contractPayoutService';
import type {
  AdminUserRecord,
  CardTier,
  CskhChatImage,
  DirectMessageKind,
  InvestmentBrand,
  InvestmentProject,
  InvestmentProjectInput,
  InvestmentRecord,
  LinkedCard,
  PointEntry,
  ProjectNotificationEventType,
} from '../types';
import AdminAnalyticsSection from './admin/AdminAnalyticsSection';
import AdminSystemPanel from './admin/AdminSystemPanel';
import {
  ProjectDeleteModal,
  ProjectFormModal,
  ProjectImageReplaceModal,
} from './admin/ProjectPackageModal';
import {
  ProjectNotifyModal,
  ProjectScheduleModal,
} from './admin/ProjectScheduleAndNotifyModals';

function formatBankAccountNumber(accountNumber?: string): string {
  const digits = (accountNumber ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function findWithdrawCard(cards: LinkedCard[], channel?: string): LinkedCard | null {
  if (!cards || cards.length === 0) return null;
  const rawChannel = (channel ?? '').toLowerCase();
  const last4Match = rawChannel.match(/(\d{4})\s*$/);
  if (last4Match) {
    const byLast4 = cards.find((c) => c.last4 === last4Match[1]);
    if (byLast4) return byLast4;
  }
  if (rawChannel) {
    const byBank = cards.find(
      (c) =>
        rawChannel.includes(c.bank.toLowerCase()) ||
        (c.bankCode && rawChannel.includes(c.bankCode.toLowerCase())),
    );
    if (byBank) return byBank;
  }
  return cards.find((c) => c.isDefault) ?? cards[0] ?? null;
}

type AdminTab =
  | 'overview'
  | 'users'
  | 'approvals'
  | 'contracts'
  | 'projects'
  | 'cskh'
  | 'broadcast'
  | 'system';

interface AdminPortalProps {
  open: boolean;
  account: Account;
  onClose: () => void;
  onLogout?: () => void;
  onNotify: (text: string) => void;
}

const NAV_ITEMS: { id: AdminTab; label: string; icon: typeof Users }[] = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'users', label: 'Hội viên', icon: Users },
  { id: 'approvals', label: 'Nạp / Rút', icon: CheckCircle2 },
  { id: 'contracts', label: 'Hợp đồng', icon: FileCheck2 },
  { id: 'projects', label: 'Gói dự án', icon: Building2 },
  { id: 'cskh', label: 'CSKH', icon: Headset },
  { id: 'broadcast', label: 'Hòm thư & HĐ ký', icon: Mail },
  { id: 'system', label: 'Hệ thống', icon: SlidersHorizontal },
];

const BROADCAST_TEMPLATES: {
  label: string;
  kind: DirectMessageKind;
  requiresSignature?: boolean;
  title: string;
  body: string;
}[] = [
  {
    label: 'Hợp đồng cần ký',
    kind: 'inbox',
    requiresSignature: true,
    title: 'Hợp đồng thỏa thuận quyền lợi Hội viên VinClub',
    body: 'Kính gửi Quý hội viên,\n\nBan Quản trị VinClub gửi tới Quý khách bản Hợp đồng xác nhận quyền lợi hội viên & điều khoản hưởng lãi suất ưu đãi theo hạng thẻ.\n\nVui lòng kiểm tra kỹ nội dung và thực hiện ký điện tử trực tiếp ngay bên dưới để hợp đồng chính thức có hiệu lực.',
  },
  {
    label: 'Thông báo bảo trì',
    kind: 'notification',
    title: 'Thông báo nâng cấp hệ thống đối soát VNĐ',
    body: 'Hệ thống VinClub vừa hoàn tất nâng cấp tốc độ xử lý nạp tiền và rút tiền VNĐ. Mọi quyền lợi hội viên được giữ nguyên và bảo mật tuyệt đối.',
  },
  {
    label: 'Thư ưu đãi đặc quyền',
    kind: 'inbox',
    title: 'Thư mời trải nghiệm gói đầu tư ưu đãi mới',
    body: 'Kính gửi Quý hội viên, VinClub trân trọng giới thiệu các gói dự án đầu tư mới thuộc hệ sinh thái Vinhomes, VinFast và Vinpearl với mức lợi nhuận hấp dẫn. Vui lòng truy cập mục Trang chủ để xem chi tiết.',
  },
  {
    label: 'Nhắc định danh KYC',
    kind: 'inbox',
    title: 'Hướng dẫn hoàn tất định danh CCCD (KYC)',
    body: 'Để đảm bảo an toàn giao dịch rút tiền VNĐ và ký kết hợp đồng điện tử, Quý hội viên vui lòng hoàn tất cập nhật thông tin cá nhân và xác thực CCCD trong mục Cá nhân.',
  },
];

const TIER_BADGE_META: Record<CardTier, { label: string; cls: string }> = {
  member: { label: 'Member', cls: 'bg-slate-100 text-slate-700' },
  gold: { label: 'Gold', cls: 'bg-amber-50 text-amber-800 border border-amber-200' },
  platinum: { label: 'Platinum', cls: 'bg-sky-50 text-sky-800 border border-sky-200' },
  diamond: { label: 'Diamond', cls: 'bg-violet-50 text-violet-800 border border-violet-200' },
};

function getEffectiveUserTier(user: AdminUserRecord): CardTier {
  return user.tierLockedByAdmin && user.tier ? user.tier : getTierForPoints(user.points);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

function getKycLabel(status: AdminUserRecord['kyc']['status']) {
  if (status === 'verified') return { text: 'Đã định danh', cls: 'text-emerald-700' };
  if (status === 'pending') return { text: 'Chờ duyệt KYC', cls: 'text-amber-700' };
  return { text: 'Chưa định danh', cls: 'text-slate-500' };
}

export default function AdminPortal({ open, account, onClose, onLogout, onNotify }: AdminPortalProps) {
  const { admin } = account;
  const [tab, setTab] = useState<AdminTab>('overview');
  const [adminUserInput, setAdminUserInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminCredBusy, setAdminCredBusy] = useState(false);
  const [adminCredError, setAdminCredError] = useState<string | null>(null);

  // 1. Users, KYC & balance adjust state
  const [userSearch, setUserSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | 'member' | 'gold' | 'platinum' | 'diamond'>('all');
  const [userKycFilter, setUserKycFilter] = useState<'all' | 'pending' | 'verified' | 'unverified'>('all');
  const [interestFilter, setInterestFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [lockFilter, setLockFilter] = useState<'all' | 'account_locked' | 'withdraw_locked'>('all');
  const [showOverviewAnalytics, setShowOverviewAnalytics] = useState(false);
  const [detailUserId, setDetailUserId] = useState<string | null>(null);
  const [detailModalTab, setDetailModalTab] = useState<'controls' | 'profile' | 'history'>('controls');
  const [tierBusy, setTierBusy] = useState(false);
  const [lockBusy, setLockBusy] = useState<'account' | 'withdraw' | null>(null);
  const [accountLockReasonDraft, setAccountLockReasonDraft] = useState('');
  const [withdrawLockReasonDraft, setWithdrawLockReasonDraft] = useState('');
  const [adjustTargetId, setAdjustTargetId] = useState<string | null>(null);
  const [adjustOp, setAdjustOp] = useState<'add' | 'sub'>('add');
  const [adjustRawAmount, setAdjustRawAmount] = useState('500000');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustBusy, setAdjustBusy] = useState(false);
  const [kycRejectTarget, setKycRejectTarget] = useState<AdminUserRecord | null>(null);
  const [kycRejectReason, setKycRejectReason] = useState('');
  const [kycBusy, setKycBusy] = useState(false);
  const [interestToggleBusyId, setInterestToggleBusyId] = useState<string | null>(null);
  const [interestBatchBusy, setInterestBatchBusy] = useState(false);
  const [interestBatchSummary, setInterestBatchSummary] =
    useState<DailyInterestBatchSummary | null>(null);

  // 2. Approvals & receipt lightbox state
  const [approvalStatusFilter, setApprovalStatusFilter] = useState<'pending' | 'processed' | 'all'>('pending');
  const [approvalKindFilter, setApprovalKindFilter] = useState<'all' | 'deposit' | 'withdraw'>('all');
  const [rejectTarget, setRejectTarget] = useState<{ userId: string; entry: PointEntry; userName: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [imageLightbox, setImageLightbox] = useState<{
    url: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  // 2b. Contracts settlement state
  const [contractStatusFilter, setContractStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [contractSearch, setContractSearch] = useState('');
  const [settleTarget, setSettleTarget] = useState<{
    user: AdminUserRecord;
    inv: InvestmentRecord;
    creditVnd: number;
    totalPayoutVnd: number;
  } | null>(null);
  const [settlingBusy, setSettlingBusy] = useState(false);
  const [autoContractBusy, setAutoContractBusy] = useState(false);
  const [autoContractSummary, setAutoContractSummary] =
    useState<ContractAutoPayoutSummary | null>(null);

  // 3. Projects filter & CRUD modals
  const [projectBrandFilter, setProjectBrandFilter] = useState<'Tất cả' | InvestmentBrand>('Tất cả');
  const [projectFormState, setProjectFormState] = useState<
    { mode: 'create' } | { mode: 'edit'; project: InvestmentProject } | null
  >(null);
  const [imageReplaceProject, setImageReplaceProject] = useState<InvestmentProject | null>(null);
  const [deleteProjectTarget, setDeleteProjectTarget] = useState<{
    project: InvestmentProject;
    contractCount: number;
    totalAmount: number;
  } | null>(null);
  const [scheduleTargetProject, setScheduleTargetProject] = useState<InvestmentProject | null>(null);
  const [notifyModalState, setNotifyModalState] = useState<{
    project: InvestmentProject | null;
    eventType: Exclude<ProjectNotificationEventType, 'general'>;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [connectingAdminGoogle, setConnectingAdminGoogle] = useState(false);

  // 4. CSKH direct chat state
  const [cskhUserId, setCskhUserId] = useState<string>(() => admin.users[0]?.id ?? 'u-nam');
  const [cskhDraft, setCskhDraft] = useState('');
  const [cskhAttachments, setCskhAttachments] = useState<CskhChatImage[]>([]);
  const [cskhPreviewImg, setCskhPreviewImg] = useState<CskhChatImage | null>(null);
  const cskhListRef = useRef<HTMLDivElement>(null);
  const cskhFileRef = useRef<HTMLInputElement>(null);
  const [quickReplyEditorOpen, setQuickReplyEditorOpen] = useState(false);
  const [quickReplyTab, setQuickReplyTab] = useState<'customer' | 'admin'>('customer');
  const [newQuickReplyText, setNewQuickReplyText] = useState('');
  const [editingQuickReplyIdx, setEditingQuickReplyIdx] = useState<number | null>(null);
  const [editingQuickReplyValue, setEditingQuickReplyValue] = useState('');
  const [cskhOnlyUnread, setCskhOnlyUnread] = useState(false);
  const prevAdminUnreadRef = useRef<number | null>(null);

  // 5. Broadcast 1-way notifications, inbox & e-sign contracts state
  const [msgKind, setMsgKind] = useState<DirectMessageKind>('inbox');
  const [msgTargetId, setMsgTargetId] = useState<'all' | string>('all');
  const [msgSender, setMsgSender] = useState('Ban Quản trị VinClub');
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgRequiresSignature, setMsgRequiresSignature] = useState(false);
  const [msgContractCode, setMsgContractCode] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Computed aggregates
  const allPointRequests = useMemo(() => {
    const list: { user: AdminUserRecord; entry: PointEntry }[] = [];
    admin.users.forEach((user) => {
      user.history.forEach((entry) => {
        if (entry.kind === 'deposit' || entry.kind === 'withdraw') {
          list.push({ user, entry });
        }
      });
    });
    return list.sort((a, b) => {
      const aPend = a.entry.status === 'pending' ? 0 : 1;
      const bPend = b.entry.status === 'pending' ? 0 : 1;
      if (aPend !== bPend) return aPend - bPend;
      return `${b.entry.date} ${b.entry.time ?? ''}`.localeCompare(`${a.entry.date} ${a.entry.time ?? ''}`);
    });
  }, [admin.users]);

  const pendingApprovalsCount = useMemo(
    () => allPointRequests.filter((r) => r.entry.status === 'pending').length,
    [allPointRequests],
  );

  const pendingKycUsersCount = useMemo(
    () => admin.users.filter((u) => u.kyc.status === 'pending').length,
    [admin.users],
  );

  const verifiedKycUsersCount = useMemo(
    () => admin.users.filter((u) => u.kyc.status === 'verified').length,
    [admin.users],
  );

  const totalAvailableBalanceAll = useMemo(
    () => admin.users.reduce((sum, u) => sum + (u.availableBalance ?? u.points ?? 0), 0),
    [admin.users],
  );

  const allContracts = useMemo(() => {
    const list: { user: AdminUserRecord; inv: InvestmentRecord }[] = [];
    admin.users.forEach((user) => {
      user.investments.forEach((inv) => {
        list.push({ user, inv });
      });
    });
    return list.sort((a, b) => {
      const aActive = a.inv.status === 'active' ? 0 : 1;
      const bActive = b.inv.status === 'active' ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return (b.inv.signedAt || 0) - (a.inv.signedAt || 0);
    });
  }, [admin.users]);

  const activeContractsCount = useMemo(
    () => allContracts.filter((c) => c.inv.status === 'active').length,
    [allContracts],
  );

  const settledContractsCount = useMemo(
    () => allContracts.filter((c) => c.inv.status === 'completed').length,
    [allContracts],
  );

  const totalActivePrincipal = useMemo(
    () =>
      allContracts
        .filter((c) => c.inv.status === 'active')
        .reduce((sum, c) => sum + c.inv.amount, 0),
    [allContracts],
  );

  const totalSettledPayout = useMemo(
    () =>
      allContracts
        .filter((c) => c.inv.status === 'completed')
        .reduce((sum, c) => sum + c.inv.amount + c.inv.expectedProfit, 0),
    [allContracts],
  );

  const filteredContracts = useMemo(() => {
    const q = contractSearch.trim().toLowerCase();
    return allContracts.filter(({ user, inv }) => {
      if (contractStatusFilter !== 'all' && inv.status !== contractStatusFilter) return false;
      if (!q) return true;
      return (
        inv.contractCode.toLowerCase().includes(q) ||
        inv.reconciliationCode.toLowerCase().includes(q) ||
        inv.projectName.toLowerCase().includes(q) ||
        inv.brand.toLowerCase().includes(q) ||
        user.fullName.toLowerCase().includes(q) ||
        user.phone.includes(q)
      );
    });
  }, [allContracts, contractStatusFilter, contractSearch]);

  const totalAdminUnreadCskh = useMemo(
    () => Object.values(admin.cskhUnreadByAdmin).reduce((sum, n) => sum + (n || 0), 0),
    [admin.cskhUnreadByAdmin],
  );

  const openProjectsCount = useMemo(
    () => admin.projects.filter((p) => getEffectiveProjectTiming(p, nowMs).isEffectivelyOpen).length,
    [admin.projects, nowMs],
  );

  const scheduledProjectsCount = useMemo(
    () =>
      admin.projects.filter((p) => getEffectiveProjectTiming(p, nowMs).isPendingScheduledOpen)
        .length,
    [admin.projects, nowMs],
  );

  const projectNotificationLogs = useMemo(
    () =>
      admin.directMessages.filter(
        (dm) =>
          dm.eventType === 'project_open' ||
          dm.eventType === 'project_closing_soon' ||
          dm.eventType === 'project_closed' ||
          Boolean(dm.projectId),
      ),
    [admin.directMessages],
  );

  const enabledDailyInterestCount = useMemo(
    () => admin.users.filter((u) => Boolean(u.dailyInterestEnabled)).length,
    [admin.users],
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return admin.users
      .filter((u) => {
        if (userKycFilter !== 'all' && u.kyc.status !== userKycFilter) return false;
        if (interestFilter === 'enabled' && !u.dailyInterestEnabled) return false;
        if (interestFilter === 'disabled' && Boolean(u.dailyInterestEnabled)) return false;
        if (lockFilter === 'account_locked' && !u.accountLocked) return false;
        if (lockFilter === 'withdraw_locked' && !u.withdrawLocked) return false;
        const tierKey = getEffectiveUserTier(u);
        if (tierFilter !== 'all' && tierKey !== tierFilter) return false;
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.phone.includes(q) ||
          u.memberCode.toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q) ||
          (u.referralCode ?? '').toLowerCase().includes(q) ||
          (u.info.cccd ?? '').includes(q) ||
          u.info.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aPend = a.kyc.status === 'pending' ? 0 : 1;
        const bPend = b.kyc.status === 'pending' ? 0 : 1;
        if (aPend !== bPend) return aPend - bPend;
        return 0;
      });
  }, [admin.users, userSearch, tierFilter, userKycFilter, interestFilter, lockFilter]);

  const filteredApprovals = useMemo(
    () =>
      allPointRequests.filter(({ entry }) => {
        const isPending = entry.status === 'pending';
        if (approvalStatusFilter === 'pending' && !isPending) return false;
        if (approvalStatusFilter === 'processed' && isPending) return false;
        if (approvalKindFilter !== 'all' && entry.kind !== approvalKindFilter) return false;
        return true;
      }),
    [allPointRequests, approvalStatusFilter, approvalKindFilter],
  );

  const filteredProjects = useMemo(
    () =>
      projectBrandFilter === 'Tất cả'
        ? admin.projects
        : admin.projects.filter((p) => p.brand === projectBrandFilter),
    [admin.projects, projectBrandFilter],
  );

  const detailUser = useMemo(
    () => admin.users.find((u) => u.id === detailUserId) ?? null,
    [admin.users, detailUserId],
  );

  const adjustUser = useMemo(
    () => admin.users.find((u) => u.id === adjustTargetId) ?? null,
    [admin.users, adjustTargetId],
  );

  const cskhThreads = useMemo(() => {
    return [...admin.users]
      .map((user) => {
        const msgs = admin.cskhMessages.filter((m) => m.userId === user.id);
        const last = msgs[msgs.length - 1] ?? null;
        const unread = admin.cskhUnreadByAdmin[user.id] ?? 0;
        return { user, msgs, last, unread };
      })
      .sort((a, b) => {
        if (a.unread !== b.unread) return b.unread - a.unread;
        return (b.last?.timestamp ?? 0) - (a.last?.timestamp ?? 0);
      });
  }, [admin.users, admin.cskhMessages, admin.cskhUnreadByAdmin]);

  const selectedCskhUser = useMemo(
    () => admin.users.find((u) => u.id === cskhUserId) ?? admin.users[0] ?? null,
    [admin.users, cskhUserId],
  );

  const selectedCskhMessages = useMemo(
    () =>
      selectedCskhUser
        ? admin.cskhMessages.filter((m) => m.userId === selectedCskhUser.id)
        : [],
    [admin.cskhMessages, selectedCskhUser],
  );

  useEffect(() => {
    if (!open || tab !== 'cskh' || !selectedCskhUser) return;
    if ((admin.cskhUnreadByAdmin[selectedCskhUser.id] ?? 0) > 0) {
      admin.markAdminThreadRead(selectedCskhUser.id);
    }
  }, [open, tab, selectedCskhUser, admin]);

  useEffect(() => {
    if (!open || tab !== 'cskh') return;
    cskhListRef.current?.scrollTo({
      top: cskhListRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [open, tab, selectedCskhMessages.length, cskhUserId]);

  useEffect(() => {
    if (!open) return undefined;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (!open) {
      prevAdminUnreadRef.current = totalAdminUnreadCskh;
      return;
    }
    if (
      prevAdminUnreadRef.current !== null &&
      totalAdminUnreadCskh > prevAdminUnreadRef.current
    ) {
      playSoftNotificationChime();
      onNotify(`Có tin nhắn CSKH mới từ hội viên (${totalAdminUnreadCskh} chưa đọc)`);
    }
    prevAdminUnreadRef.current = totalAdminUnreadCskh;
  }, [open, totalAdminUnreadCskh, onNotify]);

  if (!open) return null;

  const handleConnectAdminGoogle = async () => {
    setConnectingAdminGoogle(true);
    try {
      await account.signInWithGoogle();
      onNotify('Đã kết nối tài khoản Google Quản trị viên');
    } catch {
      onNotify('Chưa hoàn tất đăng nhập Google Admin. Vui lòng thử lại.');
    } finally {
      setConnectingAdminGoogle(false);
    }
  };

  const handleSwitchAdminGoogle = async () => {
    setConnectingAdminGoogle(true);
    try {
      await account.signOutFirebase();
      await account.signInWithGoogle();
    } catch {
      onNotify('Chưa hoàn tất chuyển tài khoản Google Admin.');
    } finally {
      setConnectingAdminGoogle(false);
    }
  };

  const handleAdminCredentialLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (adminCredBusy || connectingAdminGoogle) return;
    setAdminCredError(null);
    setAdminCredBusy(true);
    try {
      const res = await account.loginWithCredentials({
        username: adminUserInput,
        password: adminPassInput,
      });
      if (!res.ok || !res.isAdmin) {
        setAdminCredError(
          res.ok
            ? 'Tài khoản này không có quyền Quản trị viên.'
            : res.error,
        );
        return;
      }
      setAdminPassInput('');
      onNotify('Đăng nhập Quản trị viên thành công');
    } finally {
      setAdminCredBusy(false);
    }
  };

  if (!account.isAdminAccess) {
    return (
      <div className="fixed inset-0 z-75 flex items-center justify-center bg-[#f4f6f9] p-4 text-slate-900">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/IMG_1947_2786c707.png"
              alt="Logo VinClub"
              referrerPolicy="no-referrer"
              draggable={false}
              className="h-11 w-14 shrink-0 rounded-xl border border-[#d8b394]/50 bg-[#fbf8f5] object-contain p-0.5 shadow-xs"
            />
            <div>
              <h1 className="text-[17px] font-bold text-slate-900">
                Cổng Quản trị viên VinClub
              </h1>
              <p className="text-[12.5px] text-slate-500">
                Đăng nhập tài khoản Quản trị viên hoặc Google Admin
              </p>
            </div>
          </div>

          {!account.authReady ? (
            <p className="mt-5 rounded-xl bg-slate-50 p-4 text-center text-[13px] text-slate-600">
              Đang kiểm tra phiên đăng nhập Quản trị viên...
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {adminCredError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] text-red-800"
                >
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{adminCredError}</span>
                </div>
              )}

              <form onSubmit={handleAdminCredentialLogin} className="space-y-3" noValidate>
                <div>
                  <label htmlFor="admin-gate-username" className="block text-[12.5px] font-semibold text-slate-700">
                    Tài khoản Quản trị viên
                  </label>
                  <input
                    id="admin-gate-username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    value={adminUserInput}
                    onChange={(e) => {
                      setAdminUserInput(e.target.value);
                      if (adminCredError) setAdminCredError(null);
                    }}
                    placeholder="Nhập tên tài khoản quản trị"
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[14px] text-slate-900 focus:border-[#077d8e] focus:outline-none focus:ring-2 focus:ring-[#077d8e]/20"
                  />
                </div>

                <div>
                  <label htmlFor="admin-gate-password" className="block text-[12.5px] font-semibold text-slate-700">
                    Mật khẩu
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="admin-gate-password"
                      type={showAdminPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={adminPassInput}
                      onChange={(e) => {
                        setAdminPassInput(e.target.value);
                        if (adminCredError) setAdminCredError(null);
                      }}
                      placeholder="Nhập mật khẩu quản trị"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 pr-11 text-[14px] text-slate-900 focus:border-[#077d8e] focus:outline-none focus:ring-2 focus:ring-[#077d8e]/20"
                    />
                    <button
                      type="button"
                      aria-label={showAdminPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      onClick={() => setShowAdminPass((v) => !v)}
                      className="absolute top-0 right-0 grid h-11 w-10 place-items-center text-slate-500 hover:text-slate-800"
                    >
                      {showAdminPass ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={adminCredBusy || connectingAdminGoogle}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#12141a] text-[14px] font-semibold text-[#f5e4d4] transition hover:bg-[#1e212b] disabled:opacity-60"
                >
                  <ShieldCheck size={17} />
                  <span>{adminCredBusy ? 'Đang xác thực...' : 'Đăng nhập Quản trị viên'}</span>
                </button>
              </form>

              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-slate-200" />
                <span className="text-[11.5px] text-slate-500">hoặc</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              {!account.firebaseUser ? (
                <button
                  type="button"
                  disabled={connectingAdminGoogle || adminCredBusy}
                  onClick={() => void handleConnectAdminGoogle()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#077d8e] text-[14px] font-semibold text-white transition hover:bg-[#083a56] disabled:opacity-60"
                >
                  <Cloud size={17} />
                  <span>
                    {connectingAdminGoogle ? 'Đang xác thực Google...' : 'Đăng nhập Google Admin'}
                  </span>
                </button>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12px] text-amber-900">
                    <AlertCircle size={15} className="mt-0.5 shrink-0 text-amber-600" />
                    <span>
                      Đang đăng nhập Google: <strong>{account.firebaseUser.email}</strong> (chưa có quyền Admin).
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={connectingAdminGoogle || adminCredBusy}
                    onClick={() => void handleSwitchAdminGoogle()}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#083a56] text-[14px] font-semibold text-white transition hover:bg-[#077d8e] disabled:opacity-60"
                  >
                    <LogOut size={16} />
                    <span>
                      {connectingAdminGoogle ? 'Đang chuyển tài khoản...' : 'Đổi tài khoản Google Admin'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft size={15} />
            <span>Về ứng dụng hội viên</span>
          </button>
        </div>
      </div>
    );
  }

  const activeTabLabel = NAV_ITEMS.find((i) => i.id === tab)?.label ?? 'Quản trị';
  const activeUserInApp = admin.users.find((u) => u.id === admin.activeUserId) ?? admin.users[0];

  const handleOpenAdjust = (user: AdminUserRecord, op: 'add' | 'sub' = 'add') => {
    setAdjustTargetId(user.id);
    setAdjustOp(op);
    setAdjustRawAmount('500000');
    setAdjustReason('');
  };

  const handleConfirmAdjust = async (e: FormEvent) => {
    e.preventDefault();
    if (!adjustUser || adjustBusy) return;
    const amount = Number(adjustRawAmount.replace(/\D/g, '')) || 0;
    if (amount <= 0) {
      onNotify('Vui lòng nhập số tiền VNĐ lớn hơn 0');
      return;
    }
    if (adjustOp === 'sub' && amount > adjustUser.points) {
      onNotify(`Số dư hiện có chỉ còn ${formatVnd(adjustUser.points)}`);
      return;
    }
    const delta = adjustOp === 'add' ? amount : -amount;
    setAdjustBusy(true);
    try {
      const res = await admin.adjustUserPoints(adjustUser.id, delta, adjustReason);
      if (!res.ok) {
        onNotify(`Lỗi đồng bộ số dư: ${res.error || 'Không thể lưu lên Firestore'}`);
        return;
      }
      onNotify(
        `Đã ${adjustOp === 'add' ? 'cộng' : 'trừ'} ${formatVnd(amount)} cho ${adjustUser.fullName}${
          res.synced ? ' (đã cập nhật tức thời & gửi biến động số dư)' : ''
        }`,
      );
      setAdjustTargetId(null);
    } finally {
      setAdjustBusy(false);
    }
  };

  const handleApproveRequest = (user: AdminUserRecord, entry: PointEntry) => {
    admin.approvePointRequest(user.id, entry.id);
    const absAmount = entry.vndAmount ?? Math.abs(entry.points);
    onNotify(
      entry.kind === 'deposit'
        ? `Đã duyệt nạp +${formatVnd(absAmount)} cho ${user.fullName}`
        : `Đã duyệt rút -${formatVnd(absAmount)} cho ${user.fullName}`,
    );
  };

  const handleConfirmReject = (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    admin.rejectPointRequest(rejectTarget.userId, rejectTarget.entry.id, rejectReason);
    onNotify(`Đã từ chối yêu cầu ${rejectTarget.entry.txCode ?? rejectTarget.entry.id}`);
    setRejectTarget(null);
    setRejectReason('');
  };

  const handleCskhAttach = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter((f) => f.type.startsWith('image/'));
    event.target.value = '';
    if (files.length === 0) return;
    const slice = files.slice(0, Math.max(0, 3 - cskhAttachments.length));
    if (slice.length === 0) {
      onNotify('Mỗi tin nhắn CSKH chỉ gửi tối đa 3 hình ảnh');
      return;
    }
    const urls = await Promise.all(
      slice.map(async (f) => {
        try {
          const compressed = await compressProjectImage(f, {
            maxWidth: 960,
            maxHeight: 960,
            maxChars: 160_000,
          });
          return compressed.dataUrl;
        } catch {
          return readFileAsDataUrl(f);
        }
      }),
    );
    setCskhAttachments((prev) => [
      ...prev,
      ...slice.map((file, i) => ({
        id: `${Date.now()}-${i}`,
        url: urls[i],
        name: file.name,
      })),
    ]);
  };

  const handleSendAdminChat = (e?: FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    if (!selectedCskhUser) return;
    const text = (overrideText ?? cskhDraft).trim();
    if (!text && cskhAttachments.length === 0) return;
    admin.sendAdminCskhReply(selectedCskhUser.id, text, cskhAttachments);
    if (!overrideText) {
      setCskhDraft('');
      setCskhAttachments([]);
    }
  };

  const openUserDetail = (
    user: AdminUserRecord,
    initialTab: 'controls' | 'profile' | 'history' = 'controls',
  ) => {
    setDetailUserId(user.id);
    setDetailModalTab(initialTab);
    setAccountLockReasonDraft(user.accountLockReason ?? '');
    setWithdrawLockReasonDraft(user.withdrawLockReason ?? '');
  };

  const handleCopyBankValue = async (label: string, value: string) => {
    const clean = value.trim();
    if (!clean) return;
    const ok = await copyText(clean);
    onNotify(ok ? `Đã sao chép ${label}: ${clean}` : `Không thể sao chép ${label}.`);
  };

  const handleChangeUserTier = async (user: AdminUserRecord, nextTier: CardTier | 'auto') => {
    if (tierBusy) return;
    setTierBusy(true);
    try {
      const res = await admin.updateUserTier(user.id, nextTier);
      if (res.ok) {
        const label =
          nextTier === 'auto'
            ? 'Tự động theo số dư'
            : `${DAILY_INTEREST_TIER_LABELS[nextTier]} (${DAILY_INTEREST_RATES[nextTier]}%/ngày)`;
        onNotify(
          `Đã cập nhật hạng thẻ ${user.fullName} → ${label}${res.synced ? ' (đã đồng bộ)' : ''}`,
        );
      } else if (res.error) {
        onNotify(`Lỗi đổi hạng thẻ: ${res.error}`);
      }
    } finally {
      setTierBusy(false);
    }
  };

  const handleToggleAccountLock = async (user: AdminUserRecord, locked: boolean) => {
    if (lockBusy) return;
    setLockBusy('account');
    try {
      const res = await admin.setUserAccountLock(
        user.id,
        locked,
        locked ? accountLockReasonDraft : undefined,
      );
      if (res.ok) {
        onNotify(
          locked
            ? `Đã khóa tài khoản ${user.fullName}`
            : `Đã mở khóa tài khoản ${user.fullName}`,
        );
      } else if (res.error) {
        onNotify(`Lỗi cập nhật khóa tài khoản: ${res.error}`);
      }
    } finally {
      setLockBusy(null);
    }
  };

  const handleToggleWithdrawLock = async (user: AdminUserRecord, locked: boolean) => {
    if (lockBusy) return;
    setLockBusy('withdraw');
    try {
      const res = await admin.setUserWithdrawLock(
        user.id,
        locked,
        locked ? withdrawLockReasonDraft : undefined,
      );
      if (res.ok) {
        onNotify(
          locked
            ? `Đã khóa tính năng rút tiền của ${user.fullName}`
            : `Đã mở lại tính năng rút tiền cho ${user.fullName}`,
        );
      } else if (res.error) {
        onNotify(`Lỗi cập nhật khóa rút tiền: ${res.error}`);
      }
    } finally {
      setLockBusy(null);
    }
  };

  const handleSendOneWay = async (e: FormEvent) => {
    e.preventDefault();
    if (sendingBroadcast) return;
    if (!msgTitle.trim() || !msgBody.trim()) {
      onNotify('Vui lòng nhập đầy đủ tiêu đề và nội dung');
      return;
    }
    const isContract = msgKind === 'inbox' && msgRequiresSignature;
    if (isContract && msgTargetId === 'all') {
      onNotify('Hợp đồng yêu cầu ký điện tử phải chọn cụ thể 1 hội viên nhận');
      return;
    }
    setSendingBroadcast(true);
    try {
      const res = await admin.sendOneWayMessage({
        kind: msgKind,
        targetUserId: msgTargetId,
        title: msgTitle,
        body: msgBody,
        sender: msgSender,
        requiresSignature: isContract,
        contractCode: isContract ? msgContractCode.trim() || undefined : undefined,
      });
      if (!res.ok) {
        onNotify(res.error || 'Không thể gửi tin nhắn. Vui lòng thử lại.');
        return;
      }
      const targetName =
        msgTargetId === 'all'
          ? 'toàn bộ hội viên'
          : admin.users.find((u) => u.id === msgTargetId)?.fullName ?? 'hội viên';
      onNotify(
        isContract
          ? `Đã gửi bản hợp đồng cần ký tới hòm thư của ${targetName}`
          : `Đã gửi ${msgKind === 'inbox' ? 'hòm thư' : 'thông báo'} đến ${targetName}`,
      );
      setMsgTitle('');
      setMsgBody('');
      setMsgContractCode('');
      setMsgRequiresSignature(false);
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleApproveKyc = async (user: AdminUserRecord) => {
    setKycBusy(true);
    try {
      const res = await admin.approveKyc(user.id);
      if (res.ok) {
        onNotify(
          res.synced
            ? `Đã duyệt định danh CCCD cho ${user.fullName} (đã đồng bộ Firestore)`
            : `Đã duyệt định danh CCCD cho ${user.fullName}`,
        );
      } else if (res.error) {
        onNotify(`Lỗi duyệt KYC: ${res.error}`);
      }
    } finally {
      setKycBusy(false);
    }
  };

  const handleConfirmRejectKyc = async (e: FormEvent) => {
    e.preventDefault();
    if (!kycRejectTarget) return;
    setKycBusy(true);
    try {
      const res = await admin.rejectKyc(kycRejectTarget.id, kycRejectReason);
      if (res.ok) {
        onNotify(`Đã từ chối hồ sơ CCCD của ${kycRejectTarget.fullName}`);
        setKycRejectTarget(null);
        setKycRejectReason('');
      } else if (res.error) {
        onNotify(`Lỗi từ chối KYC: ${res.error}`);
      }
    } finally {
      setKycBusy(false);
    }
  };

  const handleConfirmSettleContract = async () => {
    if (!settleTarget) return;
    setSettlingBusy(true);
    try {
      const res = await admin.settleInvestmentContract(settleTarget.user.id, settleTarget.inv.id);
      if (res.ok) {
        onNotify(
          `Đã tất toán ${settleTarget.inv.contractCode} và cộng +${formatVnd(res.creditVnd ?? settleTarget.creditVnd)} cho ${settleTarget.user.fullName}`,
        );
        setSettleTarget(null);
      } else if (res.error) {
        onNotify(`Lỗi tất toán hợp đồng: ${res.error}`);
      }
    } finally {
      setSettlingBusy(false);
    }
  };

  const handleRunAutoContractPayouts = async () => {
    if (autoContractBusy) return;
    setAutoContractBusy(true);
    try {
      const res = await admin.runAutoContractPayouts();
      if (res.ok && res.summary) {
        setAutoContractSummary(res.summary);
        onNotify(
          res.summary.settledCount > 0
            ? `Đã tự động trả gốc & lãi cho ${res.summary.settledCount} hợp đồng đáo hạn (+${formatVnd(res.summary.totalPayout)})`
            : `Đã kiểm tra ${res.summary.checkedCount} hợp đồng đang chạy: chưa có hợp đồng nào đến hạn hôm nay`,
        );
      } else if (res.error) {
        onNotify(`Lỗi kiểm tra trả lãi hợp đồng: ${res.error}`);
      }
    } finally {
      setAutoContractBusy(false);
    }
  };

  const handleToggleDailyInterest = async (user: AdminUserRecord) => {
    if (interestToggleBusyId === user.id) return;
    const nextEnabled = !user.dailyInterestEnabled;
    setInterestToggleBusyId(user.id);
    try {
      const res = await admin.toggleUserDailyInterest(user.id, nextEnabled);
      if (res.ok) {
        onNotify(
          nextEnabled
            ? `Đã bật tự động tính lãi 09:00 mỗi ngày cho ${user.fullName}`
            : `Đã tắt tự động tính lãi 09:00 mỗi ngày cho ${user.fullName}`,
        );
      } else if (res.error) {
        onNotify(`Không thể cập nhật bật/tắt lãi 09:00: ${res.error}`);
      }
    } finally {
      setInterestToggleBusyId(null);
    }
  };

  const handleRunDailyInterestBatch = async () => {
    if (interestBatchBusy) return;
    setInterestBatchBusy(true);
    try {
      const vn = getVietnamTimeInfo();
      const res = await admin.runDailyInterestBatch({
        dateKey: vn.dateKey,
        forceBeforeCutoff: true,
      });
      if (res.ok && res.summary) {
        setInterestBatchSummary(res.summary);
        onNotify(
          `Chốt lãi ${res.summary.dateKey}: cộng lãi ${res.summary.creditedCount}/${res.summary.totalUsers} tài khoản (+${formatVnd(res.summary.totalInterestPaid)})`,
        );
      } else if (res.error) {
        onNotify(`Lỗi chốt lãi 09:00: ${res.error}`);
      }
    } finally {
      setInterestBatchBusy(false);
    }
  };

  const handleCreateOrUpdateProject = async (input: InvestmentProjectInput) => {
    if (!projectFormState) return { ok: false, synced: false, error: 'Biểu mẫu không hợp lệ.' };
    if (projectFormState.mode === 'create') {
      const res = await admin.createProject(input);
      if (res.ok) {
        onNotify(
          res.synced
            ? `Đã thêm gói "${input.name}" và đồng bộ lên Firebase Firestore`
            : `Đã thêm gói "${input.name}" (đăng nhập Google Admin để đồng bộ lên Firestore)`,
        );
      } else if (res.error) {
        onNotify(`Lỗi lưu gói dự án: ${res.error}`);
      }
      return res;
    }

    const res = await admin.updateProject(projectFormState.project.id, input);
    if (res.ok) {
      onNotify(
        res.synced
          ? `Đã cập nhật gói "${input.name}" trên Firebase Firestore`
          : `Đã cập nhật gói "${input.name}" (cục bộ)`,
      );
    } else if (res.error) {
      onNotify(`Lỗi cập nhật gói dự án: ${res.error}`);
    }
    return res;
  };

  const handleSaveProjectImages = async (patch: {
    image?: string;
    panoramaImage?: string | null;
  }) => {
    if (!imageReplaceProject) return { ok: false, synced: false };
    const targetName = imageReplaceProject.name;
    const res = await admin.updateProjectImages(imageReplaceProject.id, patch);
    if (res.ok) {
      onNotify(
        res.synced
          ? `Đã thay ảnh gói "${targetName}" và đồng bộ lên Firestore`
          : `Đã thay ảnh gói "${targetName}" thành công`,
      );
    } else if (res.error) {
      onNotify(`Lỗi lưu ảnh mới: ${res.error}`);
    }
    return res;
  };

  const handleConfirmDeleteProject = async () => {
    if (!deleteProjectTarget) return { ok: false, synced: false };
    const targetName = deleteProjectTarget.project.name;
    const res = await admin.deleteProject(deleteProjectTarget.project.id);
    if (res.ok) {
      onNotify(
        res.synced
          ? `Đã xóa gói "${targetName}" khỏi Firebase Firestore`
          : `Đã xóa gói "${targetName}" khỏi danh mục`,
      );
    } else if (res.error) {
      onNotify(`Lỗi xóa gói dự án: ${res.error}`);
    }
    return res;
  };

  const handleSaveProjectSchedule = async (
    scheduledOpenAt: number,
    autoNotifyOnToggle: boolean,
  ) => {
    if (!scheduleTargetProject) return { ok: false, synced: false };
    const res = await admin.scheduleProjectOpen(
      scheduleTargetProject.id,
      scheduledOpenAt,
      autoNotifyOnToggle,
    );
    if (res.ok) {
      onNotify(
        `Đã hẹn mở gói "${scheduleTargetProject.name}" lúc ${formatScheduleShort(scheduledOpenAt)} (tự đóng sau 30 phút)`,
      );
    } else if (res.error) {
      onNotify(`Lỗi hẹn giờ: ${res.error}`);
    }
    return res;
  };

  const handleSendProjectNotification = async (payload: {
    title: string;
    body: string;
    eventType: Exclude<ProjectNotificationEventType, 'general'>;
    projectId: string;
    projectName: string;
    image?: string;
    sender: string;
  }) => {
    const res = await admin.sendOneWayMessage({
      kind: 'notification',
      targetUserId: 'all',
      title: payload.title,
      body: payload.body,
      sender: payload.sender,
      image: payload.image,
      eventType: payload.eventType,
      projectId: payload.projectId,
      projectName: payload.projectName,
    });
    if (res.ok) {
      onNotify(
        res.synced
          ? `Đã gửi thông báo "${payload.projectName}" kèm ảnh lên Firebase Firestore`
          : `Đã gửi thông báo "${payload.projectName}" tới app hội viên`,
      );
    } else if (res.error) {
      onNotify(`Lỗi gửi thông báo: ${res.error}`);
    }
    return res;
  };

  return (
    <div className="fixed inset-0 z-75 flex bg-[#f4f6f9] text-slate-900">
      {/* Sidebar trái cố định trên Desktop */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-5">
          <img
            src="/assets/aistudio/IMG_1947_2786c707.png"
            alt="Logo VinClub"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-8 w-10 shrink-0 rounded-lg border border-[#d8b394]/50 bg-[#fbf8f5] object-contain p-0.5"
          />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold tracking-tight text-slate-900">
              VinClub Admin
            </p>
            <p className="truncate text-[11px] text-slate-500">Quản trị hệ thống</p>
          </div>
        </div>

        <nav aria-label="Điều hướng quản trị" className="flex flex-1 flex-col gap-1 p-3">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            const badge =
              id === 'users' && pendingKycUsersCount > 0
                ? pendingKycUsersCount
                : id === 'approvals' && pendingApprovalsCount > 0
                  ? pendingApprovalsCount
                  : id === 'contracts' && activeContractsCount > 0
                    ? activeContractsCount
                    : id === 'cskh' && totalAdminUnreadCskh > 0
                      ? totalAdminUnreadCskh
                      : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[13.5px] font-medium transition ${
                  active
                    ? 'bg-[#d7f3f6] font-semibold text-[#083a56]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon size={18} strokeWidth={1.85} className="shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] leading-none font-bold text-white tabular-nums ${
                      id === 'contracts' ? 'bg-[#077d8e]' : 'bg-red-600'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3.5 text-[12px]">
          <p className="text-slate-500">Quản trị viên đang đăng nhập</p>
          <p className="mt-0.5 truncate font-semibold text-[#083a56]">
            {account.isFirebaseAdmin
              ? account.firebaseUser?.email ?? 'Admin Firebase'
              : 'leo1102 · Quản trị viên'}
          </p>
          {!account.isFirebaseAdmin && (
            <button
              type="button"
              disabled={connectingAdminGoogle}
              onClick={() => void handleConnectAdminGoogle()}
              className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[#077d8e]/30 bg-[#d7f3f6]/50 px-2.5 text-[11.5px] font-semibold text-[#083a56] transition hover:bg-[#d7f3f6] disabled:opacity-60"
            >
              <Cloud size={13.5} />
              <span className="truncate">
                {connectingAdminGoogle ? 'Đang kết nối...' : 'Kết nối Google đồng bộ Firebase'}
              </span>
            </button>
          )}
          <p className="mt-2.5 text-slate-500">Hội viên đang xem trên app</p>
          <p className="mt-0.5 truncate font-semibold text-slate-900">{activeUserInApp?.fullName}</p>
          <p className="truncate text-slate-500 tabular-nums">
            {activeUserInApp?.username} · {formatVnd(activeUserInApp?.points ?? 0)}
          </p>
          <div className="mt-3 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 text-[12.5px] font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <ArrowLeft size={14} />
              <span>Về ứng dụng hội viên</span>
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white text-[12.5px] font-semibold text-red-600 transition hover:bg-red-50"
              >
                <LogOut size={14} />
                <span>Đăng xuất</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Khung nội dung chính */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Quay lại ứng dụng hội viên"
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium text-slate-500">
                VinClub Admin / {activeTabLabel}
              </p>
              <h1 className="truncate text-[15.5px] font-bold text-slate-900 sm:text-[17px]">
                {activeTabLabel}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-[12px] text-slate-500 sm:inline tabular-nums">
              {account.isFirebaseAdmin ? 'Đồng bộ Firebase' : 'Phiên Quản trị'} · {admin.users.length} hội viên
            </span>
            {!account.isFirebaseAdmin && (
              <button
                type="button"
                disabled={connectingAdminGoogle}
                onClick={() => void handleConnectAdminGoogle()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#077d8e]/30 bg-[#d7f3f6]/55 px-2.5 text-[12px] font-semibold whitespace-nowrap text-[#083a56] transition hover:bg-[#d7f3f6] disabled:opacity-60 lg:hidden"
              >
                <Cloud size={14} />
                <span>Đồng bộ Cloud</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#077d8e] px-3 text-[12.5px] font-semibold whitespace-nowrap text-white transition hover:bg-[#083a56] active:scale-[0.98]"
            >
              <ArrowLeft size={14} className="hidden sm:inline" />
              <span>Về app hội viên</span>
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                aria-label="Đăng xuất quản trị viên"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-[12.5px] font-semibold whitespace-nowrap text-red-600 transition hover:bg-red-50 lg:hidden"
              >
                <LogOut size={14} />
              </button>
            )}
          </div>
        </header>

        {/* Tabs ngang trên Mobile/Tablet */}
        <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 lg:hidden">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            const badge =
              id === 'users' && pendingKycUsersCount > 0
                ? pendingKycUsersCount
                : id === 'approvals' && pendingApprovalsCount > 0
                  ? pendingApprovalsCount
                  : id === 'contracts' && activeContractsCount > 0
                    ? activeContractsCount
                    : id === 'cskh' && totalAdminUnreadCskh > 0
                      ? totalAdminUnreadCskh
                      : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold whitespace-nowrap transition ${
                  active
                    ? 'bg-[#077d8e] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon size={14} />
                <span>{label}</span>
                {badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums ${
                      active
                        ? 'bg-white text-[#077d8e]'
                        : id === 'contracts'
                          ? 'bg-[#077d8e] text-white'
                          : 'bg-red-600 text-white'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Nội dung chính */}
        <main className="no-scrollbar flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
            {/* Tab 0: Tổng quan hệ thống (Gọn gàng, KPI bấm trực tiếp) */}
            {tab === 'overview' && (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => setTab('users')}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#077d8e]/45 hover:bg-slate-50/50"
                  >
                    <p className="text-[12px] font-medium text-slate-500">Tổng hội viên</p>
                    <p className="mt-1 text-[22px] font-bold text-slate-900 tabular-nums">
                      {admin.users.length}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
                      {verifiedKycUsersCount} KYC · {pendingKycUsersCount} chờ duyệt
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('approvals')}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#077d8e]/45 hover:bg-slate-50/50"
                  >
                    <p className="text-[12px] font-medium text-slate-500">Tổng số dư khả dụng</p>
                    <p className="mt-1 truncate text-[19px] font-bold text-[#083a56] tabular-nums">
                      {formatVnd(totalAvailableBalanceAll)}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
                      {pendingApprovalsCount} lệnh nạp/rút chờ duyệt
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTab('contracts')}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#077d8e]/45 hover:bg-slate-50/50"
                  >
                    <p className="text-[12px] font-medium text-slate-500">Vốn dự án đang chạy</p>
                    <p className="mt-1 truncate text-[19px] font-bold text-emerald-700 tabular-nums">
                      {formatVnd(totalActivePrincipal)}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
                      {activeContractsCount} đang chạy · {settledContractsCount} tất toán
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (pendingApprovalsCount > 0) {
                        setApprovalStatusFilter('pending');
                        setTab('approvals');
                      } else if (pendingKycUsersCount > 0) {
                        setUserKycFilter('pending');
                        setTab('users');
                      } else if (totalAdminUnreadCskh > 0) {
                        setTab('cskh');
                      } else {
                        setTab('users');
                      }
                    }}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#077d8e]/45 hover:bg-slate-50/50"
                  >
                    <p className="text-[12px] font-medium text-slate-500">Cần xử lý ngay</p>
                    <p
                      className={`mt-1 text-[22px] font-bold tabular-nums ${
                        pendingKycUsersCount + pendingApprovalsCount + totalAdminUnreadCskh > 0
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {pendingKycUsersCount + pendingApprovalsCount + totalAdminUnreadCskh}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
                      {pendingApprovalsCount} nạp/rút · {pendingKycUsersCount} KYC · {totalAdminUnreadCskh} CSKH
                    </p>
                  </button>
                </div>

                {/* Biểu đồ phân tích dạng thu gọn (tránh rối mắt khi mới mở) */}
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setShowOverviewAnalytics((v) => !v)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
                  >
                    <div>
                      <h2 className="text-[14px] font-bold text-slate-900">
                        Biểu đồ phân tích dòng tiền & hạng thẻ
                      </h2>
                      <p className="text-[11.5px] text-slate-500">
                        {showOverviewAnalytics
                          ? 'Nhấn để thu gọn biểu đồ'
                          : `Nhấn để mở biểu đồ chi tiết · ${openProjectsCount} dự án đang mở`}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[12px] font-semibold text-slate-700">
                      {showOverviewAnalytics ? (
                        <>
                          <span>Thu gọn</span>
                          <ChevronUp size={14} />
                        </>
                      ) : (
                        <>
                          <span>Mở biểu đồ</span>
                          <ChevronDown size={14} />
                        </>
                      )}
                    </span>
                  </button>
                  {showOverviewAnalytics && (
                    <div className="border-t border-slate-200 p-4">
                      <AdminAnalyticsSection users={admin.users} />
                    </div>
                  )}
                </section>

                {/* Danh sách hội viên gần đây */}
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
                    <h2 className="text-[14px] font-bold text-slate-900">Hội viên gần đây</h2>
                    <button
                      type="button"
                      onClick={() => setTab('users')}
                      className="text-[12.5px] font-semibold whitespace-nowrap text-[#077d8e] hover:underline"
                    >
                      Quản lý tất cả ({admin.users.length})
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11.5px] font-semibold text-slate-500">
                          <th className="px-4 py-2.5">Hội viên</th>
                          <th className="px-4 py-2.5">Hạng thẻ</th>
                          <th className="px-4 py-2.5">Trạng thái</th>
                          <th className="px-4 py-2.5 text-right">Số dư khả dụng</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {admin.users.slice(0, 6).map((u) => {
                          const kycMeta = getKycLabel(u.kyc.status);
                          const effTier = getEffectiveUserTier(u);
                          const tierMeta = TIER_BADGE_META[effTier];
                          return (
                            <tr
                              key={u.id}
                              onClick={() => {
                                setTab('users');
                                openUserDetail(u);
                              }}
                              className="cursor-pointer transition-colors hover:bg-slate-50"
                            >
                              <td className="px-4 py-2.5">
                                <p className="font-semibold text-slate-900">{u.fullName}</p>
                                <p className="text-[11.5px] text-slate-500 tabular-nums">
                                  @{u.username} · {u.phone}
                                </p>
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${tierMeta.cls}`}
                                >
                                  {tierMeta.label} · {DAILY_INTEREST_RATES[effTier]}%
                                </span>
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`text-[12px] font-medium ${kycMeta.cls}`}>
                                    {kycMeta.text}
                                  </span>
                                  {u.accountLocked && (
                                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10.5px] font-bold text-red-700">
                                      Khóa TK
                                    </span>
                                  )}
                                  {u.withdrawLocked && (
                                    <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10.5px] font-bold text-orange-800">
                                      Khóa rút
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                                {formatVnd(u.availableBalance ?? u.points)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}

            {/* Tab 1: Quản lý Hội viên (Gọn gàng: Hạng thẻ, Khóa TK/Rút, Lãi 09:00, KYC) */}
            {tab === 'users' && (
              <>
                {/* Dải chốt lãi 09:00 gọn 1 hàng */}
                <section className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                      <CalendarClock size={16} className="shrink-0 text-[#077d8e]" />
                      <span className="font-bold text-slate-900">Lãi 09:00 hằng ngày</span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11.5px] font-semibold text-slate-700 tabular-nums">
                        {getVietnamTimeInfo(new Date(nowMs)).timeLabel} GMT+7
                      </span>
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11.5px] font-semibold text-emerald-700 tabular-nums">
                        Đang bật: {enabledDailyInterestCount}/{admin.users.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={interestBatchBusy || !account.isFirebaseAdmin}
                      onClick={handleRunDailyInterestBatch}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#083a56] px-3.5 text-[12px] font-semibold text-white transition hover:bg-[#077d8e] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Timer size={14} />
                      <span>{interestBatchBusy ? 'Đang chốt lãi...' : 'Chốt lãi 09:00 ngay'}</span>
                    </button>
                  </div>

                  {interestBatchSummary && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg bg-emerald-50/80 px-3 py-2 text-[12px] tabular-nums">
                      <span className="font-semibold text-emerald-800">
                        Đã cộng: {interestBatchSummary.creditedCount}/{interestBatchSummary.totalUsers} TK
                      </span>
                      <span className="text-slate-600">
                        Trước đó: {interestBatchSummary.alreadyProcessedCount} · Bỏ qua: {interestBatchSummary.skippedCount}
                      </span>
                      <span className="font-bold text-[#077d8e]">
                        Tổng lãi: +{formatVnd(interestBatchSummary.totalInterestPaid)}
                      </span>
                    </div>
                  )}
                </section>

                {/* Bảng danh sách hội viên với thanh lọc gọn 1 hàng */}
                <section className="rounded-xl border border-slate-200 bg-white">
                  <div className="flex flex-col gap-2.5 border-b border-slate-200 p-3.5 lg:flex-row lg:items-center">
                    <div className="relative min-w-0 flex-1">
                      <Search
                        size={15}
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Tìm họ tên, SĐT, username, CCCD..."
                        className="h-9.5 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-[13px] outline-none focus:border-[#077d8e] focus:bg-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:items-center">
                      <select
                        aria-label="Lọc theo hạng thẻ"
                        value={tierFilter}
                        onChange={(e) =>
                          setTierFilter(e.target.value as typeof tierFilter)
                        }
                        className="h-9.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] font-medium text-slate-700 outline-none focus:border-[#077d8e]"
                      >
                        <option value="all">Hạng: Tất cả</option>
                        <option value="diamond">Diamond (1,2%)</option>
                        <option value="platinum">Platinum (0,8%)</option>
                        <option value="gold">Gold (0,4%)</option>
                        <option value="member">Member (0,2%)</option>
                      </select>

                      <select
                        aria-label="Lọc theo trạng thái KYC"
                        value={userKycFilter}
                        onChange={(e) =>
                          setUserKycFilter(e.target.value as typeof userKycFilter)
                        }
                        className="h-9.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] font-medium text-slate-700 outline-none focus:border-[#077d8e]"
                      >
                        <option value="all">KYC: Tất cả</option>
                        <option value="pending">Chờ duyệt ({pendingKycUsersCount})</option>
                        <option value="verified">Đã định danh</option>
                        <option value="unverified">Chưa định danh</option>
                      </select>

                      <select
                        aria-label="Lọc theo lãi 09:00"
                        value={interestFilter}
                        onChange={(e) =>
                          setInterestFilter(e.target.value as typeof interestFilter)
                        }
                        className="h-9.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] font-medium text-slate-700 outline-none focus:border-[#077d8e]"
                      >
                        <option value="all">Lãi 09:00: Tất cả</option>
                        <option value="enabled">Đang bật ({enabledDailyInterestCount})</option>
                        <option value="disabled">Đang tắt</option>
                      </select>

                      <select
                        aria-label="Lọc theo trạng thái khóa"
                        value={lockFilter}
                        onChange={(e) =>
                          setLockFilter(e.target.value as typeof lockFilter)
                        }
                        className="h-9.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] font-medium text-slate-700 outline-none focus:border-[#077d8e]"
                      >
                        <option value="all">Khóa: Tất cả</option>
                        <option value="account_locked">Đang khóa tài khoản</option>
                        <option value="withdraw_locked">Đang khóa rút tiền</option>
                      </select>

                      {(userSearch ||
                        tierFilter !== 'all' ||
                        userKycFilter !== 'all' ||
                        interestFilter !== 'all' ||
                        lockFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserSearch('');
                            setTierFilter('all');
                            setUserKycFilter('all');
                            setInterestFilter('all');
                            setLockFilter('all');
                          }}
                          className="h-9.5 rounded-lg bg-slate-100 px-2.5 text-[12px] font-semibold text-slate-600 hover:bg-slate-200"
                        >
                          Đặt lại
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bảng người dùng (Desktop) */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11.5px] font-semibold text-slate-500">
                          <th className="px-4 py-2.5">Hội viên</th>
                          <th className="px-4 py-2.5">Hạng thẻ & Trạng thái</th>
                          <th className="px-4 py-2.5">Số dư (VNĐ)</th>
                          <th className="px-4 py-2.5">Lãi 09:00</th>
                          <th className="px-4 py-2.5 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredUsers.map((user) => {
                          const kyc = getKycLabel(user.kyc.status);
                          const effTier = getEffectiveUserTier(user);
                          const tierMeta = TIER_BADGE_META[effTier];
                          const interestOn = Boolean(user.dailyInterestEnabled);
                          const toggleBusy = interestToggleBusyId === user.id;
                          const dailyEst = computeDailyInterest(
                            user.points,
                            user.tierLockedByAdmin ? user.tier : null,
                          );
                          const defaultCard =
                            user.cards.find((c) => c.isDefault) ?? user.cards[0] ?? null;
                          return (
                            <tr key={user.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <p className="font-semibold text-slate-900">{user.fullName}</p>
                                <p className="text-[11.5px] text-slate-500 tabular-nums">
                                  @{user.username} · {user.phone}
                                </p>
                                {defaultCard && (
                                  <button
                                    type="button"
                                    onClick={() => openUserDetail(user, 'profile')}
                                    title="Xem đầy đủ thông tin thẻ ngân hàng"
                                    className="mt-1 inline-flex max-w-full items-center gap-1 rounded-md bg-cyan-50 px-1.5 py-0.5 text-[11px] font-semibold text-[#083a56] ring-1 ring-cyan-200/80 transition hover:bg-cyan-100"
                                  >
                                    <CreditCard size={11} className="shrink-0 text-[#077d8e]" />
                                    <span className="truncate tabular-nums">
                                      {defaultCard.bank} ·{' '}
                                      {defaultCard.accountNumber
                                        ? formatBankAccountNumber(defaultCard.accountNumber)
                                        : `•••• ${defaultCard.last4}`}
                                      {user.cards.length > 1 ? ` (+${user.cards.length - 1})` : ''}
                                    </span>
                                  </button>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${tierMeta.cls}`}
                                  >
                                    {tierMeta.label} · {dailyEst.rate}%
                                    {user.tierLockedByAdmin && (
                                      <span className="text-[9.5px] opacity-75">(Gán)</span>
                                    )}
                                  </span>
                                  <span className={`text-[11.5px] font-semibold ${kyc.cls}`}>
                                    {kyc.text}
                                  </span>
                                  {user.accountLocked && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.5 text-[10.5px] font-bold text-red-700">
                                      <Lock size={10} />
                                      Khóa TK
                                    </span>
                                  )}
                                  {user.withdrawLocked && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-orange-100 px-1.5 py-0.5 text-[10.5px] font-bold text-orange-800">
                                      <Ban size={10} />
                                      Khóa rút
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-3 tabular-nums">
                                <p className="font-bold text-[#077d8e]">{formatVnd(user.points)}</p>
                                {computeLockedProjectBalance(user.investments) > 0 && (
                                  <p className="text-[11px] text-slate-500">
                                    Gói: {formatVnd(computeLockedProjectBalance(user.investments))}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={interestOn}
                                    aria-label={`Bật hoặc tắt tự động tính lãi 09:00 cho ${user.fullName}`}
                                    disabled={toggleBusy}
                                    onClick={() => void handleToggleDailyInterest(user)}
                                    className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                                      interestOn ? 'bg-emerald-600' : 'bg-slate-300'
                                    }`}
                                  >
                                    <span
                                      className={`inline-block size-4 transform rounded-full bg-white shadow transition-transform ${
                                        interestOn ? 'translate-x-5' : 'translate-x-0.75'
                                      }`}
                                    />
                                  </button>
                                  <span className="text-[11.5px] text-slate-600 tabular-nums">
                                    {interestOn ? `+${formatVnd(dailyEst.amount)}` : 'Tắt'}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenAdjust(user, 'add')}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Coins size={13} className="text-[#077d8e]" />
                                    <span>+/- VNĐ</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openUserDetail(user)}
                                    className="relative inline-flex h-8 items-center gap-1 rounded-lg bg-[#077d8e] px-3 text-[12px] font-semibold text-white hover:bg-[#083a56]"
                                  >
                                    <span>Quản lý</span>
                                    {user.kyc.status === 'pending' && (
                                      <span
                                        aria-label="Có hồ sơ KYC chờ duyệt"
                                        className="size-2 rounded-full bg-amber-300"
                                      />
                                    )}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Danh sách người dùng (Mobile) */}
                  <ul className="divide-y divide-slate-200 md:hidden">
                    {filteredUsers.map((user) => {
                      const kyc = getKycLabel(user.kyc.status);
                      const effTier = getEffectiveUserTier(user);
                      const tierMeta = TIER_BADGE_META[effTier];
                      const interestOn = Boolean(user.dailyInterestEnabled);
                      const toggleBusy = interestToggleBusyId === user.id;
                      const dailyEst = computeDailyInterest(
                        user.points,
                        user.tierLockedByAdmin ? user.tier : null,
                      );
                      const defaultCard =
                        user.cards.find((c) => c.isDefault) ?? user.cards[0] ?? null;
                      return (
                        <li key={user.id} className="flex flex-col gap-2 p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-bold text-slate-900">
                                {user.fullName}
                              </p>
                              <p className="text-[12px] text-slate-500 tabular-nums">
                                @{user.username} · {user.phone}
                              </p>
                              {defaultCard && (
                                <button
                                  type="button"
                                  onClick={() => openUserDetail(user, 'profile')}
                                  className="mt-1 inline-flex max-w-full items-center gap-1 rounded-md bg-cyan-50 px-1.5 py-0.5 text-[11px] font-semibold text-[#083a56] ring-1 ring-cyan-200/80"
                                >
                                  <CreditCard size={11} className="shrink-0 text-[#077d8e]" />
                                  <span className="truncate tabular-nums">
                                    {defaultCard.bank} ·{' '}
                                    {defaultCard.accountNumber
                                      ? formatBankAccountNumber(defaultCard.accountNumber)
                                      : `•••• ${defaultCard.last4}`}
                                    {user.cards.length > 1 ? ` (+${user.cards.length - 1})` : ''}
                                  </span>
                                </button>
                              )}
                            </div>
                            <span className="shrink-0 text-[13.5px] font-bold text-[#077d8e] tabular-nums">
                              {formatVnd(user.points)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className={`rounded-md px-2 py-0.5 font-bold ${tierMeta.cls}`}>
                              {tierMeta.label} · {dailyEst.rate}%
                            </span>
                            <span className={`font-semibold ${kyc.cls}`}>{kyc.text}</span>
                            {user.accountLocked && (
                              <span className="rounded bg-red-100 px-1.5 py-0.5 font-bold text-red-700">
                                Khóa TK
                              </span>
                            )}
                            {user.withdrawLocked && (
                              <span className="rounded bg-orange-100 px-1.5 py-0.5 font-bold text-orange-800">
                                Khóa rút
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={interestOn}
                                aria-label={`Bật hoặc tắt lãi 09:00 cho ${user.fullName}`}
                                disabled={toggleBusy}
                                onClick={() => void handleToggleDailyInterest(user)}
                                className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                                  interestOn ? 'bg-emerald-600' : 'bg-slate-300'
                                }`}
                              >
                                <span
                                  className={`inline-block size-4 transform rounded-full bg-white shadow transition-transform ${
                                    interestOn ? 'translate-x-5' : 'translate-x-0.75'
                                  }`}
                                />
                              </button>
                              <span className="text-[11.5px] text-slate-600 tabular-nums">
                                {interestOn
                                  ? `09:00 +${formatVnd(dailyEst.amount)}`
                                  : 'Lãi 09:00: Tắt'}
                              </span>
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenAdjust(user, 'add')}
                                className="h-8 rounded-lg border border-slate-200 px-2.5 text-[12px] font-semibold text-slate-700"
                              >
                                +/- VNĐ
                              </button>
                              <button
                                type="button"
                                onClick={() => openUserDetail(user)}
                                className="h-8 rounded-lg bg-[#077d8e] px-2.5 text-[12px] font-semibold text-white"
                              >
                                Quản lý
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {filteredUsers.length === 0 && (
                    <p className="p-8 text-center text-[13.5px] text-slate-500">
                      Không tìm thấy tài khoản hội viên phù hợp.
                    </p>
                  )}
                </section>
              </>
            )}

            {/* TAB 2: PHÊ DUYỆT NẠP & RÚT TIỀN VNĐ */}
            {tab === 'approvals' && (
              <section className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'pending', label: `Chờ duyệt (${pendingApprovalsCount})` },
                        { id: 'processed', label: 'Đã xử lý' },
                        { id: 'all', label: 'Tất cả' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setApprovalStatusFilter(s.id)}
                        className={`h-9 rounded-lg px-3 text-[12.5px] font-semibold transition ${
                          approvalStatusFilter === s.id
                            ? 'bg-[#077d8e] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'Nạp & Rút' },
                        { id: 'deposit', label: 'Nạp tiền' },
                        { id: 'withdraw', label: 'Rút tiền' },
                      ] as const
                    ).map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => setApprovalKindFilter(k.id)}
                        className={`h-9 rounded-lg px-3 text-[12.5px] font-semibold transition ${
                          approvalKindFilter === k.id
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {k.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredApprovals.length > 0 ? (
                  <ul className="divide-y divide-slate-200">
                    {filteredApprovals.map(({ user, entry }) => {
                      const isDeposit = entry.kind === 'deposit';
                      const vnd = entry.vndAmount ?? Math.abs(entry.points);
                      const isPending = entry.status === 'pending';
                      const isDone = entry.status === 'completed';
                      const withdrawCard = !isDeposit
                        ? findWithdrawCard(user.cards, entry.channel)
                        : null;

                      return (
                        <li
                          key={`${user.id}-${entry.id}`}
                          className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[12px]">
                              <span
                                className={`font-bold ${
                                  isDeposit ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                {isDeposit ? 'NẠP TIỀN' : 'RÚT TIỀN'}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="font-semibold text-slate-700 tabular-nums">
                                {entry.txCode ?? entry.id}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-500 tabular-nums">
                                {entry.time ?? '--:--'} {formatDate(entry.date)}
                              </span>
                            </div>

                            <p className="text-[14px] font-bold text-slate-900">
                              {user.fullName}{' '}
                              <span className="font-normal text-slate-500 tabular-nums">
                                ({user.phone} · Số dư: {formatVnd(user.points)})
                              </span>
                            </p>

                            <p className="text-[12.5px] text-slate-600">
                              {entry.channel ? `${entry.channel} · ` : ''}
                              {entry.note || entry.title}
                            </p>

                            {!isDeposit && withdrawCard && (
                              <div className="mt-1.5 rounded-xl border border-cyan-200/80 bg-cyan-50/70 px-3 py-2 text-[12px] text-slate-800">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-bold text-[#083a56]">
                                      {withdrawCard.bank}
                                      {withdrawCard.bankCode ? ` (${withdrawCard.bankCode})` : ''}
                                      <span className="ml-1.5 font-normal text-slate-600">
                                        · {withdrawCard.type}
                                      </span>
                                    </p>
                                    {withdrawCard.bankFullName && (
                                      <p className="truncate text-[11px] text-slate-500">
                                        {withdrawCard.bankFullName}
                                        {withdrawCard.bankBin ? ` · BIN ${withdrawCard.bankBin}` : ''}
                                      </p>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => openUserDetail(user, 'profile')}
                                    className="text-[11px] font-semibold text-[#077d8e] hover:underline"
                                  >
                                    Xem tất cả thẻ ({user.cards.length})
                                  </button>
                                </div>
                                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                                  <span className="inline-flex items-center gap-1.5">
                                    <span className="text-slate-500">STK / Số thẻ:</span>
                                    <strong className="font-mono text-[12.5px] tracking-wide text-slate-900 tabular-nums">
                                      {withdrawCard.accountNumber
                                        ? formatBankAccountNumber(withdrawCard.accountNumber)
                                        : `•••• ${withdrawCard.last4}`}
                                    </strong>
                                    {withdrawCard.accountNumber && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopyBankValue(
                                            'số tài khoản',
                                            withdrawCard.accountNumber!,
                                          )
                                        }
                                        className="inline-flex h-6 items-center gap-1 rounded-md bg-white px-2 text-[11px] font-semibold text-[#077d8e] ring-1 ring-cyan-200 hover:bg-cyan-100"
                                      >
                                        <Copy size={11} />
                                        <span>Sao chép</span>
                                      </button>
                                    )}
                                  </span>
                                  {withdrawCard.holderName && (
                                    <span className="inline-flex items-center gap-1.5">
                                      <span className="text-slate-500">Chủ TK:</span>
                                      <strong className="uppercase text-slate-900">
                                        {withdrawCard.holderName}
                                      </strong>
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}

                            {isDeposit && (
                              <div className="pt-1">
                                {entry.receiptImage ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setImageLightbox({
                                        url: entry.receiptImage!,
                                        title: `Biên lai giao dịch ${entry.txCode ?? entry.id}`,
                                        subtitle: `${user.fullName} · +${formatVnd(vnd)}`,
                                      })
                                    }
                                    className="inline-flex items-center gap-2 rounded-lg border border-[#077d8e]/30 bg-[#d7f3f6]/45 p-1 pr-2.5 text-[12px] font-semibold text-[#083a56] transition hover:bg-[#d7f3f6]"
                                  >
                                    <img
                                      src={entry.receiptImage}
                                      alt={`Biên lai ${entry.txCode ?? entry.id}`}
                                      className="h-9 w-9 rounded object-cover"
                                    />
                                    <Receipt size={13} className="text-[#077d8e]" />
                                    <span>Xem ảnh biên lai</span>
                                  </button>
                                ) : (
                                  <span className="text-[11.5px] text-slate-400">
                                    Không đính kèm ảnh biên lai
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                            <div className="text-left sm:text-right tabular-nums">
                              <p
                                className={`text-[15.5px] font-bold ${
                                  isDeposit ? 'text-emerald-700' : 'text-slate-900'
                                }`}
                              >
                                {isDeposit ? '+' : '-'}
                                {formatVnd(vnd)}
                              </p>
                            </div>

                            {isPending ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRejectTarget({ userId: user.id, entry, userName: user.fullName })
                                  }
                                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 text-[12.5px] font-semibold text-red-700 transition hover:bg-red-100"
                                >
                                  <XCircle size={15} />
                                  <span>Từ chối</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApproveRequest(user, entry)}
                                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-emerald-700"
                                >
                                  <Check size={15} />
                                  <span>Phê duyệt</span>
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`text-[12.5px] font-semibold ${
                                  isDone ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {isDone ? 'Đã phê duyệt' : 'Đã từ chối'}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="p-10 text-center text-[13.5px] text-slate-500">
                    Không có yêu cầu tích lũy hoặc quy đổi nào trong mục này.
                  </p>
                )}
              </section>
            )}

            {/* TAB 2B: QUẢN LÝ HỢP ĐỒNG ĐẦU TƯ & TẤT TOÁN */}
            {tab === 'contracts' && (
              <section className="flex flex-col gap-3.5">
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12.5px] tabular-nums">
                      <span>
                        Đang chạy:{' '}
                        <strong className="text-[#077d8e]">{activeContractsCount} HĐ</strong> (
                        {formatVnd(totalActivePrincipal)})
                      </span>
                      <span>
                        Đã tất toán:{' '}
                        <strong className="text-emerald-700">{settledContractsCount} HĐ</strong> (
                        {formatVnd(totalSettledPayout)})
                      </span>
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Đối soát GMT+7: {getVietnamTimeInfo(new Date(nowMs)).dateKey}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={autoContractBusy}
                      onClick={() => void handleRunAutoContractPayouts()}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 text-[12px] font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Timer size={14} />
                      <span>
                        {autoContractBusy ? 'Đang kiểm tra...' : 'Trả lãi đến hạn ngay'}
                      </span>
                    </button>
                  </div>

                  {autoContractSummary && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg bg-emerald-50/80 px-3 py-2 text-[12px] tabular-nums">
                      <span>
                        Đã kiểm tra: <strong>{autoContractSummary.checkedCount} HĐ</strong>
                      </span>
                      <span className="font-semibold text-emerald-800">
                        Tự động trả: {autoContractSummary.settledCount} HĐ
                      </span>
                      <span className="font-bold text-[#077d8e]">
                        Cộng ví: +{formatVnd(autoContractSummary.totalPayout)}
                      </span>
                    </div>
                  )}
                </div>

                <section className="rounded-xl border border-slate-200 bg-white">
                  <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1 sm:max-w-sm">
                      <Search
                        size={16}
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        value={contractSearch}
                        onChange={(e) => setContractSearch(e.target.value)}
                        placeholder="Tìm mã HĐ, mã ĐS, dự án, tên hoặc SĐT..."
                        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-[13.5px] outline-none focus:border-[#077d8e] focus:bg-white"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: `Tất cả (${allContracts.length})` },
                          { id: 'active', label: `Đang chạy (${activeContractsCount})` },
                          { id: 'completed', label: `Đã tất toán (${settledContractsCount})` },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setContractStatusFilter(st.id)}
                          className={`h-9 rounded-lg px-3 text-[12.5px] font-semibold transition ${
                            contractStatusFilter === st.id
                              ? 'bg-[#077d8e] text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredContracts.length > 0 ? (
                    <ul className="divide-y divide-slate-200">
                      {filteredContracts.map(({ user, inv }) => {
                        const isSettled = inv.status === 'completed';
                        const sched = computeContractSchedule(inv, new Date(nowMs));
                        const totalPayoutVnd = sched.totalMaturityPayout;
                        const creditVnd = Math.max(1, Math.round(totalPayoutVnd));

                        return (
                          <li
                            key={`${user.id}-${inv.id}`}
                            className="flex flex-col justify-between gap-3 p-4 lg:flex-row lg:items-center"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                                <span
                                  className={`rounded-md px-2 py-0.5 font-bold ${
                                    isSettled
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : sched.isMatured
                                        ? 'bg-sky-50 text-sky-800'
                                        : 'bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {isSettled
                                    ? 'ĐÃ TẤT TOÁN'
                                    : sched.isMatured
                                      ? 'ĐÃ ĐẾN HẠN TRẢ'
                                      : `ĐANG CHẠY (${sched.elapsedDays}/${sched.durationDays} NGÀY)`}
                                </span>
                                <span className="font-bold text-[#083a56] tabular-nums">
                                  {inv.contractCode}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-500 tabular-nums">
                                  ĐS: {inv.reconciliationCode}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="font-semibold text-[#077d8e]">{inv.brand}</span>
                              </div>

                              <p className="text-[14px] font-bold text-slate-900">
                                {inv.projectName}
                              </p>

                              <p className="text-[12.5px] text-slate-600 tabular-nums">
                                Hội viên: <strong className="text-slate-900">{user.fullName}</strong>{' '}
                                ({user.phone}) · Kỳ hạn {inv.durationText} ({formatDate(inv.startDate)}{' '}
                                → {formatDate(inv.maturityDate)})
                                {!isSettled && (
                                  <>
                                    {' '}
                                    · Lãi tạm tính theo HĐ:{' '}
                                    <strong className="text-emerald-700">
                                      +{formatVnd(sched.accruedProfitSoFar)}
                                    </strong>
                                  </>
                                )}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
                              <div className="text-left lg:text-right tabular-nums">
                                <p className="text-[12.5px] text-slate-600">
                                  Gốc: <strong className="text-slate-900">{formatVnd(inv.amount)}</strong>{' '}
                                  · Lãi ({inv.profitRateStr}):{' '}
                                  <strong className="text-emerald-700">
                                    +{formatVnd(inv.expectedProfit)}
                                  </strong>
                                </p>
                                <p className="text-[14px] font-bold text-[#077d8e]">
                                  Tổng nhận: {formatVnd(totalPayoutVnd)}
                                </p>
                              </div>

                              {isSettled ? (
                                <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-[12.5px] font-semibold text-emerald-700">
                                  <CheckCircle2 size={15} />
                                  <span>Đã tất toán</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSettleTarget({ user, inv, creditVnd, totalPayoutVnd })
                                  }
                                  className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-[#077d8e] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#083a56]"
                                >
                                  <CheckCircle2 size={15} />
                                  <span>Tất toán sớm (+{formatVnd(creditVnd)})</span>
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="p-10 text-center text-[13.5px] text-slate-500">
                      Không có hợp đồng đầu tư nào phù hợp bộ lọc.
                    </p>
                  )}
                </section>
              </section>
            )}

            {/* TAB 3: QUẢN LÝ CRUD & THAY ẢNH GÓI DỰ ÁN ĐẦU TƯ (ĐỒNG BỘ FIRESTORE) */}
            {tab === 'projects' && (
              <section className="flex flex-col gap-4">
                {!account.isFirebaseAdmin && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#077d8e]/25 bg-[#d7f3f6]/55 px-4 py-3 text-[12.5px] text-[#083a56]">
                    <div className="flex items-center gap-2">
                      <Cloud size={16} className="shrink-0 text-[#077d8e]" />
                      <span>
                        Đăng nhập Google Admin để mọi thay đổi (thêm, sửa, thay ảnh, xóa gói) được
                        đồng bộ trực tiếp lên Firebase Firestore.
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={connectingAdminGoogle}
                      onClick={() => void handleConnectAdminGoogle()}
                      className="h-8.5 shrink-0 rounded-lg bg-[#083a56] px-3 text-[12px] font-semibold text-white transition hover:bg-[#077d8e] disabled:opacity-60"
                    >
                      {connectingAdminGoogle ? 'Đang kết nối...' : 'Kết nối Google Admin'}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="flex flex-wrap gap-1.5">
                    {(['Tất cả', 'Vinhomes', 'VinFast', 'Vinpearl', 'Quỹ VinGroup'] as const).map((brand) => (
                      <button
                        key={brand}
                        type="button"
                        onClick={() => setProjectBrandFilter(brand)}
                        className={`h-9 rounded-lg px-3.5 text-[12.5px] font-semibold transition ${
                          projectBrandFilter === brand
                            ? 'bg-[#077d8e] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {brand}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="text-[12.5px] text-slate-500 tabular-nums">
                      Đang mở: <strong className="text-slate-900">{openProjectsCount}</strong> /{' '}
                      {admin.projects.length} gói
                      {scheduledProjectsCount > 0 && (
                        <span className="ml-1.5 font-semibold text-[#077d8e]">
                          · {scheduledProjectsCount} hẹn giờ
                        </span>
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setNotifyModalState({
                          project: admin.projects[0] ?? null,
                          eventType: 'project_open',
                        })
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#077d8e]/35 bg-[#d7f3f6]/60 px-3 text-[12.5px] font-semibold text-[#083a56] transition hover:bg-[#d7f3f6]"
                    >
                      <BellRing size={14} className="text-[#077d8e]" />
                      <span>Thông báo dự án</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setProjectFormState({ mode: 'create' })}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#077d8e] px-3.5 text-[12.5px] font-semibold text-white transition hover:bg-[#083a56] active:scale-[0.98]"
                    >
                      <Plus size={15} />
                      <span>Thêm gói</span>
                    </button>
                  </div>
                </div>

                {filteredProjects.length > 0 ? (
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    {filteredProjects.map((project) => {
                      const timing = getEffectiveProjectTiming(project, nowMs);
                      const isOpen = timing.isEffectivelyOpen;
                      const isUrgentClose =
                        timing.remainingOpenMs !== null && timing.remainingOpenMs <= 5 * 60 * 1000;
                      const projectInvs = admin.users.flatMap((u) =>
                        u.investments.filter((inv) => inv.projectId === project.id),
                      );
                      const totalProjectAmount = projectInvs.reduce((s, i) => s + i.amount, 0);

                      return (
                        <article
                          key={project.id}
                          className={`flex flex-col justify-between gap-3 rounded-xl border bg-white p-4 transition ${
                            isOpen
                              ? 'border-slate-200'
                              : timing.isPendingScheduledOpen
                                ? 'border-[#077d8e]/40 bg-[#f2fbfc]'
                                : 'border-red-200 bg-red-50/30'
                          }`}
                        >
                          <div className="flex gap-3">
                            <div className="relative h-22 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                              <img
                                src={project.image}
                                alt={project.name}
                                className={`h-full w-full object-cover ${
                                  isOpen ? '' : 'grayscale opacity-75'
                                }`}
                              />
                              {project.panoramaImage && (
                                <span className="absolute bottom-1 left-1 rounded bg-[#083a56]/85 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                                  360°
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="text-[11.5px] font-semibold text-[#077d8e]">
                                {project.brand} · {project.location}
                                {project.scaleText ? ` · ${project.scaleText}` : ''}
                              </p>
                              <h3 className="mt-0.5 line-clamp-2 text-[14.5px] leading-snug font-bold text-slate-900">
                                {project.name}
                              </h3>
                              <p className="mt-1 text-[12px] text-slate-600 tabular-nums">
                                Lợi nhuận <strong className="text-[#077d8e]">{project.profitRate}</strong> · Kỳ hạn{' '}
                                <strong>{project.durationText}</strong> · Tối thiểu{' '}
                                <strong>{project.minInvestmentText} đ</strong>
                              </p>
                              {project.description && (
                                <p className="mt-1 line-clamp-1 text-[11.5px] text-slate-500">
                                  {project.description}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Dải trạng thái đếm ngược 30 phút / lịch hẹn mở */}
                          {(isOpen && timing.remainingOpenMs !== null) ||
                          timing.isPendingScheduledOpen ? (
                            <div
                              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[12px] ${
                                timing.isPendingScheduledOpen
                                  ? 'border-[#077d8e]/30 bg-[#d7f3f6]/55 text-[#083a56]'
                                  : isUrgentClose
                                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                                    : 'border-emerald-200 bg-emerald-50/80 text-emerald-900'
                              }`}
                            >
                              {timing.isPendingScheduledOpen && project.scheduledOpenAt ? (
                                <>
                                  <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                                    <CalendarClock size={14} className="shrink-0 text-[#077d8e]" />
                                    <span>
                                      Hẹn mở {formatScheduleShort(project.scheduledOpenAt)} (còn{' '}
                                      <strong>
                                        {formatCountdownMmSs(timing.remainingUntilOpenMs ?? 0)}
                                      </strong>
                                      )
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await admin.cancelProjectSchedule(project.id);
                                      if (res.ok) {
                                        onNotify(`Đã hủy lịch hẹn mở gói ${project.name}`);
                                      } else if (res.error) {
                                        onNotify(res.error);
                                      }
                                    }}
                                    className="rounded-md border border-red-200 bg-white px-2 py-0.5 text-[11px] font-bold text-red-700 hover:bg-red-50"
                                  >
                                    Hủy lịch
                                  </button>
                                </>
                              ) : (
                                <>
                                  <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                                    <Timer
                                      size={14}
                                      className={
                                        isUrgentClose ? 'text-amber-700' : 'text-emerald-700'
                                      }
                                    />
                                    <span>
                                      Tự động đóng sau:{' '}
                                      <strong className="text-[13px]">
                                        {formatCountdownMmSs(timing.remainingOpenMs ?? 0)}
                                      </strong>
                                    </span>
                                  </span>
                                  {timing.effectiveAutoCloseAt && (
                                    <span className="text-[11px] opacity-80 tabular-nums">
                                      Đóng lúc {formatScheduleShort(timing.effectiveAutoCloseAt)}
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          ) : null}

                          {/* Thanh tùy chọn tự động thông báo kèm ảnh */}
                          <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-500">
                            <label className="inline-flex cursor-pointer items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={project.autoNotifyOnToggle !== false}
                                onChange={(e) => {
                                  void admin.setProjectAutoNotify(project.id, e.target.checked);
                                }}
                                className="size-3.5 accent-[#077d8e]"
                              />
                              <span>Tự động gửi thông báo kèm ảnh khi mở / tự đóng 30p</span>
                            </label>
                            <span className="shrink-0 tabular-nums">
                              {projectInvs.length} HĐ
                              {totalProjectAmount > 0 ? ` · ${formatVnd(totalProjectAmount)}` : ''}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setImageReplaceProject(project)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#077d8e]/30 bg-[#d7f3f6]/50 px-2.5 text-[12px] font-semibold text-[#083a56] transition hover:bg-[#d7f3f6]"
                              >
                                <Camera size={13} className="text-[#077d8e]" />
                                <span>Thay ảnh</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setNotifyModalState({
                                    project,
                                    eventType: isOpen ? 'project_closing_soon' : 'project_open',
                                  })
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-slate-700 transition hover:bg-slate-50"
                              >
                                <Bell size={13} className="text-[#077d8e]" />
                                <span>Thông báo</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setProjectFormState({ mode: 'edit', project })}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-slate-700 transition hover:bg-slate-50"
                              >
                                <Pencil size={13} />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteProjectTarget({
                                    project,
                                    contractCount: projectInvs.length,
                                    totalAmount: totalProjectAmount,
                                  })
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-2.5 text-[12px] font-semibold text-red-700 transition hover:bg-red-100"
                              >
                                <Trash2 size={13} />
                                <span>Xóa</span>
                              </button>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setScheduleTargetProject(project)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#077d8e]/40 bg-white px-2.5 text-[12px] font-semibold text-[#077d8e] transition hover:bg-[#d7f3f6]/50"
                              >
                                <Clock size={13} />
                                <span>
                                  {timing.isPendingScheduledOpen ? 'Đổi giờ' : 'Hẹn giờ mở'}
                                </span>
                              </button>
                              <span
                                className={`text-[12px] font-semibold ${
                                  isOpen ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {isOpen ? 'Đang mở' : 'Tạm đóng'}
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={isOpen}
                                aria-label={`${isOpen ? 'Đóng' : 'Mở'} gói ${project.name}`}
                                onClick={async () => {
                                  const res = await admin.toggleProjectStatus(project.id, !isOpen);
                                  if (!res.ok) {
                                    onNotify(res.error || 'Không thể đổi trạng thái gói dự án');
                                    return;
                                  }
                                  onNotify(
                                    !isOpen
                                      ? `Đã mở gói ${project.name} (tự động đóng sau 30 phút)`
                                      : `Đã tạm đóng gói ${project.name}`,
                                  );
                                }}
                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                                  isOpen ? 'bg-emerald-600' : 'bg-slate-300'
                                }`}
                              >
                                <span
                                  className={`inline-block size-4.5 rounded-full bg-white shadow-xs transition-transform ${
                                    isOpen ? 'translate-x-5.5' : 'translate-x-1'
                                  }`}
                                />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                    <p className="text-[14px] font-semibold text-slate-800">
                      Chưa có gói dự án nào trong danh mục này.
                    </p>
                    <p className="mt-1 text-[12.5px] text-slate-500">
                      Nhấn "+ Thêm gói" để tạo mới và đồng bộ trực tiếp lên ứng dụng hội viên.
                    </p>
                    <button
                      type="button"
                      onClick={() => setProjectFormState({ mode: 'create' })}
                      className="mt-4 inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-[#077d8e] px-4 text-[13px] font-semibold text-white transition hover:bg-[#083a56]"
                    >
                      <Plus size={15} />
                      <span>Thêm gói dự án mới</span>
                    </button>
                  </div>
                )}

                {/* Nhật ký thông báo đóng/mở dự án đã gửi */}
                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                    <div>
                      <h3 className="text-[14px] font-bold text-slate-900">
                        Nhật ký thông báo đóng / mở dự án ({projectNotificationLogs.length})
                      </h3>
                      <p className="text-[11.5px] text-slate-500">
                        Gồm cả thông báo tự động khi mở / tự đóng 30 phút và thông báo Admin soạn
                        gửi kèm ảnh
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setNotifyModalState({
                          project: admin.projects[0] ?? null,
                          eventType: 'project_open',
                        })
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#077d8e] px-3 text-[12px] font-semibold text-white hover:bg-[#083a56]"
                    >
                      <Send size={13} />
                      <span>Soạn thông báo mới</span>
                    </button>
                  </div>

                  {projectNotificationLogs.length > 0 ? (
                    <ul className="divide-y divide-slate-200">
                      {projectNotificationLogs.slice(0, 10).map((dm) => {
                        const evMeta = PROJECT_EVENT_META[dm.eventType ?? 'general'];
                        return (
                          <li key={dm.id} className="flex items-start gap-3 p-3.5">
                            {dm.image && (
                              <img
                                src={dm.image}
                                alt={dm.title}
                                className="h-14 w-24 shrink-0 rounded-lg border border-slate-200 object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span
                                  className={`rounded border px-1.5 py-0.5 font-bold ${evMeta.badgeBg} ${evMeta.badgeText} ${evMeta.borderColor}`}
                                >
                                  {evMeta.label}
                                </span>
                                {dm.projectName && (
                                  <span className="truncate font-semibold text-[#083a56]">
                                    {dm.projectName}
                                  </span>
                                )}
                                <span className="ml-auto text-slate-400 tabular-nums">
                                  {dm.time} · {formatDate(dm.date)}
                                </span>
                              </div>
                              <p className="mt-1 text-[13px] font-bold text-slate-900">
                                {dm.title}
                              </p>
                              <p className="mt-0.5 line-clamp-2 text-[12px] text-slate-600">
                                {dm.body}
                              </p>
                              <p className="mt-1 text-[11px] text-slate-400 tabular-nums">
                                Tới: {dm.targetUserName ?? 'Toàn bộ hội viên'} · Đã đọc:{' '}
                                {dm.readByUserIds.length}/{admin.users.length}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="p-6 text-center text-[12.5px] text-slate-500">
                      Chưa có thông báo đóng/mở dự án nào được gửi. Khi mở gói hoặc bấm &ldquo;Thông
                      báo dự án&rdquo;, nhật ký sẽ xuất hiện tại đây.
                    </p>
                  )}
                </section>
              </section>
            )}

            {/* TAB 4: NHẮN TIN TRỰC TIẾP VỚI KHÁCH HÀNG QUA CSKH THEO THỜI GIAN THỰC */}
            {tab === 'cskh' && (
              <section className="grid h-[calc(100dvh-11rem)] min-h-[460px] grid-cols-1 overflow-hidden rounded-xl border border-slate-200 bg-white md:grid-cols-[280px_1fr]">
                {/* Cột trái: Danh sách khách hàng */}
                <div className="flex flex-col border-b border-slate-200 md:border-r md:border-b-0">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5 text-[12.5px] font-bold text-slate-600">
                    <span>Khách hàng CSKH ({cskhThreads.length})</span>
                    <button
                      type="button"
                      onClick={() => setCskhOnlyUnread((v) => !v)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                        cskhOnlyUnread
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Chưa đọc ({totalAdminUnreadCskh})
                    </button>
                  </div>
                  <ul className="no-scrollbar flex max-h-40 divide-x divide-slate-200 overflow-x-auto md:max-h-none md:flex-1 md:flex-col md:divide-x-0 md:divide-y md:overflow-y-auto">
                    {(cskhOnlyUnread ? cskhThreads.filter((t) => t.unread > 0) : cskhThreads).map(({ user, last, unread }) => {
                      const active = selectedCskhUser?.id === user.id;
                      return (
                        <li key={user.id} className="shrink-0 md:shrink">
                          <button
                            type="button"
                            onClick={() => {
                              setCskhUserId(user.id);
                              admin.markAdminThreadRead(user.id);
                            }}
                            className={`flex w-56 items-start justify-between gap-2 px-3.5 py-3 text-left transition md:w-full ${
                              active ? 'bg-[#d7f3f6]' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13px] font-bold text-slate-900">
                                {user.fullName}
                              </p>
                              <p className="truncate text-[11.5px] text-slate-500 tabular-nums">
                                {user.phone}
                              </p>
                              <p className="mt-1 truncate text-[12px] text-slate-600">
                                {last ? last.text || '[Hình ảnh]' : 'Chưa có tin nhắn'}
                              </p>
                            </div>
                            {unread > 0 && (
                              <span className="shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] leading-none font-bold text-white tabular-nums">
                                {unread}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Cột phải: Khung hội thoại thời gian thực */}
                {selectedCskhUser && (
                  <div className="flex min-h-0 flex-col bg-[#f8fafc]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-[14px] font-bold text-slate-900">
                            {selectedCskhUser.fullName}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              account.isFirebaseAdmin
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            <span
                              className={`size-1.5 rounded-full ${
                                account.isFirebaseAdmin ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                            />
                            {account.isFirebaseAdmin
                              ? 'Trực tuyến · Đồng bộ Firestore'
                              : 'Nội bộ · Đăng nhập Google Admin để chat liên thiết bị'}
                          </span>
                        </div>
                        <p className="truncate text-[11.5px] text-slate-500 tabular-nums">
                          {selectedCskhUser.phone} · @{selectedCskhUser.username} · Số dư:{' '}
                          <strong className="text-[#077d8e]">
                            {formatVnd(selectedCskhUser.points)}
                          </strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQuickReplyIdx(null);
                            setNewQuickReplyText('');
                            setQuickReplyEditorOpen(true);
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#077d8e]/30 bg-[#eaf8fa] px-2.5 text-[12px] font-semibold text-[#077d8e] hover:bg-[#d7f3f6]"
                        >
                          <Pencil size={12} />
                          <span>Tin nhắn nhanh</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenAdjust(selectedCskhUser, 'add')}
                          className="h-8 rounded-lg border border-slate-200 px-2.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          +/- VNĐ
                        </button>
                        <button
                          type="button"
                          onClick={() => openUserDetail(selectedCskhUser)}
                          className="h-8 rounded-lg bg-slate-100 px-2.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          Hồ sơ
                        </button>
                      </div>
                    </div>

                    <div
                      ref={cskhListRef}
                      className="no-scrollbar flex-1 space-y-3 overflow-y-auto p-4 text-[13.5px]"
                    >
                      {selectedCskhMessages.length === 0 ? (
                        <p className="py-10 text-center text-[13px] text-slate-500">
                          Chưa có lịch sử trò chuyện với hội viên này. Hãy nhắn tin bên dưới để bắt đầu.
                        </p>
                      ) : (
                        selectedCskhMessages.map((msg) => {
                          const isAdmin = msg.from === 'admin';
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col gap-1 ${
                                isAdmin ? 'items-end' : 'items-start'
                              }`}
                            >
                              <span className="px-1 text-[11px] font-medium text-slate-500">
                                {isAdmin ? 'Bạn (CSKH Admin)' : selectedCskhUser.fullName} ·{' '}
                                <span className="tabular-nums">{msg.timeLabel}</span>
                              </span>

                              {msg.images && msg.images.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.images.map((img) => (
                                    <button
                                      key={img.id}
                                      type="button"
                                      onClick={() => setCskhPreviewImg(img)}
                                      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                                    >
                                      <img
                                        src={img.url}
                                        alt={img.name}
                                        className="max-h-44 max-w-[200px] object-cover"
                                      />
                                    </button>
                                  ))}
                                </div>
                              )}

                              {msg.text && (
                                <div
                                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 break-words whitespace-pre-line sm:max-w-[70%] ${
                                    isAdmin
                                      ? 'bg-[#077d8e] text-white'
                                      : 'border border-slate-200 bg-white text-slate-900'
                                  }`}
                                >
                                  {msg.text}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Gợi ý phản hồi nhanh (có thể chỉnh sửa bởi Quản trị viên) */}
                    <div className="flex items-center gap-1.5 border-t border-slate-200 bg-white px-3 pt-2.5 pb-1">
                      <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto">
                        {admin.adminCskhQuickReplies.map((txt, idx) => (
                          <button
                            key={`${idx}-${txt}`}
                            type="button"
                            onClick={() => handleSendAdminChat(undefined, txt)}
                            className="h-8 shrink-0 rounded-lg bg-slate-100 px-2.5 text-[11.5px] font-medium whitespace-nowrap text-slate-700 hover:bg-slate-200"
                          >
                            {txt}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQuickReplyIdx(null);
                          setNewQuickReplyText('');
                          setQuickReplyEditorOpen(true);
                        }}
                        title="Chỉnh sửa tin nhắn gợi ý / tin nhắn nhanh"
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11.5px] font-semibold text-[#077d8e] hover:bg-slate-50"
                      >
                        <Pencil size={12} />
                        <span>Sửa</span>
                      </button>
                    </div>

                    {cskhAttachments.length > 0 && (
                      <div className="flex gap-2 bg-white px-3 pt-2">
                        {cskhAttachments.map((img) => (
                          <div key={img.id} className="relative size-14 shrink-0">
                            <img
                              src={img.url}
                              alt={img.name}
                              className="size-full rounded-lg border border-slate-200 object-cover"
                            />
                            <button
                              type="button"
                              aria-label="Xóa ảnh"
                              onClick={() =>
                                setCskhAttachments((prev) => prev.filter((x) => x.id !== img.id))
                              }
                              className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-slate-900 text-white"
                            >
                              <X size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => handleSendAdminChat(e)}
                      className="flex items-center gap-2 bg-white p-3"
                    >
                      <input
                        ref={cskhFileRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => void handleCskhAttach(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        aria-label="Đính kèm ảnh"
                        onClick={() => cskhFileRef.current?.click()}
                        className="grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        <ImagePlus size={18} />
                      </button>
                      <input
                        value={cskhDraft}
                        onChange={(e) => setCskhDraft(e.target.value)}
                        placeholder={`Nhắn trực tiếp tới ${selectedCskhUser.fullName}...`}
                        className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-[13.5px] outline-none focus:border-[#077d8e] focus:bg-white"
                      />
                      <button
                        type="submit"
                        disabled={!cskhDraft.trim() && cskhAttachments.length === 0}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#077d8e] px-4 text-[13px] font-semibold text-white transition hover:bg-[#083a56] disabled:opacity-40"
                      >
                        <Send size={15} />
                        <span>Gửi</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* Modal Quản lý tin nhắn gợi ý / tin nhắn nhanh */}
                {quickReplyEditorOpen && (() => {
                  const activeList =
                    quickReplyTab === 'customer'
                      ? admin.customerCskhQuickReplies
                      : admin.adminCskhQuickReplies;
                  const saveList = (next: string[]) => {
                    if (quickReplyTab === 'customer') {
                      admin.updateCustomerCskhQuickReplies(next);
                    } else {
                      admin.updateAdminCskhQuickReplies(next);
                    }
                  };
                  const handleAddReply = (event: FormEvent) => {
                    event.preventDefault();
                    const trimmed = newQuickReplyText.trim();
                    if (!trimmed) return;
                    if (activeList.length >= 12) {
                      onNotify('Tối đa 12 tin nhắn gợi ý cho mỗi danh sách');
                      return;
                    }
                    saveList([...activeList, trimmed]);
                    setNewQuickReplyText('');
                    onNotify('Đã thêm tin nhắn nhanh mới');
                  };
                  const handleSaveEdit = (idx: number) => {
                    const trimmed = editingQuickReplyValue.trim();
                    if (!trimmed) return;
                    const next = activeList.map((item, i) => (i === idx ? trimmed : item));
                    saveList(next);
                    setEditingQuickReplyIdx(null);
                    setEditingQuickReplyValue('');
                    onNotify('Đã cập nhật tin nhắn nhanh');
                  };
                  const handleDeleteReply = (idx: number) => {
                    if (activeList.length <= 1) {
                      onNotify('Cần giữ lại ít nhất 1 tin nhắn gợi ý');
                      return;
                    }
                    saveList(activeList.filter((_, i) => i !== idx));
                    if (editingQuickReplyIdx === idx) {
                      setEditingQuickReplyIdx(null);
                      setEditingQuickReplyValue('');
                    }
                    onNotify('Đã xóa tin nhắn nhanh');
                  };

                  return (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label="Quản lý tin nhắn gợi ý và tin nhắn nhanh"
                      onClick={() => setQuickReplyEditorOpen(false)}
                      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                      >
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                          <div>
                            <h3 className="text-[15.5px] font-bold text-slate-900">
                              Chỉnh sửa tin nhắn gợi ý (Tin nhắn nhanh)
                            </h3>
                            <p className="text-[12px] text-slate-500">
                              Tùy chỉnh các nút gợi ý ở khung CSKH của khách hàng và khung trả lời của Admin.
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label="Đóng"
                            onClick={() => setQuickReplyEditorOpen(false)}
                            className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                          >
                            <X size={18} />
                          </button>
                        </div>

                        <div className="flex gap-1.5 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setQuickReplyTab('customer');
                              setEditingQuickReplyIdx(null);
                              setNewQuickReplyText('');
                            }}
                            className={`h-9 flex-1 rounded-lg px-3 text-[12.5px] font-semibold transition ${
                              quickReplyTab === 'customer'
                                ? 'bg-[#077d8e] text-white shadow-xs'
                                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            Gợi ý phía Khách hàng ({admin.customerCskhQuickReplies.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQuickReplyTab('admin');
                              setEditingQuickReplyIdx(null);
                              setNewQuickReplyText('');
                            }}
                            className={`h-9 flex-1 rounded-lg px-3 text-[12.5px] font-semibold transition ${
                              quickReplyTab === 'admin'
                                ? 'bg-[#077d8e] text-white shadow-xs'
                                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            Trả lời nhanh của Admin ({admin.adminCskhQuickReplies.length})
                          </button>
                        </div>

                        <div className="no-scrollbar flex-1 space-y-2.5 overflow-y-auto p-5">
                          {activeList.map((item, idx) => (
                            <div
                              key={`${quickReplyTab}-${idx}`}
                              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                            >
                              {editingQuickReplyIdx === idx ? (
                                <>
                                  <input
                                    type="text"
                                    value={editingQuickReplyValue}
                                    onChange={(e) => setEditingQuickReplyValue(e.target.value)}
                                    maxLength={quickReplyTab === 'customer' ? 120 : 240}
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveEdit(idx);
                                      } else if (e.key === 'Escape') {
                                        setEditingQuickReplyIdx(null);
                                      }
                                    }}
                                    className="h-9 min-w-0 flex-1 rounded-lg border border-[#077d8e] bg-white px-2.5 text-[13px] text-slate-900 outline-none"
                                  />
                                  <button
                                    type="button"
                                    aria-label="Lưu tin nhắn"
                                    onClick={() => handleSaveEdit(idx)}
                                    className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                                  >
                                    <Check size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Hủy sửa"
                                    onClick={() => setEditingQuickReplyIdx(null)}
                                    className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300"
                                  >
                                    <X size={15} />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <span className="min-w-0 flex-1 text-[13px] leading-snug text-slate-800">
                                    {item}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Sửa tin nhắn này"
                                    onClick={() => {
                                      setEditingQuickReplyIdx(idx);
                                      setEditingQuickReplyValue(item);
                                    }}
                                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-200 hover:text-[#077d8e]"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Xóa tin nhắn này"
                                    onClick={() => handleDeleteReply(idx)}
                                    className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-red-600 ring-1 ring-slate-200 hover:bg-red-50"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </>
                              )}
                            </div>
                          ))}

                          <form onSubmit={handleAddReply} className="flex items-center gap-2 pt-2">
                            <input
                              type="text"
                              value={newQuickReplyText}
                              onChange={(e) => setNewQuickReplyText(e.target.value)}
                              maxLength={quickReplyTab === 'customer' ? 120 : 240}
                              placeholder={
                                quickReplyTab === 'customer'
                                  ? 'Thêm gợi ý mới cho khách hàng (vd: Hướng dẫn đầu tư)...'
                                  : 'Thêm câu trả lời nhanh mới cho Admin...'
                              }
                              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-[13px] outline-none focus:border-[#077d8e]"
                            />
                            <button
                              type="submit"
                              disabled={!newQuickReplyText.trim()}
                              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-[#077d8e] px-3.5 text-[13px] font-semibold text-white hover:bg-[#083a56] disabled:opacity-40"
                            >
                              <Plus size={15} />
                              <span>Thêm</span>
                            </button>
                          </form>
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              admin.resetCskhQuickReplies(quickReplyTab);
                              setEditingQuickReplyIdx(null);
                              onNotify('Đã khôi phục tin nhắn nhanh mặc định');
                            }}
                            className="text-[12.5px] font-semibold text-slate-600 hover:text-slate-900"
                          >
                            Khôi phục mặc định
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickReplyEditorOpen(false)}
                            className="h-9 rounded-lg bg-slate-900 px-4 text-[13px] font-semibold text-white hover:bg-slate-800"
                          >
                            Xong
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </section>
            )}

            {/* TAB 5: GỬI THÔNG BÁO, HÒM THƯ & HỢP ĐỒNG KÝ ĐIỆN TỬ */}
            {tab === 'broadcast' && (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.05fr_1fr]">
                {/* Form soạn thảo gửi Thông báo / Hòm thư / Hợp đồng cần ký */}
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="text-[15px] font-bold text-slate-900">
                    Gửi Thông báo, Hòm thư & Hợp đồng ký điện tử
                  </h2>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    Bật tùy chọn bản hợp đồng để hội viên ký điện tử trực tiếp trong Hòm thư.
                  </p>

                  {/* Mẫu soạn nhanh */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {BROADCAST_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => {
                          setMsgKind(tpl.kind);
                          setMsgTitle(tpl.title);
                          setMsgBody(tpl.body);
                          if (tpl.requiresSignature) {
                            setMsgRequiresSignature(true);
                            if (msgTargetId === 'all' && admin.users[0]) {
                              setMsgTargetId(admin.users[0].id);
                            }
                          } else {
                            setMsgRequiresSignature(false);
                          }
                        }}
                        className={`h-8 rounded-lg px-2.5 text-[11.5px] font-semibold transition ${
                          tpl.requiresSignature
                            ? 'border border-[#077d8e]/35 bg-[#e6f7f9] text-[#083a56] hover:bg-[#d7f3f6]'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        + {tpl.label}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => void handleSendOneWay(e)}
                    className="mt-4 flex flex-col gap-3.5"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setMsgKind('inbox')}
                        className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border text-[13px] font-semibold transition ${
                          msgKind === 'inbox'
                            ? 'border-[#077d8e] bg-[#d7f3f6] text-[#083a56]'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        <Inbox size={15} />
                        <span>Hòm thư / Hợp đồng</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMsgKind('notification');
                          setMsgRequiresSignature(false);
                        }}
                        className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border text-[13px] font-semibold transition ${
                          msgKind === 'notification'
                            ? 'border-[#077d8e] bg-[#d7f3f6] text-[#083a56]'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        <Bell size={15} />
                        <span>Thông báo chung</span>
                      </button>
                    </div>

                    {msgKind === 'inbox' && (
                      <div
                        className={`rounded-xl border p-3 transition ${
                          msgRequiresSignature
                            ? 'border-[#077d8e]/45 bg-[#eef9fb]'
                            : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <label className="flex cursor-pointer items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <FileSignature
                              size={16}
                              className={msgRequiresSignature ? 'text-[#077d8e]' : 'text-slate-500'}
                            />
                            <div>
                              <p className="text-[12.5px] font-bold text-slate-900">
                                Yêu cầu hội viên ký điện tử (Bản hợp đồng)
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Người nhận mở Hòm thư sẽ ký tay trực tiếp hoặc dùng chữ ký đã lưu
                              </p>
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={msgRequiresSignature}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setMsgRequiresSignature(checked);
                              if (checked && msgTargetId === 'all' && admin.users[0]) {
                                setMsgTargetId(admin.users[0].id);
                              }
                            }}
                            className="size-4.5 shrink-0 accent-[#077d8e]"
                          />
                        </label>

                        {msgRequiresSignature && (
                          <div className="mt-2.5">
                            <input
                              type="text"
                              value={msgContractCode}
                              onChange={(e) => setMsgContractCode(e.target.value)}
                              placeholder="Mã hợp đồng (để trống hệ thống tự sinh, VD: HD-VC-2026)"
                              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[12.5px] outline-none focus:border-[#077d8e]"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="adm-msg-target"
                          className="block text-[12px] font-semibold text-slate-700"
                        >
                          Người nhận
                        </label>
                        <select
                          id="adm-msg-target"
                          value={msgTargetId}
                          onChange={(e) => setMsgTargetId(e.target.value)}
                          className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13px] outline-none focus:border-[#077d8e]"
                        >
                          {!msgRequiresSignature && (
                            <option value="all">Toàn bộ hội viên ({admin.users.length})</option>
                          )}
                          {admin.users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.fullName} ({u.phone})
                            </option>
                          ))}
                        </select>
                        {msgRequiresSignature && (
                          <p className="mt-1 text-[11px] text-[#083a56]">
                            Hợp đồng cần ký chỉ gửi tới từng hội viên cụ thể.
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="adm-msg-sender"
                          className="block text-[12px] font-semibold text-slate-700"
                        >
                          Đơn vị gửi
                        </label>
                        <input
                          id="adm-msg-sender"
                          type="text"
                          value={msgSender}
                          onChange={(e) => setMsgSender(e.target.value)}
                          className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13px] outline-none focus:border-[#077d8e]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="adm-msg-title"
                        className="block text-[12px] font-semibold text-slate-700"
                      >
                        Tiêu đề
                      </label>
                      <input
                        id="adm-msg-title"
                        type="text"
                        value={msgTitle}
                        onChange={(e) => setMsgTitle(e.target.value)}
                        placeholder={
                          msgRequiresSignature
                            ? 'VD: Hợp đồng thỏa thuận quyền lợi Hội viên VinClub'
                            : 'Nhập tiêu đề thông báo hoặc thư...'
                        }
                        className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13.5px] outline-none focus:border-[#077d8e]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adm-msg-body"
                        className="block text-[12px] font-semibold text-slate-700"
                      >
                        {msgRequiresSignature ? 'Nội dung bản hợp đồng' : 'Nội dung chi tiết'}
                      </label>
                      <textarea
                        id="adm-msg-body"
                        rows={5}
                        value={msgBody}
                        onChange={(e) => setMsgBody(e.target.value)}
                        placeholder={
                          msgRequiresSignature
                            ? 'Nhập đầy đủ điều khoản hợp đồng để hội viên đọc và ký xác nhận...'
                            : 'Nhập nội dung gửi đến hội viên...'
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-[13.5px] outline-none focus:border-[#077d8e]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={sendingBroadcast}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#077d8e] px-5 text-[14px] font-semibold text-white transition hover:bg-[#083a56] disabled:opacity-55"
                    >
                      {msgRequiresSignature ? <FileSignature size={16} /> : <Send size={16} />}
                      <span>
                        {sendingBroadcast
                          ? 'Đang gửi...'
                          : msgRequiresSignature
                            ? 'Gửi bản hợp đồng cần ký tới Hòm thư'
                            : msgKind === 'inbox'
                              ? 'Gửi vào Hòm thư hội viên'
                              : 'Gửi Thông báo'}
                      </span>
                    </button>
                  </form>
                </section>

                {/* Nhật ký đã gửi & trạng thái ký điện tử */}
                <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 px-5 py-3.5">
                    <h2 className="text-[15px] font-bold text-slate-900">
                      Lịch sử đã gửi ({admin.directMessages.length})
                    </h2>
                  </div>

                  <ul className="no-scrollbar max-h-[580px] divide-y divide-slate-200 overflow-y-auto">
                    {admin.directMessages.map((dm) => {
                      const totalTarget = dm.targetUserId === 'all' ? admin.users.length : 1;
                      const evMeta = dm.eventType ? PROJECT_EVENT_META[dm.eventType] : null;
                      const isSignedContract =
                        dm.requiresSignature && dm.contractStatus === 'signed';
                      return (
                        <li key={dm.id} className="space-y-1.5 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`font-bold ${
                                  dm.requiresSignature
                                    ? 'text-[#083a56]'
                                    : dm.kind === 'inbox'
                                      ? 'text-[#077d8e]'
                                      : 'text-amber-700'
                                }`}
                              >
                                {dm.requiresSignature
                                  ? 'HỢP ĐỒNG KÝ'
                                  : dm.kind === 'inbox'
                                    ? 'HÒM THƯ'
                                    : 'THÔNG BÁO'}
                              </span>
                              {dm.contractCode && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700 tabular-nums">
                                  {dm.contractCode}
                                </span>
                              )}
                              {dm.requiresSignature && (
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                                    isSignedContract
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {isSignedContract ? 'Đã ký điện tử ✓' : 'Chờ hội viên ký'}
                                </span>
                              )}
                              {evMeta && dm.eventType !== 'general' && (
                                <span
                                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${evMeta.badgeBg} ${evMeta.badgeText} ${evMeta.borderColor}`}
                                >
                                  {evMeta.label}
                                </span>
                              )}
                            </div>
                            <span className="text-slate-500 tabular-nums">
                              {dm.time} · {formatDate(dm.date)}
                            </span>
                          </div>

                          <div className="flex items-start gap-3">
                            {dm.image && (
                              <img
                                src={dm.image}
                                alt={dm.title}
                                className="h-12 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[13.5px] font-bold text-slate-900">{dm.title}</p>
                              <p className="line-clamp-2 text-[12.5px] text-slate-600">{dm.body}</p>
                            </div>
                          </div>

                          {isSignedContract && dm.signatureDataUrl && (
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-1.5">
                              <div className="min-w-0 text-[11px] text-emerald-900">
                                <p className="truncate font-semibold">
                                  Người ký: {dm.signedByName ?? dm.targetUserName ?? 'Hội viên'}
                                </p>
                                {dm.signedAt && (
                                  <p className="text-[10.5px] text-emerald-700 tabular-nums">
                                    Ký lúc {new Date(dm.signedAt).toLocaleString('vi-VN')}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setImageLightbox({
                                    url: dm.signatureDataUrl!,
                                    title: `Chữ ký điện tử — ${dm.contractCode ?? dm.title}`,
                                    subtitle: `${dm.signedByName ?? dm.targetUserName ?? 'Hội viên'}${
                                      dm.signedAt
                                        ? ` · ${new Date(dm.signedAt).toLocaleString('vi-VN')}`
                                        : ''
                                    }`,
                                  })
                                }
                                className="shrink-0 overflow-hidden rounded border border-emerald-300 bg-white p-0.5 hover:opacity-85"
                              >
                                <img
                                  src={dm.signatureDataUrl}
                                  alt="Chữ ký hợp đồng"
                                  className="h-9 w-20 object-contain"
                                />
                              </button>
                            </div>
                          )}

                          <div className="flex items-center justify-between pt-0.5 text-[11.5px] text-slate-500 tabular-nums">
                            <span>
                              Tới:{' '}
                              <strong className="text-slate-700">
                                {dm.targetUserName ?? 'Hội viên'}
                              </strong>
                            </span>
                            <span>
                              Đã đọc: {dm.readByUserIds.length}/{totalTarget}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </div>
            )}

            {/* TAB 6: CẤU HÌNH HỆ THỐNG, MÃ GIỚI THIỆU, XUẤT CSV & NHẬT KÝ QUẢN TRỊ */}
            {tab === 'system' && (
              <AdminSystemPanel
                users={admin.users}
                referralConfig={admin.referralConfig}
                auditLogs={admin.auditLogs}
                isFirebaseAdmin={account.isFirebaseAdmin}
                onUpdateReferralConfig={admin.updateReferralConfig}
                onNotify={onNotify}
              />
            )}
          </div>
        </main>
      </div>

      {/* MODAL QUẢN LÝ CHI TIẾT HỘI VIÊN (3 TAB GỌN GÀNG) */}
      {detailUser && (() => {
        const detailInterestOn = Boolean(detailUser.dailyInterestEnabled);
        const effTier = getEffectiveUserTier(detailUser);
        const detailDailyEst = computeDailyInterest(
          detailUser.points,
          detailUser.tierLockedByAdmin ? detailUser.tier : null,
        );
        const lockedVnd = computeLockedProjectBalance(detailUser.investments);
        const detailInterestLogs = detailUser.interestLogs ?? [];
        const tierMeta = TIER_BADGE_META[effTier];
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Quản lý ${detailUser.fullName}`}
            className="fixed inset-0 z-80 flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-6"
            onClick={() => setDetailUserId(null)}
          >
            <div
              className="flex max-h-[88dvh] w-full animate-rise flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-w-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-[16px] font-bold text-slate-900">
                      {detailUser.fullName}
                    </h2>
                    <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${tierMeta.cls}`}>
                      {tierMeta.label} · {detailDailyEst.rate}%
                    </span>
                    {detailUser.accountLocked && (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10.5px] font-bold text-red-700">
                        Khóa TK
                      </span>
                    )}
                    {detailUser.withdrawLocked && (
                      <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10.5px] font-bold text-orange-800">
                        Khóa rút
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-slate-500 tabular-nums">
                    @{detailUser.username} · {detailUser.phone} · Số dư:{' '}
                    <strong className="text-[#077d8e]">{formatVnd(detailUser.points)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Đóng"
                  onClick={() => setDetailUserId(null)}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X size={18} />
                </button>
              </header>

              {/* Tab điều hướng bên trong modal (gọn, không phải cuộn dài) */}
              <div className="flex gap-1.5 border-b border-slate-200 bg-slate-50 px-5 py-2">
                {(
                  [
                    { id: 'controls', label: 'Điều khiển & KYC' },
                    {
                      id: 'profile',
                      label:
                        detailUser.cards.length > 0
                          ? `Hồ sơ & Ngân hàng (${detailUser.cards.length})`
                          : 'Hồ sơ & Ngân hàng',
                    },
                    { id: 'history', label: `Lịch sử (${detailUser.history.length})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDetailModalTab(item.id)}
                    className={`h-8.5 rounded-lg px-3 text-[12.5px] font-semibold transition ${
                      detailModalTab === item.id
                        ? 'bg-[#077d8e] text-white'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-5 text-[13px]">
                {detailModalTab === 'controls' && (
                  <>
                    {/* Tác vụ nhanh */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDetailUserId(null);
                          handleOpenAdjust(detailUser, 'add');
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#077d8e] px-3 text-[12.5px] font-semibold text-white hover:bg-[#083a56]"
                      >
                        <Coins size={14} />
                        <span>Cộng / Trừ VNĐ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const target = detailUser;
                          setDetailUserId(null);
                          setMsgKind('inbox');
                          setMsgTargetId(target.id);
                          setMsgRequiresSignature(true);
                          if (!msgTitle.trim()) {
                            const tpl = BROADCAST_TEMPLATES[0];
                            setMsgTitle(tpl.title);
                            setMsgBody(tpl.body);
                          }
                          setTab('broadcast');
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#077d8e]/40 bg-[#eef9fb] px-3 text-[12.5px] font-semibold text-[#083a56] hover:bg-[#d7f3f6]"
                      >
                        <FileSignature size={14} className="text-[#077d8e]" />
                        <span>Gửi hợp đồng ký</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDetailUserId(null);
                          setCskhUserId(detailUser.id);
                          setTab('cskh');
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Headset size={14} />
                        <span>CSKH</span>
                      </button>
                      {detailUser.id !== admin.activeUserId && (
                        <button
                          type="button"
                          onClick={() => {
                            admin.switchActiveUser(detailUser.id);
                            onNotify(`Đã chuyển app sang tài khoản ${detailUser.fullName}`);
                          }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <UserCheck size={14} />
                          <span>Xem app</span>
                        </button>
                      )}
                    </div>

                    {/* 1. Đổi Hạng thẻ & Lãi suất 09:00 */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Crown size={16} className="text-amber-600" />
                          <h3 className="text-[13px] font-bold text-slate-900">
                            Hạng thẻ & Lãi suất 09:00 hằng ngày
                          </h3>
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-slate-700">
                          <span>Tự động cộng 09:00</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={detailInterestOn}
                            disabled={interestToggleBusyId === detailUser.id}
                            onClick={() => void handleToggleDailyInterest(detailUser)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                              detailInterestOn ? 'bg-emerald-600' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`inline-block size-4.5 transform rounded-full bg-white shadow transition-transform ${
                                detailInterestOn ? 'translate-x-5.5' : 'translate-x-0.75'
                              }`}
                            />
                          </button>
                        </label>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                        {(
                          [
                            { id: 'auto', label: 'Tự động', sub: 'Theo số dư' },
                            { id: 'member', label: 'Member', sub: '0,2%/ngày' },
                            { id: 'gold', label: 'Gold', sub: '0,4%/ngày' },
                            { id: 'platinum', label: 'Platinum', sub: '0,8%/ngày' },
                            { id: 'diamond', label: 'Diamond', sub: '1,2%/ngày' },
                          ] as const
                        ).map((opt) => {
                          const isSelected =
                            opt.id === 'auto'
                              ? !detailUser.tierLockedByAdmin
                              : Boolean(detailUser.tierLockedByAdmin && detailUser.tier === opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={tierBusy}
                              onClick={() => void handleChangeUserTier(detailUser, opt.id)}
                              className={`flex flex-col items-center justify-center rounded-lg border px-2 py-2 text-center transition disabled:opacity-50 ${
                                isSelected
                                  ? 'border-[#077d8e] bg-[#077d8e] text-white shadow-xs'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-[#077d8e]/50 hover:bg-slate-50'
                              }`}
                            >
                              <span className="text-[12px] font-bold">{opt.label}</span>
                              <span
                                className={`text-[10.5px] tabular-nums ${
                                  isSelected ? 'text-white/90' : 'text-slate-500'
                                }`}
                              >
                                {opt.sub}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <p className="mt-2.5 text-[12px] text-slate-600 tabular-nums">
                        Đang áp dụng:{' '}
                        <strong className="text-slate-900">
                          {DAILY_INTEREST_TIER_LABELS[detailDailyEst.tier]} ({detailDailyEst.rate}%/ngày)
                        </strong>{' '}
                        · Dự kiến cộng 09:00:{' '}
                        <strong className="text-emerald-700">
                          +{formatVnd(detailDailyEst.amount)}
                        </strong>
                        /ngày
                      </p>
                    </div>

                    {/* 2. Khóa tài khoản & Khóa rút tiền */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {/* Khóa tài khoản */}
                      <div
                        className={`rounded-xl border p-3.5 ${
                          detailUser.accountLocked
                            ? 'border-red-200 bg-red-50/70'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {detailUser.accountLocked ? (
                              <Lock size={15} className="text-red-600" />
                            ) : (
                              <Unlock size={15} className="text-emerald-600" />
                            )}
                            <h4 className="text-[12.5px] font-bold text-slate-900">
                              Khóa tài khoản
                            </h4>
                          </div>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                              detailUser.accountLocked
                                ? 'bg-red-600 text-white'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {detailUser.accountLocked ? 'ĐANG KHÓA' : 'HOẠT ĐỘNG'}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={accountLockReasonDraft}
                          onChange={(e) => setAccountLockReasonDraft(e.target.value)}
                          placeholder="Lý do khóa tài khoản (tùy chọn)..."
                          className="mt-2.5 h-8.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] outline-none focus:border-[#077d8e]"
                        />
                        <button
                          type="button"
                          disabled={lockBusy === 'account'}
                          onClick={() =>
                            void handleToggleAccountLock(detailUser, !detailUser.accountLocked)
                          }
                          className={`mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[12px] font-semibold transition disabled:opacity-50 ${
                            detailUser.accountLocked
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-red-600 text-white hover:bg-red-700'
                          }`}
                        >
                          {detailUser.accountLocked ? <Unlock size={13.5} /> : <Lock size={13.5} />}
                          <span>
                            {lockBusy === 'account'
                              ? 'Đang cập nhật...'
                              : detailUser.accountLocked
                                ? 'Mở khóa tài khoản'
                                : 'Khóa tài khoản ngay'}
                          </span>
                        </button>
                      </div>

                      {/* Khóa rút tiền */}
                      <div
                        className={`rounded-xl border p-3.5 ${
                          detailUser.withdrawLocked
                            ? 'border-orange-200 bg-orange-50/70'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Ban
                              size={15}
                              className={
                                detailUser.withdrawLocked ? 'text-orange-700' : 'text-slate-500'
                              }
                            />
                            <h4 className="text-[12.5px] font-bold text-slate-900">
                              Khóa tính năng rút tiền
                            </h4>
                          </div>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                              detailUser.withdrawLocked
                                ? 'bg-orange-600 text-white'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {detailUser.withdrawLocked ? 'ĐANG KHÓA RÚT' : 'CHO PHÉP RÚT'}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={withdrawLockReasonDraft}
                          onChange={(e) => setWithdrawLockReasonDraft(e.target.value)}
                          placeholder="Lý do khóa rút tiền (tùy chọn)..."
                          className="mt-2.5 h-8.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] outline-none focus:border-[#077d8e]"
                        />
                        <button
                          type="button"
                          disabled={lockBusy === 'withdraw'}
                          onClick={() =>
                            void handleToggleWithdrawLock(detailUser, !detailUser.withdrawLocked)
                          }
                          className={`mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[12px] font-semibold transition disabled:opacity-50 ${
                            detailUser.withdrawLocked
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-orange-600 text-white hover:bg-orange-700'
                          }`}
                        >
                          {detailUser.withdrawLocked ? <Unlock size={13.5} /> : <Ban size={13.5} />}
                          <span>
                            {lockBusy === 'withdraw'
                              ? 'Đang cập nhật...'
                              : detailUser.withdrawLocked
                                ? 'Mở lại rút tiền'
                                : 'Khóa rút tiền ngay'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* 3. Hồ sơ CCCD (KYC) */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[12.5px] font-bold text-slate-700">
                            Định danh CCCD (KYC)
                          </h3>
                          <p
                            className={`mt-0.5 text-[13px] font-bold ${getKycLabel(detailUser.kyc.status).cls}`}
                          >
                            {getKycLabel(detailUser.kyc.status).text}
                            {detailUser.kyc.submittedAt
                              ? ` · Nộp ${new Date(detailUser.kyc.submittedAt).toLocaleString('vi-VN')}`
                              : ''}
                          </p>
                          {detailUser.kyc.rejectReason && detailUser.kyc.status !== 'verified' && (
                            <p className="mt-0.5 text-[11.5px] text-red-700">
                              Lý do từ chối: {detailUser.kyc.rejectReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {detailUser.kyc.status !== 'verified' && (
                            <button
                              type="button"
                              disabled={
                                kycBusy || (!detailUser.kyc.frontImage && !detailUser.kyc.backImage)
                              }
                              onClick={() => void handleApproveKyc(detailUser)}
                              className="inline-flex h-8.5 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-[12px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-45"
                            >
                              <Check size={14} />
                              <span>Duyệt KYC</span>
                            </button>
                          )}
                          {(detailUser.kyc.status === 'pending' ||
                            detailUser.kyc.status === 'verified') && (
                            <button
                              type="button"
                              disabled={kycBusy}
                              onClick={() => {
                                setKycRejectTarget(detailUser);
                                setKycRejectReason('');
                              }}
                              className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 text-[12px] font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-45"
                            >
                              <XCircle size={14} />
                              <span>
                                {detailUser.kyc.status === 'verified' ? 'Thu hồi' : 'Từ chối'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {[
                          { label: 'Mặt trước CCCD', src: detailUser.kyc.frontImage },
                          { label: 'Mặt sau CCCD', src: detailUser.kyc.backImage },
                        ].map((side) => (
                          <div
                            key={side.label}
                            className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                          >
                            <p className="border-b border-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                              {side.label}
                            </p>
                            {side.src ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setImageLightbox({
                                    url: side.src!,
                                    title: `${side.label} — ${detailUser.fullName}`,
                                    subtitle: `Số CCCD: ${detailUser.info.cccd || 'Chưa cập nhật'}`,
                                  })
                                }
                                className="group relative block aspect-16/10 w-full bg-slate-100"
                              >
                                <img
                                  src={side.src}
                                  alt={side.label}
                                  className="h-full w-full object-cover transition group-hover:opacity-90"
                                />
                                <span className="absolute right-2 bottom-2 rounded bg-black/70 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                                  Phóng to
                                </span>
                              </button>
                            ) : (
                              <div className="grid aspect-16/10 place-items-center bg-slate-50 text-[12px] text-slate-400">
                                Chưa tải ảnh
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {detailModalTab === 'profile' && (
                  <>
                    <dl className="grid grid-cols-1 divide-y divide-slate-100 rounded-xl border border-slate-200 px-3.5 sm:grid-cols-2 sm:gap-x-6">
                      {[
                        ['Họ và tên', detailUser.fullName],
                        ['Tài khoản', `@${detailUser.username}`],
                        ['Mã hội viên', detailUser.memberCode],
                        ['Số điện thoại', detailUser.phone || 'Chưa cập nhật'],
                        ['Email', detailUser.info.email || 'Chưa cập nhật'],
                        ['Số CCCD / CMND', detailUser.info.cccd || 'Chưa cập nhật'],
                        ['Ngày sinh', detailUser.info.birthday || 'Chưa cập nhật'],
                        ['Giới tính', detailUser.info.gender || 'Chưa cập nhật'],
                        ['Nghề nghiệp', detailUser.info.occupation || 'Chưa cập nhật'],
                        ['Địa chỉ', detailUser.info.address || 'Chưa cập nhật'],
                        ['Tỉnh / Thành phố', detailUser.info.province || 'Chưa cập nhật'],
                        ['Mã giới thiệu', detailUser.referralCode || 'Không có'],
                        ['Ngày đăng ký', detailUser.registeredAt || 'Chưa rõ'],
                        ['Vốn khóa gói', formatVnd(lockedVnd)],
                        ['Tổng lãi tích lũy', formatVnd(detailUser.totalProfitAccumulated ?? 0)],
                        [
                          'Mật khẩu rút tiền',
                          detailUser.hasWithdrawPin ? 'Đã thiết lập' : 'Chưa thiết lập',
                        ],
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-2 py-2">
                          <dt className="shrink-0 text-slate-500">{k}</dt>
                          <dd className="min-w-0 break-all text-right font-semibold text-slate-900 tabular-nums">
                            {v}
                          </dd>
                        </div>
                      ))}
                    </dl>

                    <div className="space-y-4">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="inline-flex items-center gap-1.5 text-[13px] font-bold text-slate-800">
                            <CreditCard size={15} className="text-[#077d8e]" />
                            <span>Thẻ / Tài khoản ngân hàng liên kết ({detailUser.cards.length})</span>
                          </h4>
                          {detailUser.hasWithdrawPin && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                              Đã có PIN rút tiền
                            </span>
                          )}
                        </div>
                        {detailUser.cards.length > 0 ? (
                          <ul className="mt-3 space-y-2.5">
                            {detailUser.cards.map((c) => {
                              const fullNum = c.accountNumber?.replace(/\D/g, '') ?? '';
                              const displayFullNum = fullNum
                                ? formatBankAccountNumber(fullNum)
                                : '';
                              return (
                                <li
                                  key={c.id}
                                  className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs"
                                >
                                  <div className="flex items-start justify-between gap-2.5">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                      {c.bankLogo ? (
                                        <img
                                          src={c.bankLogo}
                                          alt={c.bank}
                                          className="size-9 shrink-0 rounded-full border border-slate-200 bg-white object-contain p-0.5"
                                        />
                                      ) : (
                                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-cyan-50 text-[#077d8e]">
                                          <CreditCard size={17} />
                                        </span>
                                      )}
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="text-[13.5px] font-bold text-slate-900">
                                            {c.bank}
                                          </span>
                                          {c.bankCode && (
                                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700">
                                              {c.bankCode}
                                            </span>
                                          )}
                                          {c.bankBin && (
                                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600 tabular-nums">
                                              BIN {c.bankBin}
                                            </span>
                                          )}
                                        </div>
                                        {c.bankFullName && (
                                          <p className="mt-0.5 text-[11.5px] leading-snug text-slate-500">
                                            {c.bankFullName}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex shrink-0 flex-col items-end gap-1">
                                      {c.isDefault && (
                                        <span className="rounded-full bg-[#d7f3f6] px-2 py-0.5 text-[10.5px] font-bold text-[#083a56]">
                                          Mặc định
                                        </span>
                                      )}
                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600">
                                        {c.type}
                                      </span>
                                    </div>
                                  </div>

                                  <dl className="mt-2.5 divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/70 px-3 text-[12px]">
                                    <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                                      <dt className="text-slate-500">Số tài khoản / Số thẻ</dt>
                                      <dd className="flex items-center gap-1.5 font-mono text-[13px] font-bold tracking-wide text-slate-900 tabular-nums">
                                        {displayFullNum ? (
                                          <>
                                            <span>{displayFullNum}</span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleCopyBankValue('số tài khoản', fullNum)
                                              }
                                              className="inline-flex h-6 items-center gap-1 rounded-md bg-white px-2 font-sans text-[11px] font-semibold text-[#077d8e] ring-1 ring-slate-200 transition hover:bg-cyan-50"
                                            >
                                              <Copy size={11} />
                                              <span>Sao chép</span>
                                            </button>
                                          </>
                                        ) : (
                                          <span className="font-sans text-[12px] font-semibold text-slate-600">
                                            •••• {c.last4}{' '}
                                            <span className="font-normal text-slate-400">
                                              (liên kết trước bản cập nhật)
                                            </span>
                                          </span>
                                        )}
                                      </dd>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                                      <dt className="text-slate-500">Tên chủ tài khoản</dt>
                                      <dd className="flex items-center gap-1.5 font-semibold uppercase text-slate-900">
                                        <span>{c.holderName || 'Chưa cập nhật'}</span>
                                        {c.holderName && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleCopyBankValue(
                                                'tên chủ tài khoản',
                                                c.holderName!,
                                              )
                                            }
                                            className="inline-flex h-6 items-center gap-1 rounded-md bg-white px-2 text-[11px] font-semibold normal-case text-[#077d8e] ring-1 ring-slate-200 transition hover:bg-cyan-50"
                                          >
                                            <Copy size={11} />
                                            <span>Sao chép</span>
                                          </button>
                                        )}
                                      </dd>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11.5px]">
                                      <dt className="text-slate-500">4 số cuối / Thời gian liên kết</dt>
                                      <dd className="font-medium text-slate-700 tabular-nums">
                                        •••• {c.last4}
                                        {c.linkedAt ? ` · ${c.linkedAt}` : ''}
                                      </dd>
                                    </div>
                                  </dl>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p className="mt-2 text-[12px] text-slate-500">Chưa liên kết thẻ.</p>
                        )}
                      </div>

                      <div className="rounded-xl border border-slate-200 p-3.5">
                        <h4 className="text-[12.5px] font-bold text-slate-700">
                          Chữ ký điện tử đã lưu
                        </h4>
                        <p className="mt-1.5 text-[12px] text-slate-600 tabular-nums">
                          {detailUser.investments.length} HĐ đầu tư ·{' '}
                          {detailUser.signedContractIds.length} văn bản đã ký
                        </p>
                        {detailUser.signature ? (
                          <img
                            src={detailUser.signature.dataUrl}
                            alt="Chữ ký hội viên"
                            className="mt-2 h-14 rounded border border-slate-200 bg-slate-50 px-2 object-contain"
                          />
                        ) : (
                          <p className="mt-1 text-[12px] text-slate-500">Chưa tạo chữ ký.</p>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {detailModalTab === 'history' && (
                  <>
                    <div>
                      <h3 className="text-[12.5px] font-bold text-slate-700">
                        Nhật ký cộng lãi 09:00 ({detailInterestLogs.length})
                      </h3>
                      {detailInterestLogs.length > 0 ? (
                        <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                          {detailInterestLogs.slice(0, 6).map((log) => (
                            <li
                              key={log.id}
                              className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">
                                  Lãi {formatDate(log.date)} (
                                  {DAILY_INTEREST_TIER_LABELS[log.tier]} · {log.rate}%)
                                </p>
                                <p className="text-[11.5px] text-slate-500 tabular-nums">
                                  Gốc: {formatVnd(log.baseBalance)} →{' '}
                                  {formatVnd(log.baseBalance + log.amount)}
                                </p>
                              </div>
                              <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
                                +{formatVnd(log.amount)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-[12px] text-slate-500">Chưa có kỳ cộng lãi 09:00.</p>
                      )}
                    </div>

                    <div>
                      <h3 className="text-[12.5px] font-bold text-slate-700">
                        Giao dịch VNĐ gần đây ({detailUser.history.length})
                      </h3>
                      {detailUser.history.length > 0 ? (
                        <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                          {detailUser.history.slice(0, 10).map((h) => (
                            <li
                              key={h.id}
                              className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">{h.title}</p>
                                <p className="text-[11.5px] text-slate-500 tabular-nums">
                                  {h.txCode ? `${h.txCode} · ` : ''}
                                  {formatDate(h.date)} {h.time ?? ''} ·{' '}
                                  {h.status === 'pending'
                                    ? 'Chờ duyệt'
                                    : h.status === 'failed'
                                      ? 'Từ chối'
                                      : 'Hoàn tất'}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 font-bold tabular-nums ${
                                  h.points >= 0 ? 'text-emerald-700' : 'text-slate-900'
                                }`}
                              >
                                {h.points >= 0 ? '+' : ''}
                                {formatVnd(h.points)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-[12px] text-slate-500">Chưa có giao dịch phát sinh.</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL CỘNG / TRỪ TRỰC TIẾP SỐ DƯ VNĐ */}
      {adjustUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Điều chỉnh số dư VNĐ"
          className="fixed inset-0 z-80 flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-6"
          onClick={() => setAdjustTargetId(null)}
        >
          <form
            onSubmit={(e) => void handleConfirmAdjust(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full animate-rise rounded-2xl bg-white p-5 shadow-2xl sm:max-w-md"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-bold text-slate-900">Điều chỉnh số dư VNĐ</h2>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setAdjustTargetId(null)}
                className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-1 text-[12.5px] text-slate-600 tabular-nums">
              Tài khoản: <strong className="text-slate-900">{adjustUser.fullName}</strong> · Hiện có:{' '}
              <strong className="text-[#077d8e]">{formatVnd(adjustUser.points)}</strong>
            </p>

            <div className="mt-3.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAdjustOp('add')}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border text-[13px] font-semibold ${
                  adjustOp === 'add'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <Plus size={15} />
                <span>Cộng VNĐ</span>
              </button>
              <button
                type="button"
                onClick={() => setAdjustOp('sub')}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-lg border text-[13px] font-semibold ${
                  adjustOp === 'sub'
                    ? 'border-red-600 bg-red-50 text-red-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                <Minus size={15} />
                <span>Trừ VNĐ</span>
              </button>
            </div>

            <div className="mt-3">
              <label htmlFor="adm-vnd-amount" className="block text-[12px] font-semibold text-slate-700">
                Số tiền điều chỉnh (VNĐ)
              </label>
              <input
                id="adm-vnd-amount"
                type="text"
                inputMode="numeric"
                value={adjustRawAmount ? Number(adjustRawAmount).toLocaleString('vi-VN') : ''}
                onChange={(e) => setAdjustRawAmount(e.target.value.replace(/\D/g, '').slice(0, 12))}
                className="mt-1 h-11 w-full rounded-lg border border-slate-200 px-3 text-[16px] font-bold text-slate-900 tabular-nums outline-none focus:border-[#077d8e]"
              />
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {[
                  { value: 500_000, label: '500K đ' },
                  { value: 1_000_000, label: '1 Tr đ' },
                  { value: 5_000_000, label: '5 Tr đ' },
                  { value: 10_000_000, label: '10 Tr đ' },
                ].map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setAdjustRawAmount(String(preset.value))}
                    className="h-8 rounded-lg bg-slate-100 text-[11.5px] font-semibold text-slate-700 tabular-nums hover:bg-slate-200"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3">
              <label htmlFor="adm-vp-reason" className="block text-[12px] font-semibold text-slate-700">
                Lý do / Ghi chú hiển thị cho người dùng
              </label>
              <input
                id="adm-vp-reason"
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder={
                  adjustOp === 'add'
                    ? 'VD: Cộng thưởng đối soát / Quà tặng hội viên'
                    : 'VD: Khấu trừ điều chỉnh giao dịch'
                }
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-[13px] outline-none focus:border-[#077d8e]"
              />
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setAdjustTargetId(null)}
                className="h-10 flex-1 rounded-lg border border-slate-200 text-[13px] font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={adjustBusy}
                className={`h-10 flex-1 rounded-lg text-[13px] font-semibold text-white disabled:opacity-55 ${
                  adjustOp === 'add' ? 'bg-emerald-600' : 'bg-red-600'
                }`}
              >
                {adjustBusy
                  ? 'Đang cập nhật...'
                  : `Xác nhận ${adjustOp === 'add' ? 'cộng' : 'trừ'}`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL TỪ CHỐI YÊU CẦU NẠP / RÚT */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Từ chối yêu cầu giao dịch"
          className="fixed inset-0 z-80 flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-6"
          onClick={() => setRejectTarget(null)}
        >
          <form
            onSubmit={handleConfirmReject}
            onClick={(e) => e.stopPropagation()}
            className="w-full animate-rise rounded-2xl bg-white p-5 shadow-2xl sm:max-w-md"
          >
            <h2 className="text-[16px] font-bold text-slate-900">
              Từ chối yêu cầu {rejectTarget.entry.txCode ?? rejectTarget.entry.id}
            </h2>
            <p className="mt-1 text-[12.5px] text-slate-600">
              Hội viên: <strong className="text-slate-900">{rejectTarget.userName}</strong>.
              {rejectTarget.entry.kind === 'withdraw' &&
                ` Số tiền ${formatVnd(rejectTarget.entry.vndAmount ?? Math.abs(rejectTarget.entry.points))} sẽ được tự động hoàn lại vào số dư.`}
            </p>
            <input
              type="text"
              autoFocus
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Nhập lý do từ chối (tùy chọn)..."
              className="mt-3 h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] outline-none focus:border-[#077d8e]"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="h-10 flex-1 rounded-lg border border-slate-200 text-[13px] font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-10 flex-1 rounded-lg bg-red-600 text-[13px] font-semibold text-white"
              >
                Xác nhận từ chối
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL TỪ CHỐI HỒ SƠ CCCD (KYC) */}
      {kycRejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Từ chối hồ sơ KYC"
          className="fixed inset-0 z-85 flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-6"
          onClick={() => setKycRejectTarget(null)}
        >
          <form
            onSubmit={(e) => void handleConfirmRejectKyc(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full animate-rise rounded-2xl bg-white p-5 shadow-2xl sm:max-w-md"
          >
            <h2 className="text-[16px] font-bold text-slate-900">
              Từ chối hồ sơ CCCD — {kycRejectTarget.fullName}
            </h2>
            <p className="mt-1 text-[12.5px] text-slate-600">
              Hội viên sẽ nhận được thông báo và lý do để chụp/tải lại CCCD 2 mặt.
            </p>
            <input
              type="text"
              autoFocus
              value={kycRejectReason}
              onChange={(e) => setKycRejectReason(e.target.value)}
              placeholder="VD: Ảnh mặt sau bị mờ góc, vui lòng chụp lại rõ nét..."
              className="mt-3 h-10 w-full rounded-lg border border-slate-200 px-3 text-[13.5px] outline-none focus:border-[#077d8e]"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setKycRejectTarget(null)}
                className="h-10 flex-1 rounded-lg border border-slate-200 text-[13px] font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={kycBusy}
                className="h-10 flex-1 rounded-lg bg-red-600 text-[13px] font-semibold text-white disabled:opacity-50"
              >
                {kycBusy ? 'Đang xử lý...' : 'Xác nhận từ chối'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL XÁC NHẬN TẤT TOÁN HỢP ĐỒNG */}
      {settleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận tất toán hợp đồng"
          className="fixed inset-0 z-85 flex items-end justify-center bg-black/50 p-3 sm:items-center sm:p-6"
          onClick={() => !settlingBusy && setSettleTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full animate-rise rounded-2xl bg-white p-5 shadow-2xl sm:max-w-md"
          >
            <h2 className="text-[16px] font-bold text-slate-900">
              Tất toán hợp đồng {settleTarget.inv.contractCode}
            </h2>
            <p className="mt-1 text-[12.5px] text-slate-600">
              Xác nhận hoàn tất kỳ hạn và tự động cộng VNĐ vào số dư hội viên.
            </p>

            <dl className="mt-3.5 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-[13px]">
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Hội viên</dt>
                <dd className="font-semibold text-slate-900">{settleTarget.user.fullName}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Dự án</dt>
                <dd className="font-semibold text-slate-900">{settleTarget.inv.projectName}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Vốn gốc</dt>
                <dd className="font-semibold text-slate-900 tabular-nums">
                  {formatVnd(settleTarget.inv.amount)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-slate-500">Lợi nhuận ({settleTarget.inv.profitRateStr})</dt>
                <dd className="font-semibold text-emerald-700 tabular-nums">
                  +{formatVnd(settleTarget.inv.expectedProfit)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="font-semibold text-slate-700">Cộng vào số dư (VNĐ)</dt>
                <dd className="font-bold text-[#077d8e] tabular-nums">
                  +{formatVnd(settleTarget.creditVnd)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={settlingBusy}
                onClick={() => setSettleTarget(null)}
                className="h-10 flex-1 rounded-lg border border-slate-200 text-[13px] font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={settlingBusy}
                onClick={() => void handleConfirmSettleContract()}
                className="h-10 flex-1 rounded-lg bg-[#077d8e] text-[13px] font-semibold text-white hover:bg-[#083a56] disabled:opacity-50"
              >
                {settlingBusy ? 'Đang tất toán...' : 'Xác nhận tất toán'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* XEM ẢNH BIÊN LAI / CCCD TOÀN MÀN HÌNH */}
      {imageLightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={imageLightbox.title}
          className="fixed inset-0 z-90 flex flex-col bg-black/90 p-4"
          onClick={() => setImageLightbox(null)}
        >
          <div className="flex items-center justify-between gap-3 text-white">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold">{imageLightbox.title}</p>
              {imageLightbox.subtitle && (
                <p className="truncate text-[12px] text-white/75">{imageLightbox.subtitle}</p>
              )}
            </div>
            <button
              type="button"
              aria-label="Đóng xem ảnh"
              onClick={() => setImageLightbox(null)}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X size={20} />
            </button>
          </div>
          <div className="mt-3 flex min-h-0 flex-1 items-center justify-center">
            <img
              src={imageLightbox.url}
              alt={imageLightbox.title}
              className="max-h-full max-w-full rounded-lg object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}

      {/* XEM ẢNH CSKH TOÀN MÀN HÌNH */}
      {cskhPreviewImg && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-85 flex flex-col bg-black/90 p-4"
          onClick={() => setCskhPreviewImg(null)}
        >
          <div className="flex justify-end">
            <button
              type="button"
              aria-label="Đóng xem ảnh"
              onClick={() => setCskhPreviewImg(null)}
              className="grid size-10 place-items-center rounded-full bg-white/15 text-white"
            >
              <X size={20} />
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center">
            <img
              src={cskhPreviewImg.url}
              alt={cskhPreviewImg.name}
              className="max-h-full max-w-full rounded-lg object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
      {/* MODAL THÊM / SỬA GÓI DỰ ÁN */}
      {projectFormState && (
        <ProjectFormModal
          mode={projectFormState.mode}
          initialProject={projectFormState.mode === 'edit' ? projectFormState.project : null}
          onClose={() => setProjectFormState(null)}
          onSubmit={handleCreateOrUpdateProject}
        />
      )}

      {/* MODAL THAY ẢNH GÓI DỰ ÁN (CARD & 360° 16:9) */}
      {imageReplaceProject && (
        <ProjectImageReplaceModal
          project={imageReplaceProject}
          onClose={() => setImageReplaceProject(null)}
          onSave={handleSaveProjectImages}
        />
      )}

      {/* MODAL XÁC NHẬN XÓA GÓI DỰ ÁN */}
      {deleteProjectTarget && (
        <ProjectDeleteModal
          project={deleteProjectTarget.project}
          relatedContractCount={deleteProjectTarget.contractCount}
          relatedTotalAmount={deleteProjectTarget.totalAmount}
          onClose={() => setDeleteProjectTarget(null)}
          onConfirm={handleConfirmDeleteProject}
        />
      )}

      {/* MODAL HẸN GIỜ MỞ GÓI DỰ ÁN */}
      {scheduleTargetProject && (
        <ProjectScheduleModal
          project={scheduleTargetProject}
          onClose={() => setScheduleTargetProject(null)}
          onSave={handleSaveProjectSchedule}
        />
      )}

      {/* MODAL GỬI THÔNG BÁO ĐÓNG/MỞ DỰ ÁN KÈM HÌNH ẢNH */}
      {notifyModalState && (
        <ProjectNotifyModal
          projects={admin.projects}
          initialProject={notifyModalState.project}
          initialEventType={notifyModalState.eventType}
          onClose={() => setNotifyModalState(null)}
          onSend={handleSendProjectNotification}
        />
      )}
    </div>
  );
}
