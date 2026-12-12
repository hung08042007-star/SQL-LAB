import 'reflect-metadata';
import * as net from 'net';
import { INestApplication, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as sql from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HealthController } from '../../src/api/health.controller';
import { ProblemsController } from '../../src/api/problems.controller';
import { AppModule } from '../../src/app.module';
import { loadRuntimeConfig, RuntimeConfig } from '../../src/config/env';
import { FixtureLoaderService } from '../../src/fixtures/fixture-loader.service';
import { PublicProblemDetail, SubmissionResponse } from '../../src/fixtures/fixture-types';
import { GradingService } from '../../src/grader/grading.service';
import { RUNTIME_CONFIG_OVERRIDE, SqlRunnerService } from '../../src/runner/sql-runner.service';

async function getClosedLocalPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as net.AddressInfo;
      const port = addr.port;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on('error', reject);
  });
}

async function startAppWithOverride(
  override: Partial<RuntimeConfig>,
): Promise<{ app: INestApplication; baseUrl: string }> {
  @Module({
    controllers: [HealthController, ProblemsController],
    providers: [
      FixtureLoaderService,
      { provide: RUNTIME_CONFIG_OVERRIDE, useValue: override },
      SqlRunnerService,
      GradingService,
    ],
  })
  class OverrideAppModule {}

  const customApp = await NestFactory.create(OverrideAppModule, { logger: ['error'] });
  await customApp.listen(0, '127.0.0.1');
  const addr = customApp.getHttpServer().address() as { port: number };
  return { app: customApp, baseUrl: `http://127.0.0.1:${addr.port}` };
}

