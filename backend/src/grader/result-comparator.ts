import {
  ColumnMismatchDetail,
  DiffReasonCode,
  EdgeDatasetResult,
  ExpectedColumnSpec,
  PrimitiveCell,
  StandardDatasetResult,
  TypeMismatchDetail,
} from '../fixtures/fixture-types';
import { ColumnMeta } from '../runner/sql-runner.service';
import {
  CanonicalCell,
  formatCellForPreview,
  normalizeExpectedCell,
  normalizeRuntimeCell,
  serializeCanonicalRow,
} from './value-normalizer';

const MAX_STANDARD_PREVIEW_ROWS = 20;
const MAX_STANDARD_EXTRA_ROWS = 5;

export interface CompareInput {
  expectedColumns: ExpectedColumnSpec[];
  expectedRows: PrimitiveCell[][];
  orderSensitive: boolean;
  actualColumns: ColumnMeta[];
  actualRows: unknown[][];
  executionTimeMs: number;
}

interface InternalComparisonOutcome {
  passed: boolean;
  reasonCode: DiffReasonCode | null;
  standardMessage: string;
  edgeMessage: string;
  columnMismatch: ColumnMismatchDetail | null;
  typeMismatch: TypeMismatchDetail | null;
  firstOrderMismatchIndex: number | null;
  missingRowCount: number;
  extraRowCount: number;
  extraPreviewRows: PrimitiveCell[][];
  actualPreview: PrimitiveCell[][];
  previewTruncated: boolean;
}

