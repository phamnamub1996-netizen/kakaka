import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Timestamp,
  arrayUnion,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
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
  createdAt: Timestamp | null;
  createdMs: number;
  source: 'firestore' | 'legacy';
}

const NOTIFICATIONS_COLLECTION = 'notifications';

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
 * Chuẩn hóa nội dung biến động số dư (in/out) sang đúng mẫu SMS Banking VinClub:
 * - Cộng tiền: "TK 18xxx018|GD: +36,990,000VND | 15/01/26 15:30 |SD:37,089,000VND|ND: VINCLUB cong tien thanh cong"
 * - Trừ tiền:  "TK 18xxx018|GD: -36,990,000VND | 15/01/26 15:29 |SD:99,000VND|ND: RUT TIEN ve tai khoan ngan hang ca nhan"
 */
export function formatVinClubSmsBody(item: VinClubNotification): string {
  const raw = (item.content || '').trim();
  // Nếu nội dung đã ở đúng định dạng SMS banking mới
  if (/^TK\s+\S+\s*\|\s*GD:\s*[+-]/i.test(raw)) {
    return raw;
  }

  const isDebit = item.type === 'out';
  const sign = isDebit ? '-' : '+';
  const defaultNd = isDebit
    ? 'RUT TIEN ve tai khoan ngan hang ca nhan'
    : 'VINCLUB cong tien thanh cong';

  // Chuyển đổi từ mẫu cũ: "SD TK 1012345678 +2.500.000 VNĐ lúc 27-12-2026 21:55:12. SD 15.750.000 đồng. Mã ..."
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

  // Dự phòng từ các trường metadata rời (account / amount / balance)
  if (item.amount || item.balance) {
    const maskedAcc = maskBankingAccount(item.account || '18xxx018');
    const amt = normalizeCommaAmount(item.amount || '0');
    const bal = normalizeCommaAmount(item.balance || '0');
    const shortDate = formatShortVietnamTimestamp(new Date(item.createdMs));
    return `TK ${maskedAcc}|GD: ${sign}${amt}VND | ${shortDate} |SD:${bal}VND|ND: ${defaultNd}`;
  }

  return raw;
}

function mapFirestoreDoc(
  docId: string,
  data: DocumentData,
  currentUserId: string,
): VinClubNotification {
  const rawType = data.type;
  const type: VinClubNotificationType =
    rawType === 'in' || rawType === 'out' || rawType === 'project' || rawType === 'system'
      ? rawType
      : 'system';

  const createdAt: Timestamp | null =
    data.createdAt && typeof data.createdAt.toMillis === 'function'
      ? (data.createdAt as Timestamp)
      : null;

  const readByUserIds = Array.isArray(data.readByUserIds)
    ? data.readByUserIds.filter((x): x is string => typeof x === 'string')
    : undefined;

  const userId = typeof data.userId === 'string' && data.userId ? data.userId : currentUserId;
  const rawIsRead = Boolean(data.isRead);
  const isRead =
    userId === 'all'
      ? rawIsRead || Boolean(readByUserIds?.includes(currentUserId))
      : rawIsRead;

  return {
    id: typeof data.id === 'string' && data.id ? data.id : docId,
    userId,
    type,
    title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Thông báo VinClub',
    content: typeof data.content === 'string' ? data.content.trim() : '',
    amount: typeof data.amount === 'string' ? data.amount : undefined,
    balance: typeof data.balance === 'string' ? data.balance : undefined,
    account: typeof data.account === 'string' ? data.account : undefined,
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
    projectName: typeof data.projectName === 'string' ? data.projectName : undefined,
    badgeText: typeof data.badgeText === 'string' ? data.badgeText : undefined,
    interestRate: typeof data.interestRate === 'string' ? data.interestRate : undefined,
    minInvest: typeof data.minInvest === 'string' ? data.minInvest : undefined,
    actionUrl: typeof data.actionUrl === 'string' ? data.actionUrl : undefined,
    isRead,
    readByUserIds,
    createdAt,
    createdMs: createdAt ? createdAt.toMillis() : Date.now(),
    source: 'firestore',
  };
}

function mapLegacyDirectMessage(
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
      createdAt: Timestamp.fromMillis(createdMs),
      createdMs,
      source: 'legacy',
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
      createdAt: Timestamp.fromMillis(createdMs),
      createdMs,
      source: 'legacy',
    };
  }

  return {
    id: msg.id,
    userId: msg.targetUserId,
    type: 'system',
    title: msg.title,
    content: msg.body,
    isRead,
    createdAt: Timestamp.fromMillis(createdMs),
    createdMs,
    source: 'legacy',
  };
}

