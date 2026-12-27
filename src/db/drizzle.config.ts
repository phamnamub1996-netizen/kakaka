import 'dotenv/config';
import fs from 'node:fs';
import { defineConfig } from 'drizzle-kit';

function resolveDrizzleCredentials() {
  const rawHost = (process.env.SQL_HOST || '').trim();
  const instanceConn = (
    process.env.INSTANCE_CONNECTION_NAME ||
    process.env.CLOUDSQL_INSTANCE_CONNECTION_NAME ||
    ''
  ).trim();
  const resolvedHost =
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

  if (resolvedHost && user && database) {
    const isUnixSocket = resolvedHost.startsWith('/');
    const envSsl = (process.env.SQL_SSL || '').trim().toLowerCase();
    const ssl =
      !isUnixSocket && (envSsl === 'true' || envSsl === 'require')
        ? { rejectUnauthorized: process.env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false' }
        : false;
    return {
      host: resolvedHost,
      port,
      user,
      password,
      database,
      ssl,
    };
  }

  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  if (databaseUrl) {
    return { url: databaseUrl };
  }

  throw new Error(
    'Missing Cloud SQL credentials for Drizzle Kit: set SQL_HOST + SQL_DB_NAME + SQL_ADMIN_USER/SQL_USER + password, or DATABASE_URL.',
  );
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: resolveDrizzleCredentials(),
  verbose: true,
});
