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

export interface SchemaTableMetadata {
  name: string;
  pkColumns: string[];
  columns: SchemaColumnMetadata[];
}

export interface SchemaMetadata {
  name: string;
  tables: SchemaTableMetadata[];
}

export interface ProblemOracleData {
  standard: {
    expectedRows: PrimitiveCell[][];
  };
  edge: {
    expectedRows: PrimitiveCell[][];
  };
}

export interface ProblemFixture {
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
  oracles: ProblemOracleData;
}

export interface ProblemsFileV1 {
  fixtureVersion: string;
  attribution: string;
  schema: SchemaMetadata;
  problems: ProblemFixture[];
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

export interface PublicSchemaTableWithSamples {
  name: string;
  columns: SchemaColumnMetadata[];
  sampleRows: Array<Record<string, PrimitiveCell>>;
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

export interface StandardDiffDetail {
  reasonCode: DiffReasonCode;
  message: string;
  columnMismatch: ColumnMismatchDetail | null;
  typeMismatch: TypeMismatchDetail | null;
  orderMismatch: OrderMismatchDetail | null;
  missingRowCount: number;
  extraRowCount: number;
  extraRows: PrimitiveCell[][];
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
  diff: StandardDiffDetail | null;
  error: GradingErrorDetail | null;
}

export interface EdgeDiffDetail {
  reasonCode: DiffReasonCode;
  message: string;
  columnMismatch: ColumnMismatchDetail | null;
  typeMismatch: TypeMismatchDetail | null;
  hasMissingRows: boolean;
  hasExtraRows: boolean;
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
  diff: EdgeDiffDetail | null;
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
