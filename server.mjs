import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { handleSearchApiRoutes } from './src/server/searchRoutes.ts';
import { handleFirestoreAdminRoutes } from './src/server/firestoreAdminRoutes.ts';
import { isVerifiedAdminUser, verifyBearerToken } from './src/middleware/auth.ts';
import { checkSqlHealth, getSqlConfigMode } from './src/db/index.ts';

const require = createRequire(import.meta.url);
const webpush = require('web-push');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_DEV = process.argv.includes('--dev') || process.env.NODE_ENV === 'development';
const DIST_DIR = path.join(__dirname, 'dist');
const INDEX_FILE = path.join(DIST_DIR, 'index.html');
const SW_FILE = path.join(DIST_DIR, 'sw.js');
const FIREBASE_CONFIG_FILE = path.join(__dirname, 'firebase-applet-config.json');
const PORT = Number(process.env.PORT) || (IS_DEV ? 3000 : 8080);
const HOST = '0.0.0.0';
const CANONICAL_ORIGIN = 'https://coronaphuquocresort.com';

const DAILY_INTEREST_TIMEZONE = 'Asia/Ho_Chi_Minh';
const DAILY_INTEREST_CUTOFF_HOUR = 9;
const DAILY_INTEREST_RATES = {
  member: 0.2,
  gold: 0.4,
  platinum: 0.8,
  diamond: 1.2,
};
const DAILY_INTEREST_BPS = {
  member: 2,
  gold: 4,
  platinum: 8,
  diamond: 12,
};
const DAILY_INTEREST_TIER_LABELS = {
  member: 'Member',
  gold: 'Gold',
  platinum: 'Platinum',
  diamond: 'Diamond',
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

let firebaseConfig = {
  projectId: (process.env.GOOGLE_CLOUD_PROJECT || '').trim(),
  firestoreDatabaseId: (process.env.FIRESTORE_DATABASE_ID || '').trim(),
  apiKey: (process.env.VITE_FIREBASE_API_KEY || '').trim(),
};
try {
  const rawCfg = fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf8');
  const parsedCfg = JSON.parse(rawCfg);
  if (!firebaseConfig.projectId && parsedCfg?.projectId) {
    firebaseConfig.projectId = parsedCfg.projectId;
  }
  if (!firebaseConfig.firestoreDatabaseId && parsedCfg?.firestoreDatabaseId) {
    firebaseConfig.firestoreDatabaseId = parsedCfg.firestoreDatabaseId;
  }
  if (!firebaseConfig.apiKey && parsedCfg?.apiKey) {
    firebaseConfig.apiKey = parsedCfg.apiKey;
  }
} catch {
  // Dùng cấu hình mặc định nếu không tìm thấy file
}
if (!firebaseConfig.projectId) firebaseConfig.projectId = 'spherical-perigee-z3zd3';
if (!firebaseConfig.firestoreDatabaseId) {
  firebaseConfig.firestoreDatabaseId =
    'ai-studio-remixgiaodienmob-a608df29-c964-4ea6-a13b-ee982f71bc87';
}

/* ============================================================================
 * WEB PUSH (RFC 8030 / VAPID) — GỬI THÔNG BÁO ĐẨY RA MÀN HÌNH KHÓA KHI TẮT APP
 * ============================================================================ */

const BOOTSTRAP_ADMIN_UID = 'vLb30CBb7bMTLsYgBCjZCgBc3c53';
const BOOTSTRAP_ADMIN_EMAIL = 'phamnamub1996@gmail.com';
const MAX_JSON_BODY_BYTES = 16 * 1024;
const MAX_SUBSCRIPTIONS_PER_USER = 20;
const MAX_TOTAL_SUBSCRIPTIONS = 5000;

function initVapidConfig() {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const rawSubject = (process.env.VAPID_SUBJECT || '').trim();
  const subject =
    rawSubject && (rawSubject.startsWith('mailto:') || rawSubject.startsWith('https://'))
      ? rawSubject
      : 'mailto:support@vinclub.app';

  if (envPublic && envPrivate) {
    webpush.setVapidDetails(subject, envPublic, envPrivate);
    return { publicKey: envPublic, subject, configuredFromEnv: true };
  }

  // Dự phòng in-memory khi chưa cấu hình biến môi trường VAPID (không lưu khóa riêng ra file)
  const generated = webpush.generateVAPIDKeys();
  webpush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
  return { publicKey: generated.publicKey, subject, configuredFromEnv: false };
}

const VAPID_CONFIG = initVapidConfig();

/** @type {Map<string, { endpoint: string, userId: string, subscription: { endpoint: string, keys: { p256dh: string, auth: string } }, platform: string, updatedAt: number }>} */
const pushSubscriptionsByEndpoint = new Map();
/** @type {Map<string, { uid: string, email: string, emailVerified: boolean, isAdmin: boolean, expiresAt: number }>} */
const verifiedTokenCache = new Map();

function isAllowedPushHost(hostname) {
  const host = String(hostname || '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return false;
  }
  // Từ chối địa chỉ IP trực tiếp (IPv4 / IPv6)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return false;
  }
  const exactAllowed = new Set([
    'fcm.googleapis.com',
    'android.googleapis.com',
    'updates.push.services.mozilla.com',
    'web.push.apple.com',
  ]);
  if (exactAllowed.has(host)) return true;
  if (host.endsWith('.push.apple.com') || host.endsWith('.notify.windows.com')) {
    return true;
  }
  return false;
}

