import 'dotenv/config';
import fs from 'node:fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema.ts';

export type SqlConfigMode = 'unix-socket' | 'tcp' | 'database-url' | 'unconfigured';
export type SqlUnavailableCode = 'DB_UNCONFIGURED' | 'DB_UNAVAILABLE' | 'DB_SCHEMA_NOT_READY';

export interface SqlHealthReport {
  ok: boolean;
  status: 'ok' | 'degraded' | 'unconfigured';
  mode: SqlConfigMode;
  configured: boolean;
  connected: boolean;
  tablesReady: boolean;
  missingTables: string[];
  latencyMs: number | null;
  errorCode?: string;
}

export class SqlDatabaseUnavailableError extends Error {
  readonly code: SqlUnavailableCode;

  constructor(code: SqlUnavailableCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'SqlDatabaseUnavailableError';
    this.code = code;
  }
}

declare global {
  var _postgresPool: pg.Pool | undefined;
  var _postgresPoolConfigKey: string | undefined;
}

const CORE_REQUIRED_TABLES = [
  'users',
  'investment_projects',
  'investment_contracts',
  'transactions',
  'notifications',
  'search_catalog_items',
  'search_history',
  'search_analytics_daily',
] as const;

const verifiedSchemaKeys = new Set<string>();

function resolveInstanceSocketHost(): string {
  const explicitHost = (process.env.SQL_HOST || '').trim();
  if (explicitHost) return explicitHost;

  const instanceConn = (
    process.env.INSTANCE_CONNECTION_NAME ||
    process.env.CLOUDSQL_INSTANCE_CONNECTION_NAME ||
    ''
  ).trim();
  if (!instanceConn) return '';

  const aiStudioSocket = `/app/cloudsql/${instanceConn}`;
  if (fs.existsSync(aiStudioSocket)) {
    return aiStudioSocket;
  }
  return `/cloudsql/${instanceConn}`;
}

function resolveSslConfig(opts: {
  isUnixSocket: boolean;
  host?: string;
  sslModeParam?: string | null;
}): boolean | { rejectUnauthorized: boolean } {
  if (opts.isUnixSocket) return false;

  const envSsl = (process.env.SQL_SSL || '').trim().toLowerCase();
  const sslMode = (opts.sslModeParam || '').trim().toLowerCase();

  if (envSsl === 'false' || envSsl === '0' || envSsl === 'disable' || sslMode === 'disable') {
    return false;
  }

  const rejectUnauthorized =
    (process.env.SQL_SSL_REJECT_UNAUTHORIZED || '').trim().toLowerCase() !== 'false' &&
    envSsl !== 'no-verify';

  if (
    envSsl === 'true' ||
    envSsl === '1' ||
    envSsl === 'require' ||
    envSsl === 'no-verify' ||
    sslMode === 'require' ||
    sslMode === 'verify-ca' ||
    sslMode === 'verify-full'
  ) {
    return { rejectUnauthorized };
  }

  return false;
}

interface ResolvedPoolSpec {
  mode: SqlConfigMode;
  configKey: string;
  poolConfig: pg.PoolConfig;
}

