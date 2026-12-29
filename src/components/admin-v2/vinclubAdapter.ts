import { getTierForPoints } from '../../data/account';
import { parseProfitRateNum } from '../../data/projects';
import { BOOTSTRAP_ADMIN_UID } from '../../firebase';
import { formatVnd } from '../../lib/format';
import { isUserCurrentlyOnline } from '../../lib/firestoreSync';
import { isReservedAdminUsername } from '../../lib/passwordAuth';
import { getEffectiveProjectTiming } from '../../lib/projectSchedule';
import { computeLockedProjectBalance, DAILY_INTEREST_TIER_LABELS } from '../../services/dailyInterestService';
import type {
  AdminAuditLogRecord,
  AdminUserRecord,
  CardTier,
  CskhChatMessage,
  DirectInboxMessage,
  InvestmentBrand,
  InvestmentProject,
  LinkedCard,
} from '../../types';
import type {
  AdminNotification,
  ChatConversation,
  ChatMessage,
  PropertyItem,
  PropertyStatus,
  PropertyType,
  UserHistoryEntry,
  UserMailItem,
} from './types';

export interface StoredLetterVisualMeta {
  pdfFileName?: string;
  fileSize?: string;
  logoUrl?: string;
  logoScale?: number;
  sealUrl?: string;
  sealScale?: number;
  templateId?: string;
}

export interface AdminUiLocalMeta {
  featuredIds: string[];
  savedIds: string[];
  userNotes: Record<string, string>;
  deletedMailIds: string[];
  letterMetaById: Record<string, StoredLetterVisualMeta>;
}

const AVATAR_PALETTE = ['#584CF4', '#F46B5B', '#1BB97D', '#38BDF8', '#FFA56B', '#A855F7'];

export function brandToPropertyType(brand: InvestmentBrand): PropertyType {
  switch (brand) {
    case 'Quỹ VinGroup':
      return 'house';
    case 'Vinhomes':
      return 'apartment';
    case 'Vinpearl':
      return 'office';
    case 'VinFast':
      return 'land';
  }
}

export function propertyTypeToBrand(category: PropertyType): InvestmentBrand {
  switch (category) {
    case 'house':
      return 'Quỹ VinGroup';
    case 'apartment':
      return 'Vinhomes';
    case 'office':
      return 'Vinpearl';
    case 'land':
      return 'VinFast';
  }
}

export function getEffectiveUserTier(user: AdminUserRecord): CardTier {
  return user.tierLockedByAdmin && user.tier ? user.tier : getTierForPoints(user.points);
}

export function getUserInitials(name: string): string {
  const clean = (name || 'HV').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase() || 'HV';
}

