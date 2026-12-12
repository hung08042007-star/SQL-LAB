import { describe, expect, it } from 'vitest';
import { validateSingleSelectSql } from '../../src/runner/sql-guard';

describe('sql-guard (token-level single-SELECT validation)', () => {
  it('allows standard SELECT, optional trailing semicolon, and comments', () => {
    expect(validateSingleSelectSql('SELECT MAKH, HOTEN FROM KHACHHANG;').ok).toBe(true);
    expect(
      validateSingleSelectSql(`
        -- Leading comment
        /* Outer /* nested */ comment */
        SELECT k.MAKH, k.HOTEN
        FROM KHACHHANG k
        WHERE NOT EXISTS (SELECT 1 FROM HOADON h WHERE h.MAKH = k.MAKH AND YEAR(h.NGHD) = 2006)
        -- trailing comment without newline`).ok,
    ).toBe(true);
  });

  it('allows single CTE, multi-CTE, TOP N WITH TIES, set operators, and parenthesized SELECT', () => {
    expect(
      validateSingleSelectSql(
        'SELECT TOP 1 WITH TIES MONTH(NGHD) AS THANG, SUM(TRIGIA) AS DOANHTHU FROM HOADON WHERE YEAR(NGHD) = 2006 GROUP BY MONTH(NGHD) ORDER BY SUM(TRIGIA) DESC;',
      ).ok,
    ).toBe(true);

    expect(
      validateSingleSelectSql(
        'WITH cte AS (SELECT MAKH FROM HOADON WHERE YEAR(NGHD) = 2006) SELECT MAKH, HOTEN FROM KHACHHANG WHERE MAKH NOT IN (SELECT MAKH FROM cte WHERE MAKH IS NOT NULL);',
      ).ok,
    ).toBe(true);

    expect(
      validateSingleSelectSql(
        'WITH c1 (id) AS (SELECT MAKH FROM KHACHHANG), c2 AS (SELECT MAKH FROM HOADON) SELECT id FROM c1 EXCEPT SELECT MAKH FROM c2',
      ).ok,
    ).toBe(true);

    expect(
      validateSingleSelectSql('(SELECT MAKH FROM KHACHHANG) UNION ALL (SELECT MAKH FROM KHACHHANG)').ok,
    ).toBe(true);
  });

  it('allows GO or semicolons inside string literals and quoted identifiers', () => {
    expect(
      validateSingleSelectSql("SELECT 'GO\n; DELETE FROM HOADON' AS [select], \"GO\" FROM KHACHHANG").ok,
    ).toBe(true);
  });

  it('rejects GO batch separators and multi-statement semicolons', () => {
    const goRes = validateSingleSelectSql('SELECT 1\nGO\nSELECT 2');
    expect(goRes.ok).toBe(false);
    expect(goRes.code).toBe('MULTI_BATCH_NOT_ALLOWED');

    const semiRes = validateSingleSelectSql('SELECT 1; SELECT 2;');
    expect(semiRes.ok).toBe(false);
    expect(semiRes.code).toBe('MULTI_BATCH_NOT_ALLOWED');
  });

  it('rejects semicolon-less multi-statement T-SQL (SET ROWCOUNT, second SELECT, CTE + second SELECT)', () => {
    const setRes = validateSingleSelectSql('SELECT 1\nSET ROWCOUNT 0\nSELECT * FROM HOADON');
    expect(setRes.ok).toBe(false);
    expect(setRes.code).toBe('MULTI_BATCH_NOT_ALLOWED');

    const twoSelects = validateSingleSelectSql('SELECT 1\nSELECT 2');
    expect(twoSelects.ok).toBe(false);
    expect(twoSelects.code).toBe('MULTI_BATCH_NOT_ALLOWED');

    const cteTwoSelects = validateSingleSelectSql('WITH cte AS (SELECT 1 AS a) SELECT a FROM cte\nSELECT 2');
    expect(cteTwoSelects.ok).toBe(false);
    expect(cteTwoSelects.code).toBe('MULTI_BATCH_NOT_ALLOWED');
  });

  it('rejects non-SELECT statements and SELECT ... INTO', () => {
    expect(validateSingleSelectSql('DELETE FROM HOADON').code).toBe('SINGLE_SELECT_REQUIRED');
    expect(validateSingleSelectSql('EXEC sp_who').code).toBe('SINGLE_SELECT_REQUIRED');
    expect(validateSingleSelectSql('SELECT * INTO #tmp FROM HOADON').code).toBe('SELECT_INTO_NOT_ALLOWED');
  });
});
