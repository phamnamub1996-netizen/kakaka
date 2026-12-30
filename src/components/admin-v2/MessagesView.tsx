import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  AlertCircle,
  CheckCheck,
  ChevronRight,
  ImagePlus,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { compressProjectImage } from '../../lib/imageCompress';
import type { CardTier } from '../../types';
import type {
  AppLanguage,
  ChatConversation,
  PdfLetterTemplate,
  UserMailItem,
  UserProfileSection,
} from './types';
import { ADMIN_AVATAR_URL, ADMIN_NAME } from './i18n';
import { UserProfilePage } from './UserProfilePage';

interface MessagesViewProps {
  conversations: ChatConversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onBackToList: () => void;
  onSendMessage: (
    conversationId: string,
    payload: { text?: string; imageUrl?: string },
  ) => void;
  onRetryMessage?: (conversationId: string, messageId: string) => void;
  onDeleteMessage?: (conversationId: string, messageId: string) => Promise<void> | void;
  onClearConversation?: (conversationId: string) => Promise<void> | void;
  quickTemplates: string[];
  onUpdateQuickTemplates: (next: string[]) => void;
  customerQuickTemplates: string[];
  onUpdateCustomerQuickTemplates: (next: string[]) => void;
  onSaveUserAdminNote: (conversationId: string, note: string) => void;
  onAdjustBalance: (userId: string, deltaVnd: number, reason: string) => Promise<void> | void;
  onToggleAccountLock: (userId: string, locked: boolean) => Promise<void> | void;
  onResetUserPassword?: (
    userId: string,
    newPassword: string,
    confirmPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteUser: (userId: string) => Promise<boolean> | boolean;
  onToggleKyc: (userId: string, approve: boolean) => Promise<void> | void;
  onUpdateUserTier: (userId: string, tier: CardTier | 'auto') => Promise<void> | void;
  onToggleDailyInterest: (userId: string, enabled: boolean) => Promise<void> | void;
  onToggleWithdrawLock: (userId: string, locked: boolean) => Promise<void> | void;
  onApproveTx: (userId: string, entryId: string) => void;
  onRejectTx: (userId: string, entryId: string) => void;
  onSettleInvestment: (userId: string, investmentId: string) => Promise<void> | void;
  onSendUserMail: (
    conversationId: string,
    mailItem: UserMailItem,
    options: { syncToChat: boolean; requiresSignature: boolean },
  ) => Promise<void> | void;
  onDeleteUserMail?: (conversationId: string, mailId: string) => void;
  onSendBroadcastNotice: (payload: {
    targetUserId: 'all' | string;
    kind: 'notification' | 'inbox';
    title: string;
    body: string;
  }) => Promise<void> | void;
  pdfTemplates?: PdfLetterTemplate[];
  onSavePdfTemplate?: (tpl: PdfLetterTemplate) => void;
  onDeletePdfTemplate?: (id: string) => void;
  adminLogo?: string | null;
  onUpdateAdminLogo?: (logo: string | null) => void;
  adminLogoScale?: number;
  onUpdateAdminLogoScale?: (scale: number) => void;
  adminSeal?: string | null;
  onUpdateAdminSeal?: (seal: string | null) => void;
  adminSealScale?: number;
  onUpdateAdminSealScale?: (scale: number) => void;
  openProfileRequest?: {
    conversationId: string;
    section?: UserProfileSection;
    nonce: number;
  } | null;
  onConsumeProfileRequest?: () => void;
  language: AppLanguage;
}

export function MessagesView({
  conversations,
  activeConversationId,
  onSelectConversation,
  onBackToList,
  onSendMessage,
  onRetryMessage,
  onDeleteMessage,
  onClearConversation,
  quickTemplates,
  onUpdateQuickTemplates,
  customerQuickTemplates,
  onUpdateCustomerQuickTemplates,
  onSaveUserAdminNote,
  onAdjustBalance,
  onToggleAccountLock,
  onResetUserPassword,
  onDeleteUser,
  onToggleKyc,
  onUpdateUserTier,
  onToggleDailyInterest,
  onToggleWithdrawLock,
  onApproveTx,
  onRejectTx,
  onSettleInvestment,
  onSendUserMail,
  onDeleteUserMail,
  onSendBroadcastNotice,
  pdfTemplates,
  onSavePdfTemplate,
  onDeletePdfTemplate,
  adminLogo,
  onUpdateAdminLogo,
  adminLogoScale,
  onUpdateAdminLogoScale,
  adminSeal,
  onUpdateAdminSeal,
  adminSealScale,
  onUpdateAdminSealScale,
  openProfileRequest,
  onConsumeProfileRequest,
  language,
}: MessagesViewProps) {
  const isVi = language === 'vi';
  const [userSearch, setUserSearch] = useState('');
  const [listFilter, setListFilter] = useState<'all' | 'online' | 'new' | 'unread' | 'pending'>('all');
  const [draftText, setDraftText] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [compressingImg, setCompressingImg] = useState(false);
  const [showQuickTemplates, setShowQuickTemplates] = useState(true);
  const [editingTemplatesOpen, setEditingTemplatesOpen] = useState(false);
  const [templateTab, setTemplateTab] = useState<'admin' | 'customer'>('admin');
  const [templateDrafts, setTemplateDrafts] = useState<string[]>(quickTemplates);
  const [newTemplateText, setNewTemplateText] = useState('');
  const [viewingProfile, setViewingProfile] = useState(false);
  const [profileSection, setProfileSection] = useState<UserProfileSection | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  // Quick Broadcast Notification Modal
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | string>('all');
  const [broadcastKind, setBroadcastKind] = useState<'notification' | 'inbox'>('notification');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [deleteTargetConv, setDeleteTargetConv] = useState<ChatConversation | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [confirmClearThread, setConfirmClearThread] = useState(false);
  const [clearingThread, setClearingThread] = useState(false);
  const [viewportBox, setViewportBox] = useState<{ top: number; height: number; keyboardOpen: boolean } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activeConversation = useMemo(
    () =>
      activeConversationId
        ? conversations.find((c) => c.id === activeConversationId) ?? null
        : null,
    [conversations, activeConversationId],
  );

  const newMembersCount = useMemo(
    () => conversations.filter((c) => c.isNewMember).length,
    [conversations],
  );

  const onlineMembersCount = useMemo(
    () => conversations.filter((c) => c.online).length,
    [conversations],
  );

  const filteredConversations = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      if (listFilter === 'online' && !c.online) return false;
      if (listFilter === 'new' && !c.isNewMember) return false;
      if (listFilter === 'unread' && c.unreadCount <= 0) return false;
      if (listFilter === 'pending') {
        const hasPendingTx = Boolean(
          c.vinclubUser?.history.some((h) => h.status === 'pending'),
        );
        const hasPendingKyc = c.vinclubUser?.kyc.status === 'pending';
        if (!hasPendingTx && !hasPendingKyc) return false;
      }
      if (!q) return true;
      return (
        c.userName.toLowerCase().includes(q) ||
        c.propertyTitle.toLowerCase().includes(q) ||
        c.userPhone.toLowerCase().includes(q) ||
        c.profile.userCode.toLowerCase().includes(q) ||
        (c.vinclubUser?.username?.toLowerCase().includes(q) ?? false) ||
        (c.vinclubUser?.referralCode?.toLowerCase().includes(q) ?? false) ||
        (c.profile.bankAccountNumber?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [conversations, userSearch, listFilter]);

  useEffect(() => {
    if (!activeConversationId) {
      setViewingProfile(false);
      setProfileSection(null);
      return;
    }
    if (
      openProfileRequest &&
      openProfileRequest.conversationId === activeConversationId
    ) {
      return;
    }
  }, [activeConversationId, openProfileRequest]);

  useEffect(() => {
    if (
      openProfileRequest &&
      activeConversationId &&
      openProfileRequest.conversationId === activeConversationId
    ) {
      setViewingProfile(true);
      setProfileSection(openProfileRequest.section ?? null);
      onConsumeProfileRequest?.();
    }
  }, [openProfileRequest, activeConversationId, onConsumeProfileRequest]);

  useEffect(() => {
    setConfirmDeleteMsgId(null);
    setConfirmClearThread(false);
  }, [activeConversationId]);

  useEffect(() => {
    if (!activeConversationId || viewingProfile) {
      setViewportBox(null);
      return undefined;
    }
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const syncViewport = () => {
      const keyboardOpen = window.innerHeight - vv.height > 120;
      setViewportBox({
        top: Math.max(0, Math.round(vv.offsetTop)),
        height: Math.max(240, Math.round(vv.height)),
        keyboardOpen,
      });
    };
    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
    };
  }, [activeConversationId, viewingProfile]);

  // Phòng đang mở trên màn hình thì tin mới đến được tính là đã đọc.
  const activeUnread = activeConversation?.unreadCount ?? 0;
  useEffect(() => {
    if (!activeConversationId || viewingProfile || activeUnread <= 0) return undefined;
    const markRead = () => {
      if (document.visibilityState === 'visible') onSelectConversation(activeConversationId);
    };
    markRead();
    document.addEventListener('visibilitychange', markRead);
    return () => document.removeEventListener('visibilitychange', markRead);
  }, [activeConversationId, activeUnread, viewingProfile]);

  // Theo id tin cuối (không theo số lượng) vì mỗi phòng chỉ giữ 50 tin mới nhất.
  const lastMessageId = activeConversation?.messages[activeConversation.messages.length - 1]?.id;

  useEffect(() => {
    if (!activeConversation || viewingProfile) return;
    messagesEndRef.current?.scrollIntoView({ behavior: viewportBox?.keyboardOpen ? 'auto' : 'smooth' });
  }, [activeConversation?.id, lastMessageId, viewingProfile, viewportBox?.height]);

  useEffect(() => {
    if (editingTemplatesOpen) {
      setTemplateDrafts(templateTab === 'admin' ? quickTemplates : customerQuickTemplates);
      setNewTemplateText('');
    }
  }, [editingTemplatesOpen, templateTab, quickTemplates, customerQuickTemplates]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [draftText, activeConversationId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressingImg(true);
    try {
      const compressed = await compressProjectImage(file, {
        maxWidth: 1080,
        maxHeight: 1080,
        maxChars: 190_000,
      });
      setPendingImage(compressed.dataUrl);
    } catch {
      // Ignore invalid image
    } finally {
      setCompressingImg(false);
    }
  };

  const handleSubmitMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation) return;
    const cleanText = draftText.trim();
    if (!cleanText && !pendingImage) return;

    onSendMessage(activeConversation.id, {
      text: cleanText || undefined,
      imageUrl: pendingImage || undefined,
    });
    setDraftText('');
    setPendingImage(null);
  };

