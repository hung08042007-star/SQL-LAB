#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const dotenv = require(path.join(repoRoot, 'node_modules', 'dotenv'));
const sql = require(path.join(repoRoot, 'node_modules', 'mssql'));

dotenv.config({ path: path.join(repoRoot, '.env') });

const API_PORT = 3101;
const WEB_PORT = 3100;
const API_ORIGIN = `http://127.0.0.1:${API_PORT}`;
const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`;

function runSync(label, cmd, args, extraEnv = {}) {
  console.log(`\n==> [verify:m2] ${label}`);
  const res = spawnSync(cmd, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
  if (res.status !== 0) {
    console.error(`\n[verify:m2] FAILED at step: ${label} (exit code ${res.status ?? 1})`);
    process.exit(res.status ?? 1);
  }
}

async function preflightDatabase() {
  const host = process.env.SQL_HOST || '127.0.0.1';
  const port = Number(process.env.SQL_PORT || 14331);
  const stdDb = process.env.SQL_STD_DB || 'IT004_QLBH_STD';
  const edgeDb = process.env.SQL_EDGE_DB || 'IT004_QLBH_EDGE';

  if (!fs.existsSync(path.join(repoRoot, '.env'))) {
    console.error('[verify:m2] ERROR: Missing .env file.');
    process.exit(1);
  }

  console.log(`==> [verify:m2] Preflight check on real SQL Server ${host}:${port}...`);
  const probe = async (user, password, database) => {
    const pool = await new sql.ConnectionPool({
      user,
      password,
      server: host,
      port,
      database,
      connectionTimeout: 4000,
      requestTimeout: 4000,
      options: { encrypt: false, trustServerCertificate: true, useUTC: true },
    }).connect();
    try {
      const res = await pool.request().query("SELECT SERVERPROPERTY('ProductVersion') AS ver");
      return res.recordset[0].ver;
    } finally {
      await pool.close();
    }
  };

  try {
    const ver = await probe(process.env.SQL_RO_STD_USER, process.env.SQL_RO_STD_PASSWORD, stdDb);
    await probe(process.env.SQL_RO_EDGE_USER, process.env.SQL_RO_EDGE_PASSWORD, edgeDb);
    console.log(`[verify:m2] SQL Server OK (version=${ver}) | ${stdDb} & ${edgeDb} reachable.`);
  } catch (err) {
    console.error(`[verify:m2] PREFLIGHT FAILED: ${err instanceof Error ? err.message : String(err)}`);
    console.error('[verify:m2] Hint: Run "npm run db:start" and "npm run db:seed" first.');
    process.exit(1);
  }
}

async function waitForHttp(url, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function stopChild(child) {
  if (!child || child.killed) return;
  try {
    child.kill('SIGTERM');
  } catch {
    // ignore
  }
}

await preflightDatabase();
runSync('Backend TypeScript build', 'npm', ['--workspace=backend', 'run', 'build']);
runSync('Frontend TypeScript check', 'npm', ['--workspace=frontend', 'run', 'typecheck']);
runSync('Frontend production build (Next.js)', 'npm', ['--workspace=frontend', 'run', 'build'], {
  IT004_API_ORIGIN: API_ORIGIN,
});

console.log(`\n==> [verify:m2] Starting real Backend (${API_ORIGIN}) + Frontend (${WEB_ORIGIN})...`);
const backendProc = spawn('node', [path.join(repoRoot, 'backend', 'dist', 'main.js')], {
  cwd: repoRoot,
  env: {
    ...process.env,
    API_HOST: '127.0.0.1',
    API_PORT: String(API_PORT),
    FRONTEND_ORIGIN: `${WEB_ORIGIN},http://localhost:${WEB_PORT}`,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

const nextBin = path.join(repoRoot, 'node_modules', '.bin', 'next');
const frontendProc = spawn(nextBin, ['start', '-H', '127.0.0.1', '-p', String(WEB_PORT)], {
  cwd: path.join(repoRoot, 'frontend'),
  env: {
    ...process.env,
    IT004_API_ORIGIN: API_ORIGIN,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let exitCode = 0;
try {
  await waitForHttp(`${API_ORIGIN}/api/health`, 15000);
  await waitForHttp(`${WEB_ORIGIN}/`, 20000);
  console.log('[verify:m2] Both real Backend and Frontend servers are live.');

  runSync('Real-stack E2E suite (UI-01, UI-03, UI-04)', 'node', ['frontend/e2e/workspace.e2e.mjs'], {
    E2E_BASE_URL: WEB_ORIGIN,
  });
  runSync('Real Firefox DOM E2E + B-01 stale-verdict race regression (UI-02, UI-03, UI-05)', 'node', [
    'frontend/e2e/browser.e2e.mjs',
  ], {
    E2E_BASE_URL: WEB_ORIGIN,
  });
} catch (err) {
  console.error('[verify:m2] Server startup or E2E failed:', err instanceof Error ? err.message : String(err));
  exitCode = 1;
} finally {
  stopChild(frontendProc);
  stopChild(backendProc);
}

if (exitCode !== 0) {
  process.exit(exitCode);
}
console.log('\n[verify:m2] ALL M2 CHECKS PASSED on real Frontend + Backend + SQL Server.');