function resolvePgPoolSpec(): ResolvedPoolSpec {
  const host = resolveInstanceSocketHost();
  const user = (process.env.SQL_USER || '').trim();
  const password = process.env.SQL_PASSWORD ?? '';
  const database = (process.env.SQL_DB_NAME || '').trim();
  const port = Number(process.env.SQL_PORT) || 5432;

  // 1. Ưu tiên cấu hình tham số rời SQL_* (chuẩn AI Studio & Cloud Run Unix Socket)
  if (host && user && database) {
    const isUnixSocket = host.startsWith('/');
    const ssl = resolveSslConfig({ isUnixSocket, host });
    return {
      mode: isUnixSocket ? 'unix-socket' : 'tcp',
      configKey: `discrete:${isUnixSocket ? 'sock' : 'tcp'}:${database}:${Boolean(ssl)}`,
      poolConfig: {
        host,
        port,
        user,
        password,
        database,
        ssl,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 15000,
      },
    };
  }

  // 2. Hỗ trợ DATABASE_URL (PostgreSQL URI cho triển khai ngoài / Cloud Run / Proxy TCP)
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (databaseUrl) {
    let isUnixSocket = false;
    let sslModeParam: string | null = null;
    let hostname = '';
    try {
      const parsed = new URL(databaseUrl);
      const queryHost = parsed.searchParams.get('host') || '';
      sslModeParam = parsed.searchParams.get('sslmode');
      hostname = parsed.hostname || '';
      isUnixSocket = queryHost.startsWith('/');
    } catch {
      // Nếu URI dùng cú pháp đặc biệt không parse được bằng URL, giữ nguyên để pg xử lý
    }
    const ssl = resolveSslConfig({
      isUnixSocket,
      host: hostname,
      sslModeParam,
    });
    return {
      mode: 'database-url',
      configKey: `url:${isUnixSocket ? 'sock' : 'tcp'}:${Boolean(ssl)}`,
      poolConfig: {
        connectionString: databaseUrl,
        ssl,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 15000,
      },
    };
  }

  return {
    mode: 'unconfigured',
    configKey: 'unconfigured',
    poolConfig: {
      max: 2,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 3000,
    },
  };
}

export function getSqlConfigMode(): SqlConfigMode {
  return resolvePgPoolSpec().mode;
}

export function isSqlConfigured(): boolean {
  return resolvePgPoolSpec().mode !== 'unconfigured';
}

export function isTransientSqlConnectionError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof SqlDatabaseUnavailableError) return true;

  const queue: unknown[] = [err];
  const seen = new Set<unknown>();
  const transientCodes = new Set([
    'ECONNREFUSED',
    'ENOTFOUND',
    'ETIMEDOUT',
    'ECONNRESET',
    'EPIPE',
    'ENOENT',
    '57P01', // admin_shutdown
    '57P02', // crash_shutdown
    '57P03', // cannot_connect_now
    '08000', // connection_exception
    '08001', // sqlclient_unable_to_establish_sqlconnection
    '08003', // connection_does_not_exist
    '08006', // connection_failure
    '53300', // too_many_connections
    '42P01', // undefined_table
    '42703', // undefined_column
  ]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== 'object' || seen.has(current)) continue;
    seen.add(current);

    const record = current as { code?: unknown; message?: unknown; cause?: unknown };
    if (typeof record.code === 'string' && transientCodes.has(record.code)) {
      return true;
    }
    if (typeof record.message === 'string') {
      const msg = record.message.toLowerCase();
      if (
        msg.includes('connection terminated') ||
        msg.includes('connection timeout') ||
        msg.includes('timeout exceeded') ||
        msg.includes('econnrefused') ||
        msg.includes('does not exist') ||
        msg.includes('the database system is starting up')
      ) {
        return true;
      }
    }
    if (record.cause) queue.push(record.cause);
  }
  return false;
}

export function getPool(): pg.Pool {
  const spec = resolvePgPoolSpec();
  if (!globalThis._postgresPool || globalThis._postgresPoolConfigKey !== spec.configKey) {
    if (globalThis._postgresPool) {
      void globalThis._postgresPool.end().catch(() => undefined);
    }
    const pool = new pg.Pool(spec.poolConfig);
    pool.on('error', (err) => {
      const code = (err as { code?: string })?.code || 'SQL_POOL_ERROR';
      console.error(`Unexpected idle PostgreSQL pool error (${code})`);
    });
    globalThis._postgresPool = pool;
    globalThis._postgresPoolConfigKey = spec.configKey;
    verifiedSchemaKeys.clear();
  }
  return globalThis._postgresPool;
}

