import * as fs from 'fs';
import * as path from 'path';
import * as sql from 'mssql';
import { BootstrapConfig, getRepoRoot, loadBootstrapConfig } from '../config/env';

function escIdent(name: string): string {
  return `[${name.replace(/\]/g, ']]')}]`;
}

function escLiteral(value: string): string {
  return value.replace(/'/g, "''");
}

async function createOrUpdateLogin(
  masterPool: sql.ConnectionPool,
  loginName: string,
  password: string,
  defaultDb: string,
): Promise<void> {
  const safeLogin = escIdent(loginName);
  const safeLoginLit = escLiteral(loginName);
  const safePassLit = escLiteral(password);
  const safeDefaultDb = escIdent(defaultDb);

  await masterPool.request().batch(`
    IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'${safeLoginLit}')
    BEGIN
      CREATE LOGIN ${safeLogin}
        WITH PASSWORD = N'${safePassLit}',
             DEFAULT_DATABASE = ${safeDefaultDb},
             CHECK_POLICY = OFF,
             CHECK_EXPIRATION = OFF;
    END
    ELSE
    BEGIN
      ALTER LOGIN ${safeLogin}
        WITH PASSWORD = N'${safePassLit}',
             DEFAULT_DATABASE = ${safeDefaultDb},
             CHECK_POLICY = OFF,
             CHECK_EXPIRATION = OFF;
    END;
    DENY VIEW ANY DATABASE TO ${safeLogin};
  `);
}

async function recreateAndSeedDatabase(
  masterPool: sql.ConnectionPool,
  cfg: BootstrapConfig,
  dbName: string,
  roLogin: string,
  schemaSql: string,
  seedSql: string,
): Promise<{ khachhang: number; hoadon: number; nullMakh: number }> {
  const safeDb = escIdent(dbName);
  const safeDbLit = escLiteral(dbName);
  const safeLogin = escIdent(roLogin);

  await masterPool.request().batch(`
    IF DB_ID(N'${safeDbLit}') IS NOT NULL
    BEGIN
      ALTER DATABASE ${safeDb} SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
      DROP DATABASE ${safeDb};
    END;
    CREATE DATABASE ${safeDb};
  `);

  const dbPool = await new sql.ConnectionPool({
    user: cfg.adminUser,
    password: cfg.adminPassword,
    server: cfg.sqlHost,
    port: cfg.sqlPort,
    database: dbName,
    connectionTimeout: 10000,
    requestTimeout: 15000,
    options: { encrypt: false, trustServerCertificate: true, useUTC: true },
  }).connect();

  try {
    await dbPool.request().batch(schemaSql);
    await dbPool.request().batch(seedSql);

    // Map ONLY this database's dedicated read-only login with db_datareader + explicit write/exec denials
    await dbPool.request().batch(`
      CREATE USER ${safeLogin} FOR LOGIN ${safeLogin} WITH DEFAULT_SCHEMA = [dbo];
      ALTER ROLE [db_datareader] ADD MEMBER ${safeLogin};
      DENY INSERT, UPDATE, DELETE, ALTER, EXECUTE ON DATABASE::${safeDb} TO ${safeLogin};
    `);

    const counts = await dbPool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM dbo.KHACHHANG) AS khachhang,
        (SELECT COUNT(*) FROM dbo.HOADON) AS hoadon,
        (SELECT COUNT(*) FROM dbo.HOADON WHERE MAKH IS NULL) AS nullMakh
    `);
    return counts.recordset[0] as { khachhang: number; hoadon: number; nullMakh: number };
  } finally {
    await dbPool.close();
  }
}

async function main(): Promise<void> {
  const cfg = loadBootstrapConfig();
  const fixturesDir = path.join(getRepoRoot(), 'fixtures', 'v1', 'sql');
  const schemaSql = fs.readFileSync(path.join(fixturesDir, 'schema.sql'), 'utf8');
  const stdSeedSql = fs.readFileSync(path.join(fixturesDir, 'seed-standard.sql'), 'utf8');
  const edgeSeedSql = fs.readFileSync(path.join(fixturesDir, 'seed-edge.sql'), 'utf8');

  const masterPool = await new sql.ConnectionPool({
    user: cfg.adminUser,
    password: cfg.adminPassword,
    server: cfg.sqlHost,
    port: cfg.sqlPort,
    database: 'master',
    connectionTimeout: 10000,
    requestTimeout: 15000,
    options: { encrypt: false, trustServerCertificate: true, useUTC: true },
  }).connect();

  try {
    // Ensure logins exist before DB creation, then point each strictly at its single DB
    await createOrUpdateLogin(masterPool, cfg.roStdUser, cfg.roStdPassword, 'master');
    await createOrUpdateLogin(masterPool, cfg.roEdgeUser, cfg.roEdgePassword, 'master');

    const stdCounts = await recreateAndSeedDatabase(
      masterPool,
      cfg,
      cfg.stdDb,
      cfg.roStdUser,
      schemaSql,
      stdSeedSql,
    );
    const edgeCounts = await recreateAndSeedDatabase(
      masterPool,
      cfg,
      cfg.edgeDb,
      cfg.roEdgeUser,
      schemaSql,
      edgeSeedSql,
    );

    await createOrUpdateLogin(masterPool, cfg.roStdUser, cfg.roStdPassword, cfg.stdDb);
    await createOrUpdateLogin(masterPool, cfg.roEdgeUser, cfg.roEdgePassword, cfg.edgeDb);

    console.log(
      `Seeded ${cfg.stdDb} (login=${cfg.roStdUser}): KHACHHANG=${stdCounts.khachhang}, HOADON=${stdCounts.hoadon}, NULL_MAKH=${stdCounts.nullMakh}`,
    );
    console.log(
      `Seeded ${cfg.edgeDb} (login=${cfg.roEdgeUser}): KHACHHANG=${edgeCounts.khachhang}, HOADON=${edgeCounts.hoadon}, NULL_MAKH=${edgeCounts.nullMakh}`,
    );
  } finally {
    await masterPool.close();
  }
}

main().catch((err) => {
  console.error('Bootstrap seed failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