function validateWebPushSubscription(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const endpoint = typeof raw.endpoint === 'string' ? raw.endpoint.trim() : '';
  if (!endpoint || endpoint.length > 2048) return null;

  let parsed;
  try {
    parsed = new URL(endpoint);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== '443') return null;
  if (!isAllowedPushHost(parsed.hostname)) return null;

  const keys = raw.keys;
  if (!keys || typeof keys !== 'object') return null;
  const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
  const auth = typeof keys.auth === 'string' ? keys.auth.trim() : '';
  const b64UrlRe = /^[A-Za-z0-9\-_=+/.]{16,256}$/;
  if (!b64UrlRe.test(p256dh) || !b64UrlRe.test(auth)) return null;

  return {
    endpoint,
    keys: { p256dh, auth },
  };
}

function sanitizeSafeRelativeUrl(rawUrl, fallback = '/?open=notifications') {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
  return trimmed.slice(0, 200);
}

function sanitizePushImageUrl(rawImage) {
  if (typeof rawImage !== 'string') return undefined;
  const trimmed = rawImage.trim();
  if (!trimmed || trimmed.length > 500) return undefined;
  if (trimmed.startsWith('data:')) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizePushPayload(raw) {
  const title =
    typeof raw?.title === 'string' && raw.title.trim()
      ? raw.title.trim().slice(0, 140)
      : 'VinClub';
  const body =
    typeof raw?.body === 'string' && raw.body.trim()
      ? raw.body.trim().slice(0, 500)
      : 'Bạn có thông báo mới từ VinClub.';
  const tag =
    typeof raw?.tag === 'string' && raw.tag.trim()
      ? raw.tag.trim().replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 80)
      : `vinclub-${Date.now()}`;
  const action =
    raw?.action === 'cskh' || raw?.action === 'notifications' || raw?.action === 'open'
      ? raw.action
      : 'notifications';
  const defaultUrl = action === 'cskh' ? '/?open=cskh' : '/?open=notifications';
  const url = sanitizeSafeRelativeUrl(raw?.url, defaultUrl);
  const image = sanitizePushImageUrl(raw?.image);
  const unreadCount =
    typeof raw?.unreadCount === 'number' && Number.isFinite(raw.unreadCount)
      ? Math.max(0, Math.min(99, Math.floor(raw.unreadCount)))
      : undefined;

  return {
    title,
    body,
    tag,
    action,
    url,
    ...(image ? { image } : {}),
    ...(typeof unreadCount === 'number' ? { unreadCount } : {}),
    sentAt: Date.now(),
  };
}

function countUserPushDevices(uid) {
  let count = 0;
  for (const entry of pushSubscriptionsByEndpoint.values()) {
    if (entry.userId === uid) count += 1;
  }
  return count;
}

function upsertPushSubscription(userId, subscription, platform = 'web') {
  // Giới hạn tổng số thiết bị đăng ký để tránh đầy bộ nhớ
  if (
    !pushSubscriptionsByEndpoint.has(subscription.endpoint) &&
    pushSubscriptionsByEndpoint.size >= MAX_TOTAL_SUBSCRIPTIONS
  ) {
    let oldestKey = null;
    let oldestAt = Infinity;
    for (const [k, v] of pushSubscriptionsByEndpoint.entries()) {
      if (v.updatedAt < oldestAt) {
        oldestAt = v.updatedAt;
        oldestKey = k;
      }
    }
    if (oldestKey) pushSubscriptionsByEndpoint.delete(oldestKey);
  }

  // Giới hạn tối đa số thiết bị mỗi user
  const userEntries = [];
  for (const entry of pushSubscriptionsByEndpoint.values()) {
    if (entry.userId === userId && entry.endpoint !== subscription.endpoint) {
      userEntries.push(entry);
    }
  }
  if (userEntries.length >= MAX_SUBSCRIPTIONS_PER_USER) {
    userEntries.sort((a, b) => a.updatedAt - b.updatedAt);
    const toDrop = userEntries.length - MAX_SUBSCRIPTIONS_PER_USER + 1;
    for (let i = 0; i < toDrop; i += 1) {
      pushSubscriptionsByEndpoint.delete(userEntries[i].endpoint);
    }
  }

  const safePlatform = typeof platform === 'string' ? platform.trim().slice(0, 40) : 'web';
  pushSubscriptionsByEndpoint.set(subscription.endpoint, {
    endpoint: subscription.endpoint,
    userId,
    subscription,
    platform: safePlatform || 'web',
    updatedAt: Date.now(),
  });
  return countUserPushDevices(userId);
}

async function dispatchPushToTargets(targetUserId, rawPayload) {
  const cleanTarget = String(targetUserId || '').trim();
  if (!cleanTarget) {
    return { delivered: 0, failed: 0, pruned: 0, totalTargets: 0 };
  }
  const payload = sanitizePushPayload(rawPayload);
  const serialized = JSON.stringify(payload);

  const targets = [];
  for (const entry of pushSubscriptionsByEndpoint.values()) {
    if (cleanTarget === 'all' || entry.userId === cleanTarget) {
      targets.push(entry);
    }
  }

  if (targets.length === 0) {
    return { delivered: 0, failed: 0, pruned: 0, totalTargets: 0 };
  }

  let delivered = 0;
  let failed = 0;
  let pruned = 0;

  await Promise.allSettled(
    targets.map(async (entry) => {
      try {
        await webpush.sendNotification(entry.subscription, serialized, {
          TTL: 86400,
          urgency: 'high',
        });
        delivered += 1;
      } catch (err) {
        const statusCode = Number(err?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          pushSubscriptionsByEndpoint.delete(entry.endpoint);
          pruned += 1;
        } else {
          failed += 1;
        }
      }
    }),
  );

  return { delivered, failed, pruned, totalTargets: targets.length };
}

function readJsonBody(req, maxBytes = MAX_JSON_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        reject(new Error('PAYLOAD_TOO_LARGE'));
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
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('INVALID_JSON'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject(new Error('STREAM_ERROR'));
    });
  });
}

