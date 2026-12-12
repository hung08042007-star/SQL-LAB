#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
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

function runCmd(label, cmd, args) {
  console.log(`\n==> [verify:m1] ${label}`);
  const res = spawnSync(cmd, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    env: process.env,
  });
  if (res.status !== 0) {
    console.error(`\n[verify:m1] FAILED at step: ${label} (exit code ${res.status ?? 1})`);
    process.exit(res.status ?? 1);
  }
}

async function preflightDatabase() {
  const host = process.env.SQL_HOST || '127.0.0.1';
  const port = Number(process.env.SQL_PORT || 14331);
  const stdDb = process.env.SQL_STD_DB || 'IT004_QLBH_STD';
  const edgeDb = process.env.SQL_EDGE_DB || 'IT004_QLBH_EDGE';
  const roStdUser = process.env.SQL_RO_STD_USER;
  const roStdPassword = process.env.SQL_RO_STD_PASSWORD;
  const roEdgeUser = process.env.SQL_RO_EDGE_USER;
  const roEdgePassword = process.env.SQL_RO_EDGE_PASSWORD;

  if (!fs.existsSync(path.join(repoRoot, '.env'))) {
    console.error('[verify:m1] ERROR: Missing .env file. Copy .env.example to .env and configure local credentials.');
    process.exit(1);
  }
  if (!roStdUser || !roStdPassword || !roEdgeUser || !roEdgePassword) {
    console.error('[verify:m1] ERROR: Missing SQL_RO_STD_* or SQL_RO_EDGE_* variables in .env.');
    process.exit(1);
  }

  console.log(`==> [verify:m1] Preflight check on real SQL Server ${host}:${port}...`);

  const checkPool = async (user, password, database) => {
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
      const res = await pool
        .request()
        .query(
          "SELECT SERVERPROPERTY('ProductVersion') AS ver, DB_NAME() AS db, (SELECT COUNT(*) FROM dbo.HOADON) AS hoadonCount",
        );
      return res.recordset[0];
    } finally {
      await pool.close();
    }
  };

  try {
    const stdInfo = await checkPool(roStdUser, roStdPassword, stdDb);
    const edgeInfo = await checkPool(roEdgeUser, roEdgePassword, edgeDb);
    console.log(
      `[verify:m1] SQL Server OK (version=${stdInfo.ver}) | ${stdInfo.db} (HOADON=${stdInfo.hoadonCount}) | ${edgeInfo.db} (HOADON=${edgeInfo.hoadonCount})`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[verify:m1] PREFLIGHT FAILED on ${host}:${port}: ${msg}`);
    console.error('[verify:m1] Hint: Ensure real SQL Server is running ("npm run db:start") and seeded ("npm run db:seed").');
    process.exit(1);
  }
}

await preflightDatabase();
runCmd('Backend TypeScript build', 'npm', ['--workspace=backend', 'run', 'build']);
runCmd('Backend unit tests (sql-guard + result-comparator)', 'npm', ['--workspace=backend', 'run', 'test:unit']);
runCmd(
  'Backend real SQL Server integration tests (Gate 1 NULL-01..03, SEC-01 + Gate 2 DATE/TIES/VERDICT/SEC-02/API)',
  'npm',
  ['--workspace=backend', 'run', 'test:integration'],
);
console.log('\n[verify:m1] ALL CHECKS PASSED on real SQL Server.');