export function getAvatarColorForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function formatCompactVnd(amount: number): string {
  if (!Number.isFinite(amount)) return '0 đ';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    const val = abs / 1_000_000_000;
    return `${sign}${val % 1 === 0 ? val.toFixed(0) : val.toFixed(2).replace(/\.?0+$/, '')} tỷ`;
  }
  if (abs >= 1_000_000) {
    const val = abs / 1_000_000;
    return `${sign}${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, '')} tr`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k đ`;
  }
  return `${sign}${new Intl.NumberFormat('vi-VN').format(abs)} đ`;
}

/** Hiển thị đầy đủ toàn bộ số tài khoản ngân hàng của hội viên, KHÔNG che ẩn theo yêu cầu quản trị viên. */
export function formatUnmaskedBankNumber(card?: LinkedCard | null): string {
  if (!card) return '';
  const raw = (card.accountNumber ?? '').replace(/\s+/g, '');
  if (raw) {
    const digitsOnly = raw.replace(/\D/g, '');
    if (digitsOnly.length >= 6 && digitsOnly === raw) {
      return digitsOnly.replace(/(\d{4})(?=\d)/g, '$1 ');
    }
    return raw;
  }
  return card.last4 ? `•••• ${card.last4}` : '';
}

export function getPrimaryCard(user: AdminUserRecord): LinkedCard | null {
  if (!user.cards || user.cards.length === 0) return null;
  return user.cards.find((c) => c.isDefault) ?? user.cards[0] ?? null;
}

export function mapProjectToPropertyItem(
  project: InvestmentProject,
  allUsers: AdminUserRecord[],
  uiMeta: AdminUiLocalMeta,
  index: number,
): PropertyItem {
  const category = brandToPropertyType(project.brand);
  const profitRateNum =
    typeof project.profitRateNum === 'number' && project.profitRateNum > 0
      ? project.profitRateNum
      : parseProfitRateNum(project.profitRate);
  const durationMinutes =
    typeof project.durationMinutes === 'number' && project.durationMinutes >= 1
      ? Math.round(project.durationMinutes)
      : Math.max(1, Math.round(project.durationDays || 10));

  const activeContractsCount = allUsers.reduce(
    (sum, u) =>
      sum + u.investments.filter((inv) => inv.projectId === project.id && inv.status === 'active').length,
    0,
  );
  const totalContractsCount = allUsers.reduce(
    (sum, u) => sum + u.investments.filter((inv) => inv.projectId === project.id).length,
    0,
  );

  const now = Date.now();
  const timing = getEffectiveProjectTiming(project, now);
  const isOpen = timing.isEffectivelyOpen;
  let status: PropertyStatus = 'draft';
  if (isOpen) {
    status = project.progressPercent >= 100 ? 'rented' : 'active';
  } else if (timing.isPendingScheduledOpen) {
    status = 'pending';
  } else {
    status = 'draft';
  }

  const featured =
    uiMeta.featuredIds.length > 0
      ? uiMeta.featuredIds.includes(project.id)
      : isOpen && index < 4;

  return {
    id: project.id,
    title: project.name,
    category,
    price: project.minInvestmentRaw,
    address: project.location,
    sqft: durationMinutes,
    beds: profitRateNum,
    baths: project.progressPercent,
    kitchens: activeContractsCount,
    imageUrl: project.image,
    featured,
    saved: uiMeta.savedIds.includes(project.id),
    status,
    inquiriesCount: totalContractsCount,
    monthlyYield: profitRateNum,
    updatedAt: new Date(project.openedAt || Date.now()).toISOString().slice(0, 10),
    notes: project.description,
    vinclub: {
      brand: project.brand,
      scaleText: project.scaleText,
      profitRate: project.profitRate,
      profitRateNum,
      durationMinutes,
      durationText: project.durationText || `${durationMinutes} phút`,
      minInvestmentRaw: project.minInvestmentRaw,
      maxInvestmentRaw: project.maxInvestmentRaw,
      progressPercent: project.progressPercent,
      isOpen,
      scheduledOpenAt: project.scheduledOpenAt ?? null,
      openedAt: project.openedAt ?? null,
      autoCloseAt: project.autoCloseAt ?? null,
      autoNotifyOnToggle: project.autoNotifyOnToggle ?? true,
      panoramaImage: project.panoramaImage,
      paymentTerms: project.paymentTerms,
      projectValuation: project.projectValuation,
      badge: project.badge,
      rawProject: project,
    },
  };
}

export const SEED_DEMO_USER_IDS = new Set(['u-nam', 'u-linh', 'u-hung', 'u-anh']);

export function isSystemOrSeedUser(user: AdminUserRecord): boolean {
  return (
    SEED_DEMO_USER_IDS.has(user.id) ||
    user.id === BOOTSTRAP_ADMIN_UID ||
    isReservedAdminUsername(user.username || '')
  );
}

export function parseRegistrationEpochMs(user: AdminUserRecord): number {
  if (typeof user.createdAtMs === 'number' && Number.isFinite(user.createdAtMs) && user.createdAtMs > 0) {
    return user.createdAtMs;
  }
  const raw = (user.registeredAt || '').trim();
  if (!raw) return 0;
  // Format "YYYY-MM-DD HH:mm" or "YYYY-MM-DD"
  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[\sT](\d{2}):(\d{2}))?/);
  if (isoMatch) {
    const [, y, m, d, hh = '00', mm = '00'] = isoMatch;
    const ms = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  // Format "DD/MM/YYYY" with optional time
  const vnMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[,\s]+(\d{1,2}):(\d{2}))?/);
  if (vnMatch) {
    const [, d, m, y, hh = '00', mm = '00'] = vnMatch;
    const ms = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function mapUserToConversation(
  user: AdminUserRecord,
  allCskhMessages: CskhChatMessage[],
  allDirectMessages: DirectInboxMessage[],
  unreadCount: number,
  uiMeta: AdminUiLocalMeta,
  readNotificationIds: readonly string[] = [],
  nowMs: number = Date.now(),
): ChatConversation {
  const userMsgs = allCskhMessages
    .filter((m) => m.userId === user.id && !(m.from === 'user' && m.delivery))
    .sort((a, b) => a.timestamp - b.timestamp);

  const mappedMessages: ChatMessage[] = userMsgs.map((m) => ({
    id: m.id,
    sender: m.from === 'admin' ? 'admin' : 'user',
    text: m.text || undefined,
    imageUrl: m.images?.[0]?.url,
    images: m.images,
    timestamp: m.timeLabel || new Date(m.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    createdAt: m.timestamp,
    delivery: m.delivery,
  }));

  const primaryCard = getPrimaryCard(user);
  const effectiveTier = getEffectiveUserTier(user);
  const tierLabel = DAILY_INTEREST_TIER_LABELS[effectiveTier];
  const lockedProjectBalance =
    typeof user.lockedProjectBalance === 'number'
      ? user.lockedProjectBalance
      : computeLockedProjectBalance(user.investments);

  const latestActiveInv = user.investments.find((i) => i.status === 'active') ?? user.investments[0];
  const propertyTitle = latestActiveInv
    ? `${latestActiveInv.projectName} · ${tierLabel}`
    : `${tierLabel} · ${formatVnd(user.points)}`;

  const lastMsg = userMsgs[userMsgs.length - 1];
  const registeredAtMs = parseRegistrationEpochMs(user);
  const lastActivityTs = Math.max(lastMsg?.timestamp ?? 0, registeredAtMs);
  let lastUpdated = lastMsg?.timeLabel || '';
  if (!lastUpdated && registeredAtMs > 0) {
    const regDate = new Date(registeredAtMs);
    const nowDate = new Date();
    const isSameDay =
      regDate.getFullYear() === nowDate.getFullYear() &&
      regDate.getMonth() === nowDate.getMonth() &&
      regDate.getDate() === nowDate.getDate();
    lastUpdated = isSameDay
      ? regDate.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      : `${String(regDate.getDate()).padStart(2, '0')}/${String(regDate.getMonth() + 1).padStart(2, '0')}`;
  }
  if (!lastUpdated) {
    lastUpdated = user.registeredAt || 'Mới ĐK';
  }
  const isNewMember =
    !isSystemOrSeedUser(user) && !readNotificationIds.includes(`reg-user-${user.id}`);

  const mailbox: UserMailItem[] = allDirectMessages
    .filter(
      (dm) =>
        dm.kind === 'inbox' &&
        (dm.targetUserId === user.id || dm.targetUserId === 'all') &&
        !uiMeta.deletedMailIds.includes(dm.id),
    )
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((dm) => {
      const visual = uiMeta.letterMetaById[dm.id];
      const isRead = dm.readByUserIds.includes(user.id);
      const slug = dm.title
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 42);
      return {
        id: dm.id,
        templateId: visual?.templateId,
        title: dm.title,
        pdfFileName: visual?.pdfFileName || `${slug || 'Thu-VinClub'}.pdf`,
        fileSize: visual?.fileSize || '360 KB',
        sentAt: `${dm.date.split('-').reverse().join('/')}, ${dm.time}`,
        senderName: dm.sender || 'Ban Quản trị VinClub',
        content: dm.body,
        logoUrl: visual?.logoUrl,
        logoScale: visual?.logoScale,
        sealUrl: visual?.sealUrl,
        sealScale: visual?.sealScale,
        status: isRead ? 'read' : 'delivered',
        requiresSignature: dm.requiresSignature,
        contractCode: dm.contractCode,
        contractStatus: dm.contractStatus,
        signedAt: dm.signedAt,
        signedByName: dm.signedByName,
        signatureDataUrl: dm.signatureDataUrl,
        isBroadcastAll: dm.targetUserId === 'all',
      };
    });

  const historyEntries: UserHistoryEntry[] = user.history.map((entry) => {
    const absAmount = Math.abs(entry.vndAmount ?? entry.points);
    const sign = entry.points >= 0 ? '+' : '-';
    const statusLabel =
      entry.status === 'pending'
        ? 'Chờ duyệt'
        : entry.status === 'failed'
          ? 'Từ chối'
          : 'Hoàn tất';
    return {
      id: entry.id,
      type: 'account_updated',
      title: entry.title,
      detail: `${sign}${formatVnd(absAmount)} · ${statusLabel}${entry.channel ? ` · ${entry.channel}` : ''}${entry.note ? ` · ${entry.note}` : ''}`,
      timestamp: entry.time ? `${entry.date} ${entry.time}` : entry.date,
      txMeta: {
        entryId: entry.id,
        userId: user.id,
        kind: entry.kind ?? (entry.points >= 0 ? 'deposit' : 'withdraw'),
        status: entry.status ?? 'completed',
        points: entry.points,
        vndAmount: absAmount,
        txCode: entry.txCode,
        channel: entry.channel,
        receiptImage: entry.receiptImage,
      },
    };
  });

  const bankName = primaryCard
    ? primaryCard.bankFullName || primaryCard.bank
    : 'Chưa liên kết ngân hàng';
  const bankAccountNumber = primaryCard ? formatUnmaskedBankNumber(primaryCard) : 'Chưa cập nhật';

  return {
    id: user.id,
    userName: user.fullName || user.username,
    userPhone: user.phone || user.info?.phone || 'Chưa cập nhật',
    userInitials: getUserInitials(user.fullName || user.username),
    avatarColor: getAvatarColorForId(user.id),
    avatarUrl: user.avatarUrl ?? null,
    propertyId: latestActiveInv?.projectId,
    propertyTitle,
    online: isUserCurrentlyOnline(user, nowMs),
    lastActiveAt: user.lastActiveAt ?? null,
    needsSupport: unreadCount > 0,
    unreadCount,
    status: unreadCount > 0 ? 'open' : 'resolved',
    lastUpdated,
    lastActivityTs,
    registeredAtMs,
    isNewMember,
    profile: {
      userCode: user.memberCode || user.id,
      email: user.info?.email || '',
      address: user.info?.address || '',
      registeredAt: user.registeredAt || '',
      verified: user.kyc.status === 'verified',
      verifiedTickActive: user.kyc.status === 'verified',
      balance: user.points,
      accountDisabled: Boolean(user.accountLocked),
      bankName,
      bankAccountNumber,
      mailbox,
      historyEntries,
      preferredCategory: latestActiveInv
        ? brandToPropertyType(latestActiveInv.brand)
        : 'apartment',
      budgetRange: formatVnd(user.points),
      preferredArea: user.info?.province || 'Việt Nam',
      purpose: `${tierLabel} · ${user.investments.length} hợp đồng`,
      viewedPropertiesCount: user.investments.length,
      savedPropertiesCount: user.cards.length,
      adminNote: uiMeta.userNotes[user.id] || '',
      effectiveTier,
      tierLockedByAdmin: Boolean(user.tierLockedByAdmin),
      dailyInterestEnabled: user.dailyInterestEnabled !== false,
      withdrawLocked: Boolean(user.withdrawLocked),
      withdrawLockReason: user.withdrawLockReason ?? null,
      accountLockReason: user.accountLockReason ?? null,
      lockedProjectBalance,
      totalProfitAccumulated: user.totalProfitAccumulated ?? 0,
    },
    messages: mappedMessages,
    vinclubUser: user,
  };
}

export function buildLiveAdminNotifications(params: {
  users: AdminUserRecord[];
  cskhMessages: CskhChatMessage[];
  cskhUnreadByAdmin: Record<string, number>;
  auditLogs: AdminAuditLogRecord[];
  readIds: string[];
  dismissedIds: string[];
  externalNotifications: AdminNotification[];
  nowMs?: number;
}): AdminNotification[] {
  const {
    users,
    cskhMessages,
    cskhUnreadByAdmin,
    auditLogs,
    readIds,
    dismissedIds,
    externalNotifications,
    nowMs = Date.now(),
  } = params;

  const readSet = new Set(readIds);
  const dismissedSet = new Set(dismissedIds);
  const items: AdminNotification[] = [];

  for (const user of users) {
    const initials = getUserInitials(user.fullName || user.username);
    const avatarColor = getAvatarColorForId(user.id);
    const avatarUrl = user.avatarUrl ?? null;
    const online = isUserCurrentlyOnline(user, nowMs);

    // 1. Giao dịch Nạp / Rút đang chờ duyệt
    for (const tx of user.history) {
      if (tx.status !== 'pending') continue;
      const id = `tx-pending-${user.id}-${tx.id}`;
      if (dismissedSet.has(id)) continue;
      const isDeposit = tx.kind === 'deposit' || tx.points > 0;
      const absAmount = Math.abs(tx.vndAmount ?? tx.points);
      items.push({
        id,
        type: 'history_activity',
        userName: user.fullName,
        userInitials: initials,
        avatarColor,
        avatarUrl,
        online,
        title: `${isDeposit ? 'Yêu cầu nạp tiền' : 'Yêu cầu rút tiền'} · ${formatVnd(absAmount)}`,
        preview: `${user.fullName} (${user.memberCode})${tx.channel ? ` · ${tx.channel}` : ''}${tx.txCode ? ` · Mã ${tx.txCode}` : ''}`,
        timestamp: tx.time ? `${tx.time}` : tx.date,
        createdAt: Date.now() + 3_000_000,
        read: readSet.has(id),
        target: {
          kind: 'user_profile',
          conversationId: user.id,
          section: 'history',
        },
        pendingTx: {
          userId: user.id,
          entryId: tx.id,
          kind: isDeposit ? 'deposit' : 'withdraw',
          amount: absAmount,
          txCode: tx.txCode,
          channel: tx.channel,
        },
      });
    }

    // 2. Hồ sơ KYC chờ duyệt
    if (user.kyc.status === 'pending') {
      const id = `kyc-pending-${user.id}-${user.kyc.submittedAt ?? 0}`;
      if (!dismissedSet.has(id)) {
        items.push({
          id,
          type: 'account_updated',
          userName: user.fullName,
          userInitials: initials,
          avatarColor,
          avatarUrl,
          online,
          title: `Chờ duyệt định danh CCCD (KYC) · ${user.fullName}`,
          preview: `Hội viên ${user.memberCode} đã gửi ảnh CCCD 2 mặt cần Quản trị viên xác thực.`,
          timestamp: user.kyc.submittedAt
            ? new Date(user.kyc.submittedAt).toLocaleTimeString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Mới gửi',
          createdAt: (user.kyc.submittedAt ?? Date.now()) + 2_000_000,
          read: readSet.has(id),
          target: {
            kind: 'user_profile',
            conversationId: user.id,
            section: 'account',
          },
          pendingKyc: {
            userId: user.id,
          },
        });
      }
    }

    // 3. Tin nhắn CSKH chưa đọc từ hội viên
    const unread = cskhUnreadByAdmin[user.id] ?? 0;
    const latestUserMsg = [...cskhMessages]
      .filter((m) => m.userId === user.id && m.from === 'user')
      .sort((a, b) => b.timestamp - a.timestamp)[0];
    if (latestUserMsg && unread > 0) {
      const id = `cskh-msg-${latestUserMsg.id}`;
      if (!dismissedSet.has(id)) {
        items.push({
          id,
          type: 'chat_message',
          userName: user.fullName,
          userInitials: initials,
          avatarColor,
          avatarUrl,
          online,
          title: `Tin nhắn CSKH mới (${unread}) · ${user.fullName}`,
          preview:
            latestUserMsg.text ||
            (latestUserMsg.images?.length ? 'Đã gửi hình ảnh đính kèm' : 'Có tin nhắn mới'),
          timestamp: latestUserMsg.timeLabel,
          createdAt: latestUserMsg.timestamp + 1_500_000,
          read: false,
          target: {
            kind: 'chat',
            conversationId: user.id,
          },
        });
      }
    }

    // 4. Hợp đồng đầu tư đang hoạt động gần nhất
    const latestActiveInv = user.investments.find((inv) => inv.status === 'active');
    if (latestActiveInv) {
      const id = `inv-active-${latestActiveInv.id}`;
      if (!dismissedSet.has(id)) {
        items.push({
          id,
          type: 'property_interest',
          userName: user.fullName,
          userInitials: initials,
          avatarColor,
          avatarUrl,
          online,
          title: `${user.fullName} tham gia ${latestActiveInv.projectName}`,
          preview: `Vốn ${formatVnd(latestActiveInv.amount)} · Lợi nhuận dự kiến +${formatVnd(latestActiveInv.expectedProfit)} (${latestActiveInv.durationText})`,
          timestamp: latestActiveInv.startDate,
          createdAt: latestActiveInv.signedAt,
          read: readSet.has(id),
          target: {
            kind: 'user_profile',
            conversationId: user.id,
            section: 'history',
          },
        });
      }
    }

    // 5. Thông báo thành viên mới đăng ký (hiển thị nổi bật chưa đọc trên Chuông thông báo)
    const regId = `reg-user-${user.id}`;
    if (!dismissedSet.has(regId)) {
      const isSeedOrSystem = isSystemOrSeedUser(user);
      const regMs = parseRegistrationEpochMs(user);
      const isRead = isSeedOrSystem ? true : readSet.has(regId);
      const primaryCard = getPrimaryCard(user);
      items.push({
        id: regId,
        type: 'account_registered',
        userName: user.fullName,
        userInitials: initials,
        avatarColor,
        avatarUrl,
        online,
        title: isSeedOrSystem
          ? `Hội viên: ${user.fullName}`
          : `Thành viên mới đăng ký: ${user.fullName}`,
        preview: [
          user.username ? `@${user.username}` : null,
          user.phone ? `SĐT: ${user.phone}` : null,
          user.memberCode ? `Mã HV: ${user.memberCode}` : null,
          user.referralCode ? `Mã GT: ${user.referralCode}` : null,
          primaryCard ? `${primaryCard.bank} · ${formatUnmaskedBankNumber(primaryCard)}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        timestamp:
          regMs > 0
            ? new Date(regMs).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
            : user.registeredAt || 'Vừa ĐK',
        createdAt: !isRead ? Math.max(regMs, Date.now()) + 4_000_000 : regMs || 1000,
        read: isRead,
        target: {
          kind: 'user_profile',
          conversationId: user.id,
          section: 'account',
        },
        newMemberUserId: isSeedOrSystem ? undefined : user.id,
      });
    }
  }

  // 6. Nhật ký thao tác gần nhất
  for (const log of auditLogs.slice(0, 12)) {
    const id = `audit-${log.id}`;
    if (dismissedSet.has(id)) continue;
    const matchedUser = log.targetUserId
      ? users.find((u) => u.id === log.targetUserId)
      : undefined;
    items.push({
      id,
      type: 'history_activity',
      userName: matchedUser?.fullName || log.actorName || 'Admin',
      userInitials: getUserInitials(matchedUser?.fullName || log.actorName || 'AL'),
      avatarColor: getAvatarColorForId(matchedUser?.id || log.id),
      avatarUrl: matchedUser?.avatarUrl ?? null,
      online: matchedUser ? isUserCurrentlyOnline(matchedUser, nowMs) : false,
      title: log.targetLabel ? `${log.targetLabel}` : 'Hoạt động quản trị',
      preview: log.summary,
      timestamp: new Date(log.timestamp).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      createdAt: log.timestamp,
      read: true,
      target: matchedUser
        ? {
            kind: 'user_profile',
            conversationId: matchedUser.id,
            section: 'history',
          }
        : {
            kind: 'chat',
            conversationId: users[0]?.id ?? '',
          },
    });
  }

  // 7. Thông báo đẩy vào từ bridge ANH_LEO_USER_SYNC_V1
  for (const ext of externalNotifications) {
    if (dismissedSet.has(ext.id)) continue;
    items.push({
      ...ext,
      read: ext.read || readSet.has(ext.id),
    });
  }

  return items
    .sort((a, b) => {
      if (a.read !== b.read) return a.read ? 1 : -1;
      return (b.createdAt ?? 0) - (a.createdAt ?? 0);
    })
    .slice(0, 60);
}
