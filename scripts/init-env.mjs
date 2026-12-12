#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const envPath = path.join(repoRoot, '.env');

if (fs.existsSync(envPath)) {
  console.log('[env:init] Local .env already exists (keeping existing credentials).');
  process.exit(0);
}

// Alphanumeric + @_ only (no unquoted # so both bash source and dotenv parse identically)
const genPassword = (prefix) => `${prefix}${crypto.randomBytes(12).toString('hex')}@Aa1`;

const isMacArm64 = process.platform === 'darwin' && process.arch === 'arm64';
const dockerImageLine = isMacArm64
  ? 'SQL_DOCKER_IMAGE=mcr.microsoft.com/azure-sql-edge:latest'
  : 'SQL_DOCKER_IMAGE=mcr.microsoft.com/mssql/server:2022-latest';

const lines = [
  '# Auto-generated local-only IT004 dev configuration (gitignored — NEVER commit)',
  'SQL_HOST=127.0.0.1',
  'SQL_PORT=14331',
  'SQL_STD_DB=IT004_QLBH_STD',
  'SQL_EDGE_DB=IT004_QLBH_EDGE',
  dockerImageLine,
  '',
  '# Bootstrap / offline seed credentials ONLY (never used by runtime submission API)',
  'SQL_ADMIN_USER=sa',
  `SQL_ADMIN_PASSWORD=${genPassword('Adm_')}`,
  '',
  '# Runtime least-privilege read-only logins (strictly isolated per DB)',
  'SQL_RO_STD_USER=it004_ro_std',
  `SQL_RO_STD_PASSWORD=${genPassword('Std_')}`,
  'SQL_RO_EDGE_USER=it004_ro_edge',
  `SQL_RO_EDGE_PASSWORD=${genPassword('Edg_')}`,
  '',
  '# API server & runner limits (local-only)',
  'API_HOST=127.0.0.1',
  'API_PORT=3001',
  'FRONTEND_ORIGIN=http://127.0.0.1:3000,http://localhost:3000',
  'QUERY_TIMEOUT_MS=3000',
  'LOCK_TIMEOUT_MS=2000',
  'MAX_SQL_BYTES=16384',
  'MAX_OUTPUT_ROWS=500',
  'MAX_CONCURRENCY=4',
  'QUEUE_TIMEOUT_MS=5000',
  '',
];

fs.writeFileSync(envPath, lines.join('\n'), { mode: 0o600 });
console.log(
  `[env:init] Created local .env with random credentials (${isMacArm64 ? 'macOS ARM64: azure-sql-edge' : 'x86_64: mssql/server:2022-latest'}). Secrets are not printed.`,
);
