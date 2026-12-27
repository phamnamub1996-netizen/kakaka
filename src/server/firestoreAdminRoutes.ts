import crypto from 'node:crypto';
import type http from 'node:http';
import { FieldValue, type Query, type CollectionReference } from 'firebase-admin/firestore';
import { formatBalanceAlertMessage, parseBalanceAlertNotice } from '../lib/balanceAlert.ts';
import { adminDb } from '../lib/firebase-admin.ts';
import { isVerifiedAdminUser, verifyBearerToken } from '../middleware/auth.ts';

const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
const EXTRA_SPIN_COST = 200_000;
const MAX_VOUCHERS = 50;
const MAX_WHEEL_HISTORY = 50;
const MAX_POINTS = 1_000_000_000_000;
const UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

const USER_SUBCOLLECTIONS = [
  'transactions',
  'investments',
  'interest_logs',
  'cskhMessages',
  'wheel_days',
] as const;

type CardTier = 'member' | 'gold' | 'platinum' | 'diamond';

interface WheelSpinRecord {
  id: number;
  label: string;
  time: string;
  kind: 'points' | 'voucher' | 'miss';
}

interface WheelVoucherPayload {
  id: string;
  title: string;
  brand: string;
  image: string;
  code: string;
  expires: string;
}

type ServerWheelPrize =
  | { id: string; kind: 'points'; amount: number; weight: number }
  | { id: string; kind: 'voucher'; voucher: WheelVoucherPayload; weight: number }
  | { id: string; kind: 'miss'; weight: number };

const WHEEL_PRIZES: ServerWheelPrize[] = [
  { id: 'vnd-50k', kind: 'points', amount: 50_000, weight: 22 },
  {
    id: 'vpl-20',
    kind: 'voucher',
    voucher: {
      id: 'v1',
      title: 'Giảm 20% phòng nghỉ',
      brand: 'Vinpearl',
      image: '',
      code: 'MAU-VPL20',
      expires: '2027-03-31',
    },
    weight: 10,
  },
  { id: 'vnd-200k', kind: 'points', amount: 200_000, weight: 14 },
  { id: 'miss', kind: 'miss', weight: 16 },
  { id: 'vnd-100k', kind: 'points', amount: 100_000, weight: 18 },
  {
    id: 'vf-sac',
    kind: 'voucher',
    voucher: {
      id: 'v2',
      title: 'Miễn phí 5 lượt sạc',
      brand: 'VinFast',
      image: '',
      code: 'MAU-SAC05',
      expires: '2027-02-28',
    },
    weight: 8,
  },
  { id: 'vnd-500k', kind: 'points', amount: 500_000, weight: 5 },
  {
    id: 'vui-ve',
    kind: 'voucher',
    voucher: {
      id: 'g3',
      title: 'Cặp vé vui chơi cả ngày',
      brand: 'Giải trí',
      image: '',
      code: 'MAU-VUI02',
      expires: '2027-05-31',
    },
    weight: 7,
  },
];

const TOTAL_WHEEL_WEIGHT = WHEEL_PRIZES.reduce((sum, item) => sum + item.weight, 0);

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  payload: unknown,
  isHead = false,
): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(isHead ? undefined : body);
}

class HttpRouteError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function isFirestoreIamError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const msg = String((err as { message?: unknown }).message ?? '');
  return (
    code === 7 ||
    code === 'permission-denied' ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('Missing or insufficient permissions')
  );
}

function getVietnamDateAndTime(now = new Date()): { dayKey: string; timeStr: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VIETNAM_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const dayKey = `${pick('year')}-${pick('month')}-${pick('day')}`;
  const hour = pick('hour') === '24' ? '00' : pick('hour');
  const timeStr = `${hour}:${pick('minute')}`;
  return { dayKey, timeStr };
}

