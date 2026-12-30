import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatBankingCommaNumber,
  formatShortVietnamTimestamp,
  maskBankingAccount,
  parseBalanceAlertNotice,
} from '../lib/balanceAlert';
import { playSoftNotificationChime } from '../lib/soundAlert';
import { sendSystemPushNotification } from '../lib/pwaPush';
import type { DirectInboxMessage } from '../types';

export type VinClubNotificationType = 'in' | 'out' | 'project' | 'system';

export interface VinClubNotification {
  id: string;
  userId: string;
  type: VinClubNotificationType;
  title: string;
  content: string;
  // Thông tin biến động số dư (in / out)
  amount?: string;
  balance?: string;
  account?: string;
  // Thông tin dự án Rich Media (project)
  imageUrl?: string;
  projectName?: string;
  badgeText?: string;
  interestRate?: string;
  minInvest?: string;
  actionUrl?: string;
  // Trạng thái đọc & thời gian
  isRead: boolean;
  readByUserIds?: string[];
  createdAt: number | null;
  createdMs: number;
  source: 'local';
}

export function isNotificationReadForUser(
  item: VinClubNotification,
  currentUserId: string,
): boolean {
  if (item.userId === 'all') {
    if (Array.isArray(item.readByUserIds) && item.readByUserIds.includes(currentUserId)) {
      return true;
    }
    return Boolean(item.isRead);
  }
  return Boolean(item.isRead);
}

/**
 * Định dạng thời gian tương đối tiếng Việt gọn gàng:
 * "bây giờ", "1 phút trước", "2 phút trước", "1 giờ trước", "2 ngày trước"...
 */
export function formatRelativeNotificationTime(createdMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  if (diffSec < 45) return 'bây giờ';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${Math.max(1, diffMin)} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} ngày trước`;
  const d = new Date(createdMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)}`;
}

/** Chuyển đổi số tiền bất kỳ sang dạng dấu phẩy SMS Banking (VD: 36,990,000) */
function normalizeCommaAmount(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '0';
  return formatBankingCommaNumber(Number(digits));
}

/**
 * Chuẩn hóa nội dung biến động số dư (in/out) sang đúng mẫu SMS Banking VinClub.
 */
export function formatVinClubSmsBody(item: VinClubNotification): string {
  const raw = (item.content || '').trim();
  if (/^TK\s+\S+\s*\|\s*GD:\s*[+-]/i.test(raw)) {
    return raw;
  }

  const isDebit = item.type === 'out';
  const sign = isDebit ? '-' : '+';
  const defaultNd = isDebit
    ? 'RUT TIEN ve tai khoan ngan hang ca nhan'
    : 'VINCLUB cong tien thanh cong';

  const legacyMatch = raw.match(
    /^SD TK\s+(\S+)\s+([+-])([\d.,]+)\s*(?:VNĐ|VND|đồng|đ)\s+(?:lúc|luc)\s+(\d{2})-(\d{2})-(\d{4})\s+(\d{2}:\d{2})(?::\d{2})?\.\s*SD\s+([\d.,]+)\s*(?:đồng|VNĐ|VND|đ)\.(?:\s*(?:Mã|Ref)\s+.*?(?:\.\s*)?([^.]+)\.?)?/i,
  );
  if (legacyMatch) {
    const maskedAcc = maskBankingAccount(legacyMatch[1]);
    const matchSign = legacyMatch[2] === '-' ? '-' : '+';
    const amt = normalizeCommaAmount(legacyMatch[3]);
    const shortDate = `${legacyMatch[4]}/${legacyMatch[5]}/${legacyMatch[6].slice(-2)} ${legacyMatch[7]}`;
    const bal = normalizeCommaAmount(legacyMatch[8]);
    const nd = matchSign === '-' ? 'RUT TIEN ve tai khoan ngan hang ca nhan' : 'VINCLUB cong tien thanh cong';
    return `TK ${maskedAcc}|GD: ${matchSign}${amt}VND | ${shortDate} |SD:${bal}VND|ND: ${nd}`;
  }

  if (item.amount || item.balance) {
    const maskedAcc = maskBankingAccount(item.account || '18xxx018');
    const amt = normalizeCommaAmount(item.amount || '0');
    const bal = normalizeCommaAmount(item.balance || '0');
    const shortDate = formatShortVietnamTimestamp(new Date(item.createdMs));
    return `TK ${maskedAcc}|GD: ${sign}${amt}VND | ${shortDate} |SD:${bal}VND|ND: ${defaultNd}`;
  }

  return raw;
}