function compareCore(input: CompareInput): InternalComparisonOutcome {
  const { expectedColumns, expectedRows, orderSensitive, actualColumns, actualRows } = input;
  const actualNames = actualColumns.map((c) => c.name);
  const expectedNames = expectedColumns.map((c) => c.name);

  const previewTruncated = actualRows.length > MAX_STANDARD_PREVIEW_ROWS;
  const actualPreview = actualRows
    .slice(0, MAX_STANDARD_PREVIEW_ROWS)
    .map((row) => row.map((cell, idx) => formatCellForPreview(cell, actualColumns[idx]?.tdsType ?? 'Unknown')));

  // 1. Column count check
  if (actualColumns.length !== expectedColumns.length) {
    return {
      passed: false,
      reasonCode: 'COLUMN_COUNT_MISMATCH',
      standardMessage: `Expected ${expectedColumns.length} columns (${expectedNames.join(', ')}), got ${actualColumns.length}.`,
      edgeMessage: `Hidden Edge-Case check failed: expected ${expectedColumns.length} columns, got ${actualColumns.length}.`,
      columnMismatch: {
        expectedCount: expectedColumns.length,
        actualCount: actualColumns.length,
        expectedNames,
        actualNames,
      },
      typeMismatch: null,
      firstOrderMismatchIndex: null,
      missingRowCount: expectedRows.length,
      extraRowCount: actualRows.length,
      extraPreviewRows: [],
      actualPreview,
      previewTruncated,
    };
  }

  // 2. Positional column name check (case-insensitive, trimmed)
  for (let i = 0; i < expectedColumns.length; i++) {
    const actualNorm = actualColumns[i].name.trim().toUpperCase();
    const expectedNorm = expectedColumns[i].name.trim().toUpperCase();
    if (actualNorm !== expectedNorm) {
      return {
        passed: false,
        reasonCode: 'COLUMN_NAME_MISMATCH',
        standardMessage: `Column #${i + 1} expected name "${expectedColumns[i].name}", got "${actualColumns[i].name || '(unnamed)'}".`,
        edgeMessage: `Hidden Edge-Case check failed: column #${i + 1} name mismatch (expected "${expectedColumns[i].name}").`,
        columnMismatch: {
          expectedCount: expectedColumns.length,
          actualCount: actualColumns.length,
          expectedNames,
          actualNames,
        },
        typeMismatch: null,
        firstOrderMismatchIndex: null,
        missingRowCount: expectedRows.length,
        extraRowCount: actualRows.length,
        extraPreviewRows: [],
        actualPreview,
        previewTruncated,
      };
    }
  }

  // 3. Normalize actual rows with TDS metadata & check non-NULL cell types
  const actualCanonicalRows: CanonicalCell[][] = [];
  for (let r = 0; r < actualRows.length; r++) {
    const rawRow = actualRows[r];
    const normRow: CanonicalCell[] = [];
    for (let c = 0; c < expectedColumns.length; c++) {
      const tdsType = actualColumns[c].tdsType;
      const { cell, detectedType } = normalizeRuntimeCell(rawRow[c], tdsType);
      // Untyped SQL NULL emits TDS Int; only enforce TYPE_MISMATCH on non-NULL cells
      if (cell.kind !== 'null' && detectedType && detectedType !== expectedColumns[c].type) {
        return {
          passed: false,
          reasonCode: 'TYPE_MISMATCH',
          standardMessage: `Column "${expectedColumns[c].name}" expected type "${expectedColumns[c].type}", got "${detectedType}".`,
          edgeMessage: `Hidden Edge-Case check failed: column "${expectedColumns[c].name}" returned type "${detectedType}" instead of "${expectedColumns[c].type}".`,
          columnMismatch: null,
          typeMismatch: {
            columnIndex: c,
            columnName: expectedColumns[c].name,
            expectedType: expectedColumns[c].type,
            actualType: detectedType,
          },
          firstOrderMismatchIndex: null,
          missingRowCount: 0,
          extraRowCount: 0,
          extraPreviewRows: [],
          actualPreview,
          previewTruncated,
        };
      }
      normRow.push(cell);
    }
    actualCanonicalRows.push(normRow);
  }

  // 4. Normalize expected oracle rows
  const expectedCanonicalRows: CanonicalCell[][] = expectedRows.map((row) =>
    row.map((val, c) => normalizeExpectedCell(val, expectedColumns[c].type)),
  );

  // 5. Multiset comparison (preserves exact duplicate counts)
  const expectedCounts = new Map<string, number>();
  for (const row of expectedCanonicalRows) {
    const key = serializeCanonicalRow(row);
    expectedCounts.set(key, (expectedCounts.get(key) ?? 0) + 1);
  }

  const actualCounts = new Map<string, number>();
  const actualKeys: string[] = [];
  for (const row of actualCanonicalRows) {
    const key = serializeCanonicalRow(row);
    actualKeys.push(key);
    actualCounts.set(key, (actualCounts.get(key) ?? 0) + 1);
  }

  let missingRowCount = 0;
  for (const [key, expCount] of expectedCounts.entries()) {
    const actCount = actualCounts.get(key) ?? 0;
    if (actCount < expCount) {
      missingRowCount += expCount - actCount;
    }
  }

  let extraRowCount = 0;
  const remainingExpected = new Map(expectedCounts);
  const extraPreviewRows: PrimitiveCell[][] = [];
  for (let r = 0; r < actualCanonicalRows.length; r++) {
    const key = actualKeys[r];
    const rem = remainingExpected.get(key) ?? 0;
    if (rem > 0) {
      remainingExpected.set(key, rem - 1);
    } else {
      extraRowCount += 1;
      if (extraPreviewRows.length < MAX_STANDARD_EXTRA_ROWS) {
        extraPreviewRows.push(
          actualRows[r].map((cell, idx) => formatCellForPreview(cell, actualColumns[idx]?.tdsType ?? 'Unknown')),
        );
      }
    }
  }

  if (missingRowCount > 0 || extraRowCount > 0) {
    // Distinguish duplicate-count mismatch when distinct row sets are identical
    const sameDistinctKeys =
      expectedCounts.size === actualCounts.size &&
      Array.from(expectedCounts.keys()).every((k) => actualCounts.has(k));

    let reasonCode: DiffReasonCode;
    let standardMessage: string;
    let edgeMessage: string;

    if (sameDistinctKeys) {
      reasonCode = 'DUPLICATE_MISMATCH';
      standardMessage = `Distinct rows match, but duplicate row counts differ (missing ${missingRowCount}, extra ${extraRowCount}).`;
      edgeMessage =
        'Hidden Edge-Case check failed: duplicate row multiplicity differs from expected result.';
    } else if (actualRows.length !== expectedRows.length) {
      reasonCode = 'ROW_COUNT_MISMATCH';
      standardMessage = `Expected ${expectedRows.length} rows, got ${actualRows.length} (missing ${missingRowCount}, extra ${extraRowCount}).`;
      edgeMessage =
        missingRowCount > 0 && extraRowCount === 0
          ? 'Hidden Edge-Case check failed: query returned fewer rows than expected (check NULL handling, ties, or filter boundaries).'
          : extraRowCount > 0 && missingRowCount === 0
            ? 'Hidden Edge-Case check failed: query returned unexpected extra rows (check filter conditions or joins).'
            : 'Hidden Edge-Case check failed: returned row count and content do not match expected result.';
    } else {
      reasonCode = 'CONTENT_MISMATCH';
      standardMessage = `Row count matches (${actualRows.length}), but ${missingRowCount} expected row(s) are missing and ${extraRowCount} actual row(s) are unexpected.`;
      edgeMessage = 'Hidden Edge-Case check failed: returned rows do not match expected content.';
    }

    return {
      passed: false,
      reasonCode,
      standardMessage,
      edgeMessage,
      columnMismatch: null,
      typeMismatch: null,
      firstOrderMismatchIndex: null,
      missingRowCount,
      extraRowCount,
      extraPreviewRows,
      actualPreview,
      previewTruncated,
    };
  }

  // 6. Positional order comparison when orderSensitive: true
  if (orderSensitive) {
    const expectedKeys = expectedCanonicalRows.map(serializeCanonicalRow);
    for (let i = 0; i < expectedKeys.length; i++) {
      if (actualKeys[i] !== expectedKeys[i]) {
        return {
          passed: false,
          reasonCode: 'ORDER_MISMATCH',
          standardMessage: `Rows match as a set, but row order differs starting at row #${i + 1} (check ORDER BY and tie-break rule).`,
          edgeMessage:
            'Hidden Edge-Case check failed: row ordering does not satisfy the required ORDER BY / tie-break rule.',
          columnMismatch: null,
          typeMismatch: null,
          firstOrderMismatchIndex: i,
          missingRowCount: 0,
          extraRowCount: 0,
          extraPreviewRows: [],
          actualPreview,
          previewTruncated,
        };
      }
    }
  }

  return {
    passed: true,
    reasonCode: null,
    standardMessage: 'Matched expected result.',
    edgeMessage: 'Matched hidden Edge-Case checks.',
    columnMismatch: null,
    typeMismatch: null,
    firstOrderMismatchIndex: null,
    missingRowCount: 0,
    extraRowCount: 0,
    extraPreviewRows: [],
    actualPreview,
    previewTruncated,
  };
}