async function verifyFirebaseCaller(req) {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096 || !firebaseConfig.apiKey) return null;

  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = verifiedTokenCache.get(tokenHash);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!lookupRes.ok) return null;
    const data = await lookupRes.json();
    const user = Array.isArray(data?.users) ? data.users[0] : null;
    if (!user?.localId) return null;

    const uid = String(user.localId);
    const email = String(user.email || '').toLowerCase();
    const emailVerified = Boolean(user.emailVerified);
    let isAdmin =
      uid === BOOTSTRAP_ADMIN_UID ||
      (emailVerified && email === BOOTSTRAP_ADMIN_EMAIL);

    if (!isAdmin) {
      try {
        const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/admins/${encodeURIComponent(uid)}`;
        const adminRes = await fetch(adminDocUrl, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (adminRes.ok) {
          isAdmin = true;
        }
      } catch {
        // Không phải admin
      }
    }

    const record = {
      uid,
      email,
      emailVerified,
      isAdmin,
      expiresAt: Date.now() + 60_000,
    };

    if (verifiedTokenCache.size > 500) {
      verifiedTokenCache.clear();
    }
    verifiedTokenCache.set(tokenHash, record);
    return record;
  } catch {
    return null;
  }
}

let cachedIndexHtml = '';
try {
  cachedIndexHtml = fs.readFileSync(INDEX_FILE, 'utf8');
} catch {
  cachedIndexHtml = '';
}

function computeAppBuildVersion() {
  const hash = crypto.createHash('sha256');
  try {
    hash.update(cachedIndexHtml || fs.readFileSync(INDEX_FILE, 'utf8'));
  } catch {
    hash.update(String(Date.now()));
  }
  try {
    if (fs.existsSync(SW_FILE)) {
      hash.update(fs.readFileSync(SW_FILE));
    }
  } catch {
    // Bỏ qua nếu chưa có sw.js
  }
  return hash.digest('hex').slice(0, 16);
}

const APP_BUILD_VERSION = computeAppBuildVersion();

function formatVndServer(amount) {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  return `${safe.toLocaleString('vi-VN')} đ`;
}

function getVietnamTimeInfo(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: DAILY_INTEREST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const getPart = (type, fallback) => parts.find((p) => p.type === type)?.value ?? fallback;
  const year = getPart('year', String(now.getUTCFullYear()));
  const month = getPart('month', String(now.getUTCMonth() + 1).padStart(2, '0'));
  const day = getPart('day', String(now.getUTCDate()).padStart(2, '0'));
  const rawHour = Number(getPart('hour', '0'));
  const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0;
  const rawMinute = Number(getPart('minute', '0'));
  const minute = Number.isFinite(rawMinute) ? rawMinute : 0;

  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
    minute,
    isAfterCutoff: hour >= DAILY_INTEREST_CUTOFF_HOUR,
    timeLabel: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

function getTierForAvailableBalance(availableBalance) {
  const safe = Number.isFinite(availableBalance) ? Math.max(0, availableBalance) : 0;
  if (safe >= 8_000_000_000) return 'diamond';
  if (safe >= 3_000_000_000) return 'platinum';
  if (safe >= 1_000_000_000) return 'gold';
  return 'member';
}

function computeDailyInterest(availableBalance, forcedTier) {
  const baseBalance = Number.isFinite(availableBalance)
    ? Math.max(0, Math.floor(availableBalance))
    : 0;
  const validForced =
    forcedTier === 'member' ||
    forcedTier === 'gold' ||
    forcedTier === 'platinum' ||
    forcedTier === 'diamond'
      ? forcedTier
      : null;
  const tier = validForced || getTierForAvailableBalance(baseBalance);
  const rate = DAILY_INTEREST_RATES[tier];
  const bps = DAILY_INTEREST_BPS[tier];
  const amount = Math.floor((baseBalance * bps) / 1000);
  return { tier, baseBalance, rate, amount };
}

function decodeFsValue(val) {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  return undefined;
}

function fsString(value) {
  return { stringValue: String(value) };
}

function fsInteger(value) {
  return { integerValue: String(Math.trunc(value)) };
}

function fsDouble(value) {
  return { doubleValue: Number(value) };
}

function fsArrayStrings(items) {
  return {
    arrayValue: {
      values: items.map((item) => ({ stringValue: String(item) })),
    },
  };
}

let cachedGcpToken = null;
let cachedGcpTokenExpiresAt = 0;

async function getGcpAccessToken() {
  if (cachedGcpToken && Date.now() < cachedGcpTokenExpiresAt - 60_000) {
    return cachedGcpToken;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.access_token) return null;
    cachedGcpToken = data.access_token;
    cachedGcpTokenExpiresAt = Date.now() + Number(data.expires_in || 300) * 1000;
    return cachedGcpToken;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

const CRON_PERMISSION_BACKOFF_MS = 30 * 60 * 1000;

const cronState = {
  lastRunDate: null,
  lastRunAt: null,
  lastSummary: null,
  runningPromise: null,
  permissionDeniedUntil: 0,
  permissionDeniedLogged: false,
  lastErrorCode: null,
};

async function listAllFirestoreUsers(accessToken) {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users`;
  const docs = [];
  let pageToken = '';
  for (let page = 0; page < 25; page += 1) {
    const url = pageToken
      ? `${baseUrl}?pageSize=200&pageToken=${encodeURIComponent(pageToken)}`
      : `${baseUrl}?pageSize=200`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const err = new Error(`Firestore list users failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    const payload = await res.json();
    if (Array.isArray(payload.documents)) {
      docs.push(...payload.documents);
    }
    if (!payload.nextPageToken) break;
    pageToken = payload.nextPageToken;
  }
  return docs;
}

async function settleUserInterestOnServer(accessToken, docItem, dateKey) {
  const docName = docItem.name || '';
  const uid = docName.split('/').pop();
  if (!uid) return { status: 'skipped', amount: 0 };

  const fields = docItem.fields || {};
  const enabled = decodeFsValue(fields.dailyInterestEnabled) === true;
  if (!enabled) {
    return { status: 'skipped', amount: 0 };
  }

  const lastInterestDate = decodeFsValue(fields.lastInterestDate);
  if (lastInterestDate === dateKey) {
    return { status: 'already_processed', amount: 0 };
  }

  const rawPoints = decodeFsValue(fields.points);
  const rawAvailable = decodeFsValue(fields.availableBalance);
  const baseInput =
    typeof rawPoints === 'number' && Number.isFinite(rawPoints)
      ? rawPoints
      : typeof rawAvailable === 'number' && Number.isFinite(rawAvailable)
        ? rawAvailable
        : 0;

  const storedTier = decodeFsValue(fields.tier);
  const tierLockedByAdmin = decodeFsValue(fields.tierLockedByAdmin) === true;
  const calc = computeDailyInterest(baseInput, tierLockedByAdmin ? storedTier : null);

  const nextAvailableBalance = Math.min(1_000_000_000_000, calc.baseBalance + calc.amount);
  const nextTier =
    tierLockedByAdmin &&
    (storedTier === 'member' ||
      storedTier === 'gold' ||
      storedTier === 'platinum' ||
      storedTier === 'diamond')
      ? storedTier
      : getTierForAvailableBalance(nextAvailableBalance);

  const prevProfitRaw = decodeFsValue(fields.totalProfitAccumulated);
  const prevProfit =
    typeof prevProfitRaw === 'number' && Number.isFinite(prevProfitRaw)
      ? Math.max(0, Math.floor(prevProfitRaw))
      : 0;
  const nextTotalProfit = Math.min(1_000_000_000_000, prevProfit + calc.amount);
  const logStatus = calc.amount > 0 ? 'paid' : 'skipped';

  const dbPrefix = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
  const idempotencyKey = `${uid}_${dateKey}`;
  const userPath = `${dbPrefix}/users/${uid}`;
  const logPath = `${dbPrefix}/users/${uid}/interest_logs/${idempotencyKey}`;
  const txId = `int_${dateKey}`;
  const txPath = `${dbPrefix}/users/${uid}/transactions/${txId}`;
  const dmId = `dm-int-${uid}-${dateKey}`;
  const dmPath = `${dbPrefix}/directMessages/${dmId}`;
  const nowIso = new Date().toISOString();

  const writes = [
    {
      update: {
        name: logPath,
        fields: {
          id: fsString(idempotencyKey),
          userId: fsString(uid),
          idempotencyKey: fsString(idempotencyKey),
          date: fsString(dateKey),
          tier: fsString(calc.tier),
          baseBalance: fsInteger(calc.baseBalance),
          rate: fsDouble(calc.rate),
          amount: fsInteger(calc.amount),
          status: fsString(logStatus),
          triggeredBy: fsString('cron'),
          scheduledAt: fsString(`${dateKey}T09:00:00+07:00`),
          createdAt: { timestampValue: nowIso },
        },
      },
      currentDocument: { exists: false },
    },
    {
      update: {
        name: userPath,
        fields: {
          points: fsInteger(nextAvailableBalance),
          availableBalance: fsInteger(nextAvailableBalance),
          tier: fsString(nextTier),
          totalProfitAccumulated: fsInteger(nextTotalProfit),
          lastInterestDate: fsString(dateKey),
          updatedAt: { timestampValue: nowIso },
        },
      },
      updateMask: {
        fieldPaths: [
          'points',
          'availableBalance',
          'tier',
          'totalProfitAccumulated',
          'lastInterestDate',
          'updatedAt',
        ],
      },
      currentDocument: { exists: true },
    },
  ];

  let dailySmsBody = '';
  if (calc.amount > 0) {
    const tierLabel = DAILY_INTEREST_TIER_LABELS[calc.tier] || 'Member';
    const rawPhone = String(decodeFsValue(fields.phone) || '').replace(/\D/g, '');
    const rawCode = String(decodeFsValue(fields.memberCode) || uid);
    const rawCards = decodeFsValue(fields.cards);
    let accDigits = '';
    if (Array.isArray(rawCards) && rawCards.length > 0 && rawCards[0]) {
      accDigits = String(rawCards[0].accountNumber || rawCards[0].number || '').replace(/\D/g, '');
    }
    if (accDigits.length < 6 && rawPhone.length >= 9) {
      accDigits = rawPhone.slice(-10).padStart(10, '1');
    }
    if (accDigits.length < 6) {
      let h = 2166136261;
      for (let i = 0; i < rawCode.length; i++) {
        h ^= rawCode.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      accDigits = `18${String(Math.abs(h) % 1_000_000).padStart(6, '0')}`;
    }
    const maskedAcc =
      accDigits.length >= 5
        ? `${accDigits.slice(0, 2)}xxx${accDigits.slice(-3)}`
        : accDigits || '18xxx018';
    const [yyyy, mm, dd] = dateKey.split('-');
    const yy = (yyyy || '2026').slice(-2);
    const tsStr = `${dd || '01'}/${mm || '01'}/${yy} 09:00`;
    const commaFmt = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const deltaFmt = `+${commaFmt(calc.amount)}VND`;
    const balFmt = `${commaFmt(Math.max(0, nextAvailableBalance))}VND`;
    dailySmsBody = `TK ${maskedAcc}|GD: ${deltaFmt} | ${tsStr} |SD:${balFmt}|ND: VINCLUB cong tien thanh cong`;

    const notifId = `ntf-int-${uid}-${dateKey}`;
    const notifPath = `${dbPrefix}/notifications/${notifId}`;

    writes.push(
      {
        update: {
          name: txPath,
          fields: {
            id: fsString(txId),
            userId: fsString(uid),
            title: fsString(`Lãi số dư khả dụng 09:00 (${tierLabel} ${calc.rate}%)`),
            date: fsString(dateKey),
            time: fsString('09:00'),
            points: fsInteger(calc.amount),
            kind: fsString('other'),
            status: fsString('completed'),
            txCode: fsString(`LAI-${dateKey.replace(/-/g, '')}`),
            vndAmount: fsInteger(calc.amount),
            channel: fsString(`Chốt lãi tự động 09:00 (${DAILY_INTEREST_TIMEZONE})`),
            note: fsString(
              `Tính ${calc.rate}%/ngày trên số dư khả dụng ${formatVndServer(calc.baseBalance)} -> +${formatVndServer(calc.amount)}.`,
            ),
            createdAt: { timestampValue: nowIso },
            updatedAt: { timestampValue: nowIso },
          },
        },
        currentDocument: { exists: false },
      },
      {
        update: {
          name: dmPath,
          fields: {
            id: fsString(dmId),
            kind: fsString('notification'),
            targetUserId: fsString(uid),
            sender: fsString('VinClub · Biến động số dư'),
            title: fsString('Thông báo biến động số dư'),
            body: fsString(dailySmsBody),
            date: fsString(dateKey),
            time: fsString('09:00'),
            readByUserIds: fsArrayStrings([]),
            createdAt: { timestampValue: nowIso },
          },
        },
        currentDocument: { exists: false },
      },
      {
        update: {
          name: notifPath,
          fields: {
            id: fsString(notifId),
            userId: fsString(uid),
            type: fsString('in'),
            title: fsString('Thông báo biến động số dư'),
            content: fsString(dailySmsBody),
            amount: fsString(deltaFmt),
            balance: fsString(balFmt),
            account: fsString(`TK ${maskedAcc}`),
            isRead: { booleanValue: false },
            createdAt: { timestampValue: nowIso },
          },
        },
        currentDocument: { exists: false },
      },
    );
  }

  const commitUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:commit`;
  const commitRes = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });

  if (commitRes.status === 409) {
    // Khóa chống trùng interest_logs/{uid}_{dateKey} đã tồn tại -> không bao giờ cộng trùng
    return { status: 'already_processed', amount: 0 };
  }
  if (!commitRes.ok) {
    return { status: 'failed', amount: 0 };
  }

  // Gửi ngay Web Push ra màn hình khóa của hội viên nếu đã bật thông báo đẩy
  if (calc.amount > 0 && dailySmsBody) {
    void dispatchPushToTargets(uid, {
      title: 'VinClub · Thông báo biến động số dư',
      body: dailySmsBody,
      tag: `vinclub-int-${dateKey}`,
      action: 'notifications',
      url: '/?open=notifications',
    }).catch(() => undefined);
  }

  return { status: logStatus, amount: calc.amount };
}

async function runServerDailyInterestBatch(options = {}) {
  const force = options.force === true;
  const vnNow = getVietnamTimeInfo();
  if (!vnNow.isAfterCutoff) {
    return {
      skippedBeforeCutoff: true,
      dateKey: vnNow.dateKey,
      timeLabel: vnNow.timeLabel,
    };
  }

  if (!force && Date.now() < cronState.permissionDeniedUntil) {
    return {
      skippedNoPermission: true,
      statusCode: cronState.lastErrorCode || 403,
      dateKey: vnNow.dateKey,
    };
  }

  if (cronState.runningPromise) {
    return cronState.runningPromise;
  }

  cronState.runningPromise = (async () => {
    const accessToken = await getGcpAccessToken();
    if (!accessToken) {
      return {
        skippedNoCredentials: true,
        dateKey: vnNow.dateKey,
      };
    }

    let users;
    try {
      users = await listAllFirestoreUsers(accessToken);
    } catch (err) {
      const status = Number(err?.status || 0);
      if (status === 401 || status === 403) {
        cronState.permissionDeniedUntil = Date.now() + CRON_PERMISSION_BACKOFF_MS;
        cronState.lastErrorCode = status;
        if (!cronState.permissionDeniedLogged) {
          cronState.permissionDeniedLogged = true;
          console.warn(
            `[DailyInterestCron] Paused background run (Firestore returned HTTP ${status}). Server identity does not have Firestore IAM access; client/admin settlement remains available.`,
          );
        }
        return {
          skippedNoPermission: true,
          statusCode: status,
          dateKey: vnNow.dateKey,
          message:
            'Máy chủ chưa có quyền IAM đọc/ghi Firestore nên tác vụ chốt lãi nền tạm dừng. Chốt lãi qua tài khoản Admin/Hội viên vẫn hoạt động bình thường.',
        };
      }
      throw err;
    }

    cronState.permissionDeniedUntil = 0;
    cronState.permissionDeniedLogged = false;
    cronState.lastErrorCode = null;

    let creditedCount = 0;
    let alreadyProcessedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    let totalInterestPaid = 0;

    for (const docItem of users) {
      try {
        const res = await settleUserInterestOnServer(accessToken, docItem, vnNow.dateKey);
        if (res.status === 'paid') {
          creditedCount += 1;
          totalInterestPaid += res.amount;
        } else if (res.status === 'already_processed') {
          alreadyProcessedCount += 1;
        } else if (res.status === 'skipped') {
          skippedCount += 1;
        } else {
          failedCount += 1;
        }
      } catch {
        failedCount += 1;
      }
    }

    const summary = {
      dateKey: vnNow.dateKey,
      creditedCount,
      alreadyProcessedCount,
      skippedCount,
      failedCount,
      totalInterestPaid,
    };
    cronState.lastRunAt = Date.now();
    cronState.lastSummary = summary;
    if (failedCount === 0) {
      cronState.lastRunDate = vnNow.dateKey;
    }

    if (creditedCount > 0 || failedCount > 0) {
      console.log(
        `[DailyInterestCron 09:00 GMT+7] ${vnNow.dateKey}: credited=${creditedCount}, already=${alreadyProcessedCount}, skipped=${skippedCount}, failed=${failedCount}, total=${totalInterestPaid}`,
      );
    }
    return summary;
  })();

  try {
    return await cronState.runningPromise;
  } finally {
    cronState.runningPromise = null;
  }
}

function maybeTriggerScheduledDailyInterest() {
  const vnNow = getVietnamTimeInfo();
  if (!vnNow.isAfterCutoff) return;
  if (cronState.lastRunDate === vnNow.dateKey) return;
  if (Date.now() < cronState.permissionDeniedUntil) return;
  if (cronState.runningPromise) return;
  void runServerDailyInterestBatch().catch((err) => {
    console.error('[DailyInterestCron] background check failed:', err?.message || err);
  });
}

function getPublicCronStatus() {
  return {
    timezone: DAILY_INTEREST_TIMEZONE,
    cutoffHour: DAILY_INTEREST_CUTOFF_HOUR,
    lastRunDate: cronState.lastRunDate,
    lastRunAt: cronState.lastRunAt,
    lastSummary: cronState.lastSummary,
  };
}

function sendJson(res, statusCode, data, isHead = false) {
  const body = JSON.stringify(data);
  const buf = Buffer.from(body, 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  });
  if (isHead) {
    res.end();
    return;
  }
  res.end(buf);
}

