import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';

/**
 * Migration idempotent cho toàn bộ 8 bảng PostgreSQL / Cloud SQL tương ứng src/db/schema.ts.
 * Ưu tiên dùng SQL_ADMIN_USER / SQL_ADMIN_PASSWORD (hoặc SQL_USER / DATABASE_URL) và có thể chạy lại an toàn nhiều lần.
 */
const IDEMPOTENT_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    uid TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    display_name TEXT,
    member_code TEXT,
    phone TEXT,
    tier TEXT NOT NULL DEFAULT 'member',
    available_balance BIGINT NOT NULL DEFAULT 0,
    locked_project_balance BIGINT NOT NULL DEFAULT 0,
    total_profit_accumulated BIGINT NOT NULL DEFAULT 0,
    kyc_status TEXT NOT NULL DEFAULT 'unverified',
    is_online BOOLEAN NOT NULL DEFAULT FALSE,
    last_active_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  );`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name TEXT;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS member_code TEXT;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS tier TEXT NOT NULL DEFAULT 'member';`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS available_balance BIGINT NOT NULL DEFAULT 0;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_project_balance BIGINT NOT NULL DEFAULT 0;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS total_profit_accumulated BIGINT NOT NULL DEFAULT 0;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'unverified';`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS is_online BOOLEAN NOT NULL DEFAULT FALSE;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `CREATE INDEX IF NOT EXISTS idx_users_tier ON users (tier);`,
  `CREATE INDEX IF NOT EXISTS idx_users_member_code ON users (member_code);`,

  `CREATE TABLE IF NOT EXISTS investment_projects (
    id SERIAL PRIMARY KEY,
    project_key TEXT NOT NULL UNIQUE,
    brand TEXT NOT NULL,
    name TEXT NOT NULL,
    location TEXT,
    scale_text TEXT,
    subtitle TEXT,
    profit_rate_label TEXT,
    profit_rate_num NUMERIC(6, 2),
    duration_text TEXT,
    duration_minutes INTEGER,
    min_investment BIGINT NOT NULL DEFAULT 0,
    max_investment BIGINT NOT NULL DEFAULT 0,
    progress_percent INTEGER NOT NULL DEFAULT 0,
    is_open BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 100,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  );`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS location TEXT;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS scale_text TEXT;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS subtitle TEXT;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS profit_rate_label TEXT;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS profit_rate_num NUMERIC(6, 2);`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS duration_text TEXT;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS duration_minutes INTEGER;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS min_investment BIGINT NOT NULL DEFAULT 0;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS max_investment BIGINT NOT NULL DEFAULT 0;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS progress_percent INTEGER NOT NULL DEFAULT 0;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT TRUE;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 100;`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `ALTER TABLE investment_projects ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `CREATE INDEX IF NOT EXISTS idx_investment_projects_brand ON investment_projects (brand);`,
  `CREATE INDEX IF NOT EXISTS idx_investment_projects_open_sort ON investment_projects (is_open, sort_order);`,

  `CREATE TABLE IF NOT EXISTS investment_contracts (
    id SERIAL PRIMARY KEY,
    contract_key TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id INTEGER REFERENCES investment_projects(id) ON DELETE SET NULL,
    contract_code TEXT NOT NULL,
    reconciliation_code TEXT,
    brand TEXT NOT NULL,
    project_name TEXT NOT NULL,
    principal BIGINT NOT NULL,
    expected_profit BIGINT NOT NULL DEFAULT 0,
    profit_rate_str TEXT,
    duration_text TEXT,
    payment_method TEXT NOT NULL DEFAULT 'wallet',
    status TEXT NOT NULL DEFAULT 'active',
    signed_at TIMESTAMP NOT NULL DEFAULT NOW(),
    maturity_at TIMESTAMP,
    settled_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  );`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS project_id INTEGER;`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS reconciliation_code TEXT;`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS expected_profit BIGINT NOT NULL DEFAULT 0;`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS profit_rate_str TEXT;`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS duration_text TEXT;`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'wallet';`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS signed_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS maturity_at TIMESTAMP;`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS settled_at TIMESTAMP;`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `ALTER TABLE investment_contracts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `CREATE INDEX IF NOT EXISTS idx_investment_contracts_user_status ON investment_contracts (user_id, status);`,
  `CREATE INDEX IF NOT EXISTS idx_investment_contracts_project ON investment_contracts (project_id);`,

  `CREATE TABLE IF NOT EXISTS transactions (
    id SERIAL PRIMARY KEY,
    tx_key TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tx_code TEXT,
    kind TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'completed',
    title TEXT NOT NULL,
    amount_vnd BIGINT NOT NULL,
    balance_after BIGINT,
    channel TEXT,
    note TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  );`,
  `ALTER TABLE transactions ADD COLUMN IF NOT EXISTS tx_code TEXT;`,
  `ALTER TABLE transactions ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed';`,
  `ALTER TABLE transactions ADD COLUMN IF NOT EXISTS balance_after BIGINT;`,
  `ALTER TABLE transactions ADD COLUMN IF NOT EXISTS channel TEXT;`,
  `ALTER TABLE transactions ADD COLUMN IF NOT EXISTS note TEXT;`,
  `ALTER TABLE transactions ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `ALTER TABLE transactions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_user_created ON transactions (user_id, created_at);`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_kind_status ON transactions (kind, status);`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    notif_key TEXT NOT NULL UNIQUE,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    target_scope TEXT NOT NULL DEFAULT 'user',
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    amount_text TEXT,
    balance_text TEXT,
    account_mask TEXT,
    project_name TEXT,
    badge_text TEXT,
    action_url TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  );`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS user_id INTEGER;`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS target_scope TEXT NOT NULL DEFAULT 'user';`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS amount_text TEXT;`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS balance_text TEXT;`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS account_mask TEXT;`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS project_name TEXT;`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS badge_text TEXT;`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS action_url TEXT;`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT FALSE;`,
  `ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, is_read);`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_scope_created ON notifications (target_scope, created_at);`,

  `CREATE TABLE IF NOT EXISTS search_catalog_items (
    id SERIAL PRIMARY KEY,
    item_key TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    project_id INTEGER REFERENCES investment_projects(id) ON DELETE SET NULL,
    label TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    keywords TEXT NOT NULL,
    search_normalized TEXT NOT NULL,
    action TEXT NOT NULL,
    target_brand TEXT,
    badge TEXT,
    hit_count INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 100,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  );`,
  `ALTER TABLE search_catalog_items ADD COLUMN IF NOT EXISTS project_id INTEGER;`,
  `ALTER TABLE search_catalog_items ADD COLUMN IF NOT EXISTS target_brand TEXT;`,
  `ALTER TABLE search_catalog_items ADD COLUMN IF NOT EXISTS badge TEXT;`,
  `ALTER TABLE search_catalog_items ADD COLUMN IF NOT EXISTS hit_count INTEGER NOT NULL DEFAULT 0;`,
  `ALTER TABLE search_catalog_items ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 100;`,
  `ALTER TABLE search_catalog_items ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `CREATE INDEX IF NOT EXISTS idx_search_catalog_category ON search_catalog_items (category);`,
  `CREATE INDEX IF NOT EXISTS idx_search_catalog_sort ON search_catalog_items (sort_order);`,
  `CREATE INDEX IF NOT EXISTS idx_search_catalog_project ON search_catalog_items (project_id);`,

  `CREATE TABLE IF NOT EXISTS search_history (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    query TEXT NOT NULL,
    normalized_query TEXT NOT NULL,
    selected_item_key TEXT,
    selected_label TEXT,
    selected_action TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
  );`,
  `ALTER TABLE search_history ADD COLUMN IF NOT EXISTS selected_item_key TEXT;`,
  `ALTER TABLE search_history ADD COLUMN IF NOT EXISTS selected_label TEXT;`,
  `ALTER TABLE search_history ADD COLUMN IF NOT EXISTS selected_action TEXT;`,
  `ALTER TABLE search_history ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `CREATE INDEX IF NOT EXISTS idx_search_history_user_created ON search_history (user_id, created_at);`,

  `CREATE TABLE IF NOT EXISTS search_analytics_daily (
    id SERIAL PRIMARY KEY,
    stat_date TEXT NOT NULL,
    normalized_query TEXT NOT NULL,
    display_query TEXT NOT NULL,
    search_count INTEGER NOT NULL DEFAULT 1,
    click_count INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
  );`,
  `ALTER TABLE search_analytics_daily ADD COLUMN IF NOT EXISTS search_count INTEGER NOT NULL DEFAULT 1;`,
  `ALTER TABLE search_analytics_daily ADD COLUMN IF NOT EXISTS click_count INTEGER NOT NULL DEFAULT 0;`,
  `ALTER TABLE search_analytics_daily ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_search_analytics_date_query ON search_analytics_daily (stat_date, normalized_query);`,
  `CREATE INDEX IF NOT EXISTS idx_search_analytics_count ON search_analytics_daily (search_count);`,
];

const SCHEMA_REQUIREMENTS: Record<string, readonly string[]> = {
  users: ['id', 'uid', 'email', 'tier', 'kyc_status', 'available_balance'],
  investment_projects: ['id', 'project_key', 'brand', 'name', 'is_open', 'sort_order'],
  investment_contracts: ['id', 'contract_key', 'user_id', 'contract_code', 'principal', 'status'],
  transactions: ['id', 'tx_key', 'user_id', 'kind', 'status', 'amount_vnd'],
  notifications: ['id', 'notif_key', 'target_scope', 'type', 'title', 'is_read'],
  search_catalog_items: ['id', 'item_key', 'category', 'label', 'search_normalized', 'action'],
  search_history: ['id', 'user_id', 'query', 'normalized_query', 'created_at'],
  search_analytics_daily: ['id', 'stat_date', 'normalized_query', 'search_count', 'click_count'],
};

function resolveMigrationPoolConfig(): { mode: string; config: pg.PoolConfig } | null {
  const rawHost = (process.env.SQL_HOST || '').trim();
  const instanceConn = (
    process.env.INSTANCE_CONNECTION_NAME ||
    process.env.CLOUDSQL_INSTANCE_CONNECTION_NAME ||
    ''
  ).trim();
  const host =
    rawHost ||
    (instanceConn
      ? fs.existsSync(`/app/cloudsql/${instanceConn}`)
        ? `/app/cloudsql/${instanceConn}`
        : `/cloudsql/${instanceConn}`
      : '');

  const user = (process.env.SQL_ADMIN_USER || process.env.SQL_USER || '').trim();
  const password = process.env.SQL_ADMIN_PASSWORD ?? process.env.SQL_PASSWORD ?? '';
  const database = (process.env.SQL_DB_NAME || '').trim();
  const port = Number(process.env.SQL_PORT) || 5432;

  if (host && user && database) {
    const isUnixSocket = host.startsWith('/');
    const envSsl = (process.env.SQL_SSL || '').trim().toLowerCase();
    const ssl =
      !isUnixSocket && (envSsl === 'true' || envSsl === '1' || envSsl === 'require')
        ? { rejectUnauthorized: process.env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false' }
        : false;
    return {
      mode: isUnixSocket ? 'unix-socket' : 'tcp',
      config: { host, port, user, password, database, ssl, connectionTimeoutMillis: 15000 },
    };
  }

  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (databaseUrl) {
    const envSsl = (process.env.SQL_SSL || '').trim().toLowerCase();
    const ssl =
      envSsl === 'true' || envSsl === '1' || envSsl === 'require'
        ? { rejectUnauthorized: process.env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false' }
        : false;
    return {
      mode: 'database-url',
      config: { connectionString: databaseUrl, ssl, connectionTimeoutMillis: 15000 },
    };
  }

  return null;
}

async function verifyTables(client: pg.PoolClient): Promise<string[]> {
  const tableNames = Object.keys(SCHEMA_REQUIREMENTS).sort();
  const res = await client.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = ANY($1::text[])`,
    [tableNames],
  );
  const byTable = new Map<string, Set<string>>();
  for (const row of res.rows) {
    let set = byTable.get(row.table_name);
    if (!set) {
      set = new Set<string>();
      byTable.set(row.table_name, set);
    }
    set.add(row.column_name);
  }
  const missing: string[] = [];
  for (const table of tableNames) {
    const cols = byTable.get(table);
    if (!cols) {
      missing.push(`table:${table}`);
      continue;
    }
    for (const col of SCHEMA_REQUIREMENTS[table]) {
      if (!cols.has(col)) missing.push(`column:${table}.${col}`);
    }
  }
  return missing;
}

