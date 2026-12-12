import { CanonicalColumnType, PrimitiveCell } from '../fixtures/fixture-types';

export type CanonicalCell =
  | { kind: 'null' }
  | { kind: 'decimal'; canonical: string }
  | { kind: 'datetime'; canonical: string }
  | { kind: 'string'; canonical: string }
  | { kind: 'boolean'; canonical: 'true' | 'false' };

const DECIMAL_TDS_TYPES = new Set([
  'int',
  'bigint',
  'smallint',
  'tinyint',
  'decimal',
  'numeric',
  'money',
  'smallmoney',
  'float',
  'real',
  'intn',
  'decimaln',
  'numericn',
  'moneyn',
  'fltn',
]);

const DATETIME_TDS_TYPES = new Set([
  'date',
  'smalldatetime',
  'datetime',
  'datetime2',
  'datetimeoffset',
  'datetimen',
  'daten',
]);

const STRING_TDS_TYPES = new Set([
  'char',
  'nchar',
  'varchar',
  'nvarchar',
  'text',
  'ntext',
  'uniqueidentifier',
  'xml',
]);

const BOOLEAN_TDS_TYPES = new Set(['bit', 'bitn']);

export function mapTdsTypeToCanonical(tdsTypeName: string): CanonicalColumnType | null {
  const key = tdsTypeName.trim().toLowerCase();
  if (DECIMAL_TDS_TYPES.has(key)) return 'decimal';
  if (DATETIME_TDS_TYPES.has(key)) return 'datetime';
  if (STRING_TDS_TYPES.has(key)) return 'string';
  if (BOOLEAN_TDS_TYPES.has(key)) return 'boolean';
  return null;
}

/**
 * Exact string-based decimal canonicalizer (no IEEE-754 precision loss for BigInt strings,
 * handles scientific notation like "1e-7" / "1.5e+6", normalizes "-0" and "0.00" to "0").
 */
export function normalizeDecimalString(input: string | number): string {
  let raw: string;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      throw new Error(`Non-finite numeric value: ${String(input)}`);
    }
    raw = String(input);
  } else {
    raw = input.trim();
  }

  const match = /^([+-])?(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(raw);
  if (!match) {
    throw new Error(`Invalid decimal value: ${raw}`);
  }

  const sign = match[1] === '-' ? '-' : '';
  let intPart = match[2];
  let fracPart = match[3] ?? '';
  const exp = match[4] ? Number.parseInt(match[4], 10) : 0;

  if (exp !== 0) {
    const digits = intPart + fracPart;
    const newPoint = intPart.length + exp;
    if (newPoint <= 0) {
      intPart = '0';
      fracPart = '0'.repeat(-newPoint) + digits;
    } else if (newPoint >= digits.length) {
      intPart = digits + '0'.repeat(newPoint - digits.length);
      fracPart = '';
    } else {
      intPart = digits.slice(0, newPoint);
      fracPart = digits.slice(newPoint);
    }
  }

  intPart = intPart.replace(/^0+(?=\d)/, '');
  fracPart = fracPart.replace(/0+$/, '');

  const isZero = /^0+$/.test(intPart) && fracPart.length === 0;
  if (isZero) {
    return '0';
  }

  return fracPart.length > 0 ? `${sign}${intPart}.${fracPart}` : `${sign}${intPart}`;
}

export function normalizeDateToCanonical(value: Date | string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error('Invalid Date value');
    }
    const yyyy = String(value.getUTCFullYear()).padStart(4, '0');
    const mm = String(value.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(value.getUTCDate()).padStart(2, '0');
    const hh = String(value.getUTCHours()).padStart(2, '0');
    const mi = String(value.getUTCMinutes()).padStart(2, '0');
    const ss = String(value.getUTCSeconds()).padStart(2, '0');
    const ms = String(value.getUTCMilliseconds()).padStart(3, '0');
    return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}.${ms}`;
  }

  const trimmed = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    return `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}T00:00:00.000`;
  }

  const isoFull =
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(?:Z)?$/i.exec(trimmed);
  if (isoFull) {
    const ss = isoFull[6] ?? '00';
    const ms = (isoFull[7] ?? '000').padEnd(3, '0');
    return `${isoFull[1]}-${isoFull[2]}-${isoFull[3]}T${isoFull[4]}:${isoFull[5]}:${ss}.${ms}`;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid datetime literal: ${trimmed}`);
  }
  return normalizeDateToCanonical(parsed);
}