describe('Gate 2 (M1 Full) — Real SQL Server Integration Suite (3 QLBH Problems, 5 Verdicts, Bidirectional Isolation)', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: ['error'] });
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  async function submitTo(
    targetBaseUrl: string,
    problemId: string,
    querySql: string,
  ): Promise<{ status: number; body: SubmissionResponse }> {
    const res = await fetch(`${targetBaseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemId, sql: querySql }),
    });
    const body = (await res.json()) as SubmissionResponse;
    return { status: res.status, body };
  }

  it('DATE-01: qlbh-01-date-order reference and equivalent DMY queries pass Standard and Edge (AC)', async () => {
    const refSql = `
      SELECT SOHD, NGHD, TRIGIA
      FROM HOADON
      WHERE NGHD BETWEEN '01/10/2006' AND '31/12/2006'
        AND TRIGIA >= 500000
      ORDER BY NGHD ASC, SOHD ASC;
    `;
    const eqSql = `
      SELECT SOHD, NGHD, TRIGIA
      FROM HOADON
      WHERE NGHD >= CAST('01/10/2006' AS SMALLDATETIME)
        AND NGHD <= CAST('31/12/2006' AS SMALLDATETIME)
        AND TRIGIA >= 500000
      ORDER BY NGHD ASC, SOHD ASC;
    `;

    const r1 = await submitTo(baseUrl, 'qlbh-01-date-order', refSql);
    expect(r1.status).toBe(200);
    expect(r1.body.verdict).toBe('AC');
    expect(r1.body.datasets.standard.verdict).toBe('AC');
    expect(r1.body.datasets.standard.actualRowCount).toBe(3);
    expect(r1.body.datasets.edge.verdict).toBe('AC');
    expect(r1.body.datasets.edge.actualRowCount).toBe(5);
    expect(r1.body.datasets.edge.actualPreview).toBeNull();

    const r2 = await submitTo(baseUrl, 'qlbh-01-date-order', eqSql);
    expect(r2.status).toBe(200);
    expect(r2.body.verdict).toBe('AC');
  });

  it('DATE-02: qlbh-01-date-order boundary (> 500000) and wrong tie-break (TRIGIA ASC) pass Standard but fail Edge (WA) without leaking Edge rows', async () => {
    const strictGt = `
      SELECT SOHD, NGHD, TRIGIA
      FROM HOADON
      WHERE NGHD BETWEEN '01/10/2006' AND '31/12/2006'
        AND TRIGIA > 500000
      ORDER BY NGHD ASC, SOHD ASC;
    `;
    const r1 = await submitTo(baseUrl, 'qlbh-01-date-order', strictGt);
    expect(r1.status).toBe(200);
    expect(r1.body.verdict).toBe('WA');
    expect(r1.body.datasets.standard.verdict).toBe('AC');
    expect(r1.body.datasets.edge.verdict).toBe('WA');
    expect(r1.body.datasets.edge.diff?.reasonCode).toBe('ROW_COUNT_MISMATCH');
    expect(r1.body.datasets.edge.diff?.hasMissingRows).toBe(true);
    expect(r1.body.datasets.edge.diff?.hasExtraRows).toBe(false);
    expect(r1.body.datasets.edge.actualPreview).toBeNull();

    const wrongTieBreak = `
      SELECT SOHD, NGHD, TRIGIA
      FROM HOADON
      WHERE NGHD BETWEEN '01/10/2006' AND '31/12/2006'
        AND TRIGIA >= 500000
      ORDER BY NGHD ASC, TRIGIA ASC;
    `;
    const r2 = await submitTo(baseUrl, 'qlbh-01-date-order', wrongTieBreak);
    expect(r2.status).toBe(200);
    expect(r2.body.verdict).toBe('WA');
    expect(r2.body.datasets.standard.verdict).toBe('AC');
    expect(r2.body.datasets.edge.verdict).toBe('WA');
    expect(r2.body.datasets.edge.diff?.reasonCode).toBe('ORDER_MISMATCH');
    expect('orderMismatch' in (r2.body.datasets.edge.diff as unknown as Record<string, unknown>)).toBe(false);
    expect(r2.body.datasets.edge.actualPreview).toBeNull();
  });

  it('DATE-03: qlbh-01-date-order descending sort fails Standard with ORDER_MISMATCH at index 0', async () => {
    const descSql = `
      SELECT SOHD, NGHD, TRIGIA
      FROM HOADON
      WHERE NGHD BETWEEN '01/10/2006' AND '31/12/2006'
        AND TRIGIA >= 500000
      ORDER BY NGHD DESC, SOHD ASC;
    `;
    const res = await submitTo(baseUrl, 'qlbh-01-date-order', descSql);
    expect(res.status).toBe(200);
    expect(res.body.verdict).toBe('WA');
    expect(res.body.datasets.standard.verdict).toBe('WA');
    expect(res.body.datasets.standard.diff?.reasonCode).toBe('ORDER_MISMATCH');
    expect(res.body.datasets.standard.diff?.orderMismatch?.firstMismatchRowIndex).toBe(0);
  });

  it('TIES-01: qlbh-03-max-ties TOP 1 without WITH TIES passes Standard (AC) but fails Edge (WA) on 2 tied months', async () => {
    const top1Only = `
      SELECT TOP 1 MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU
      FROM HOADON
      WHERE YEAR(NGHD) = 2006
      GROUP BY MONTH(NGHD)
      ORDER BY SUM(TRIGIA) DESC;
    `;
    const res = await submitTo(baseUrl, 'qlbh-03-max-ties', top1Only);
    expect(res.status).toBe(200);
    expect(res.body.verdict).toBe('WA');
    expect(res.body.datasets.standard.verdict).toBe('AC');
    expect(res.body.datasets.standard.actualRowCount).toBe(1);
    expect(res.body.datasets.edge.verdict).toBe('WA');
    expect(res.body.datasets.edge.actualRowCount).toBe(1);
    expect(res.body.datasets.edge.diff?.reasonCode).toBe('ROW_COUNT_MISMATCH');
    expect(res.body.datasets.edge.diff?.hasMissingRows).toBe(true);
    expect(res.body.datasets.edge.diff?.hasExtraRows).toBe(false);
    expect(res.body.datasets.edge.actualPreview).toBeNull();
  });

  it('TIES-02: qlbh-03-max-ties TOP 1 WITH TIES, HAVING >= ALL, and CTE DENSE_RANK pass (AC); missing alias fails (COLUMN_NAME_MISMATCH)', async () => {
    const refSql = `
      SELECT TOP 1 WITH TIES MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU
      FROM HOADON
      WHERE YEAR(NGHD) = 2006
      GROUP BY MONTH(NGHD)
      ORDER BY SUM(TRIGIA) DESC;
    `;
    const havingAll = `
      SELECT MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU
      FROM HOADON
      WHERE YEAR(NGHD) = 2006
      GROUP BY MONTH(NGHD)
      HAVING SUM(TRIGIA) >= ALL (
        SELECT SUM(TRIGIA)
        FROM HOADON
        WHERE YEAR(NGHD) = 2006
        GROUP BY MONTH(NGHD)
      );
    `;
    const cteDenseRank = `
      WITH Monthly AS (
        SELECT MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU,
               DENSE_RANK() OVER (ORDER BY SUM(TRIGIA) DESC) AS rnk
        FROM HOADON
        WHERE YEAR(NGHD) = 2006
        GROUP BY MONTH(NGHD)
      )
      SELECT THANG, DOANHTHU
      FROM Monthly
      WHERE rnk = 1;
    `;
    const missingAlias = `
      SELECT TOP 1 WITH TIES MONTH(NGHD), SUM(TRIGIA)
      FROM HOADON
      WHERE YEAR(NGHD) = 2006
      GROUP BY MONTH(NGHD)
      ORDER BY SUM(TRIGIA) DESC;
    `;

    for (const okSql of [refSql, havingAll, cteDenseRank]) {
      const r = await submitTo(baseUrl, 'qlbh-03-max-ties', okSql);
      expect(r.status).toBe(200);
      expect(r.body.verdict).toBe('AC');
      expect(r.body.datasets.standard.verdict).toBe('AC');
      expect(r.body.datasets.edge.verdict).toBe('AC');
    }

    const aliasRes = await submitTo(baseUrl, 'qlbh-03-max-ties', missingAlias);
    expect(aliasRes.status).toBe(200);
    expect(aliasRes.body.verdict).toBe('WA');
    expect(aliasRes.body.datasets.standard.diff?.reasonCode).toBe('COLUMN_NAME_MISMATCH');
  });

  it('VERDICT-01: duplicate row multiplicity is caught as DUPLICATE_MISMATCH in multiset mode', async () => {
    const dupSql = `
      SELECT k.MAKH, k.HOTEN
      FROM KHACHHANG k
      LEFT JOIN HOADON h ON k.MAKH = h.MAKH
      WHERE NOT EXISTS (
        SELECT 1 FROM HOADON h2 WHERE h2.MAKH = k.MAKH AND YEAR(h2.NGHD) = 2006
      );
    `;
    const res = await submitTo(baseUrl, 'qlbh-02-never-bought-null', dupSql);
    expect(res.status).toBe(200);
    expect(res.body.verdict).toBe('WA');
    expect(res.body.datasets.standard.verdict).toBe('WA');
    expect(res.body.datasets.standard.diff?.reasonCode).toBe('DUPLICATE_MISMATCH');
    expect(res.body.datasets.standard.diff?.extraRowCount).toBe(1);
    expect(res.body.datasets.standard.diff?.missingRowCount).toBe(0);
  });

  it('VERDICT-02: syntax error, GO, semicolon-less multi-statement, SELECT INTO, and >500 rows return SQL_ERROR + Edge SKIPPED', async () => {
    const sqlErrorCases: Array<{ label: string; sql: string; expectedCode: string }> = [
      { label: 'syntax error', sql: 'SELECT FROM HOADON', expectedCode: 'SQL_EXECUTION_ERROR' },
      { label: 'GO batch', sql: 'SELECT 1\nGO\nSELECT 2', expectedCode: 'MULTI_BATCH_NOT_ALLOWED' },
      {
        label: 'semicolon-less multi-statement',
        sql: 'SELECT 1\nSET ROWCOUNT 0\nSELECT MAKH, HOTEN FROM KHACHHANG',
        expectedCode: 'MULTI_BATCH_NOT_ALLOWED',
      },
      {
        label: 'SELECT INTO',
        sql: 'SELECT MAKH, HOTEN INTO #tmp FROM KHACHHANG',
        expectedCode: 'SELECT_INTO_NOT_ALLOWED',
      },
      {
        label: '>500 rows output cap',
        sql: 'SELECT a.MAKH, a.HOTEN FROM KHACHHANG a CROSS JOIN CTHD b CROSS JOIN CTHD c',
        expectedCode: 'OUTPUT_LIMIT_EXCEEDED',
      },
    ];

    for (const tc of sqlErrorCases) {
      const res = await submitTo(baseUrl, 'qlbh-02-never-bought-null', tc.sql);
      expect(res.status, tc.label).toBe(200);
      expect(res.body.verdict, tc.label).toBe('SQL_ERROR');
      expect(res.body.datasets.standard.verdict, tc.label).toBe('SQL_ERROR');
      expect(res.body.datasets.standard.error?.code, tc.label).toBe(tc.expectedCode);
      expect(res.body.datasets.edge.verdict, tc.label).toBe('SKIPPED');
    }
  });

  it('VERDICT-03: real SQL Server TIMEOUT on Standard (+ Edge SKIPPED) and Edge-only TIMEOUT (+ sanitized message)', async () => {
    // Use tight real SQL Server requestTimeout (500ms) on an otherwise real SQL Server instance
    const { app: timeoutApp, baseUrl: timeoutUrl } = await startAppWithOverride({
      queryTimeoutMs: 500,
    });

    try {
      // Non-foldable per-row SHA-256 work across 6-way CTHD cross join (12^6 = ~3M hashes) triggers real SQL Server ETIMEOUT
      const slowStdQuery = `
        SELECT COUNT_BIG(*) AS THANG, SUM(CAST(a.SL AS BIGINT)) AS DOANHTHU
        FROM CTHD a
        CROSS JOIN CTHD b
        CROSS JOIN CTHD c
        CROSS JOIN CTHD d
        CROSS JOIN CTHD e
        CROSS JOIN CTHD f
        WHERE HASHBYTES('SHA2_256', CONCAT(a.MASP, b.MASP, c.MASP, d.MASP, e.MASP, f.MASP)) IS NOT NULL;
      `;
      const stdTimeout = await submitTo(timeoutUrl, 'qlbh-03-max-ties', slowStdQuery);
      expect(stdTimeout.status).toBe(200);
      expect(stdTimeout.body.verdict).toBe('TIMEOUT');
      expect(stdTimeout.body.datasets.standard.verdict).toBe('TIMEOUT');
      expect(stdTimeout.body.datasets.standard.error?.code).toBe('QUERY_TIMEOUT');
      expect(stdTimeout.body.datasets.edge.verdict).toBe('SKIPPED');

      // Edge-only timeout: fast AC on Standard (where KH06 does not exist), real timeout on Edge (where KH06 exists)
      const slowEdgeOnlyQuery = `
        SELECT k.MAKH, k.HOTEN
        FROM KHACHHANG k
        WHERE NOT EXISTS (
          SELECT 1 FROM HOADON h WHERE h.MAKH = k.MAKH AND YEAR(h.NGHD) = 2006
        )
        AND (
          NOT EXISTS (SELECT 1 FROM KHACHHANG x WHERE x.MAKH = 'KH06')
          OR EXISTS (
            SELECT 1
            FROM CTHD a
            CROSS JOIN CTHD b
            CROSS JOIN CTHD c
            CROSS JOIN CTHD d
            CROSS JOIN CTHD e
            CROSS JOIN CTHD f
            WHERE HASHBYTES('SHA2_256', CONCAT(a.MASP, b.MASP, c.MASP, d.MASP, e.MASP, f.MASP)) = 0x00
          )
        );
      `;
      const edgeTimeout = await submitTo(timeoutUrl, 'qlbh-02-never-bought-null', slowEdgeOnlyQuery);
      expect(edgeTimeout.status).toBe(200);
      expect(edgeTimeout.body.verdict).toBe('TIMEOUT');
      expect(edgeTimeout.body.datasets.standard.verdict).toBe('AC');
      expect(edgeTimeout.body.datasets.edge.verdict).toBe('TIMEOUT');
      expect(edgeTimeout.body.datasets.edge.error?.message).toBe(
        'Query exceeded execution timeout on hidden Edge-Case dataset.',
      );
      expect(edgeTimeout.body.datasets.edge.actualPreview).toBeNull();
    } finally {
      await timeoutApp.close();
    }
  });

  it('VERDICT-04: real TCP connection failure returns HTTP 503 SYSTEM_ERROR (never WA) for both Standard and Edge-only outages', async () => {
    const closedPort = await getClosedLocalPort();
    const validNotExists = `
      SELECT k.MAKH, k.HOTEN
      FROM KHACHHANG k
      WHERE NOT EXISTS (
        SELECT 1 FROM HOADON h WHERE h.MAKH = k.MAKH AND YEAR(h.NGHD) = 2006
      );
    `;

    // 1. Standard unreachable -> 503 SYSTEM_ERROR + Edge SKIPPED
    const { app: downApp, baseUrl: downUrl } = await startAppWithOverride({
      sqlPort: closedPort,
      edgeSqlPort: closedPort,
    });
    try {
      const res = await submitTo(downUrl, 'qlbh-02-never-bought-null', validNotExists);
      expect(res.status).toBe(503);
      expect(res.body.verdict).toBe('SYSTEM_ERROR');
      expect(res.body.datasets.standard.verdict).toBe('SYSTEM_ERROR');
      expect(res.body.datasets.standard.error?.code).toBe('DB_UNAVAILABLE');
      expect(res.body.datasets.edge.verdict).toBe('SKIPPED');
    } finally {
      await downApp.close();
    }

    // 2. Edge-only unreachable -> Standard AC, Edge SYSTEM_ERROR (sanitized) -> 503 SYSTEM_ERROR
    const { app: edgeDownApp, baseUrl: edgeDownUrl } = await startAppWithOverride({
      edgeSqlPort: closedPort,
    });
    try {
      const res = await submitTo(edgeDownUrl, 'qlbh-02-never-bought-null', validNotExists);
      expect(res.status).toBe(503);
      expect(res.body.verdict).toBe('SYSTEM_ERROR');
      expect(res.body.datasets.standard.verdict).toBe('AC');
      expect(res.body.datasets.edge.verdict).toBe('SYSTEM_ERROR');
      expect(res.body.datasets.edge.error?.code).toBe('DB_UNAVAILABLE');
      expect(res.body.datasets.edge.error?.message).toBe(
        'SQL Server sandbox infrastructure error while running hidden Edge-Case dataset.',
      );
    } finally {
      await edgeDownApp.close();
    }
  });

  it('SEC-02: bidirectional SQL Server permission isolation for both it004_ro_std and it004_ro_edge', async () => {
    const cfg = loadRuntimeConfig();

    const openPool = (user: string, password: string, database: string) =>
      new sql.ConnectionPool({
        user,
        password,
        server: cfg.sqlHost,
        port: cfg.sqlPort,
        database,
        connectionTimeout: 4000,
        requestTimeout: 4000,
        options: { encrypt: false, trustServerCertificate: true, useUTC: true },
      }).connect();

    const stdPool = await openPool(cfg.roStdUser, cfg.roStdPassword, cfg.stdDb);
    const edgePool = await openPool(cfg.roEdgeUser, cfg.roEdgePassword, cfg.edgeDb);

    try {
      // it004_ro_std cannot read EDGE or mutate STD
      await expect(
        stdPool.request().query(`SELECT TOP 1 * FROM [${cfg.edgeDb}].dbo.HOADON`),
      ).rejects.toThrow(/not able to access the database|permission was denied/i);
      await expect(
        stdPool.request().query("UPDATE dbo.KHACHHANG SET HOTEN = N'X' WHERE MAKH = 'KH05'"),
      ).rejects.toThrow(/permission was denied/i);
      await expect(
        stdPool.request().query('CREATE TABLE dbo.SHOULD_FAIL (id INT)'),
      ).rejects.toThrow(/permission denied/i);

      // it004_ro_edge cannot read STD or mutate/DDL EDGE
      await expect(
        edgePool.request().query(`SELECT TOP 1 * FROM [${cfg.stdDb}].dbo.HOADON`),
      ).rejects.toThrow(/not able to access the database|permission was denied/i);
      await expect(
        edgePool.request().query("DELETE FROM dbo.KHACHHANG WHERE MAKH = 'KH06'"),
      ).rejects.toThrow(/permission was denied/i);
      await expect(
        edgePool.request().query("INSERT INTO dbo.NHANVIEN (MANV, HOTEN) VALUES ('NV99', N'Blocked')"),
      ).rejects.toThrow(/permission was denied/i);
      await expect(
        edgePool.request().query('CREATE TABLE dbo.SHOULD_FAIL (id INT)'),
      ).rejects.toThrow(/permission denied/i);
    } finally {
      await Promise.all([stdPool.close(), edgePool.close()]);
    }
  });

  it('API-01 & API-02: GET /api/health, GET /api/problems, GET /api/problems/:id, and 400/404 input validation', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      sqlServer: { connected: boolean; productVersion: string };
      databases: { standard: { connected: boolean }; edge: { connected: boolean } };
    };
    expect(health.status).toBe('ok');
    expect(health.sqlServer.connected).toBe(true);
    expect(health.sqlServer.productVersion).toBeTruthy();
    expect(health.databases.standard.connected).toBe(true);
    expect(health.databases.edge.connected).toBe(true);

    const listRes = await fetch(`${baseUrl}/api/problems`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { problems: Array<Record<string, unknown>> };
    expect(listBody.problems.map((p) => p.id)).toEqual([
      'qlbh-01-date-order',
      'qlbh-02-never-bought-null',
      'qlbh-03-max-ties',
    ]);
    for (const p of listBody.problems) {
      expect('oracles' in p).toBe(false);
      expect('solutionSql' in p).toBe(false);
    }

    const detailRes = await fetch(`${baseUrl}/api/problems/qlbh-02-never-bought-null`);
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as PublicProblemDetail;
    expect(detail.schema.tables.map((t) => t.name)).toEqual([
      'KHACHHANG',
      'NHANVIEN',
      'SANPHAM',
      'HOADON',
      'CTHD',
    ]);
    const khTable = detail.schema.tables.find((t) => t.name === 'KHACHHANG');
    expect(khTable?.sampleRows.length).toBe(5);
    expect(JSON.stringify(detail)).not.toContain('KH06');
    expect(JSON.stringify(detail)).not.toContain('Bui Quoc Phong');
    expect('oracles' in (detail as unknown as Record<string, unknown>)).toBe(false);

    // 404 unknown problem
    const notFoundDetail = await fetch(`${baseUrl}/api/problems/does-not-exist`);
    expect(notFoundDetail.status).toBe(404);
    const notFoundSubmit = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemId: 'does-not-exist', sql: 'SELECT 1' }),
    });
    expect(notFoundSubmit.status).toBe(404);

    // 400 empty SQL and >16KB SQL
    const emptySubmit = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemId: 'qlbh-01-date-order', sql: '   ' }),
    });
    expect(emptySubmit.status).toBe(400);

    const hugeSql = `SELECT '${'A'.repeat(17000)}' AS MAKH`;
    const hugeSubmit = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemId: 'qlbh-01-date-order', sql: hugeSql }),
    });
    expect(hugeSubmit.status).toBe(400);
  });
});