function sendFile(res, filePath, isHead, cacheControl, extraHeaders = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    });
    if (isHead) {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });
}

function sendIndexHtml(req, res, isHead, pathname = '/') {
  let html = cachedIndexHtml;
  if (!html) {
    try {
      html = fs.readFileSync(INDEX_FILE, 'utf8');
      cachedIndexHtml = html;
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
  }

  const cleanPath = String(pathname || '/').replace(/\/+$/, '') || '/';
  if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
    html = html.replace(
      /<title>[^<]*<\/title>/i,
      '<title>VinClub Admin — Cổng Quản trị viên</title>',
    );
  }

  const forwardedHost = req.headers['x-forwarded-host'] || req.headers.host;
  const forwardedProto = req.headers['x-forwarded-proto'] || 'https';
  if (typeof forwardedHost === 'string' && forwardedHost && !forwardedHost.startsWith('localhost')) {
    const reqOrigin = `${String(forwardedProto).split(',')[0].trim()}://${forwardedHost.split(',')[0].trim()}`;
    if (reqOrigin !== CANONICAL_ORIGIN) {
      html = html.split(CANONICAL_ORIGIN).join(reqOrigin);
    }
  }

  const buf = Buffer.from(html, 'utf8');
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': buf.length,
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  });
  if (isHead) {
    res.end();
    return;
  }
  res.end(buf);
}

