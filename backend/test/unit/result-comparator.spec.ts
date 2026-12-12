import { describe, expect, it } from 'vitest';
import { compareForEdge, compareForStandard } from '../../src/grader/result-comparator';
import { normalizeDecimalString, normalizeRuntimeCell } from '../../src/grader/value-normalizer';

describe('value-normalizer (TDS metadata typed canonicalization)', () => {
  it('normalizes decimals, BigInt strings, scientific notation, and negative zero accurately', () => {
    expect(normalizeDecimalString('500000.0000')).toBe('500000');
    expect(normalizeDecimalString('0.00')).toBe('0');
    expect(normalizeDecimalString('-0.000')).toBe('0');
    expect(normalizeDecimalString('0.50')).toBe('0.5');
    expect(normalizeDecimalString(0.0000001)).toBe('0.0000001');
    expect(normalizeDecimalString('9007199254740993')).toBe('9007199254740993');
  });

  it('uses TDS metadata rather than JS typeof alone (BigInt string, CHAR padding, UTC Date, NULL)', () => {
    const big = normalizeRuntimeCell('9007199254740993', 'BigInt');
    expect(big.detectedType).toBe('decimal');
    expect(big.cell).toEqual({ kind: 'decimal', canonical: '9007199254740993' });

    const padded = normalizeRuntimeCell('KH04  ', 'Char');
    expect(padded.detectedType).toBe('string');
    expect(padded.cell).toEqual({ kind: 'string', canonical: 'KH04' });

    const dt = normalizeRuntimeCell(new Date(Date.UTC(2006, 11, 25, 0, 0, 0)), 'SmallDateTime');
    expect(dt.detectedType).toBe('datetime');
    expect(dt.cell).toEqual({ kind: 'datetime', canonical: '2006-12-25T00:00:00.000' });

    const nul = normalizeRuntimeCell(null, 'Int');
    expect(nul.detectedType).toBeNull();
    expect(nul.cell).toEqual({ kind: 'null' });
  });
});

describe('result-comparator (multiset, ordering, types, and non-leaking Edge contract)', () => {
  const stringCols = [
    { name: 'MAKH', type: 'string' as const },
    { name: 'HOTEN', type: 'string' as const },
  ];

  it('accepts unordered multiset regardless of row order and column casing', () => {
    const res = compareForStandard({
      expectedColumns: stringCols,
      expectedRows: [
        ['KH04', 'Pham Thi Dung'],
        ['KH05', 'Hoang Van Em'],
      ],
      orderSensitive: false,
      actualColumns: [
        { name: 'makh', tdsType: 'Char' },
        { name: 'hoten', tdsType: 'NVarChar' },
      ],
      actualRows: [
        ['KH05  ', 'Hoang Van Em'],
        ['KH04', 'Pham Thi Dung'],
      ],
      executionTimeMs: 10,
    });
    expect(res.verdict).toBe('AC');
    expect(res.diff).toBeNull();
  });

  it('catches duplicate multiplicity differences in multiset mode', () => {
    const res = compareForStandard({
      expectedColumns: stringCols,
      expectedRows: [
        ['KH04', 'Pham Thi Dung'],
        ['KH05', 'Hoang Van Em'],
      ],
      orderSensitive: false,
      actualColumns: [
        { name: 'MAKH', tdsType: 'Char' },
        { name: 'HOTEN', tdsType: 'NVarChar' },
      ],
      actualRows: [
        ['KH04', 'Pham Thi Dung'],
        ['KH04', 'Pham Thi Dung'],
        ['KH05', 'Hoang Van Em'],
      ],
      executionTimeMs: 12,
    });
    expect(res.verdict).toBe('WA');
    expect(res.diff?.reasonCode).toBe('DUPLICATE_MISMATCH');
    expect(res.diff?.extraRowCount).toBe(1);
    expect(res.diff?.missingRowCount).toBe(0);
  });

  it('distinguishes NULL from empty string and rejects numeric-vs-string type mismatch', () => {
    const nullVsEmpty = compareForStandard({
      expectedColumns: [{ name: 'MAKH', type: 'string' }],
      expectedRows: [['']],
      orderSensitive: false,
      actualColumns: [{ name: 'MAKH', tdsType: 'Int' }],
      actualRows: [[null]],
      executionTimeMs: 5,
    });
    expect(nullVsEmpty.verdict).toBe('WA');
    expect(nullVsEmpty.diff?.reasonCode).toBe('CONTENT_MISMATCH');

    const typeMismatch = compareForStandard({
      expectedColumns: [{ name: 'TRIGIA', type: 'decimal' }],
      expectedRows: [[500000]],
      orderSensitive: false,
      actualColumns: [{ name: 'TRIGIA', tdsType: 'VarChar' }],
      actualRows: [['500000']],
      executionTimeMs: 5,
    });
    expect(typeMismatch.verdict).toBe('WA');
    expect(typeMismatch.diff?.reasonCode).toBe('TYPE_MISMATCH');
  });

  it('enforces strict non-leaking Edge contract on failure', () => {
    const edgeRes = compareForEdge({
      expectedColumns: stringCols,
      expectedRows: [
        ['KH04', 'Pham Thi Dung'],
        ['KH05', 'Hoang Van Em'],
        ['KH06', 'Bui Quoc Phong'],
      ],
      orderSensitive: false,
      actualColumns: [
        { name: 'MAKH', tdsType: 'Char' },
        { name: 'HOTEN', tdsType: 'NVarChar' },
      ],
      actualRows: [],
      executionTimeMs: 8,
    });

    expect(edgeRes.verdict).toBe('WA');
    expect(edgeRes.actualPreview).toBeNull();
    expect(edgeRes.previewTruncated).toBe(false);
    expect(edgeRes.diff?.reasonCode).toBe('ROW_COUNT_MISMATCH');
    expect(edgeRes.diff?.hasMissingRows).toBe(true);
    expect(edgeRes.diff?.hasExtraRows).toBe(false);
    expect('expectedRowCount' in edgeRes).toBe(false);
    expect('missingRowCount' in (edgeRes.diff as unknown as Record<string, unknown>)).toBe(false);
    expect('extraRowCount' in (edgeRes.diff as unknown as Record<string, unknown>)).toBe(false);
    expect(JSON.stringify(edgeRes)).not.toContain('KH06');
    expect(JSON.stringify(edgeRes)).not.toContain('Bui Quoc Phong');
  });
});