  const handleAddTemplateDraft = () => {
    const trimmed = newTemplateText.trim();
    if (!trimmed) return;
    setTemplateDrafts((prev) => [...prev, trimmed]);
    setNewTemplateText('');
  };

  const handleSaveTemplates = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = templateDrafts.map((item) => item.trim()).filter(Boolean);
    const withNew = newTemplateText.trim()
      ? [...cleaned, newTemplateText.trim()]
      : cleaned;
    if (templateTab === 'admin') {
      onUpdateQuickTemplates(withNew);
    } else {
      onUpdateCustomerQuickTemplates(withNew);
    }
    setNewTemplateText('');
    setEditingTemplatesOpen(false);
  };

  const handleSubmitBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastBody.trim() || broadcastBusy) return;
    setBroadcastBusy(true);
    try {
      await onSendBroadcastNotice({
        targetUserId: broadcastTarget,
        kind: broadcastKind,
        title: broadcastTitle.trim(),
        body: broadcastBody.trim(),
      });
      setBroadcastTitle('');
      setBroadcastBody('');
      setBroadcastOpen(false);
    } finally {
      setBroadcastBusy(false);
    }
  };

  return (
    <section className="max-w-3xl mx-auto">
      <div className="space-y-4 animate-fade-in">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">
              {isVi ? 'Hội viên & Tin nhắn CSKH' : 'Members & Support Chat'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span>
                {isVi
                  ? `${conversations.length} hội viên`
                  : `${conversations.length} members`}
              </span>
              {onlineMembersCount > 0 && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-emerald-400 font-semibold inline-flex items-center gap-1">
                    <span className="inline-block w-2 h-2 rounded-full bg-[#22c55e] shadow-[0_0_6px_rgba(34,197,94,0.9)]" />
                    {isVi
                      ? `${onlineMembersCount} đang hoạt động`
                      : `${onlineMembersCount} online`}
                  </span>
                </>
              )}
              <span className="text-slate-600">·</span>
              <span>
                {isVi
                  ? 'Chạm để chat trực tiếp hoặc mở hồ sơ quản trị'
                  : 'Tap to chat live or open member profile'}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setBroadcastOpen(true)}
            aria-label={isVi ? 'Gửi thông báo tới hội viên' : 'Broadcast notification'}
            title={isVi ? 'Gửi thông báo tới hội viên' : 'Broadcast notification'}
            className="h-11 px-3.5 rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 touch-manipulation shadow-lg shadow-[#584CF4]/25"
          >
            <Megaphone className="w-4 h-4" />
            <span className="hidden sm:inline">{isVi ? 'Gửi thông báo' : 'Broadcast'}</span>
          </button>
        </div>

        {/* Search + Filter Pills */}
        <div className="space-y-2.5">
          <div className="h-[48px] rounded-[16px] bg-[#252642] px-4 flex items-center gap-3 focus-within:ring-2 focus-within:ring-[#584CF4]">
            <Search className="w-4 h-4 text-[#5D52FF] shrink-0" />
            <input
              type="search"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={
                isVi
                  ? 'Tìm tên, SĐT, mã hội viên, số tài khoản...'
                  : 'Search name, phone, code, bank account...'
              }
              className="w-full bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
            />
            {userSearch && (
              <button
                type="button"
                onClick={() => setUserSearch('')}
                aria-label="Clear search"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'all', label: isVi ? 'Tất cả hội viên' : 'All', badge: 0 },
                { id: 'online', label: isVi ? 'Đang hoạt động' : 'Active Now', badge: onlineMembersCount },
                { id: 'new', label: isVi ? 'Thành viên mới' : 'New Members', badge: newMembersCount },
                { id: 'unread', label: isVi ? 'Tin chưa đọc' : 'Unread Chat', badge: 0 },
                { id: 'pending', label: isVi ? 'Chờ duyệt Nạp/Rút/KYC' : 'Pending Approval', badge: 0 },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setListFilter(f.id)}
                className={`h-8 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  listFilter === f.id
                    ? 'bg-[#584CF4] text-white'
                    : f.id === 'new' && f.badge > 0
                      ? 'bg-[#1BB97D]/15 text-[#3BE3A5] border border-[#1BB97D]/35 hover:bg-[#1BB97D]/25'
                      : 'bg-[#252642] text-slate-300 hover:bg-[#2E3054]'
                }`}
              >
                <span>{f.label}</span>
                {f.badge > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#1BB97D] text-[#0E1726] text-[10px] font-mono font-extrabold inline-flex items-center justify-center tabular-nums">
                    {f.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Member List */}
        <div className="space-y-2.5">
          {filteredConversations.length === 0 ? (
            <div className="rounded-[22px] bg-[#252642] p-8 text-center">
              <p className="text-sm font-medium text-slate-300">
                {isVi ? 'Không tìm thấy hội viên phù hợp' : 'No matching members'}
              </p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const lastMsg = conv.messages[conv.messages.length - 1];
              const regSummaryParts = [
                conv.vinclubUser?.username ? `@${conv.vinclubUser.username}` : null,
                conv.userPhone && conv.userPhone !== 'Chưa cập nhật'
                  ? `SĐT ${conv.userPhone}`
                  : null,
                conv.vinclubUser?.referralCode
                  ? `Mã GT ${conv.vinclubUser.referralCode}`
                  : null,
              ].filter(Boolean);

              const previewText = lastMsg
                ? lastMsg.imageUrl && !lastMsg.text
                  ? isVi
                    ? '[Hình ảnh]'
                    : '[Image]'
                  : lastMsg.text || ''
                : conv.isNewMember
                  ? isVi
                    ? `Thành viên mới đăng ký${regSummaryParts.length ? ` · ${regSummaryParts.join(' · ')}` : ''}`
                    : `Newly registered member${regSummaryParts.length ? ` · ${regSummaryParts.join(' · ')}` : ''}`
                  : isVi
                    ? 'Chưa có tin nhắn CSKH · Bấm để chat trực tiếp'
                    : 'No messages yet · Tap to start live chat';

              const pendingTxCount =
                conv.vinclubUser?.history.filter((h) => h.status === 'pending').length ?? 0;

              return (
                <div
                  key={conv.id}
                  onClick={() => {
                    setDraftText('');
                    setPendingImage(null);
                    setViewingProfile(false);
                    onSelectConversation(conv.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setViewingProfile(false);
                      onSelectConversation(conv.id);
                    }
                  }}
                  className={`w-full min-h-[78px] p-3.5 rounded-[22px] hover:bg-[#2C2E50] active:scale-[0.99] flex items-center gap-3.5 text-left transition-all cursor-pointer touch-manipulation ${
                    conv.isNewMember
                      ? 'bg-[#1F2A3E] ring-1 ring-[#1BB97D]/45'
                      : 'bg-[#252642]'
                  }`}
                >
                  <span
                    style={{ backgroundColor: conv.avatarColor }}
                    className={`relative w-12 h-12 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0 transition-all duration-300 ${
                      conv.online
                        ? 'ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.75)]'
                        : 'ring-2 ring-white/10'
                    }`}
                  >
                    {conv.avatarUrl ? (
                      <img
                        src={conv.avatarUrl}
                        alt={conv.userName}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      conv.userInitials
                    )}
                    {conv.online && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 flex w-3.5 h-3.5"
                        aria-label={isVi ? 'Đang hoạt động' : 'Active now'}
                        title={isVi ? 'Đang hoạt động trên ứng dụng' : 'Active in app'}
                      >
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" />
                        <span className="relative inline-flex w-3.5 h-3.5 rounded-full bg-[#22c55e] ring-2 ring-[#252642] shadow-[0_0_8px_rgba(34,197,94,0.95)]" />
                      </span>
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] sm:text-[15px] font-bold text-white truncate min-w-0">
                        {conv.userName}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {conv.lastUpdated}
                      </span>
                    </div>

                    {(conv.isNewMember || conv.profile.accountDisabled || pendingTxCount > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {conv.isNewMember && (
                          <span className="px-1.5 py-0.5 rounded bg-[#1BB97D]/20 border border-[#1BB97D]/40 text-[#3BE3A5] text-[10px] font-extrabold leading-none shrink-0 whitespace-nowrap">
                            {isVi ? 'MỚI ĐĂNG KÝ' : 'NEW MEMBER'}
                          </span>
                        )}
                        {conv.profile.accountDisabled && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F46B5B]/20 text-[#F46B5B] text-[10px] font-bold leading-none shrink-0">
                            KHÓA
                          </span>
                        )}
                        {pendingTxCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold leading-none shrink-0">
                            {pendingTxCount} CHỜ DUYỆT
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-[11px] font-medium text-[#38BDF8] truncate mt-0.5">
                      {conv.propertyTitle}
                    </p>

                    <p
                      className={`text-xs truncate mt-0.5 ${
                        conv.isNewMember && !lastMsg
                          ? 'text-[#3BE3A5] font-medium'
                          : 'text-slate-300/80'
                      }`}
                    >
                      {lastMsg?.sender === 'admin' ? `${isVi ? 'Bạn: ' : 'You: '}` : ''}
                      {previewText}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectConversation(conv.id);
                        setProfileSection('account');
                        setViewingProfile(true);
                      }}
                      aria-label={isVi ? 'Mở hồ sơ hội viên' : 'Open profile'}
                      title={isVi ? 'Mở hồ sơ hội viên' : 'Open profile'}
                      className="h-9 px-2.5 rounded-xl bg-[#1D1E36] hover:bg-[#584CF4] text-slate-200 hover:text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <UserRound className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{isVi ? 'Hồ sơ' : 'Profile'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTargetConv(conv);
                      }}
                      aria-label={isVi ? `Xóa người dùng ${conv.userName}` : `Delete ${conv.userName}`}
                      title={isVi ? 'Xóa người dùng' : 'Delete user'}
                      className="w-9 h-9 rounded-xl bg-[#1D1E36] hover:bg-[#F46B5B]/20 text-slate-400 hover:text-[#F46B5B] flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    {conv.unreadCount > 0 && (
                      <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#F46B5B] text-[11px] font-mono font-bold text-white flex items-center justify-center tabular-nums">
                        {conv.unreadCount}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* FULL-SCREEN LIVE CSKH CHAT OVERLAY */}
      {activeConversation && (
        <div
          data-sync-hook="chat"
          data-user-code={activeConversation.profile.userCode}
          style={
            viewportBox
              ? { top: `${viewportBox.top}px`, height: `${viewportBox.height}px`, bottom: 'auto' }
              : undefined
          }
          className="fixed inset-x-0 top-0 bottom-0 z-50 flex flex-col bg-[#191930] animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={activeConversation.userName}
        >
          <header className="px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-[#20213B] border-b border-white/8 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onBackToList}
                aria-label={isVi ? 'Quay lại danh sách' : 'Back to list'}
                className="w-11 h-11 rounded-2xl bg-[#2B2D4E] hover:bg-[#383A64] active:scale-95 text-white flex items-center justify-center cursor-pointer shrink-0 touch-manipulation transition-transform"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setViewingProfile(true)}
                aria-label={isVi ? 'Xem hồ sơ người dùng' : 'View user profile'}
                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group touch-manipulation"
              >
                <span
                  style={{ backgroundColor: activeConversation.avatarColor }}
                  className={`relative w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 group-active:scale-95 transition-all duration-300 ${
                    activeConversation.online
                      ? 'ring-2 ring-emerald-400 shadow-[0_0_14px_rgba(16,185,129,0.75)]'
                      : 'ring-2 ring-transparent group-hover:ring-[#584CF4]'
                  }`}
                >
                  {activeConversation.avatarUrl ? (
                    <img
                      src={activeConversation.avatarUrl}
                      alt={activeConversation.userName}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    activeConversation.userInitials
                  )}
                  {activeConversation.online && (
                    <span
                      className="absolute -bottom-0.5 -right-0.5 flex w-3 h-3"
                      aria-label={isVi ? 'Đang hoạt động' : 'Active now'}
                    >
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" />
                      <span className="relative inline-flex w-3 h-3 rounded-full bg-[#22c55e] ring-2 ring-[#20213B] shadow-[0_0_8px_rgba(34,197,94,0.95)]" />
                    </span>
                  )}
                </span>

                <div className="min-w-0">
                  <h3 className="text-[15px] sm:text-base font-bold text-white group-hover:text-[#9F97FF] transition-colors truncate">
                    {activeConversation.userName}
                  </h3>
                  <p className="text-[11px] font-medium truncate flex items-center gap-1.5">
                    {activeConversation.online ? (
                      <span className="text-emerald-400 font-semibold shrink-0">
                        ● {isVi ? 'Đang hoạt động' : 'Active now'}
                      </span>
                    ) : (
                      <span className="text-slate-400 shrink-0">
                        {isVi ? 'Ngoại tuyến' : 'Offline'}
                      </span>
                    )}
                    <span className="text-slate-500">·</span>
                    <span className="text-[#38BDF8] truncate">{activeConversation.propertyTitle}</span>
                  </p>
                </div>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onClearConversation && activeConversation.messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearThread(true)}
                  aria-label={isVi ? 'Xóa toàn bộ cuộc trò chuyện' : 'Clear conversation'}
                  title={isVi ? 'Xóa toàn bộ cuộc trò chuyện' : 'Clear conversation'}
                  className="h-9 w-9 rounded-xl bg-[#2B2D4E] hover:bg-[#F46B5B]/20 text-slate-300 hover:text-[#F46B5B] flex items-center justify-center cursor-pointer transition-colors touch-manipulation"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewingProfile(true)}
                className="h-9 px-3 rounded-xl bg-[#2B2D4E] hover:bg-[#584CF4] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <UserRound className="w-3.5 h-3.5" />
                <span>{isVi ? 'Hồ sơ' : 'Profile'}</span>
              </button>
            </div>
          </header>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 space-y-3.5 overscroll-contain">
            <div className="max-w-4xl mx-auto space-y-3.5">
              {activeConversation.messages.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  {isVi
                    ? `Chưa có tin nhắn với ${activeConversation.userName}. Gửi lời chào hoặc chọn mẫu trả lời nhanh bên dưới.`
                    : `No messages with ${activeConversation.userName} yet.`}
                </div>
              ) : (
                activeConversation.messages.map((msg) => {
                  const isAdmin = msg.sender === 'admin';
                  const imageList =
                    msg.images && msg.images.length > 0
                      ? msg.images.map((im) => im.url)
                      : msg.imageUrl
                        ? [msg.imageUrl]
                        : [];
                  const isConfirmingDelete = confirmDeleteMsgId === msg.id;
                  const isDeletingThis = deletingMsgId === msg.id;
                  const deleteAction = onDeleteMessage ? (
                    isConfirmingDelete ? (
                      <div className="flex items-center gap-1 shrink-0 mb-1">
                        <button
                          type="button"
                          disabled={isDeletingThis}
                          onClick={async () => {
                            setDeletingMsgId(msg.id);
                            try {
                              await onDeleteMessage(activeConversation.id, msg.id);
                            } finally {
                              setDeletingMsgId(null);
                              setConfirmDeleteMsgId(null);
                            }
                          }}
                          className="h-7 px-2 rounded-lg bg-[#F46B5B] hover:bg-[#FF7D6E] text-[10px] font-bold text-white cursor-pointer disabled:opacity-50 inline-flex items-center gap-1 touch-manipulation"
                        >
                          {isDeletingThis && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>{isVi ? 'Xóa' : 'Delete'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isDeletingThis}
                          onClick={() => setConfirmDeleteMsgId(null)}
                          className="h-7 px-2 rounded-lg bg-[#2B2D4E] hover:bg-[#383A64] text-[10px] font-semibold text-slate-200 cursor-pointer touch-manipulation"
                        >
                          {isVi ? 'Hủy' : 'No'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMsgId(msg.id)}
                        aria-label={isVi ? 'Xóa tin nhắn này' : 'Delete this message'}
                        title={isVi ? 'Xóa tin nhắn (đồng bộ tới hội viên)' : 'Delete message'}
                        className="w-7 h-7 rounded-full bg-[#242642]/80 hover:bg-[#F46B5B]/20 text-slate-400 hover:text-[#F46B5B] flex items-center justify-center shrink-0 mb-1 opacity-75 sm:opacity-0 sm:group-hover/msg:opacity-100 focus:opacity-100 transition-opacity cursor-pointer touch-manipulation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  ) : null;

                  return (
                    <div
                      key={msg.id}
                      className={`group/msg flex items-end gap-2 ${
                        isAdmin ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {!isAdmin && (
                        <button
                          type="button"
                          onClick={() => setViewingProfile(true)}
                          style={{ backgroundColor: activeConversation.avatarColor }}
                          className={`relative w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0 mb-1 cursor-pointer transition-all ${
                            activeConversation.online
                              ? 'ring-2 ring-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.75)]'
                              : 'hover:ring-2 hover:ring-[#584CF4]'
                          }`}
                        >
                          {activeConversation.avatarUrl ? (
                            <img
                              src={activeConversation.avatarUrl}
                              alt={activeConversation.userName}
                              className="w-full h-full rounded-full object-cover"
                            />
                          ) : (
                            activeConversation.userInitials
                          )}
                          {activeConversation.online && (
                            <span
                              className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#22c55e] ring-1 ring-[#18192E] shadow-[0_0_6px_rgba(34,197,94,0.95)]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      )}

                      {isAdmin && deleteAction}

                      <div
                        className={`max-w-[78%] sm:max-w-[66%] rounded-[20px] px-3.5 py-2.5 space-y-2 ${
                          isAdmin
                            ? 'bg-[#584CF4] text-white rounded-br-md'
                            : 'bg-[#27294A] text-slate-100 rounded-bl-md'
                        }`}
                      >
                        {imageList.map((imgSrc, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setZoomImageUrl(imgSrc)}
                            className="block rounded-2xl overflow-hidden cursor-pointer"
                          >
                            <img
                              src={imgSrc}
                              alt="Chat attachment"
                              referrerPolicy="no-referrer"
                              className="w-full max-w-[270px] max-h-[220px] object-cover rounded-2xl"
                            />
                          </button>
                        ))}

                        {msg.text && (
                          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                            {msg.text}
                          </p>
                        )}

                        <div
                          className={`flex items-center gap-1 text-[10px] font-mono tabular-nums ${
                            isAdmin
                              ? 'justify-end text-white/75'
                              : 'justify-start text-slate-400'
                          }`}
                        >
                          <span>{isAdmin ? ADMIN_NAME : activeConversation.userName}</span>
                          <span>·</span>
                          <span>{msg.timestamp}</span>
                          {isAdmin && msg.delivery === 'sending' && (
                            <Loader2
                              className="w-3 h-3 ml-0.5 animate-spin"
                              aria-label={isVi ? 'Đang gửi' : 'Sending'}
                            />
                          )}
                          {isAdmin && !msg.delivery && (
                            <CheckCheck
                              className="w-3 h-3 ml-0.5"
                              aria-label={isVi ? 'Đã gửi' : 'Sent'}
                            />
                          )}
                        </div>

                        {isAdmin && msg.delivery === 'failed' && (
                          <button
                            type="button"
                            onClick={() => onRetryMessage?.(activeConversation.id, msg.id)}
                            className="flex w-full items-center justify-end gap-1 text-[11px] font-semibold text-[#FFD1CB] cursor-pointer touch-manipulation"
                          >
                            <AlertCircle className="w-3 h-3" />
                            <span>{isVi ? 'Chưa gửi được · Gửi lại' : 'Not sent · Retry'}</span>
                          </button>
                        )}
                      </div>

                      {!isAdmin && deleteAction}

                      {isAdmin && (
                        <img
                          src={ADMIN_AVATAR_URL}
                          alt={ADMIN_NAME}
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded-full object-cover shrink-0 mb-1 ring-1 ring-[#584CF4]"
                        />
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Quick Reply Templates Strip */}
          {showQuickTemplates && (
            <div className="px-3.5 sm:px-6 py-2 bg-[#20213B] border-t border-white/6 shrink-0">
              <div className="max-w-4xl mx-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTemplatesOpen(true)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#34365E] hover:bg-[#414475] text-[#FFA56B] text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer touch-manipulation"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Sửa mẫu' : 'Edit'}</span>
                </button>

                <div className="flex gap-2 overflow-x-auto no-scrollbar touch-pan-x flex-1">
                  {quickTemplates.map((tpl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setDraftText(tpl)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#2B2D4E] hover:bg-[#3A3C6B] active:scale-[0.98] text-xs text-slate-200 whitespace-nowrap shrink-0 cursor-pointer touch-manipulation transition-all"
                    >
                      {tpl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Pending Image Preview */}
          {pendingImage && (
            <div className="px-4 sm:px-6 py-2 bg-[#1D1E37] border-t border-white/6 shrink-0">
              <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={pendingImage}
                    alt="Attachment preview"
                    className="w-12 h-12 rounded-xl object-cover ring-1 ring-[#584CF4]"
                  />
                  <span className="text-xs text-slate-300">
                    {isVi ? 'Ảnh đính kèm đã nén sẵn sàng gửi' : 'Image ready to send'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingImage(null)}
                  aria-label="Remove attachment"
                  className="w-9 h-9 rounded-xl bg-[#2B2D4E] text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Composer Bar */}
          <form
            onSubmit={handleSubmitMessage}
            className={`px-3 sm:px-6 pt-2.5 bg-[#20213B] border-t border-white/8 shrink-0 ${
              viewportBox?.keyboardOpen ? 'pb-2' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]'
            }`}
          >
            <div className="max-w-4xl mx-auto flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />

              <button
                type="button"
                disabled={compressingImg}
                onClick={() => fileInputRef.current?.click()}
                aria-label={isVi ? 'Gửi ảnh' : 'Send photo'}
                className="w-11 h-11 rounded-2xl bg-[#2B2D4E] hover:bg-[#363963] text-[#38BDF8] flex items-center justify-center cursor-pointer shrink-0 touch-manipulation"
              >
                {compressingImg ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <ImagePlus className="w-5 h-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowQuickTemplates((prev) => !prev)}
                aria-label={isVi ? 'Tin nhắn mẫu nhanh' : 'Quick templates'}
                className={`w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer shrink-0 touch-manipulation transition-colors ${
                  showQuickTemplates
                    ? 'bg-[#35365C] text-[#FFA56B]'
                    : 'bg-[#2B2D4E] hover:bg-[#363963] text-slate-300'
                }`}
              >
                <Sparkles className="w-5 h-5" />
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                enterKeyHint="send"
                maxLength={2000}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleSubmitMessage(e);
                  }
                }}
                placeholder={
                  isVi
                    ? `Nhắn cho ${activeConversation.userName}...`
                    : `Message ${activeConversation.userName}...`
                }
                style={{ colorScheme: 'dark', WebkitTextFillColor: '#FFFFFF' }}
                className="flex-1 min-w-0 min-h-[46px] max-h-[132px] py-3 px-4 rounded-2xl bg-[#191930] text-[16px] leading-5 text-white caret-[#8E86FF] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#584CF4] resize-none overflow-y-auto"
              />

              <button
                type="submit"
                aria-label={isVi ? 'Gửi tin nhắn' : 'Send'}
                disabled={(!draftText.trim() && !pendingImage) || compressingImg}
                className="w-12 h-11 rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] disabled:opacity-40 active:scale-95 text-white flex items-center justify-center cursor-pointer shrink-0 touch-manipulation transition-all"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* User Profile Full-Screen Page */}
      {activeConversation && viewingProfile && (
        <UserProfilePage
          conversation={activeConversation}
          onBack={() => setViewingProfile(false)}
          onSaveAdminNote={onSaveUserAdminNote}
          onAdjustBalance={onAdjustBalance}
          onToggleAccountLock={onToggleAccountLock}
          onResetUserPassword={onResetUserPassword}
          onDeleteUser={async (uid) => {
            const ok = await onDeleteUser(uid);
            if (ok) {
              setViewingProfile(false);
            }
            return ok;
          }}
          onToggleKyc={onToggleKyc}
          onUpdateUserTier={onUpdateUserTier}
          onToggleDailyInterest={onToggleDailyInterest}
          onToggleWithdrawLock={onToggleWithdrawLock}
          onApproveTx={onApproveTx}
          onRejectTx={onRejectTx}
          onSettleInvestment={onSettleInvestment}
          onSendUserMail={onSendUserMail}
          onDeleteUserMail={onDeleteUserMail}
          pdfTemplates={pdfTemplates}
          onSavePdfTemplate={onSavePdfTemplate}
          onDeletePdfTemplate={onDeletePdfTemplate}
          adminLogo={adminLogo}
          onUpdateAdminLogo={onUpdateAdminLogo}
          adminLogoScale={adminLogoScale}
          onUpdateAdminLogoScale={onUpdateAdminLogoScale}
          adminSeal={adminSeal}
          onUpdateAdminSeal={onUpdateAdminSeal}
          adminSealScale={adminSealScale}
          onUpdateAdminSealScale={onUpdateAdminSealScale}
          initialSection={profileSection}
          language={language}
        />
      )}

      {/* Edit Quick Reply Templates Modal (Both Admin & Customer Suggestions) */}
      {editingTemplatesOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-4"
          onClick={() => setEditingTemplatesOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveTemplates}
            className="w-full md:max-w-lg max-h-[88dvh] flex flex-col bg-[#21223B] border border-white/10 rounded-t-[28px] md:rounded-[28px] overflow-hidden animate-sheet-up"
          >
            <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-white">
                  {isVi ? 'Chỉnh sửa tin nhắn nhanh (Đồng bộ CSKH)' : 'Edit Quick Reply Templates'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isVi
                    ? 'Tùy chỉnh cả mẫu trả lời của Admin và câu hỏi gợi ý phía hội viên'
                    : 'Customize Admin replies and member quick prompts'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTemplatesOpen(false)}
                className="w-10 h-10 rounded-xl bg-[#2B2D4E] text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-3 shrink-0">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#191930]">
                <button
                  type="button"
                  onClick={() => setTemplateTab('admin')}
                  className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                    templateTab === 'admin' ? 'bg-[#584CF4] text-white' : 'text-slate-400'
                  }`}
                >
                  {isVi ? 'Mẫu trả lời Admin' : 'Admin Replies'}
                </button>
                <button
                  type="button"
                  onClick={() => setTemplateTab('customer')}
                  className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                    templateTab === 'customer' ? 'bg-[#584CF4] text-white' : 'text-slate-400'
                  }`}
                >
                  {isVi ? 'Gợi ý phía Hội viên' : 'Member Prompts'}
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5 overscroll-contain">
              {templateDrafts.map((tpl, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={tpl}
                    onChange={(e) => {
                      const next = [...templateDrafts];
                      next[index] = e.target.value;
                      setTemplateDrafts(next);
                    }}
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#191930] text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTemplateDrafts((prev) => prev.filter((_, i) => i !== index))
                    }
                    aria-label="Delete template"
                    className="w-11 h-11 rounded-xl bg-[#2B2D4E] hover:bg-[#F46B5B]/20 text-[#F46B5B] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              <div className="pt-2 border-t border-white/8 flex items-center gap-2">
                <input
                  type="text"
                  value={newTemplateText}
                  onChange={(e) => setNewTemplateText(e.target.value)}
                  placeholder={isVi ? 'Nhập tin nhắn mẫu mới...' : 'Add new template...'}
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#191930] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1BB97D]"
                />
                <button
                  type="button"
                  onClick={handleAddTemplateDraft}
                  aria-label="Add template"
                  className="w-11 h-11 rounded-xl bg-[#1BB97D] text-[#0E1726] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-white/8 flex items-center gap-3 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setEditingTemplatesOpen(false)}
                className="min-h-[46px] px-4 rounded-2xl bg-[#2B2D4E] text-xs font-semibold text-slate-200 cursor-pointer"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[46px] rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] text-white text-sm font-bold cursor-pointer"
              >
                {isVi ? 'Lưu & Đồng bộ ngay' : 'Save & Sync'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Broadcast Notification Modal */}
      {broadcastOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-4"
          onClick={() => setBroadcastOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSubmitBroadcast(e)}
            className="w-full md:max-w-lg bg-[#21223B] border border-white/10 rounded-t-[28px] md:rounded-[28px] p-5 space-y-4 animate-sheet-up"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {isVi ? 'Gửi Thông báo / Thư hệ thống' : 'Send Broadcast Notice'}
              </h3>
              <button
                type="button"
                onClick={() => setBroadcastOpen(false)}
                className="w-10 h-10 rounded-xl bg-[#2B2D4E] text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isVi ? 'Người nhận' : 'Recipient'}
                </label>
                <select
                  value={broadcastTarget}
                  onChange={(e) => setBroadcastTarget(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#191930] text-xs text-white border border-white/10 focus:border-[#584CF4] focus:outline-none"
                >
                  <option value="all">{isVi ? 'Toàn bộ hội viên' : 'All Members'}</option>
                  {conversations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.userName} ({c.profile.userCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isVi ? 'Loại gửi' : 'Channel'}
                </label>
                <select
                  value={broadcastKind}
                  onChange={(e) => setBroadcastKind(e.target.value as 'notification' | 'inbox')}
                  className="w-full h-11 px-3 rounded-xl bg-[#191930] text-xs text-white border border-white/10 focus:border-[#584CF4] focus:outline-none"
                >
                  <option value="notification">{isVi ? 'Thông báo (Chuông)' : 'Notification'}</option>
                  <option value="inbox">{isVi ? 'Hòm thư hội viên' : 'Member Inbox'}</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {isVi ? 'Tiêu đề' : 'Title'}
              </label>
              <input
                type="text"
                required
                value={broadcastTitle}
                onChange={(e) => setBroadcastTitle(e.target.value)}
                placeholder={isVi ? 'VD: Thông báo mở gói đầu tư ưu đãi mới...' : 'Notice title...'}
                className="w-full h-11 px-3.5 rounded-xl bg-[#191930] text-sm text-white border border-white/10 focus:border-[#584CF4] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {isVi ? 'Nội dung' : 'Message'}
              </label>
              <textarea
                rows={4}
                required
                value={broadcastBody}
                onChange={(e) => setBroadcastBody(e.target.value)}
                placeholder={isVi ? 'Nhập nội dung thông báo gửi tới hội viên...' : 'Message content...'}
                className="w-full p-3.5 rounded-xl bg-[#191930] text-sm text-white border border-white/10 focus:border-[#584CF4] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={broadcastBusy}
              className="w-full min-h-[46px] rounded-2xl bg-[#584CF4] hover:bg-[#665BFF] disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
            >
              {broadcastBusy ? 'Đang gửi...' : isVi ? 'Gửi ngay theo thời gian thực' : 'Send Now'}
            </button>
          </form>
        </div>
      )}

      {/* Zoom Image Modal */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-[75] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomImageUrl(null)}
            aria-label="Close zoomed photo"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomImageUrl}
            alt="Zoomed attachment"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85dvh] rounded-2xl object-contain"
          />
        </div>
      )}

      {/* Confirm Delete User Modal (from Member List) */}
      {deleteTargetConv && (
        <div
          className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={isVi ? 'Xác nhận xóa người dùng' : 'Confirm delete user'}
          onClick={() => {
            if (!deletingUser) setDeleteTargetConv(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[24px] bg-[#21223B] border border-[#F46B5B]/35 p-5 space-y-4 shadow-2xl animate-scale-up"
          >
            <div className="flex items-start gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#F46B5B]/20 text-[#F46B5B] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white">
                  {isVi ? 'Xóa vĩnh viễn người dùng?' : 'Permanently delete user?'}
                </h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {isVi
                    ? `Tài khoản ${deleteTargetConv.userName} (${deleteTargetConv.profile.userCode}) cùng lịch sử chat và thông báo riêng sẽ bị xóa khỏi ứng dụng.`
                    : `Account ${deleteTargetConv.userName} (${deleteTargetConv.profile.userCode}) and its chat history will be removed from the app.`}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#191930] border border-white/8 px-3.5 py-2.5 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{isVi ? 'Hội viên' : 'Member'}</span>
                <span className="font-semibold text-white truncate">{deleteTargetConv.userName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{isVi ? 'Số điện thoại' : 'Phone'}</span>
                <span className="font-mono text-slate-200">{deleteTargetConv.userPhone}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{isVi ? 'Số dư' : 'Balance'}</span>
                <span className="font-mono font-bold text-[#1BB97D]">
                  {new Intl.NumberFormat('vi-VN').format(deleteTargetConv.profile.balance ?? 0)} đ
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteTargetConv(null)}
                className="min-h-[44px] rounded-xl bg-[#2B2D4E] hover:bg-[#383B66] text-xs font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={async () => {
                  setDeletingUser(true);
                  try {
                    const ok = await onDeleteUser(deleteTargetConv.id);
                    if (ok) {
                      setDeleteTargetConv(null);
                    }
                  } finally {
                    setDeletingUser(false);
                  }
                }}
                className="min-h-[44px] rounded-xl bg-[#F46B5B] hover:bg-[#FF7D6E] text-xs font-bold text-white cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {deletingUser && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {deletingUser
                    ? isVi
                      ? 'Đang xóa...'
                      : 'Deleting...'
                    : isVi
                      ? 'Xác nhận xóa'
                      : 'Delete User'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Confirm Clear Conversation Modal */}
      {confirmClearThread && activeConversation && onClearConversation && (
        <div
          className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label={isVi ? 'Xác nhận xóa cuộc trò chuyện' : 'Confirm clear conversation'}
          onClick={() => {
            if (!clearingThread) setConfirmClearThread(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[24px] bg-[#21223B] border border-[#F46B5B]/35 p-5 space-y-4 shadow-2xl animate-scale-up"
          >
            <div className="flex items-start gap-3">
              <span className="w-11 h-11 rounded-2xl bg-[#F46B5B]/20 text-[#F46B5B] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white">
                  {isVi ? 'Xóa toàn bộ cuộc trò chuyện?' : 'Clear entire conversation?'}
                </h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {isVi
                    ? `Tất cả ${activeConversation.messages.length} tin nhắn với ${activeConversation.userName} sẽ bị xóa trên cả màn hình Admin và phía hội viên.`
                    : `All ${activeConversation.messages.length} messages with ${activeConversation.userName} will be removed for both Admin and member.`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={clearingThread}
                onClick={() => setConfirmClearThread(false)}
                className="min-h-[44px] rounded-xl bg-[#2B2D4E] hover:bg-[#383B66] text-xs font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={clearingThread}
                onClick={async () => {
                  setClearingThread(true);
                  try {
                    await onClearConversation(activeConversation.id);
                    setConfirmClearThread(false);
                  } finally {
                    setClearingThread(false);
                  }
                }}
                className="min-h-[44px] rounded-xl bg-[#F46B5B] hover:bg-[#FF7D6E] text-xs font-bold text-white cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {clearingThread && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {clearingThread
                    ? isVi
                      ? 'Đang xóa...'
                      : 'Clearing...'
                    : isVi
                      ? 'Xóa tất cả'
                      : 'Clear All'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
