import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function getValidConnectionString(): string | undefined {
  const raw = (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    ''
  )
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();

  if (!raw) return undefined;
  if (!raw.startsWith('postgres://') && !raw.startsWith('postgresql://')) {
    return undefined;
  }

  try {
    const parsed = new URL(raw);
    if (!parsed.hostname || parsed.hostname === 'base' || parsed.hostname === 'host') {
      return undefined;
    }
    return raw;
  } catch {
    return undefined;
  }
}

export function isDatabaseConfigured(): boolean {
  if (getValidConnectionString()) return true;
  return Boolean(process.env.SQL_HOST && process.env.SQL_DB_NAME && process.env.SQL_USER);
}

function shouldUseSsl(connectionString?: string, host?: string): boolean {
  if (process.env.SQL_SSL === 'false' || process.env.DATABASE_SSL === 'false') {
    return false;
  }
  if (process.env.SQL_SSL === 'true' || process.env.DATABASE_SSL === 'true') {
    return true;
  }
  if (connectionString) {
    if (connectionString.includes('sslmode=disable')) return false;
    if (
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1') ||
      connectionString.includes('/cloudsql/')
    ) {
      return false;
    }
    return true;
  }
  if (host) {
    if (host.startsWith('/') || host === 'localhost' || host === '127.0.0.1') {
      return false;
    }
    return Boolean(process.env.VERCEL);
  }
  return false;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const connectionString = getValidConnectionString();
    const isServerless = Boolean(process.env.VERCEL);

    const config: PoolConfig = connectionString
      ? {
          connectionString,
          ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : undefined,
          max: isServerless ? 5 : 10,
          idleTimeoutMillis: isServerless ? 10000 : 30000,
          connectionTimeoutMillis: 15000,
        }
      : {
          host: process.env.SQL_HOST,
          port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          ssl: shouldUseSsl(undefined, process.env.SQL_HOST)
            ? { rejectUnauthorized: false }
            : undefined,
          max: isServerless ? 5 : 10,
          idleTimeoutMillis: isServerless ? 10000 : 30000,
          connectionTimeoutMillis: 15000,
        };

    global._postgresPool = new Pool(config);

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