async function runIdempotentMigration() {
  const resolved = resolveMigrationPoolConfig();
  if (!resolved) {
    console.error('Migration aborted: SQL configuration is missing (mode: unconfigured).');
    process.exitCode = 1;
    return;
  }

  const pool = new pg.Pool(resolved.config);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    for (const statement of IDEMPOTENT_STATEMENTS) {
      await client.query(statement);
    }
    await client.query('COMMIT');
    const missing = await verifyTables(client);
    if (missing.length > 0) {
      throw new Error(`Missing schema parts after migration: ${missing.join(', ')}`);
    }
    console.log(
      JSON.stringify({
        ok: true,
        mode: resolved.mode,
        statementsExecuted: IDEMPOTENT_STATEMENTS.length,
        tablesVerified: Object.keys(SCHEMA_REQUIREMENTS).length,
      }),
    );
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    const code = (err as { code?: string })?.code || 'MIGRATION_FAILED';
    const message = err instanceof Error ? err.message : 'Unknown error';

    if (code === '42501') {
      try {
        const missing = await verifyTables(client);
        if (missing.length === 0) {
          console.log(
            JSON.stringify({
              ok: true,
              mode: resolved.mode,
              ddlSkipped: true,
              reason: 'schema_privilege_required_but_all_tables_ready',
              tablesVerified: Object.keys(SCHEMA_REQUIREMENTS).length,
            }),
          );
          return;
        }
        console.error(
          `Migration requires SQL_ADMIN_USER/SQL_ADMIN_PASSWORD (42501). Missing schema parts: ${missing.join(', ')}`,
        );
      } catch {
        console.error(`Idempotent Cloud SQL migration failed (42501): ${message}`);
      }
      process.exitCode = 1;
      return;
    }

    console.error(`Idempotent Cloud SQL migration failed (${code}): ${message}`);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end().catch(() => undefined);
  }
}

void runIdempotentMigration();