function mapDirectMessageToNotification(
  msg: DirectInboxMessage,
  currentUserId: string,
): VinClubNotification {
  const parsedBalance = parseBalanceAlertNotice(msg);
  const createdMs = typeof msg.createdAt === 'number' && Number.isFinite(msg.createdAt)
    ? msg.createdAt
    : Date.now();
  const isRead = Array.isArray(msg.readByUserIds) && msg.readByUserIds.includes(currentUserId);

  if (parsedBalance.isBalance) {
    return {
      id: msg.id,
      userId: msg.targetUserId,
      type: parsedBalance.isDebit ? 'out' : 'in',
      title: msg.title,
      content: msg.body,
      account: parsedBalance.accountText ?? undefined,
      amount: parsedBalance.deltaText ?? undefined,
      balance: parsedBalance.balanceText ?? undefined,
      isRead,
      readByUserIds: msg.readByUserIds,
      createdAt: createdMs,
      createdMs,
      source: 'local',
    };
  }

  const isProject =
    Boolean(msg.projectId) ||
    Boolean(msg.image) ||
    msg.id.startsWith('dm-upcoming-') ||
    (msg.eventType != null && msg.eventType !== 'general');

  if (isProject) {
    return {
      id: msg.id,
      userId: msg.targetUserId,
      type: 'project',
      title: msg.title,
      content: msg.body,
      imageUrl: msg.image,
      projectName: msg.projectName || msg.title,
      badgeText: msg.id.startsWith('dm-upcoming-') ? 'SẮP MỞ NHẬN VỐN' : 'THÔNG BÁO DỰ ÁN',
      actionUrl: msg.projectId,
      isRead,
      readByUserIds: msg.readByUserIds,
      createdAt: createdMs,
      createdMs,
      source: 'local',
    };
  }

  return {
    id: msg.id,
    userId: msg.targetUserId,
    type: 'system',
    title: msg.title,
    content: msg.body,
    isRead,
    readByUserIds: msg.readByUserIds,
    createdAt: createdMs,
    createdMs,
    source: 'local',
  };
}

export interface UseVinClubNotificationsOptions {
  currentUserId: string | null | undefined;
  enabled?: boolean;
  legacyDirectMessages?: DirectInboxMessage[];
  onMarkLegacyRead?: (id: string) => void;
  onMarkAllLegacyRead?: () => void;
}

export interface UseVinClubNotificationsResult {
  notifications: VinClubNotification[];
  unreadCount: number;
  loading: boolean;
  activeToast: VinClubNotification | null;
  dismissToast: () => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

export function useVinClubNotifications({
  currentUserId,
  enabled = true,
  legacyDirectMessages = [],
  onMarkLegacyRead,
  onMarkAllLegacyRead,
}: UseVinClubNotificationsOptions): UseVinClubNotificationsResult {
  const [activeToast, setActiveToast] = useState<VinClubNotification | null>(null);
  const legacyInitUidRef = useRef<string | null>(null);
  const knownLegacyIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const triggerDropdownToast = useCallback((item: VinClubNotification) => {
    setActiveToast(item);
    playSoftNotificationChime();

    const pushBody =
      item.type === 'in' || item.type === 'out'
        ? formatVinClubSmsBody(item)
        : item.projectName || item.content || item.title;

    void sendSystemPushNotification({
      title:
        item.type === 'in' || item.type === 'out'
          ? 'VinClub · Thông báo biến động số dư'
          : item.type === 'project'
            ? 'VinClub · Thông báo dự án'
            : `VinClub · ${item.title}`,
      body: pushBody,
      tag: `vinclub-ntf-${item.id}`,
      action: 'notifications',
    });

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const durationMs = item.type === 'project' ? 6500 : 5500;
    toastTimerRef.current = window.setTimeout(() => {
      setActiveToast((curr) => (curr?.id === item.id ? null : curr));
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setActiveToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const uid = currentUserId?.trim() || null;
    const onlyNotifs = legacyDirectMessages.filter((m) => m.kind === 'notification');

    if (legacyInitUidRef.current !== uid) {
      legacyInitUidRef.current = uid;
      knownLegacyIdsRef.current = new Set(onlyNotifs.map((m) => m.id));
      return;
    }

    if (!enabled || !uid) return;

    const fresh = onlyNotifs.filter((m) => !knownLegacyIdsRef.current.has(m.id));
    if (fresh.length === 0) return;

    fresh.forEach((m) => knownLegacyIdsRef.current.add(m.id));
    triggerDropdownToast(mapDirectMessageToNotification(fresh[0], uid));
  }, [legacyDirectMessages, currentUserId, enabled, triggerDropdownToast]);

  const notifications = useMemo(() => {
    const uid = currentUserId?.trim() || 'guest';
    return legacyDirectMessages
      .filter((m) => m.kind === 'notification')
      .map((msg) => mapDirectMessageToNotification(msg, uid))
      .sort((a, b) => b.createdMs - a.createdMs);
  }, [legacyDirectMessages, currentUserId]);

  const unreadCount = useMemo(() => {
    const uid = currentUserId?.trim() || 'guest';
    return notifications.filter((item) => !isNotificationReadForUser(item, uid)).length;
  }, [notifications, currentUserId]);

  const markAsRead = useCallback(
    async (id: string) => {
      const uid = currentUserId?.trim();
      const target = notifications.find((item) => item.id === id);
      if (!target) return;
      if (uid && isNotificationReadForUser(target, uid)) return;
      onMarkLegacyRead?.(id);
    },
    [currentUserId, notifications, onMarkLegacyRead],
  );

  const markAllAsRead = useCallback(async () => {
    const uid = currentUserId?.trim();
    const unread = notifications.filter((item) => !isNotificationReadForUser(item, uid || 'guest'));
    if (unread.length === 0) return;
    onMarkAllLegacyRead?.();
  }, [currentUserId, notifications, onMarkAllLegacyRead]);

  return {
    notifications,
    unreadCount,
    loading: false,
    activeToast,
    dismissToast,
    markAsRead,
    markAllAsRead,
  };
}