async function handlePushApiRoutes(req, res, pathname, method) {
  if (pathname === '/api/push/public-key' && (method === 'GET' || method === 'HEAD')) {
    sendJson(
      res,
      200,
      {
        ok: true,
        publicKey: VAPID_CONFIG.publicKey,
        configuredFromEnv: VAPID_CONFIG.configuredFromEnv,
      },
      method === 'HEAD',
    );
    return true;
  }

  if (pathname === '/api/push/status' && method === 'GET') {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      sendJson(res, 401, { ok: false, error: 'Vui lòng đăng nhập để kiểm tra thông báo đẩy.' });
      return true;
    }
    sendJson(res, 200, {
      ok: true,
      deviceCount: countUserPushDevices(caller.uid),
      publicKey: VAPID_CONFIG.publicKey,
    });
    return true;
  }

  if (pathname === '/api/push/subscribe' && method === 'POST') {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      sendJson(res, 401, { ok: false, error: 'Xác thực tài khoản không hợp lệ.' });
      return true;
    }
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      const code = err?.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
      sendJson(res, code, { ok: false, error: 'Dữ liệu đăng ký thông báo không hợp lệ.' });
      return true;
    }
    const validSub = validateWebPushSubscription(body.subscription);
    if (!validSub) {
      sendJson(res, 400, {
        ok: false,
        error: 'Thông tin đăng ký thiết bị Push không hợp lệ hoặc không được hỗ trợ.',
      });
      return true;
    }
    const deviceCount = upsertPushSubscription(caller.uid, validSub, body.platform);
    sendJson(res, 200, {
      ok: true,
      deviceCount,
    });
    return true;
  }

  if (pathname === '/api/push/unsubscribe' && method === 'POST') {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      sendJson(res, 401, { ok: false, error: 'Xác thực tài khoản không hợp lệ.' });
      return true;
    }
    let body;
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { ok: false, error: 'Dữ liệu hủy đăng ký không hợp lệ.' });
      return true;
    }
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const existing = endpoint ? pushSubscriptionsByEndpoint.get(endpoint) : null;
    let removed = false;
    if (existing && (existing.userId === caller.uid || caller.isAdmin)) {
      pushSubscriptionsByEndpoint.delete(endpoint);
      removed = true;
    }
    sendJson(res, 200, { ok: true, removed, deviceCount: countUserPushDevices(caller.uid) });
    return true;
  }

  if (pathname === '/api/push/send' && method === 'POST') {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      sendJson(res, 401, { ok: false, error: 'Xác thực tài khoản không hợp lệ.' });
      return true;
    }
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      const code = err?.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
      sendJson(res, code, { ok: false, error: 'Dữ liệu gửi thông báo không hợp lệ.' });
      return true;
    }
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
    if (!targetUserId || targetUserId.length > 128) {
      sendJson(res, 400, { ok: false, error: 'Thiếu mã người nhận thông báo.' });
      return true;
    }
    const isSelf = targetUserId === caller.uid;
    if (!isSelf && !caller.isAdmin) {
      sendJson(res, 403, { ok: false, error: 'Chỉ Quản trị viên mới có quyền gửi thông báo tới hội viên khác.' });
      return true;
    }
    const result = await dispatchPushToTargets(targetUserId, body);
    sendJson(res, 200, { ok: true, ...result });
    return true;
  }

  if (pathname === '/api/push/test' && method === 'POST') {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      sendJson(res, 401, { ok: false, error: 'Xác thực tài khoản không hợp lệ.' });
      return true;
    }
    let body = {};
    try {
      body = await readJsonBody(req);
    } catch {
      body = {};
    }
    const rawDelay = Number(body.delaySeconds ?? 0);
    const delaySeconds = Number.isFinite(rawDelay)
      ? Math.max(0, Math.min(15, Math.floor(rawDelay)))
      : 0;

    const testPayload = {
      title:
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 140)
          : 'VinClub · Thông báo biến động số dư',
      body:
        typeof body.body === 'string' && body.body.trim()
          ? body.body.trim().slice(0, 400)
          : 'Thông báo thử nghiệm đã gửi thành công ra màn hình điện thoại ngay cả khi không mở ứng dụng VinClub.',
      tag: `vinclub-push-test-${Date.now()}`,
      action: 'notifications',
      url: '/?open=notifications',
    };

    const deviceCount = countUserPushDevices(caller.uid);
    if (deviceCount === 0) {
      sendJson(res, 400, {
        ok: false,
        error: 'Thiết bị chưa đăng ký nhận thông báo nền. Vui lòng bật thông báo đẩy trước.',
      });
      return true;
    }

    if (delaySeconds > 0) {
      setTimeout(() => {
        void dispatchPushToTargets(caller.uid, testPayload).catch(() => undefined);
      }, delaySeconds * 1000);
      sendJson(res, 200, {
        ok: true,
        scheduled: true,
        delaySeconds,
        deviceCount,
      });
      return true;
    }

    const result = await dispatchPushToTargets(caller.uid, testPayload);
    sendJson(res, 200, { ok: true, scheduled: false, ...result });
    return true;
  }

  return false;
}