export interface UseVinClubNotificationsOptions {
  currentUserId: string | null | undefined;
  enabled?: boolean;
  isFirebaseAuthenticated?: boolean;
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
  isFirebaseAuthenticated = false,
  legacyDirectMessages = [],
  onMarkLegacyRead,
  onMarkAllLegacyRead,
}: UseVinClubNotificationsOptions): UseVinClubNotificationsResult {
  const [firestoreItems, setFirestoreItems] = useState<VinClubNotification[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeToast, setActiveToast] = useState<VinClubNotification | null>(null);

  const isFirstSnapshotRef = useRef<boolean>(true);
  const knownFirestoreIdsRef = useRef<Set<string>>(new Set());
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

  // 1. Real-time Firestore listener trên collection `notifications` (cá nhân theo userId + dự án chung 'all')
  useEffect(() => {
    isFirstSnapshotRef.current = true;
    knownFirestoreIdsRef.current = new Set();
    setActiveToast(null);

    const activeUid = currentUserId?.trim();
    const canListen = Boolean(
      enabled && activeUid && isFirebaseAuthenticated && auth.currentUser?.uid,
    );

    if (!canListen || !activeUid) {
      setFirestoreItems([]);
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    let activeUnsub: Unsubscribe | null = null;
    let cancelled = false;

    const handleSnapshot = (snapshot: QuerySnapshot<DocumentData>) => {
      if (cancelled) return;
      const mapped = snapshot.docs
        .map((docSnap) => mapFirestoreDoc(docSnap.id, docSnap.data(), activeUid))
        .sort((a, b) => b.createdMs - a.createdMs);

      if (isFirstSnapshotRef.current) {
        mapped.forEach((item) => knownFirestoreIdsRef.current.add(item.id));
        isFirstSnapshotRef.current = false;
      } else {
        let newestAdded: VinClubNotification | null = null;
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const parsed = mapFirestoreDoc(change.doc.id, change.doc.data(), activeUid);
            if (!knownFirestoreIdsRef.current.has(parsed.id)) {
              knownFirestoreIdsRef.current.add(parsed.id);
              if (!newestAdded || parsed.createdMs >= newestAdded.createdMs) {
                newestAdded = parsed;
              }
            }
          }
        });
        if (newestAdded) {
          triggerDropdownToast(newestAdded);
        }
      }

      setFirestoreItems(mapped);
      setLoading(false);
    };

    const qOrdered = query(
      collection(db, NOTIFICATIONS_COLLECTION),
      where('userId', 'in', [activeUid, 'all']),
      orderBy('createdAt', 'desc'),
      limit(40),
    );

    activeUnsub = onSnapshot(
      qOrdered,
      handleSnapshot,
      (err) => {
        const code = (err as { code?: string })?.code ?? '';
        // Nếu composite index (userId in + orderBy createdAt) chưa sẵn sàng, chuyển sang truy vấn dự phòng và sắp xếp phía client
        if (code === 'failed-precondition' && !cancelled) {
          const qFallback = query(
            collection(db, NOTIFICATIONS_COLLECTION),
            where('userId', 'in', [activeUid, 'all']),
            limit(40),
          );
          activeUnsub = onSnapshot(
            qFallback,
            handleSnapshot,
            (fallbackErr) => {
              setLoading(false);
              handleFirestoreError(fallbackErr, OperationType.LIST, NOTIFICATIONS_COLLECTION);
            },
          );
          return;
        }
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, NOTIFICATIONS_COLLECTION);
      },
    );

    return () => {
      cancelled = true;
      if (activeUnsub) activeUnsub();
    };
  }, [currentUserId, enabled, isFirebaseAuthenticated, triggerDropdownToast]);

  // 2. Bắt thông báo mới từ luồng cục bộ (dành cho tài khoản không qua Firestore hoặc tin gửi trực tiếp)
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
    const latest = fresh[0];
    const mirroredId = `ntf-${latest.id}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    // Nếu Firestore realtime đã bắt được cùng sự kiện này rồi thì không bung toast trùng
    if (knownFirestoreIdsRef.current.has(mirroredId) || knownFirestoreIdsRef.current.has(latest.id)) {
      return;
    }
    triggerDropdownToast(mapLegacyDirectMessage(latest, uid));
  }, [legacyDirectMessages, currentUserId, enabled, triggerDropdownToast]);

  // 3. Hợp nhất danh sách Firestore + legacy (loại bỏ trùng lặp, sắp xếp mới nhất lên trên)
  const notifications = useMemo(() => {
    const uid = currentUserId?.trim() || 'guest';
    const byId = new Map<string, VinClubNotification>();

    firestoreItems.forEach((item) => {
      byId.set(item.id, item);
    });

    legacyDirectMessages
      .filter((m) => m.kind === 'notification')
      .forEach((msg) => {
        const mapped = mapLegacyDirectMessage(msg, uid);
        const mirroredId = `ntf-${msg.id}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
        if (!byId.has(mapped.id) && !byId.has(mirroredId)) {
          byId.set(mapped.id, mapped);
        }
      });

    return Array.from(byId.values()).sort((a, b) => b.createdMs - a.createdMs);
  }, [firestoreItems, legacyDirectMessages, currentUserId]);

  const unreadCount = useMemo(() => {
    const uid = currentUserId?.trim() || 'guest';
    return notifications.filter((item) => !isNotificationReadForUser(item, uid)).length;
  }, [notifications, currentUserId]);

  // 4. Đánh dấu đã đọc 1 thông báo (cập nhật ngay UI + đồng bộ Firestore `isRead: true` / `readByUserIds`)
  const markAsRead = useCallback(
    async (id: string) => {
      const uid = currentUserId?.trim();
      const target = notifications.find((item) => item.id === id);
      if (!target) return;

      if (uid && isNotificationReadForUser(target, uid)) return;

      if (target.source === 'legacy') {
        onMarkLegacyRead?.(id);
        return;
      }

      if (!uid || !auth.currentUser?.uid) return;

      // Cập nhật tức thì trên giao diện
      setFirestoreItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                isRead: true,
                readByUserIds:
                  item.userId === 'all'
                    ? Array.from(new Set([...(item.readByUserIds ?? []), uid]))
                    : item.readByUserIds,
              }
            : item,
        ),
      );

      // Nếu thông báo này cũng có bản ghi đối ứng trong directMessages thì đánh dấu đọc luôn
      if (id.startsWith('ntf-')) {
        onMarkLegacyRead?.(id.slice(4));
      }

      const docRef = doc(db, NOTIFICATIONS_COLLECTION, id);
      try {
        if (target.userId === 'all') {
          await updateDoc(docRef, {
            readByUserIds: arrayUnion(uid),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(docRef, {
            isRead: true,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `${NOTIFICATIONS_COLLECTION}/${id}`);
      }
    },
    [currentUserId, notifications, onMarkLegacyRead],
  );

  // 5. Đánh dấu tất cả đã đọc bằng batch write
  const markAllAsRead = useCallback(async () => {
    const uid = currentUserId?.trim();
    const unread = notifications.filter((item) => !isNotificationReadForUser(item, uid || 'guest'));
    if (unread.length === 0) return;

    if (unread.some((item) => item.source === 'legacy')) {
      onMarkAllLegacyRead?.();
    }

    const firestoreUnread = unread.filter((item) => item.source === 'firestore');
    if (firestoreUnread.length === 0 || !uid || !auth.currentUser?.uid) return;

    setFirestoreItems((prev) =>
      prev.map((item) => ({
        ...item,
        isRead: true,
        readByUserIds:
          item.userId === 'all'
            ? Array.from(new Set([...(item.readByUserIds ?? []), uid]))
            : item.readByUserIds,
      })),
    );

    try {
      const BATCH_LIMIT = 450;
      for (let i = 0; i < firestoreUnread.length; i += BATCH_LIMIT) {
        const chunk = firestoreUnread.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);
        chunk.forEach((item) => {
          const docRef = doc(db, NOTIFICATIONS_COLLECTION, item.id);
          if (item.userId === 'all') {
            batch.update(docRef, {
              readByUserIds: arrayUnion(uid),
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.update(docRef, {
              isRead: true,
              updatedAt: serverTimestamp(),
            });
          }
        });
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${NOTIFICATIONS_COLLECTION}/batch`);
    }
  }, [currentUserId, notifications, onMarkAllLegacyRead]);

  return {
    notifications,
    unreadCount,
    loading,
    activeToast,
    dismissToast,
    markAsRead,
    markAllAsRead,
  };
}
