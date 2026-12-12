export type CanonicalColumnType = 'decimal' | 'datetime' | 'string' | 'boolean';
export type PrimitiveCell = string | number | boolean | null;

export interface ExpectedColumnSpec {
  name: string;
  type: CanonicalColumnType;
}

export interface SchemaColumnMetadata {
  name: string;
  sqlType: string;
  pk: boolean;
  nullable: boolean;
  fk: string | null;
}

export interface PublicSchemaTableWithSamples {
  name: string;
  columns: SchemaColumnMetadata[];
  sampleRows: Array<Record<string, PrimitiveCell>>;
}

export interface PublicProblemSummary {
  id: string;
  code: string;
  title: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  orderSensitive: boolean;
  expectedColumns: ExpectedColumnSpec[];
}

export interface ProblemListResponse {
  fixtureVersion: string;
  attribution: string;
  problems: PublicProblemSummary[];
}

export interface PublicProblemDetail {
  id: string;
  code: string;
  title: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  descriptionMd: string;
  orderSensitive: boolean;
  orderRule: string | null;
  expectedColumns: ExpectedColumnSpec[];
  starterSql: string;
  schema: {
    name: string;
    tables: PublicSchemaTableWithSamples[];
  };
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  sqlServer: {
    connected: boolean;
    productVersion: string | null;
    edition: string | null;
  };
  databases: {
    standard: { name: string; connected: boolean };
    edge: { name: string; connected: boolean };
  };
}

export type OverallVerdict = 'AC' | 'WA' | 'SQL_ERROR' | 'TIMEOUT' | 'SYSTEM_ERROR';
export type DatasetVerdict = OverallVerdict | 'SKIPPED';

export type DiffReasonCode =
  | 'COLUMN_COUNT_MISMATCH'
  | 'COLUMN_NAME_MISMATCH'
  | 'TYPE_MISMATCH'
  | 'ROW_COUNT_MISMATCH'
  | 'DUPLICATE_MISMATCH'
  | 'ORDER_MISMATCH'
  | 'CONTENT_MISMATCH';

export interface ColumnMismatchDetail {
  expectedCount: number;
  actualCount: number;
  expectedNames: string[];
  actualNames: string[];
}

export interface TypeMismatchDetail {
  columnIndex: number;
  columnName: string;
  expectedType: CanonicalColumnType;
  actualType: CanonicalColumnType;
}

export interface OrderMismatchDetail {
  firstMismatchRowIndex: number;
}

export interface GradingErrorDetail {
  code: string;
  message: string;
  sqlNumber?: number;
  lineNumber?: number;
}

export interface StandardDatasetResult {
  dataset: 'standard';
  isHidden: false;
  verdict: DatasetVerdict;
  executionTimeMs: number;
  actualRowCount: number | null;
  expectedRowCount: number | null;
  actualColumns: string[] | null;
  actualPreview: PrimitiveCell[][] | null;
  previewTruncated: boolean;
  diff: {
    reasonCode: DiffReasonCode;
    message: string;
    columnMismatch: ColumnMismatchDetail | null;
    typeMismatch: TypeMismatchDetail | null;
    orderMismatch: OrderMismatchDetail | null;
    missingRowCount: number;
    extraRowCount: number;
    extraRows: PrimitiveCell[][];
  } | null;
  error: GradingErrorDetail | null;
}

export interface EdgeDatasetResult {
  dataset: 'edge';
  isHidden: true;
  verdict: DatasetVerdict;
  executionTimeMs: number;
  actualRowCount: number | null;
  actualColumns: string[] | null;
  actualPreview: null;
  previewTruncated: false;
  diff: {
    reasonCode: DiffReasonCode;
    message: string;
    columnMismatch: ColumnMismatchDetail | null;
    typeMismatch: TypeMismatchDetail | null;
    hasMissingRows: boolean;
    hasExtraRows: boolean;
  } | null;
  error: GradingErrorDetail | null;
}

export interface SubmissionResponse {
  problemId: string;
  verdict: OverallVerdict;
  summary: string;
  executionTimeMs: number;
  datasets: {
    standard: StandardDatasetResult;
    edge: EdgeDatasetResult;
  };
}