let viteServer = null;

const server = http.createServer((req, res) => {
  const method = req.method || 'GET';

  let pathname = '/';
  try {
    const parsed = new URL(req.url || '/', 'http://localhost');
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  // Kích hoạt kiểm tra tự động chốt lãi 09:00 (GMT+7) không chặn luồng nếu phiên bản Cloud Run vừa khởi động lại.
  maybeTriggerScheduledDailyInterest();

  if (pathname.startsWith('/api/search')) {
    handleSearchApiRoutes(req, res, pathname, method)
      .then((handled) => {
        if (!handled) {
          sendJson(res, 404, { ok: false, error: 'Not Found' });
        }
      })
      .catch((err) => {
        console.error('Unhandled /api/search error:', err);
        sendJson(res, 500, {
          ok: false,
          error: 'Search service unavailable',
        });
      });
    return;
  }

  if (pathname.startsWith('/api/wheel/') || pathname.startsWith('/api/admin/')) {
    handleFirestoreAdminRoutes(req, res, pathname, method, {
      onDispatchUserPush: (targetUid, payload) => dispatchPushToTargets(targetUid, payload),
    })
      .then((handled) => {
        if (!handled) {
          sendJson(res, 404, { ok: false, error: 'Not Found' });
        }
      })
      .catch((err) => {
        console.error('Unhandled Firestore admin route error:', err);
        sendJson(res, 500, {
          ok: false,
          error: 'Firestore service unavailable',
        });
      });
    return;
  }

  if (pathname.startsWith('/api/push/')) {
    handlePushApiRoutes(req, res, pathname, method)
      .then((handled) => {
        if (!handled) {
          sendJson(res, 404, { ok: false, error: 'Not Found' });
        }
      })
      .catch((err) => {
        sendJson(res, 500, {
          ok: false,
          error: err?.message || 'Push API error',
        });
      });
    return;
  }

  if (pathname === '/api/version' && (method === 'GET' || method === 'HEAD')) {
    sendJson(
      res,
      200,
      {
        version: APP_BUILD_VERSION,
        serverTime: Date.now(),
        dailyInterestCron: getPublicCronStatus(),
      },
      method === 'HEAD',
    );
    return;
  }

  if (pathname === '/api/cron/status' && (method === 'GET' || method === 'HEAD')) {
    sendJson(
      res,
      200,
      {
        vietnamNow: getVietnamTimeInfo(),
        dailyInterestCron: getPublicCronStatus(),
      },
      method === 'HEAD',
    );
    return;
  }

  if (pathname === '/api/cron/daily-interest' && method === 'POST') {
    (async () => {
      const configuredSecret = (process.env.CRON_SECRET || '').trim();
      const headerSecret =
        typeof req.headers['x-cron-secret'] === 'string'
          ? req.headers['x-cron-secret'].trim()
          : '';
      const authHeader =
        typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
      const bearerValue = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

      const matchesCronSecret = (candidate) => {
        if (!configuredSecret || !candidate) return false;
        const a = Buffer.from(configuredSecret, 'utf8');
        const b = Buffer.from(candidate, 'utf8');
        return a.length === b.length && crypto.timingSafeEqual(a, b);
      };

      const hasValidCronSecret =
        matchesCronSecret(headerSecret) || matchesCronSecret(bearerValue);

      if (!hasValidCronSecret) {
        const caller = await verifyBearerToken(req.headers.authorization);
        if (!caller) {
          sendJson(res, 401, { ok: false, error: 'Unauthorized' });
          return;
        }
        const isAdmin = await isVerifiedAdminUser(caller);
        if (!isAdmin) {
          sendJson(res, 403, { ok: false, error: 'Forbidden: Admin access required' });
          return;
        }
      }

      const result = await runServerDailyInterestBatch({ force: true });
      const statusCode = result?.skippedNoPermission ? 403 : 200;
      sendJson(res, statusCode, {
        ok: !result?.skippedNoPermission,
        vietnamNow: getVietnamTimeInfo(),
        result,
        dailyInterestCron: getPublicCronStatus(),
      });
    })().catch((err) => {
      sendJson(res, 500, {
        ok: false,
        error: err?.message || 'Daily interest cron execution failed',
      });
    });
    return;
  }

  if (pathname === '/api/health' && (method === 'GET' || method === 'HEAD')) {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const strict = parsedUrl.searchParams.get('strict') === '1';
    checkSqlHealth()
      .then((dbHealth) => {
        const overallStatus = dbHealth.ok ? 'ok' : 'degraded';
        const statusCode = strict && !dbHealth.ok ? 503 : 200;
        sendJson(
          res,
          statusCode,
          {
            ok: true,
            status: overallStatus,
            version: APP_BUILD_VERSION,
            serverTime: Date.now(),
            uptimeSec: Math.round(process.uptime()),
            firebase: {
              projectId: firebaseConfig.projectId,
              firestoreDatabaseIdConfigured: Boolean(firebaseConfig.firestoreDatabaseId),
            },
            db: dbHealth,
          },
          method === 'HEAD',
        );
      })
      .catch(() => {
        sendJson(
          res,
          strict ? 503 : 200,
          {
            ok: true,
            status: 'degraded',
            version: APP_BUILD_VERSION,
            serverTime: Date.now(),
            db: { ok: false, status: 'degraded', errorCode: 'HEALTH_CHECK_ERROR' },
          },
          method === 'HEAD',
        );
      });
    return;
  }

  if (pathname === '/api' || pathname.startsWith('/api/')) {
    sendJson(
      res,
      404,
      { ok: false, error: 'API endpoint not found' },
      method === 'HEAD',
    );
    return;
  }

  if (pathname === '/healthz' && (method === 'GET' || method === 'HEAD')) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(method === 'HEAD' ? undefined : 'ok');
    return;
  }

  // Chế độ phát triển (Vite middleware trên cổng 3000)
  if (IS_DEV && viteServer) {
    if (
      pathname.startsWith('/src/db/') ||
      pathname.startsWith('/src/server/') ||
      pathname.startsWith('/src/middleware/') ||
      pathname === '/src/lib/firebase-admin.ts'
    ) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    if (pathname === '/@vite/client' && (method === 'GET' || method === 'HEAD')) {
      const noWsViteClient = `const sheetsMap = new Map();
const noop = () => {};
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? \`&\${search.slice(1)}\` : ''}\${hash || ''}\`;
}
export class ErrorOverlay {
  constructor(err) {
    const el = document.createElement('div');
    el.setAttribute(
      'style',
      'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.85);color:#f87171;padding:24px;font-family:monospace;white-space:pre-wrap;overflow:auto',
    );
    el.textContent = err && err.message ? String(err.message) : String(err ?? '');
    return el;
  }
}
`;
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      });
      res.end(method === 'HEAD' ? undefined : noWsViteClient);
      return;
    }
    if (pathname === '/sw.js') {
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (
      pathname === '/' ||
      pathname === '/index.html' ||
      (!path.extname(pathname) && !pathname.startsWith('/@'))
    ) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
    if (
      pathname.startsWith('/assets/') &&
      (pathname.endsWith('.js') ||
        pathname.endsWith('.mjs') ||
        pathname.endsWith('.css') ||
        pathname.endsWith('.map'))
    ) {
      const publicAsset = path.resolve(__dirname, 'public', pathname.replace(/^\/+/, ''));
      if (!fs.existsSync(publicAsset)) {
        res.writeHead(404, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(method === 'HEAD' ? undefined : 'Asset not found');
        return;
      }
    }
    viteServer.middlewares(req, res, () => {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    });
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

const STATIC_ASSET_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.css',
  '.map',
  '.json',
  '.webmanifest',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.svg',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.txt',
]);

function isStaticAssetRequest(reqPathname) {
  if (reqPathname.startsWith('/assets/') || reqPathname.startsWith('/icons/')) {
    return true;
  }
  const ext = path.posix.extname(reqPathname).toLowerCase();
  return Boolean(ext && ext !== '.html' && STATIC_ASSET_EXTENSIONS.has(ext));
}

  const normalized = path.posix.normalize(pathname).replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, normalized);

  if (
    normalized &&
    candidate.startsWith(DIST_DIR + path.sep) &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    const ext = path.extname(candidate).toLowerCase();
    if (candidate === INDEX_FILE) {
      sendIndexHtml(req, res, method === 'HEAD', pathname);
      return;
    }
    if (normalized === 'sw.js') {
      sendFile(res, candidate, method === 'HEAD', 'no-cache, no-store, must-revalidate', {
        'Service-Worker-Allowed': '/',
      });
      return;
    }
    const cache =
      ext === '.html'
        ? 'no-cache, no-store, must-revalidate'
        : ext === '.webmanifest'
          ? 'no-cache'
          : 'public, max-age=31536000, immutable';
    sendFile(res, candidate, method === 'HEAD', cache);
    return;
  }

  // Tuyệt đối không trả index.html (text/html) cho file chunk JS/CSS hoặc asset bị lệch hash sau khi deploy mới.
  if (isStaticAssetRequest(pathname)) {
    res.writeHead(404, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(method === 'HEAD' ? undefined : 'Asset not found');
    return;
  }

  sendIndexHtml(req, res, method === 'HEAD', pathname);
});

async function startServer() {
  if (IS_DEV) {
    const { createServer: createViteServer } = await import('vite');
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(
      `VinClub server v${APP_BUILD_VERSION} (${IS_DEV ? 'dev' : 'prod'}) listening on http://${HOST}:${PORT} [SQL: ${getSqlConfigMode()}]`,
    );
    maybeTriggerScheduledDailyInterest();
    const timer = setInterval(maybeTriggerScheduledDailyInterest, 60_000);
    timer.unref?.();
  });
}

void startServer();