function formatVndServer(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

function getDailySpinsForTopUp(dailyTopUpAmount: number): number {
  if (dailyTopUpAmount >= 5_000_000) return 6;
  if (dailyTopUpAmount >= 2_000_000) return 4;
  if (dailyTopUpAmount >= 500_000) return 2;
  return 0;
}

function getTierForPoints(points: number): CardTier {
  if (points >= 8_000_000_000) return 'diamond';
  if (points >= 3_000_000_000) return 'platinum';
  if (points >= 1_000_000_000) return 'gold';
  return 'member';
}

function isValidTier(value: unknown): value is CardTier {
  return value === 'member' || value === 'gold' || value === 'platinum' || value === 'diamond';
}

function sanitizeHistory(raw: unknown): WheelSpinRecord[] {
  if (!Array.isArray(raw)) return [];
  const items: WheelSpinRecord[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const obj = row as Record<string, unknown>;
    const kind =
      obj.kind === 'points' || obj.kind === 'voucher' || obj.kind === 'miss' ? obj.kind : 'miss';
    const label = typeof obj.label === 'string' ? obj.label.slice(0, 160) : '';
    const time = typeof obj.time === 'string' ? obj.time.slice(0, 16) : '00:00';
    const id = typeof obj.id === 'number' && Number.isFinite(obj.id) ? Math.round(obj.id) : Date.now();
    if (label) items.push({ id, label, time, kind });
    if (items.length >= MAX_WHEEL_HISTORY) break;
  }
  return items;
}

function sumCompletedDepositsForDay(
  docs: Array<{ data: () => Record<string, unknown> }>,
): number {
  let total = 0;
  for (const docSnap of docs) {
    const d = docSnap.data();
    if (d.kind === 'deposit' && d.status === 'completed') {
      const raw = typeof d.vndAmount === 'number' ? d.vndAmount : Number(d.points ?? 0);
      if (Number.isFinite(raw) && raw > 0) {
        total += Math.round(raw);
      }
    }
  }
  return total;
}

function buildWheelStateResponse(
  dayKey: string,
  dailyTopUpAmount: number,
  extraSpins: number,
  spinsUsed: number,
  history: WheelSpinRecord[],
) {
  const milestoneSpins = getDailySpinsForTopUp(dailyTopUpAmount);
  const availableSpins = Math.max(0, milestoneSpins + extraSpins - spinsUsed);
  return {
    dayKey,
    dailyTopUpAmount,
    milestoneSpins,
    extraSpins,
    spinsUsed,
    availableSpins,
    history,
  };
}

function pickWeightedPrizeIndex(): number {
  let roll = crypto.randomInt(0, TOTAL_WHEEL_WEIGHT);
  for (let i = 0; i < WHEEL_PRIZES.length; i += 1) {
    roll -= WHEEL_PRIZES[i].weight;
    if (roll < 0) return i;
  }
  return 0;
}

async function deleteQueryInChunks(q: Query): Promise<number> {
  let deleted = 0;
  while (true) {
    const snap = await q.limit(400).get();
    if (snap.empty) break;
    const batch = adminDb.batch();
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
    deleted += snap.size;
    if (snap.size < 400) break;
  }
  return deleted;
}

async function deleteCollectionInChunks(colRef: CollectionReference): Promise<number> {
  return deleteQueryInChunks(colRef);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > 16 * 1024) {
        settled = true;
        reject(new HttpRouteError(413, 'Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {});
      } catch {
        reject(new HttpRouteError(400, 'Invalid JSON payload'));
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function clampSafeStr(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

export interface FirestoreAdminRouteOptions {
  onDispatchUserPush?: (
    userId: string,
    payload: {
      title: string;
      body: string;
      tag: string;
      action: 'notifications';
    },
  ) => void | Promise<void>;
}

export async function handleFirestoreAdminRoutes(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
  method: string,
  options?: FirestoreAdminRouteOptions,
): Promise<boolean> {
  const isWheelRoute = pathname.startsWith('/api/wheel/');
  const isAdminDeleteRoute =
    (method === 'POST' && /^\/api\/admin\/users\/[^/]+\/delete$/.test(pathname)) ||
    (method === 'DELETE' && /^\/api\/admin\/users\/[^/]+$/.test(pathname));
  const isAdminTxDecisionRoute =
    method === 'POST' && /^\/api\/admin\/transactions\/[^/]+\/[^/]+\/(?:approve|reject)$/.test(pathname);
  const isAdminKycDecisionRoute =
    method === 'POST' && /^\/api\/admin\/kyc\/[^/]+\/(?:approve|reject)$/.test(pathname);
  const isAdminTierUpdateRoute =
    method === 'POST' && /^\/api\/admin\/users\/[^/]+\/tier$/.test(pathname);

  if (
    !isWheelRoute &&
    !isAdminDeleteRoute &&
    !isAdminTxDecisionRoute &&
    !isAdminKycDecisionRoute &&
    !isAdminTierUpdateRoute
  ) {
    return false;
  }

  const verifiedUser = await verifyBearerToken(req.headers.authorization);
  if (!verifiedUser) {
    sendJson(res, 401, { ok: false, error: 'Unauthorized' });
    return true;
  }

  try {
    // 1. GET /api/wheel/state
    if (pathname === '/api/wheel/state' && (method === 'GET' || method === 'HEAD')) {
      const uid = verifiedUser.uid;
      const { dayKey } = getVietnamDateAndTime();
      const userRef = adminDb.doc(`users/${uid}`);
      const wheelRef = adminDb.doc(`users/${uid}/wheel_days/${dayKey}`);
      const txQuery = adminDb
        .collection(`users/${uid}/transactions`)
        .where('date', '==', dayKey);

      const [userSnap, wheelSnap, txSnap] = await Promise.all([
        userRef.get(),
        wheelRef.get(),
        txQuery.get(),
      ]);

      if (!userSnap.exists) {
        sendJson(res, 404, { ok: false, error: 'Không tìm thấy hồ sơ hội viên.' });
        return true;
      }

      const dailyTopUpAmount = sumCompletedDepositsForDay(txSnap.docs);
      const wheelData = wheelSnap.exists ? (wheelSnap.data() as Record<string, unknown>) : {};
      const extraSpins = Math.max(0, Math.round(Number(wheelData.extraSpins ?? 0)));
      const spinsUsed = Math.max(0, Math.round(Number(wheelData.spinsUsed ?? 0)));
      const history = sanitizeHistory(wheelData.history);

      sendJson(
        res,
        200,
        {
          ok: true,
          wheelState: buildWheelStateResponse(
            dayKey,
            dailyTopUpAmount,
            extraSpins,
            spinsUsed,
            history,
          ),
        },
        method === 'HEAD',
      );
      return true;
    }

    // 2. POST /api/wheel/buy-spin
    if (pathname === '/api/wheel/buy-spin' && method === 'POST') {
      const uid = verifiedUser.uid;
      const now = new Date();
      const nowMs = now.getTime();
      const { dayKey, timeStr } = getVietnamDateAndTime(now);
      const userRef = adminDb.doc(`users/${uid}`);
      const wheelRef = adminDb.doc(`users/${uid}/wheel_days/${dayKey}`);
      const txQuery = adminDb
        .collection(`users/${uid}/transactions`)
        .where('date', '==', dayKey);

      const result = await adminDb.runTransaction(async (tx) => {
        const [userSnap, wheelSnap, txSnap] = await Promise.all([
          tx.get(userRef),
          tx.get(wheelRef),
          tx.get(txQuery),
        ]);

        if (!userSnap.exists) {
          throw new HttpRouteError(404, 'Không tìm thấy hồ sơ hội viên.');
        }

        const userData = userSnap.data() as Record<string, unknown>;
        if (userData.accountLocked === true) {
          throw new HttpRouteError(403, 'Tài khoản đang bị tạm khóa, không thể thực hiện giao dịch.');
        }

        const currentPoints = Math.max(0, Math.round(Number(userData.points ?? 0)));
        if (currentPoints < EXTRA_SPIN_COST) {
          throw new HttpRouteError(
            400,
            `Cần tối thiểu ${formatVndServer(EXTRA_SPIN_COST)} để đổi thêm lượt quay.`,
          );
        }

        const nextPoints = currentPoints - EXTRA_SPIN_COST;
        const nextTier: CardTier =
          userData.tierLockedByAdmin === true && isValidTier(userData.tier)
            ? userData.tier
            : getTierForPoints(nextPoints);

        const dailyTopUpAmount = sumCompletedDepositsForDay(txSnap.docs);
        const wheelData = wheelSnap.exists ? (wheelSnap.data() as Record<string, unknown>) : {};
        const nextExtraSpins = Math.max(0, Math.round(Number(wheelData.extraSpins ?? 0))) + 1;
        const currentSpinsUsed = Math.max(0, Math.round(Number(wheelData.spinsUsed ?? 0)));
        const currentHistory = sanitizeHistory(wheelData.history);

        const txId = `spin_${nowMs}_${crypto.randomBytes(2).toString('hex')}`;
        const txRef = adminDb.doc(`users/${uid}/transactions/${txId}`);

        tx.update(userRef, {
          points: nextPoints,
          availableBalance: nextPoints,
          tier: nextTier,
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.set(txRef, {
          id: txId,
          userId: uid,
          title: 'Đổi thêm lượt Vòng quay may mắn',
          date: dayKey,
          time: timeStr,
          points: -EXTRA_SPIN_COST,
          kind: 'other',
          status: 'completed',
          vndAmount: EXTRA_SPIN_COST,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.set(wheelRef, {
          dayKey,
          extraSpins: nextExtraSpins,
          spinsUsed: currentSpinsUsed,
          history: currentHistory,
          updatedAt: FieldValue.serverTimestamp(),
        });

        return {
          points: nextPoints,
          tier: nextTier,
          wheelState: buildWheelStateResponse(
            dayKey,
            dailyTopUpAmount,
            nextExtraSpins,
            currentSpinsUsed,
            currentHistory,
          ),
        };
      });

      sendJson(res, 200, { ok: true, ...result });
      return true;
    }

    // 3. POST /api/wheel/spin
    if (pathname === '/api/wheel/spin' && method === 'POST') {
      const uid = verifiedUser.uid;
      const now = new Date();
      const nowMs = now.getTime();
      const { dayKey, timeStr } = getVietnamDateAndTime(now);
      const userRef = adminDb.doc(`users/${uid}`);
      const wheelRef = adminDb.doc(`users/${uid}/wheel_days/${dayKey}`);
      const txQuery = adminDb
        .collection(`users/${uid}/transactions`)
        .where('date', '==', dayKey);

      const result = await adminDb.runTransaction(async (tx) => {
        const [userSnap, wheelSnap, txSnap] = await Promise.all([
          tx.get(userRef),
          tx.get(wheelRef),
          tx.get(txQuery),
        ]);

        if (!userSnap.exists) {
          throw new HttpRouteError(404, 'Không tìm thấy hồ sơ hội viên.');
        }

        const userData = userSnap.data() as Record<string, unknown>;
        if (userData.accountLocked === true) {
          throw new HttpRouteError(403, 'Tài khoản đang bị tạm khóa, không thể tham gia vòng quay.');
        }

        const dailyTopUpAmount = sumCompletedDepositsForDay(txSnap.docs);
        const milestoneSpins = getDailySpinsForTopUp(dailyTopUpAmount);
        const wheelData = wheelSnap.exists ? (wheelSnap.data() as Record<string, unknown>) : {};
        const extraSpins = Math.max(0, Math.round(Number(wheelData.extraSpins ?? 0)));
        const currentSpinsUsed = Math.max(0, Math.round(Number(wheelData.spinsUsed ?? 0)));
        const currentHistory = sanitizeHistory(wheelData.history);

        if (milestoneSpins + extraSpins - currentSpinsUsed <= 0) {
          throw new HttpRouteError(
            400,
            'Chưa có lượt quay. Nạp từ 500.000 đ hoặc đổi bằng số dư VNĐ.',
          );
        }

        const prizeIndex = pickWeightedPrizeIndex();
        const prize = WHEEL_PRIZES[prizeIndex];
        const nextSpinsUsed = currentSpinsUsed + 1;

        const currentPoints = Math.max(0, Math.round(Number(userData.points ?? 0)));
        let nextPoints = currentPoints;
        let nextTier: CardTier = isValidTier(userData.tier)
          ? userData.tier
          : getTierForPoints(currentPoints);
        const existingVouchers = Array.isArray(userData.vouchers)
          ? (userData.vouchers as Array<Record<string, unknown>>)
          : [];
        let nextVouchers = existingVouchers;

        let historyLabel = 'Chúc may mắn lần sau';

        if (prize.kind === 'points') {
          historyLabel = `+${formatVndServer(prize.amount)}`;
          nextPoints = Math.min(MAX_POINTS, currentPoints + prize.amount);
          nextTier =
            userData.tierLockedByAdmin === true && isValidTier(userData.tier)
              ? userData.tier
              : getTierForPoints(nextPoints);

          const txId = `thuong_${nowMs}_${crypto.randomBytes(2).toString('hex')}`;
          tx.update(userRef, {
            points: nextPoints,
            availableBalance: nextPoints,
            tier: nextTier,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.set(adminDb.doc(`users/${uid}/transactions/${txId}`), {
            id: txId,
            userId: uid,
            title: `Trúng Vòng quay may mắn (+${formatVndServer(prize.amount)})`,
            date: dayKey,
            time: timeStr,
            points: prize.amount,
            kind: 'other',
            status: 'completed',
            vndAmount: prize.amount,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        } else if (prize.kind === 'voucher') {
          historyLabel = prize.voucher.title;
          const idx = existingVouchers.findIndex((v) => v?.id === prize.voucher.id);
          if (idx >= 0) {
            nextVouchers = existingVouchers.map((v, i) =>
              i === idx
                ? {
                    ...v,
                    quantity: Math.max(1, Math.round(Number(v.quantity ?? 0))) + 1,
                  }
                : v,
            );
          } else if (existingVouchers.length < MAX_VOUCHERS) {
            nextVouchers = [{ ...prize.voucher, quantity: 1 }, ...existingVouchers];
          }

          const txId = `qua_${nowMs}_${crypto.randomBytes(2).toString('hex')}`;
          tx.update(userRef, {
            vouchers: nextVouchers,
            updatedAt: FieldValue.serverTimestamp(),
          });
          tx.set(adminDb.doc(`users/${uid}/transactions/${txId}`), {
            id: txId,
            userId: uid,
            title: `Nhận thưởng: ${prize.voucher.title}`,
            date: dayKey,
            time: timeStr,
            points: 0,
            kind: 'other',
            status: 'completed',
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }

        const nextHistory: WheelSpinRecord[] = [
          {
            id: nowMs,
            label: historyLabel,
            time: timeStr,
            kind: prize.kind,
          },
          ...currentHistory,
        ].slice(0, MAX_WHEEL_HISTORY);

        tx.set(wheelRef, {
          dayKey,
          extraSpins,
          spinsUsed: nextSpinsUsed,
          history: nextHistory,
          updatedAt: FieldValue.serverTimestamp(),
        });

        return {
          prizeIndex,
          prizeId: prize.id,
          kind: prize.kind,
          amount: prize.kind === 'points' ? prize.amount : undefined,
          points: nextPoints,
          tier: nextTier,
          vouchers: nextVouchers,
          wheelState: buildWheelStateResponse(
            dayKey,
            dailyTopUpAmount,
            extraSpins,
            nextSpinsUsed,
            nextHistory,
          ),
        };
      });

      sendJson(res, 200, { ok: true, ...result });
      return true;
    }

    // 4. POST /api/admin/users/:uid/delete or DELETE /api/admin/users/:uid
    if (isAdminDeleteRoute) {
      const isAdmin = await isVerifiedAdminUser(verifiedUser);
      if (!isAdmin) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: Admin access required' });
        return true;
      }

      const match = pathname.match(/^\/api\/admin\/users\/([^/]+?)(?:\/delete)?$/);
      const targetUid = match?.[1] ? decodeURIComponent(match[1]) : '';

      if (!UID_RE.test(targetUid)) {
        sendJson(res, 400, { ok: false, error: 'Invalid user ID' });
        return true;
      }
      if (targetUid === verifiedUser.uid) {
        sendJson(res, 400, {
          ok: false,
          error: 'Không thể xóa tài khoản Quản trị viên đang đăng nhập.',
        });
        return true;
      }

      let deletedSubdocs = 0;
      for (const sub of USER_SUBCOLLECTIONS) {
        deletedSubdocs += await deleteCollectionInChunks(
          adminDb.collection(`users/${targetUid}/${sub}`),
        );
      }

      await adminDb.doc(`users/${targetUid}`).delete();

      const [deletedDirectMessages, deletedNotifications] = await Promise.all([
        deleteQueryInChunks(
          adminDb.collection('directMessages').where('targetUserId', '==', targetUid),
        ),
        deleteQueryInChunks(
          adminDb.collection('notifications').where('userId', '==', targetUid),
        ),
      ]);

      sendJson(res, 200, {
        ok: true,
        uid: targetUid,
        deletedSubdocs,
        deletedDirectMessages,
        deletedNotifications,
      });
      return true;
    }

    // 5. POST /api/admin/transactions/:uid/:txId/approve | reject
    if (isAdminTxDecisionRoute) {
      const isAdmin = await isVerifiedAdminUser(verifiedUser);
      if (!isAdmin) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: Admin access required' });
        return true;
      }

      const match = pathname.match(/^\/api\/admin\/transactions\/([^/]+)\/([^/]+)\/(approve|reject)$/);
      const targetUid = match?.[1] ? decodeURIComponent(match[1]) : '';
      const txId = match?.[2] ? decodeURIComponent(match[2]) : '';
      const decision = match?.[3] as 'approve' | 'reject';

      if (!UID_RE.test(targetUid) || !UID_RE.test(txId)) {
        sendJson(res, 400, { ok: false, error: 'Invalid user ID or transaction ID' });
        return true;
      }

      const body = decision === 'reject' ? await readJsonBody(req) : {};
      const cleanReason =
        clampSafeStr(body.reason, 300) || 'Không đạt điều kiện đối soát giao dịch';

      const now = new Date();
      const nowMs = now.getTime();
      const { dayKey, timeStr } = getVietnamDateAndTime(now);
      const userRef = adminDb.doc(`users/${targetUid}`);
      const txRef = adminDb.doc(`users/${targetUid}/transactions/${txId}`);

      const result = await adminDb.runTransaction(async (tx) => {
        const [userSnap, txSnap] = await Promise.all([tx.get(userRef), tx.get(txRef)]);
        if (!userSnap.exists) {
          throw new HttpRouteError(404, 'Không tìm thấy hồ sơ hội viên.');
        }
        if (!txSnap.exists) {
          throw new HttpRouteError(404, 'Không tìm thấy yêu cầu giao dịch.');
        }

        const userData = userSnap.data() as Record<string, unknown>;
        const txData = txSnap.data() as Record<string, unknown>;

        if (txData.status !== 'pending') {
          throw new HttpRouteError(409, 'Giao dịch này đã được xử lý trước đó.');
        }

        const rawKind = typeof txData.kind === 'string' ? txData.kind : 'other';
        if (rawKind !== 'deposit' && rawKind !== 'withdraw') {
          throw new HttpRouteError(400, 'Chỉ hỗ trợ duyệt/từ chối giao dịch nạp hoặc rút VNĐ.');
        }

        const isDeposit = rawKind === 'deposit';
        const isWithdraw = rawKind === 'withdraw';
        const rawAmt =
          typeof txData.vndAmount === 'number'
            ? txData.vndAmount
            : Math.abs(Number(txData.points ?? 0));
        const absAmount = Number.isFinite(rawAmt) ? Math.max(0, Math.round(Math.abs(rawAmt))) : 0;
        const prevBalance = Math.max(0, Math.round(Number(userData.points ?? 0)));
        const txCode = clampSafeStr(txData.txCode, 40) || txId;
        const fullName = clampSafeStr(userData.fullName, 120) || targetUid;
        const phone = clampSafeStr(userData.phone, 24);
        const memberCode = clampSafeStr(userData.memberCode, 32);
        const cards = Array.isArray(userData.cards)
          ? (userData.cards as Array<{ accountNumber?: string; number?: string }>)
          : [];
        const tierLockedByAdmin = userData.tierLockedByAdmin === true;
        const currentTier: CardTier = isValidTier(userData.tier)
          ? userData.tier
          : getTierForPoints(prevBalance);

        let nextPoints = prevBalance;
        let nextTier: CardTier = currentTier;
        let note = '';
        let noticeTitle = '';
        let noticeBody = '';
        let noticeSender = 'VinClub · Biến động số dư';
        const dmId = `dm-${decision}-${nowMs}-${crypto.randomBytes(2).toString('hex')}`;
        const ntfId = `ntf-${dmId}`;
        const auditId = `audit-${decision}-tx-${nowMs}-${crypto.randomBytes(2).toString('hex')}`;

        if (decision === 'approve') {
          if (isDeposit) {
            nextPoints = Math.min(MAX_POINTS, prevBalance + absAmount);
            nextTier = tierLockedByAdmin ? currentTier : getTierForPoints(nextPoints);
            tx.update(userRef, {
              points: nextPoints,
              availableBalance: nextPoints,
              tier: nextTier,
              updatedAt: FieldValue.serverTimestamp(),
            });
          }

          note = isDeposit
            ? `Quản trị viên đã phê duyệt nạp +${formatVndServer(absAmount)} (${timeStr} ${dayKey})`
            : `Quản trị viên đã phê duyệt rút -${formatVndServer(absAmount)} về tài khoản liên kết (${timeStr})`;

          tx.update(txRef, {
            status: 'completed',
            note: note.slice(0, 400),
            updatedAt: FieldValue.serverTimestamp(),
          });

          const approveSms = formatBalanceAlertMessage({
            fullName,
            cards,
            phone,
            memberCode,
            userId: targetUid,
            deltaVnd: isDeposit ? absAmount : -absAmount,
            newBalanceVnd: nextPoints,
            date: now,
            refAction: isDeposit ? 'VINCLUB chuyen tien' : 'VINCLUB rut tien',
            seedKey: txCode,
          });
          noticeTitle = approveSms.title;
          noticeBody = approveSms.body;
        } else {
          if (isWithdraw) {
            nextPoints = Math.min(MAX_POINTS, prevBalance + absAmount);
            nextTier = tierLockedByAdmin ? currentTier : getTierForPoints(nextPoints);
            tx.update(userRef, {
              points: nextPoints,
              availableBalance: nextPoints,
              tier: nextTier,
              updatedAt: FieldValue.serverTimestamp(),
            });
          }

          note = isWithdraw
            ? `Từ chối rút tiền: ${cleanReason}. Đã hoàn lại +${formatVndServer(absAmount)} vào tài khoản.`
            : `Từ chối nạp tiền: ${cleanReason}.`;

          tx.update(txRef, {
            status: 'failed',
            note: note.slice(0, 400),
            updatedAt: FieldValue.serverTimestamp(),
          });

          if (isWithdraw) {
            const refundSms = formatBalanceAlertMessage({
              fullName,
              cards,
              phone,
              memberCode,
              userId: targetUid,
              deltaVnd: absAmount,
              newBalanceVnd: nextPoints,
              date: now,
              refAction: 'VINCLUB hoan tien',
              seedKey: txCode,
            });
            noticeTitle = refundSms.title;
            noticeBody = refundSms.body;
          } else {
            noticeTitle = `Từ chối yêu cầu nạp ${formatVndServer(absAmount)}`;
            noticeBody = `Yêu cầu nạp mã ${txCode} bị từ chối. Lý do: ${cleanReason}.`;
            noticeSender = 'Phòng Đối soát VinClub';
          }
        }

        const noticeDoc = {
          id: dmId,
          kind: 'notification' as const,
          targetUserId: targetUid,
          targetUserName: fullName,
          title: noticeTitle.slice(0, 160),
          body: noticeBody.slice(0, 2000),
          sender: noticeSender.slice(0, 120),
          date: dayKey,
          time: timeStr,
          readByUserIds: [] as string[],
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        };
        tx.set(adminDb.doc(`directMessages/${dmId}`), noticeDoc);

        const parsed = parseBalanceAlertNotice({
          id: dmId,
          kind: 'notification',
          title: noticeTitle,
          body: noticeBody,
          sender: noticeSender,
        });
        tx.set(adminDb.doc(`notifications/${ntfId}`), {
          id: ntfId,
          userId: targetUid,
          type: parsed.isBalance ? (parsed.isDebit ? 'out' : 'in') : 'system',
          title: noticeTitle.slice(0, 160),
          content: noticeBody.slice(0, 2000),
          ...(parsed.deltaText ? { amount: parsed.deltaText.slice(0, 64) } : {}),
          ...(parsed.balanceText ? { balance: parsed.balanceText.slice(0, 64) } : {}),
          ...(parsed.accountText ? { account: parsed.accountText.slice(0, 64) } : {}),
          isRead: false,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.set(adminDb.doc(`adminAuditLogs/${auditId}`), {
          id: auditId,
          action: decision === 'approve' ? 'approve_tx' : 'reject_tx',
          actorName: 'Quản trị viên VinClub',
          actorEmail: (verifiedUser.email || '').slice(0, 160),
          targetUserId: targetUid,
          targetLabel: fullName.slice(0, 160),
          summary: note.slice(0, 500),
          timestamp: nowMs,
          createdAt: FieldValue.serverTimestamp(),
        });

        return {
          uid: targetUid,
          txId,
          status: decision === 'approve' ? ('completed' as const) : ('failed' as const),
          points: nextPoints,
          tier: nextTier,
          note,
          notice: {
            id: dmId,
            kind: 'notification' as const,
            targetUserId: targetUid,
            targetUserName: fullName,
            title: noticeTitle,
            body: noticeBody,
            sender: noticeSender,
            createdAt: nowMs,
            date: dayKey,
            time: timeStr,
            readByUserIds: [],
          },
        };
      });

      if (options?.onDispatchUserPush) {
        void Promise.resolve(
          options.onDispatchUserPush(targetUid, {
            title: `VinClub · ${result.notice.title}`,
            body: result.notice.body,
            tag: `vinclub-tx-${txId}`,
            action: 'notifications',
          }),
        ).catch(() => undefined);
      }

      sendJson(res, 200, { ok: true, ...result });
      return true;
    }

    // 6. POST /api/admin/kyc/:uid/approve | reject
    if (isAdminKycDecisionRoute) {
      const isAdmin = await isVerifiedAdminUser(verifiedUser);
      if (!isAdmin) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: Admin access required' });
        return true;
      }

      const match = pathname.match(/^\/api\/admin\/kyc\/([^/]+)\/(approve|reject)$/);
      const targetUid = match?.[1] ? decodeURIComponent(match[1]) : '';
      const decision = match?.[2] as 'approve' | 'reject';

      if (!UID_RE.test(targetUid)) {
        sendJson(res, 400, { ok: false, error: 'Invalid user ID' });
        return true;
      }

      const body = decision === 'reject' ? await readJsonBody(req) : {};
      const cleanReason =
        clampSafeStr(body.reason, 300) ||
        'Ảnh CCCD chưa rõ nét hoặc thông tin chưa khớp. Vui lòng chụp lại cả 2 mặt.';

      const now = new Date();
      const nowMs = now.getTime();
      const { dayKey, timeStr } = getVietnamDateAndTime(now);
      const userRef = adminDb.doc(`users/${targetUid}`);

      const result = await adminDb.runTransaction(async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) {
          throw new HttpRouteError(404, 'Không tìm thấy hội viên cần duyệt KYC.');
        }

        const userData = userSnap.data() as Record<string, unknown>;
        const fullName = clampSafeStr(userData.fullName, 120) || targetUid;
        const dmId = `dm-kyc-${decision === 'approve' ? 'ok' : 'rej'}-${nowMs}-${crypto.randomBytes(2).toString('hex')}`;
        const ntfId = `ntf-${dmId}`;
        const auditId = `audit-${decision}-kyc-${nowMs}-${crypto.randomBytes(2).toString('hex')}`;

        const isApprove = decision === 'approve';
        const noticeTitle = isApprove
          ? 'Hồ sơ định danh CCCD đã được duyệt'
          : 'Hồ sơ định danh CCCD cần bổ sung lại';
        const noticeBody = isApprove
          ? 'Quản trị viên VinClub đã đối chiếu và xác thực thành công ảnh CCCD 2 mặt của bạn. Tài khoản đã đạt trạng thái định danh đầy đủ.'
          : `Hồ sơ CCCD của bạn chưa đạt yêu cầu xác thực. Lý do: ${cleanReason}. Vui lòng mở mục Định danh CCCD để gửi lại.`;

        tx.update(userRef, {
          kycStatus: isApprove ? 'verified' : 'unverified',
          kycApprovedAt: isApprove ? nowMs : null,
          kycRejectReason: isApprove ? null : cleanReason,
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.set(adminDb.doc(`directMessages/${dmId}`), {
          id: dmId,
          kind: 'notification',
          targetUserId: targetUid,
          targetUserName: fullName,
          title: noticeTitle,
          body: noticeBody,
          sender: 'Bộ phận Thẩm định VinClub',
          date: dayKey,
          time: timeStr,
          readByUserIds: [],
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.set(adminDb.doc(`notifications/${ntfId}`), {
          id: ntfId,
          userId: targetUid,
          type: 'system',
          title: noticeTitle,
          content: noticeBody,
          actionUrl: 'kyc',
          isRead: false,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.set(adminDb.doc(`adminAuditLogs/${auditId}`), {
          id: auditId,
          action: isApprove ? 'approve_kyc' : 'reject_kyc',
          actorName: 'Quản trị viên VinClub',
          actorEmail: (verifiedUser.email || '').slice(0, 160),
          targetUserId: targetUid,
          targetLabel: fullName.slice(0, 160),
          summary: isApprove
            ? 'Phê duyệt định danh CCCD (KYC) thành công'
            : `Từ chối hồ sơ KYC: ${cleanReason}`.slice(0, 500),
          timestamp: nowMs,
          createdAt: FieldValue.serverTimestamp(),
        });

        return {
          uid: targetUid,
          kycStatus: isApprove ? ('verified' as const) : ('unverified' as const),
          kycApprovedAt: isApprove ? nowMs : null,
          kycRejectReason: isApprove ? null : cleanReason,
          notice: {
            id: dmId,
            kind: 'notification' as const,
            targetUserId: targetUid,
            targetUserName: fullName,
            title: noticeTitle,
            body: noticeBody,
            sender: 'Bộ phận Thẩm định VinClub',
            createdAt: nowMs,
            date: dayKey,
            time: timeStr,
            readByUserIds: [],
          },
        };
      });

      if (options?.onDispatchUserPush) {
        void Promise.resolve(
          options.onDispatchUserPush(targetUid, {
            title: `VinClub · ${result.notice.title}`,
            body: result.notice.body,
            tag: `vinclub-kyc-${targetUid}`,
            action: 'notifications',
          }),
        ).catch(() => undefined);
      }

      sendJson(res, 200, { ok: true, ...result });
      return true;
    }

    // 7. POST /api/admin/users/:uid/tier
    if (isAdminTierUpdateRoute) {
      const isAdmin = await isVerifiedAdminUser(verifiedUser);
      if (!isAdmin) {
        sendJson(res, 403, { ok: false, error: 'Forbidden: Admin access required' });
        return true;
      }

      const match = pathname.match(/^\/api\/admin\/users\/([^/]+)\/tier$/);
      const targetUid = match?.[1] ? decodeURIComponent(match[1]) : '';
      if (!UID_RE.test(targetUid)) {
        sendJson(res, 400, { ok: false, error: 'Invalid user ID' });
        return true;
      }

      const body = await readJsonBody(req);
      const rawTier = typeof body.tier === 'string' ? body.tier.trim().toLowerCase() : '';
      const allowedTiers = new Set(['member', 'gold', 'platinum', 'diamond', 'auto']);
      if (!allowedTiers.has(rawTier)) {
        sendJson(res, 400, {
          ok: false,
          error: 'Hạng thẻ không hợp lệ (chỉ chấp nhận member, gold, platinum, diamond hoặc auto).',
        });
        return true;
      }

      const tierRates: Record<CardTier, number> = {
        member: 0.2,
        gold: 0.4,
        platinum: 0.8,
        diamond: 1.2,
      };
      const tierLabels: Record<CardTier, string> = {
        member: 'Member',
        gold: 'Gold',
        platinum: 'Platinum',
        diamond: 'Diamond VIP',
      };

      const now = new Date();
      const nowMs = now.getTime();
      const { dayKey, timeStr } = getVietnamDateAndTime(now);
      const userRef = adminDb.doc(`users/${targetUid}`);

      const result = await adminDb.runTransaction(async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists) {
          throw new HttpRouteError(404, 'Không tìm thấy hội viên cần cập nhật hạng thẻ.');
        }

        const userData = userSnap.data() as Record<string, unknown>;
        const fullName = clampSafeStr(userData.fullName, 120) || targetUid;
        const rawPoints =
          typeof userData.points === 'number' && Number.isFinite(userData.points)
            ? userData.points
            : typeof userData.availableBalance === 'number' && Number.isFinite(userData.availableBalance)
              ? userData.availableBalance
              : 0;

        const isAuto = rawTier === 'auto';
        const resolvedTier: CardTier = isAuto
          ? getTierForPoints(Math.max(0, Math.floor(rawPoints)))
          : (rawTier as CardTier);
        const tierLockedByAdmin = !isAuto;
        const rate = tierRates[resolvedTier];
        const tierLabel = tierLabels[resolvedTier];

        const dmId = `dm-tier-${nowMs}-${crypto.randomBytes(2).toString('hex')}`;
        const ntfId = `ntf-${dmId}`;
        const auditId = `audit-tier-${nowMs}-${crypto.randomBytes(2).toString('hex')}`;

        const noticeTitle = `Cập nhật hạng thẻ: ${tierLabel} (${rate}%/ngày)`;
        const noticeBody = isAuto
          ? `Hạng thẻ của bạn được chuyển về chế độ tự động theo số dư hiện tại (${tierLabel} · lãi suất 09:00 là ${rate}%/ngày).`
          : `Quản trị viên đã cập nhật hạng thẻ của bạn lên ${tierLabel}. Hệ thống tự động áp dụng đúng mức lãi suất 09:00 của hạng ${tierLabel} (${rate}%/ngày trên số dư khả dụng).`;

        tx.update(userRef, {
          tier: resolvedTier,
          tierLockedByAdmin,
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.set(adminDb.doc(`directMessages/${dmId}`), {
          id: dmId,
          kind: 'notification',
          targetUserId: targetUid,
          targetUserName: fullName,
          title: noticeTitle,
          body: noticeBody,
          sender: 'Ban Quản trị VinClub',
          date: dayKey,
          time: timeStr,
          readByUserIds: [],
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.set(adminDb.doc(`notifications/${ntfId}`), {
          id: ntfId,
          userId: targetUid,
          type: 'system',
          title: noticeTitle,
          content: noticeBody,
          actionUrl: 'privileges',
          isRead: false,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.set(adminDb.doc(`adminAuditLogs/${auditId}`), {
          id: auditId,
          action: 'update_tier',
          actorName: 'Quản trị viên VinClub',
          actorEmail: (verifiedUser.email || '').slice(0, 160),
          targetUserId: targetUid,
          targetLabel: fullName.slice(0, 160),
          summary: (isAuto
            ? `Chuyển hạng thẻ về tự động (${tierLabel} · ${rate}%/ngày)`
            : `Đổi hạng thẻ thành ${tierLabel} (lãi suất ${rate}%/ngày)`
          ).slice(0, 500),
          timestamp: nowMs,
          createdAt: FieldValue.serverTimestamp(),
        });

        return {
          uid: targetUid,
          tier: resolvedTier,
          tierLockedByAdmin,
          notice: {
            id: dmId,
            kind: 'notification' as const,
            targetUserId: targetUid,
            targetUserName: fullName,
            title: noticeTitle,
            body: noticeBody,
            sender: 'Ban Quản trị VinClub',
            createdAt: nowMs,
            date: dayKey,
            time: timeStr,
            readByUserIds: [],
          },
        };
      });

      if (options?.onDispatchUserPush) {
        void Promise.resolve(
          options.onDispatchUserPush(targetUid, {
            title: `VinClub · ${result.notice.title}`,
            body: result.notice.body,
            tag: `vinclub-tier-${targetUid}`,
            action: 'notifications',
          }),
        ).catch(() => undefined);
      }

      sendJson(res, 200, { ok: true, ...result });
      return true;
    }

    sendJson(res, 404, { ok: false, error: 'Not Found' });
    return true;
  } catch (err) {
    if (err instanceof HttpRouteError) {
      sendJson(res, err.status, { ok: false, error: err.message });
      return true;
    }
    if (isFirestoreIamError(err)) {
      sendJson(res, 503, {
        ok: false,
        code: 'FIRESTORE_IAM_REQUIRED',
        error:
          'Máy chủ chưa được cấp quyền Cloud Datastore User (roles/datastore.user) trên dự án Firebase.',
      });
      return true;
    }
    console.error('Unhandled /api/wheel or /api/admin route error:', err);
    sendJson(res, 500, { ok: false, error: 'Internal Server Error' });
    return true;
  }
}
