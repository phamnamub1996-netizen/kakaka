import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const INDEX_FILE = path.join(DIST_DIR, 'index.html');
const SW_FILE = path.join(DIST_DIR, 'sw.js');
const FIREBASE_CONFIG_FILE = path.join(__dirname, 'firebase-applet-config.json');
const PORT = Number(process.env.PORT) || 8080;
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
  projectId: process.env.GOOGLE_CLOUD_PROJECT || 'spherical-perigee-z3zd3',
  firestoreDatabaseId:
    process.env.FIRESTORE_DATABASE_ID ||
    'ai-studio-remixgiaodienmob-a608df29-c964-4ea6-a13b-ee982f71bc87',
};
try {
  const rawCfg = fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf8');
  const parsedCfg = JSON.parse(rawCfg);
  if (parsedCfg?.projectId) firebaseConfig.projectId = parsedCfg.projectId;
  if (parsedCfg?.firestoreDatabaseId) {
    firebaseConfig.firestoreDatabaseId = parsedCfg.firestoreDatabaseId;
  }
} catch {
  // Dùng cấu hình mặc định nếu không tìm thấy file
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

const cronState = {
  lastRunDate: null,
  lastRunAt: null,
  lastSummary: null,
  runningPromise: null,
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
      throw new Error(`Firestore list users failed (${res.status})`);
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

  if (calc.amount > 0) {
    const tierLabel = DAILY_INTEREST_TIER_LABELS[calc.tier] || 'Member';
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
            sender: fsString('Hệ thống Biến động số dư'),
            title: fsString(`Biến động số dư: +${formatVndServer(calc.amount)}`),
            body: fsString(
              `Biến động: +${formatVndServer(calc.amount)}\n` +
                `Số dư hiện tại: ${formatVndServer(nextAvailableBalance)}\n` +
                `Nội dung: Tự động cộng lãi 09:00 (${tierLabel} ${calc.rate}%/ngày trên số dư khả dụng ${formatVndServer(calc.baseBalance)}).`,
            ),
            date: fsString(dateKey),
            time: fsString('09:00'),
            readByUserIds: fsArrayStrings([]),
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
  return { status: logStatus, amount: calc.amount };
}

async function runServerDailyInterestBatch() {
  const vnNow = getVietnamTimeInfo();
  if (!vnNow.isAfterCutoff) {
    return {
      skippedBeforeCutoff: true,
      dateKey: vnNow.dateKey,
      timeLabel: vnNow.timeLabel,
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

    const users = await listAllFirestoreUsers(accessToken);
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
    runServerDailyInterestBatch()
      .then((result) => {
        sendJson(res, 200, {
          ok: true,
          vietnamNow: getVietnamTimeInfo(),
          result,
          dailyInterestCron: getPublicCronStatus(),
        });
      })
      .catch((err) => {
        sendJson(res, 500, {
          ok: false,
          error: err?.message || 'Daily interest cron execution failed',
        });
      });
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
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

  sendIndexHtml(req, res, method === 'HEAD', pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`VinClub server v${APP_BUILD_VERSION} listening on http://${HOST}:${PORT}`);
  maybeTriggerScheduledDailyInterest();
  const timer = setInterval(maybeTriggerScheduledDailyInterest, 60_000);
  timer.unref?.();
});
