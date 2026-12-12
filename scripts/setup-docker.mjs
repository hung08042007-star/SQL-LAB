#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function runStep(label, cmd, args) {
  console.log(`\n==> [setup:docker] ${label}`);
  const res = spawnSync(cmd, args, {
    cwd: repoRoot,
    stdio: 'inherit',
    shell: isWin,
  });
  if (res.status !== 0) {
    console.error(`[setup:docker] FAILED at step: ${label}`);
    process.exit(res.status ?? 1);
  }
}

async function waitForSqlServer(timeoutMs = 90000) {
  const dotenv = require(path.join(repoRoot, 'node_modules', 'dotenv'));
  const sql = require(path.join(repoRoot, 'node_modules', 'mssql'));
  dotenv.config({ path: path.join(repoRoot, '.env') });

  const host = process.env.SQL_HOST || '127.0.0.1';
  const port = Number(process.env.SQL_PORT || 14331);
  const user = process.env.SQL_ADMIN_USER || 'sa';
  const password = process.env.SQL_ADMIN_PASSWORD;

  console.log(`\n==> [setup:docker] Waiting for SQL Server at ${host}:${port} to accept connections...`);
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const pool = await new sql.ConnectionPool({
        user,
        password,
        server: host,
        port,
        database: 'master',
        connectionTimeout: 3000,
        requestTimeout: 3000,
        options: { encrypt: false, trustServerCertificate: true },
      }).connect();
      const res = await pool.request().query("SELECT SERVERPROPERTY('ProductVersion') AS ver");
      await pool.close();
      console.log(`[setup:docker] SQL Server ready (version=${res.recordset[0].ver}).`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  console.error(
    `[setup:docker] Timed out waiting for SQL Server at ${host}:${port}. Run "docker compose logs sql-sandbox" to inspect.`,
  );
  process.exit(1);
}

runStep('Ensuring local .env exists', process.execPath, [path.join(repoRoot, 'scripts', 'init-env.mjs')]);
runStep('Starting SQL Server container (docker compose up -d)', 'docker', ['compose', 'up', '-d']);
await waitForSqlServer();
runStep('Seeding IT004_QLBH_STD & IT004_QLBH_EDGE + isolated read-only logins', npmCmd, ['run', 'db:seed']);

console.log('\n[setup:docker] Setup complete! Start the web workspace with: npm run dev');