export function compareForStandard(input: CompareInput): StandardDatasetResult {
  const core = compareCore(input);
  const actualColumnNames = input.actualColumns.map((c) => c.name);

  if (core.passed) {
    return {
      dataset: 'standard',
      isHidden: false,
      verdict: 'AC',
      executionTimeMs: input.executionTimeMs,
      actualRowCount: input.actualRows.length,
      expectedRowCount: input.expectedRows.length,
      actualColumns: actualColumnNames,
      actualPreview: core.actualPreview,
      previewTruncated: core.previewTruncated,
      diff: null,
      error: null,
    };
  }

  return {
    dataset: 'standard',
    isHidden: false,
    verdict: 'WA',
    executionTimeMs: input.executionTimeMs,
    actualRowCount: input.actualRows.length,
    expectedRowCount: input.expectedRows.length,
    actualColumns: actualColumnNames,
    actualPreview: core.actualPreview,
    previewTruncated: core.previewTruncated,
    diff: {
      reasonCode: core.reasonCode!,
      message: core.standardMessage,
      columnMismatch: core.columnMismatch,
      typeMismatch: core.typeMismatch,
      orderMismatch:
        core.firstOrderMismatchIndex !== null
          ? { firstMismatchRowIndex: core.firstOrderMismatchIndex }
          : null,
      missingRowCount: core.missingRowCount,
      extraRowCount: core.extraRowCount,
      extraRows: core.extraPreviewRows,
    },
    error: null,
  };
}

/**
 * STRICT NON-LEAKING EDGE BUILDER:
 * - actualPreview is ALWAYS null
 * - previewTruncated is ALWAYS false
 * - NEVER exposes expectedRowCount, missingRowCount, extraRowCount, extraRows, orderMismatch index, or hidden rows.
 */
export function compareForEdge(input: CompareInput): EdgeDatasetResult {
  const core = compareCore(input);
  const actualColumnNames = input.actualColumns.map((c) => c.name);

  if (core.passed) {
    return {
      dataset: 'edge',
      isHidden: true,
      verdict: 'AC',
      executionTimeMs: input.executionTimeMs,
      actualRowCount: input.actualRows.length,
      actualColumns: actualColumnNames,
      actualPreview: null,
      previewTruncated: false,
      diff: null,
      error: null,
    };
  }

  return {
    dataset: 'edge',
    isHidden: true,
    verdict: 'WA',
    executionTimeMs: input.executionTimeMs,
    actualRowCount: input.actualRows.length,
    actualColumns: actualColumnNames,
    actualPreview: null,
    previewTruncated: false,
    diff: {
      reasonCode: core.reasonCode!,
      message: core.edgeMessage,
      columnMismatch: core.columnMismatch,
      typeMismatch: core.typeMismatch,
      hasMissingRows: core.missingRowCount > 0,
      hasExtraRows: core.extraRowCount > 0,
    },
    error: null,
  };
}