export function normalizeString(value: string): string {
  // Right-trim trailing ASCII spaces only (aligns SQL Server CHAR(N) padding with VARCHAR)
  return value.replace(/ +$/, '');
}

/**
 * Normalizes a runtime cell using TDS column metadata (NOT JS typeof alone).
 */
export function normalizeRuntimeCell(
  value: unknown,
  tdsTypeName: string,
): { cell: CanonicalCell; detectedType: CanonicalColumnType | null } {
  if (value === null || value === undefined) {
    return { cell: { kind: 'null' }, detectedType: null };
  }

  const mapped = mapTdsTypeToCanonical(tdsTypeName);

  if (mapped === 'decimal') {
    if (typeof value === 'number' || typeof value === 'string') {
      return {
        cell: { kind: 'decimal', canonical: normalizeDecimalString(value) },
        detectedType: 'decimal',
      };
    }
    return {
      cell: { kind: 'decimal', canonical: normalizeDecimalString(String(value)) },
      detectedType: 'decimal',
    };
  }

  if (mapped === 'datetime') {
    if (value instanceof Date || typeof value === 'string') {
      return {
        cell: { kind: 'datetime', canonical: normalizeDateToCanonical(value) },
        detectedType: 'datetime',
      };
    }
    return {
      cell: { kind: 'datetime', canonical: normalizeDateToCanonical(String(value)) },
      detectedType: 'datetime',
    };
  }

  if (mapped === 'boolean') {
    const b = typeof value === 'boolean' ? value : Boolean(Number(value));
    return {
      cell: { kind: 'boolean', canonical: b ? 'true' : 'false' },
      detectedType: 'boolean',
    };
  }

  if (mapped === 'string') {
    return {
      cell: { kind: 'string', canonical: normalizeString(String(value)) },
      detectedType: 'string',
    };
  }

  // Fallback only if TDS type name was unknown
  if (value instanceof Date) {
    return {
      cell: { kind: 'datetime', canonical: normalizeDateToCanonical(value) },
      detectedType: 'datetime',
    };
  }
  if (typeof value === 'boolean') {
    return {
      cell: { kind: 'boolean', canonical: value ? 'true' : 'false' },
      detectedType: 'boolean',
    };
  }
  if (typeof value === 'number') {
    return {
      cell: { kind: 'decimal', canonical: normalizeDecimalString(value) },
      detectedType: 'decimal',
    };
  }
  return {
    cell: { kind: 'string', canonical: normalizeString(String(value)) },
    detectedType: 'string',
  };
}

/**
 * Normalizes a hand-verified oracle cell according to its declared ExpectedColumnSpec type.
 */
export function normalizeExpectedCell(
  value: PrimitiveCell,
  expectedType: CanonicalColumnType,
): CanonicalCell {
  if (value === null || value === undefined) {
    return { kind: 'null' };
  }
  switch (expectedType) {
    case 'decimal':
      return { kind: 'decimal', canonical: normalizeDecimalString(value as string | number) };
    case 'datetime':
      return { kind: 'datetime', canonical: normalizeDateToCanonical(String(value)) };
    case 'boolean':
      return { kind: 'boolean', canonical: Boolean(value) ? 'true' : 'false' };
    case 'string':
      return { kind: 'string', canonical: normalizeString(String(value)) };
  }
}

export function formatCellForPreview(value: unknown, tdsTypeName: string): PrimitiveCell {
  if (value === null || value === undefined) return null;
  const mapped = mapTdsTypeToCanonical(tdsTypeName);
  if (mapped === 'datetime' && (value instanceof Date || typeof value === 'string')) {
    const iso = normalizeDateToCanonical(value);
    return iso.endsWith('T00:00:00.000') ? iso.slice(0, 10) : iso;
  }
  if (mapped === 'string') {
    return normalizeString(String(value));
  }
  if (mapped === 'boolean') {
    return typeof value === 'boolean' ? value : Boolean(Number(value));
  }
  if (mapped === 'decimal') {
    if (typeof value === 'number') return value;
    return normalizeDecimalString(String(value));
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return String(value);
}

export function serializeCanonicalRow(row: CanonicalCell[]): string {
  return JSON.stringify(row);
}
