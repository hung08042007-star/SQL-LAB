import * as path from 'path';
import * as dotenv from 'dotenv';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
dotenv.config({ path: path.join(REPO_ROOT, '.env') });

export function getRepoRoot(): string {
  return REPO_ROOT;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function optionalInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid positive integer for environment variable ${name}`);
  }
  return parsed;
}

export interface RuntimeConfig {
  sqlHost: string;
  sqlPort: number;
  edgeSqlPort?: number;
  stdDb: string;
  edgeDb: string;
  roStdUser: string;
  roStdPassword: string;
  roEdgeUser: string;
  roEdgePassword: string;
  apiHost: string;
  apiPort: number;
  frontendOrigins: string[];
  queryTimeoutMs: number;
  lockTimeoutMs: number;
  maxSqlBytes: number;
  maxOutputRows: number;
  maxConcurrency: number;
  queueTimeoutMs: number;
}

/**
 * Runtime configuration strictly excludes SQL_ADMIN_* credentials.
 * Bootstrap credentials MUST NEVER enter the runtime submission execution path.
 */
export function loadRuntimeConfig(): RuntimeConfig {
  const originsRaw = process.env.FRONTEND_ORIGIN ?? 'http://127.0.0.1:3000,http://localhost:3000';
  return {
    sqlHost: process.env.SQL_HOST?.trim() || '127.0.0.1',
    sqlPort: optionalInt('SQL_PORT', 14331),
    stdDb: process.env.SQL_STD_DB?.trim() || 'IT004_QLBH_STD',
    edgeDb: process.env.SQL_EDGE_DB?.trim() || 'IT004_QLBH_EDGE',
    roStdUser: requireEnv('SQL_RO_STD_USER'),
    roStdPassword: requireEnv('SQL_RO_STD_PASSWORD'),
    roEdgeUser: requireEnv('SQL_RO_EDGE_USER'),
    roEdgePassword: requireEnv('SQL_RO_EDGE_PASSWORD'),
    apiHost: process.env.API_HOST?.trim() || '127.0.0.1',
    apiPort: optionalInt('API_PORT', 3001),
    frontendOrigins: originsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    queryTimeoutMs: optionalInt('QUERY_TIMEOUT_MS', 3000),
    lockTimeoutMs: optionalInt('LOCK_TIMEOUT_MS', 2000),
    maxSqlBytes: optionalInt('MAX_SQL_BYTES', 16384),
    maxOutputRows: optionalInt('MAX_OUTPUT_ROWS', 500),
    maxConcurrency: optionalInt('MAX_CONCURRENCY', 4),
    queueTimeoutMs: optionalInt('QUEUE_TIMEOUT_MS', 5000),
  };
}

export interface BootstrapConfig {
  sqlHost: string;
  sqlPort: number;
  stdDb: string;
  edgeDb: string;
  adminUser: string;
  adminPassword: string;
  roStdUser: string;
  roStdPassword: string;
  roEdgeUser: string;
  roEdgePassword: string;
}

/**
 * Offline bootstrap/seed configuration ONLY.
 * Imported exclusively by backend/src/runner/bootstrap.ts.
 */
export function loadBootstrapConfig(): BootstrapConfig {
  return {
    sqlHost: process.env.SQL_HOST?.trim() || '127.0.0.1',
    sqlPort: optionalInt('SQL_PORT', 14331),
    stdDb: process.env.SQL_STD_DB?.trim() || 'IT004_QLBH_STD',
    edgeDb: process.env.SQL_EDGE_DB?.trim() || 'IT004_QLBH_EDGE',
    adminUser: process.env.SQL_ADMIN_USER?.trim() || 'sa',
    adminPassword: requireEnv('SQL_ADMIN_PASSWORD'),
    roStdUser: requireEnv('SQL_RO_STD_USER'),
    roStdPassword: requireEnv('SQL_RO_STD_PASSWORD'),
    roEdgeUser: requireEnv('SQL_RO_EDGE_USER'),
    roEdgePassword: requireEnv('SQL_RO_EDGE_PASSWORD'),
  };
}
