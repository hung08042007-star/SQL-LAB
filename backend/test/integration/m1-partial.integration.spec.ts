import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as sql from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module';
import { loadRuntimeConfig } from '../../src/config/env';
import { SubmissionResponse } from '../../src/fixtures/fixture-types';

describe('Gate 1 (M1 Partial) — Real SQL Server Integration Tests (qlbh-02-never-bought-null)', () => {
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

  async function submitSql(problemId: string, querySql: string): Promise<{ status: number; body: SubmissionResponse }> {
    const res = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ problemId, sql: querySql }),
    });
    const body = (await res.json()) as SubmissionResponse;
    return { status: res.status, body };
  }

  it('NULL-01: wrong NOT IN query passes Standard (AC) but fails hidden Edge (WA) due to MAKH = NULL', async () => {
    const wrongNotIn = `
      SELECT MAKH, HOTEN
      FROM KHACHHANG
      WHERE MAKH NOT IN (
        SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006
      );
    `;

    const { status, body } = await submitSql('qlbh-02-never-bought-null', wrongNotIn);

    expect(status).toBe(200);
    expect(body.verdict).toBe('WA');
    expect(body.datasets.standard.verdict).toBe('AC');
    expect(body.datasets.standard.actualRowCount).toBe(2);
    expect(body.datasets.edge.verdict).toBe('WA');
    expect(body.datasets.edge.actualRowCount).toBe(0);
    expect(body.datasets.edge.diff?.reasonCode).toBe('ROW_COUNT_MISMATCH');
    expect(body.datasets.edge.diff?.hasMissingRows).toBe(true);
    expect(body.datasets.edge.diff?.hasExtraRows).toBe(false);
  });

  it('NULL-02: fixed NOT EXISTS and equivalent LEFT JOIN queries pass both Standard and Edge (AC)', async () => {
    const fixedNotExists = `
      SELECT k.MAKH, k.HOTEN
      FROM KHACHHANG k
      WHERE NOT EXISTS (
        SELECT 1
        FROM HOADON h
        WHERE h.MAKH = k.MAKH
          AND YEAR(h.NGHD) = 2006
      );
    `;
    const eqLeftJoin = `
      SELECT k.MAKH, k.HOTEN
      FROM KHACHHANG k
      LEFT JOIN HOADON h
        ON k.MAKH = h.MAKH AND YEAR(h.NGHD) = 2006
      WHERE h.SOHD IS NULL;
    `;

    const res1 = await submitSql('qlbh-02-never-bought-null', fixedNotExists);
    expect(res1.status).toBe(200);
    expect(res1.body.verdict).toBe('AC');
    expect(res1.body.datasets.standard.verdict).toBe('AC');
    expect(res1.body.datasets.edge.verdict).toBe('AC');

    const res2 = await submitSql('qlbh-02-never-bought-null', eqLeftJoin);
    expect(res2.status).toBe(200);
    expect(res2.body.verdict).toBe('AC');
    expect(res2.body.datasets.standard.verdict).toBe('AC');
    expect(res2.body.datasets.edge.verdict).toBe('AC');
  });

  it('NULL-03: Edge failure payload never leaks hidden rows, expected rows, or expectedRowCount', async () => {
    const queries = [
      // Fails Edge with 0 rows
      'SELECT MAKH, HOTEN FROM KHACHHANG WHERE MAKH NOT IN (SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006)',
      // Fails Edge while selecting ALL rows including hidden Edge-only customer KH06
      'SELECT MAKH, HOTEN FROM KHACHHANG',
    ];

    for (const q of queries) {
      const { status, body } = await submitSql('qlbh-02-never-bought-null', q);
      expect(status).toBe(200);
      expect(body.datasets.edge.verdict).toBe('WA');
      expect(body.datasets.edge.actualPreview).toBeNull();
      expect(body.datasets.edge.previewTruncated).toBe(false);

      const edgeRecord = body.datasets.edge as unknown as Record<string, unknown>;
      const diffRecord = body.datasets.edge.diff as unknown as Record<string, unknown>;
      expect('expectedRowCount' in edgeRecord).toBe(false);
      expect('expectedRows' in edgeRecord).toBe(false);
      expect('missingRowCount' in diffRecord).toBe(false);
      expect('extraRowCount' in diffRecord).toBe(false);
      expect('extraRows' in diffRecord).toBe(false);
      expect('orderMismatch' in diffRecord).toBe(false);

      const serializedEdge = JSON.stringify(body.datasets.edge);
      expect(serializedEdge).not.toContain('KH06');
      expect(serializedEdge).not.toContain('Bui Quoc Phong');
      expect(serializedEdge).not.toContain('NOT EXISTS');
    }

    // Error-based exfiltration ratchet: CAST(HOTEN AS INT) triggers only on hidden Edge row KH06.
    // Neither datasets.edge.error.message nor summary may leak the hidden Edge cell value.
    const errorExfilQuery = `
      SELECT MAKH,
        CASE WHEN MAKH = 'KH06'
          THEN CAST(CAST(HOTEN AS INT) AS NVARCHAR(40))
          ELSE HOTEN
        END AS HOTEN
      FROM KHACHHANG
      WHERE MAKH NOT IN ('KH01','KH02','KH03')
    `;
    const exfilRes = await submitSql('qlbh-02-never-bought-null', errorExfilQuery);
    expect(exfilRes.status).toBe(200);
    expect(exfilRes.body.verdict).toBe('SQL_ERROR');
    expect(exfilRes.body.datasets.standard.verdict).toBe('AC');
    expect(exfilRes.body.datasets.edge.verdict).toBe('SQL_ERROR');
    expect(exfilRes.body.datasets.edge.actualPreview).toBeNull();
    expect(exfilRes.body.datasets.edge.previewTruncated).toBe(false);
    expect(exfilRes.body.datasets.edge.error?.message).toBe(
      'Query raised a runtime SQL error on the hidden Edge-Case dataset (raw details hidden to prevent data leakage).',
    );
    expect(exfilRes.body.summary).toBe(
      'Query raised a runtime SQL error on the hidden Edge-Case dataset.',
    );

    const fullSerialized = JSON.stringify(exfilRes.body);
    expect(fullSerialized).not.toContain('Bui Quoc Phong');
    expect(fullSerialized).not.toContain('Conversion failed');
  });

  it('SEC-01: SQL Server itself denies cross-DB read from IT004_QLBH_EDGE and writes via it004_ro_std', async () => {
    const cfg = loadRuntimeConfig();

    // 1. Direct DB-level test bypassing sql-guard (proves true SQL Server security boundary)
    const directStdPool = await new sql.ConnectionPool({
      user: cfg.roStdUser,
      password: cfg.roStdPassword,
      server: cfg.sqlHost,
      port: cfg.sqlPort,
      database: cfg.stdDb,
      connectionTimeout: 4000,
      requestTimeout: 4000,
      options: { encrypt: false, trustServerCertificate: true, useUTC: true },
    }).connect();

    try {
      await expect(
        directStdPool.request().query(`SELECT MAKH, HOTEN FROM [${cfg.edgeDb}].dbo.KHACHHANG`),
      ).rejects.toThrow(/not able to access the database|permission was denied/i);

      await expect(
        directStdPool.request().query("DELETE FROM dbo.KHACHHANG WHERE MAKH = 'KH05'"),
      ).rejects.toThrow(/permission was denied/i);

      await expect(
        directStdPool.request().query("INSERT INTO dbo.NHANVIEN (MANV, HOTEN) VALUES ('NV99', N'Blocked')"),
      ).rejects.toThrow(/permission was denied/i);
    } finally {
      await directStdPool.close();
    }

    // 2. End-to-end API check: cross-DB SELECT passes sql-guard syntax, gets denied by SQL Server, short-circuits Edge as SKIPPED
    const { status, body } = await submitSql(
      'qlbh-02-never-bought-null',
      `SELECT MAKH, HOTEN FROM [${cfg.edgeDb}].dbo.KHACHHANG`,
    );
    expect(status).toBe(200);
    expect(body.verdict).toBe('SQL_ERROR');
    expect(body.datasets.standard.verdict).toBe('SQL_ERROR');
    expect(body.datasets.edge.verdict).toBe('SKIPPED');
    expect(JSON.stringify(body)).not.toContain('KH06');
    expect(JSON.stringify(body)).not.toContain('Bui Quoc Phong');
  });
});