export async function ensureRequiredSqlTables(
  requirements: Record<string, readonly string[]>,
): Promise<void> {
  if (!isSqlConfigured()) {
    throw new SqlDatabaseUnavailableError(
      'DB_UNCONFIGURED',
      'Cloud SQL chưa được cấu hình biến kết nối trên máy chủ.',
    );
  }

  const tableNames = Object.keys(requirements).sort();
  if (tableNames.length === 0) return;

  const signature = tableNames
    .map((table) => `${table}:${[...requirements[table]].sort().join(',')}`)
    .join('|');
  if (verifiedSchemaKeys.has(signature)) return;

  try {
    const pool = getPool();
    const res = await pool.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])`,
      [tableNames],
    );

    const existingColumnsByTable = new Map<string, Set<string>>();
    for (const row of res.rows) {
      let cols = existingColumnsByTable.get(row.table_name);
      if (!cols) {
        cols = new Set<string>();
        existingColumnsByTable.set(row.table_name, cols);
      }
      cols.add(row.column_name);
    }

    const missingParts: string[] = [];
    for (const table of tableNames) {
      const cols = existingColumnsByTable.get(table);
      if (!cols) {
        missingParts.push(`table:${table}`);
        continue;
      }
      for (const col of requirements[table]) {
        if (!cols.has(col)) {
          missingParts.push(`column:${table}.${col}`);
        }
      }
    }

    if (missingParts.length > 0) {
      console.error('Cloud SQL schema check failed, missing:', missingParts.join(', '));
      throw new SqlDatabaseUnavailableError(
        'DB_SCHEMA_NOT_READY',
        'Cơ sở dữ liệu Cloud SQL chưa sẵn sàng bảng/cột cần thiết.',
      );
    }

    verifiedSchemaKeys.add(signature);
  } catch (err) {
    if (err instanceof SqlDatabaseUnavailableError) throw err;
    const errCode = (err as { code?: string })?.code || 'SQL_UNAVAILABLE';
    console.error(`Cloud SQL connection check failed (${errCode})`);
    throw new SqlDatabaseUnavailableError(
      'DB_UNAVAILABLE',
      'Kết nối Cloud SQL tạm thời gián đoạn.',
      { cause: err },
    );
  }
}

export async function checkSqlHealth(): Promise<SqlHealthReport> {
  const mode = getSqlConfigMode();
  const configured = mode !== 'unconfigured';
  if (!configured) {
    return {
      ok: false,
      status: 'unconfigured',
      mode,
      configured: false,
      connected: false,
      tablesReady: false,
      missingTables: [...CORE_REQUIRED_TABLES],
      latencyMs: null,
      errorCode: 'DB_UNCONFIGURED',
    };
  }

  const startedAt = Date.now();
  try {
    const pool = getPool();
    await pool.query({ text: 'SELECT 1 AS ok' });
    const tablesRes = await pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])`,
      [[...CORE_REQUIRED_TABLES]],
    );
    const existing = new Set(tablesRes.rows.map((r) => r.table_name));
    const missingTables = CORE_REQUIRED_TABLES.filter((t) => !existing.has(t));
    const latencyMs = Date.now() - startedAt;

    return {
      ok: missingTables.length === 0,
      status: missingTables.length === 0 ? 'ok' : 'degraded',
      mode,
      configured: true,
      connected: true,
      tablesReady: missingTables.length === 0,
      missingTables,
      latencyMs,
      ...(missingTables.length > 0 ? { errorCode: 'DB_SCHEMA_NOT_READY' } : {}),
    };
  } catch (err) {
    const errorCode =
      (err as { code?: string })?.code ||
      (err instanceof Error ? err.name : 'DB_UNAVAILABLE');
    return {
      ok: false,
      status: 'degraded',
      mode,
      configured: true,
      connected: false,
      tablesReady: false,
      missingTables: [...CORE_REQUIRED_TABLES],
      latencyMs: Date.now() - startedAt,
      errorCode,
    };
  }
}

export const db = drizzle(getPool(), { schema });
export type Database = typeof db;
