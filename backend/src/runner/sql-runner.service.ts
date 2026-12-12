import { Inject, Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import * as sql from 'mssql';
import { loadRuntimeConfig, RuntimeConfig } from '../config/env';

export const RUNTIME_CONFIG_OVERRIDE = Symbol('RUNTIME_CONFIG_OVERRIDE');
import { GradingErrorDetail } from '../fixtures/fixture-types';
import { QueueTimeoutError, Semaphore } from './semaphore';

export type TargetDataset = 'standard' | 'edge';

export interface ColumnMeta {
  name: string;
  tdsType: string;
}

export interface RawQueryExecutionSuccess {
  ok: true;
  columns: ColumnMeta[];
  rows: unknown[][];
  executionTimeMs: number;
}

export interface RawQueryExecutionFailure {
  ok: false;
  verdict: 'SQL_ERROR' | 'TIMEOUT' | 'SYSTEM_ERROR';
  error: GradingErrorDetail;
  executionTimeMs: number;
}

export type RawQueryExecutionResult = RawQueryExecutionSuccess | RawQueryExecutionFailure;

export interface SqlHealthReport {
  connected: boolean;
  productVersion: string | null;
  edition: string | null;
  standardConnected: boolean;
  edgeConnected: boolean;
  standardDbName: string;
  edgeDbName: string;
}

interface ArrayModeColumnInfo {
  index?: number;
  name?: string;
  type?: { name?: string } | ((...args: unknown[]) => unknown);
}

function extractTdsTypeName(col: ArrayModeColumnInfo): string {
  const t = col.type;
  if (!t) return 'Unknown';
  if (typeof t === 'object' && typeof t.name === 'string') return t.name;
  if (typeof t === 'function' && typeof t.name === 'string' && t.name.length > 0) return t.name;
  return 'Unknown';
}

function isConnectionLevelError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: string };
  if (e.name === 'ConnectionError') return true;
  if (
    e.code === 'ESOCKET' ||
    e.code === 'ECONNREFUSED' ||
    e.code === 'ELOGIN' ||
    e.code === 'ENOTOPEN' ||
    e.code === 'ECONNCLOSED'
  ) {
    return true;
  }
  return false;
}

@Injectable()
export class SqlRunnerService implements OnModuleDestroy {
  private readonly config: RuntimeConfig;
  private readonly semaphore: Semaphore;
  private stdPool: sql.ConnectionPool | null = null;
  private edgePool: sql.ConnectionPool | null = null;

  constructor(
    @Optional() @Inject(RUNTIME_CONFIG_OVERRIDE) configOverride?: Partial<RuntimeConfig>,
  ) {
    this.config = { ...loadRuntimeConfig(), ...configOverride };
    this.semaphore = new Semaphore(this.config.maxConcurrency, this.config.queueTimeoutMs);
  }

  getLimits(): { maxSqlBytes: number; maxOutputRows: number; queryTimeoutMs: number } {
    return {
      maxSqlBytes: this.config.maxSqlBytes,
      maxOutputRows: this.config.maxOutputRows,
      queryTimeoutMs: this.config.queryTimeoutMs,
    };
  }

  private createPoolConfig(dataset: TargetDataset): sql.config {
    const isStd = dataset === 'standard';
    return {
      user: isStd ? this.config.roStdUser : this.config.roEdgeUser,
      password: isStd ? this.config.roStdPassword : this.config.roEdgePassword,
      server: this.config.sqlHost,
      port: isStd ? this.config.sqlPort : (this.config.edgeSqlPort ?? this.config.sqlPort),
      database: isStd ? this.config.stdDb : this.config.edgeDb,
      connectionTimeout: 4000,
      requestTimeout: this.config.queryTimeoutMs,
      pool: {
        max: this.config.maxConcurrency,
        min: 0,
        idleTimeoutMillis: 30000,
      },
      options: {
        encrypt: false,
        trustServerCertificate: true,
        useUTC: true,
      },
    };
  }

  private async getPool(dataset: TargetDataset): Promise<sql.ConnectionPool> {
    const existing = dataset === 'standard' ? this.stdPool : this.edgePool;
    if (existing && existing.connected) {
      return existing;
    }

    if (existing) {
      try {
        await existing.close();
      } catch {
        // ignore close failure on broken pool
      }
      if (dataset === 'standard') this.stdPool = null;
      else this.edgePool = null;
    }

    const pool = new sql.ConnectionPool(this.createPoolConfig(dataset));
    await pool.connect();
    if (dataset === 'standard') this.stdPool = pool;
    else this.edgePool = pool;
    return pool;
  }

  /**
   * Executes a single read-only SELECT query on the isolated database pool
   * with SET DATEFORMAT DMY, LOCK_TIMEOUT, ROWCOUNT cap, and arrayRowMode = true.
   */
  async executeSelect(dataset: TargetDataset, studentSql: string): Promise<RawQueryExecutionResult> {
    const started = Date.now();
    let release: (() => void) | null = null;

    try {
      release = await this.semaphore.acquire();
    } catch (err) {
      if (err instanceof QueueTimeoutError) {
        return {
          ok: false,
          verdict: 'SYSTEM_ERROR',
          error: { code: 'QUEUE_TIMEOUT', message: err.message },
          executionTimeMs: Date.now() - started,
        };
      }
      return {
        ok: false,
        verdict: 'SYSTEM_ERROR',
        error: { code: 'INTERNAL_ERROR', message: 'Failed to acquire execution slot.' },
        executionTimeMs: Date.now() - started,
      };
    }

    try {
      const pool = await this.getPool(dataset);
      const req = pool.request();
      req.arrayRowMode = true;

      // Single-line prolog ending with ;\n so CTEs starting with WITH execute cleanly
      // and student SQL line numbers map via (sqlLine - 1).
      const prolog = `SET DATEFORMAT DMY; SET LOCK_TIMEOUT ${this.config.lockTimeoutMs}; SET ROWCOUNT ${this.config.maxOutputRows + 1};\n`;
      const result = await req.query(prolog + studentSql);
      const executionTimeMs = Date.now() - started;

      const recordsets = (result.recordsets ?? []) as unknown[][][];
      if (recordsets.length !== 1) {
        return {
          ok: false,
          verdict: 'SQL_ERROR',
          error: {
            code: 'MULTIPLE_RESULTSETS_NOT_ALLOWED',
            message: `Expected exactly 1 result set, but query returned ${recordsets.length}.`,
          },
          executionTimeMs,
        };
      }

      const rows = recordsets[0];
      if (rows.length > this.config.maxOutputRows) {
        return {
          ok: false,
          verdict: 'SQL_ERROR',
          error: {
            code: 'OUTPUT_LIMIT_EXCEEDED',
            message: `Query output exceeded the maximum limit of ${this.config.maxOutputRows} rows.`,
          },
          executionTimeMs,
        };
      }

      const arrayResult = result as unknown as { columns?: ArrayModeColumnInfo[][] };
      const rawColumns = arrayResult.columns?.[0] ?? [];
      const columns: ColumnMeta[] = rawColumns.map((c) => ({
        name: typeof c.name === 'string' ? c.name : '',
        tdsType: extractTdsTypeName(c),
      }));

      return {
        ok: true,
        columns,
        rows,
        executionTimeMs,
      };
    } catch (err: unknown) {
      const executionTimeMs = Date.now() - started;
      if (isConnectionLevelError(err)) {
        return {
          ok: false,
          verdict: 'SYSTEM_ERROR',
          error: {
            code: 'DB_UNAVAILABLE',
            message: 'SQL Server sandbox is currently unreachable.',
          },
          executionTimeMs,
        };
      }

      const reqErr = err as {
        code?: string;
        number?: number;
        lineNumber?: number;
        message?: string;
        originalError?: { info?: { number?: number; lineNumber?: number; message?: string } };
      };

      const sqlNumber = reqErr.number ?? reqErr.originalError?.info?.number;
      const rawLine = reqErr.lineNumber ?? reqErr.originalError?.info?.lineNumber;
      const adjustedLine = typeof rawLine === 'number' && rawLine > 1 ? rawLine - 1 : rawLine;

      if (reqErr.code === 'ETIMEOUT' || sqlNumber === 1222) {
        return {
          ok: false,
          verdict: 'TIMEOUT',
          error: {
            code: 'QUERY_TIMEOUT',
            message: `Query exceeded the ${this.config.queryTimeoutMs}ms execution timeout.`,
            sqlNumber,
          },
          executionTimeMs,
        };
      }

      return {
        ok: false,
        verdict: 'SQL_ERROR',
        error: {
          code: 'SQL_EXECUTION_ERROR',
          message: reqErr.originalError?.info?.message ?? reqErr.message ?? 'SQL execution failed.',
          sqlNumber,
          lineNumber: adjustedLine,
        },
        executionTimeMs,
      };
    } finally {
      if (release) release();
    }
  }

  /**
   * Fetches public Standard sample rows for a whitelisted QLBH table (using it004_ro_std).
   */
  async fetchStandardTableSample(
    tableName: string,
    pkColumns: string[],
    limit = 20,
  ): Promise<Array<Record<string, string | number | boolean | null>>> {
    const safeTable = `[dbo].[${tableName.replace(/\]/g, ']]')}]`;
    const orderBy = pkColumns.map((c) => `[${c.replace(/\]/g, ']]')}] ASC`).join(', ');
    const pool = await this.getPool('standard');
    const res = await pool.request().query(`SELECT TOP (${limit}) * FROM ${safeTable} ORDER BY ${orderBy}`);

    return (res.recordset ?? []).map((row: Record<string, unknown>) => {
      const out: Record<string, string | number | boolean | null> = {};
      for (const [k, v] of Object.entries(row)) {
        if (v === null || v === undefined) {
          out[k] = null;
        } else if (v instanceof Date) {
          const yyyy = String(v.getUTCFullYear()).padStart(4, '0');
          const mm = String(v.getUTCMonth() + 1).padStart(2, '0');
          const dd = String(v.getUTCDate()).padStart(2, '0');
          const hh = v.getUTCHours();
          const mi = v.getUTCMinutes();
          const ss = v.getUTCSeconds();
          out[k] =
            hh === 0 && mi === 0 && ss === 0
              ? `${yyyy}-${mm}-${dd}`
              : `${yyyy}-${mm}-${dd}T${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(ss).padStart(2, '0')}.000`;
        } else if (typeof v === 'string') {
          out[k] = v.replace(/ +$/, '');
        } else if (typeof v === 'number' || typeof v === 'boolean') {
          out[k] = v;
        } else {
          out[k] = String(v);
        }
      }
      return out;
    });
  }

  async checkHealth(): Promise<SqlHealthReport> {
    let standardConnected = false;
    let edgeConnected = false;
    let productVersion: string | null = null;
    let edition: string | null = null;

    try {
      const stdPool = await this.getPool('standard');
      const res = await stdPool
        .request()
        .query(
          "SELECT SERVERPROPERTY('ProductVersion') AS productVersion, SERVERPROPERTY('Edition') AS edition",
        );
      standardConnected = true;
      productVersion = String(res.recordset?.[0]?.productVersion ?? '');
      edition = String(res.recordset?.[0]?.edition ?? '');
    } catch {
      standardConnected = false;
    }

    try {
      const edgePool = await this.getPool('edge');
      await edgePool.request().query('SELECT 1 AS ok');
      edgeConnected = true;
    } catch {
      edgeConnected = false;
    }

    return {
      connected: standardConnected && edgeConnected,
      productVersion,
      edition,
      standardConnected,
      edgeConnected,
      standardDbName: this.config.stdDb,
      edgeDbName: this.config.edgeDb,
    };
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([
      this.stdPool?.close().catch(() => undefined),
      this.edgePool?.close().catch(() => undefined),
    ]);
    this.stdPool = null;
    this.edgePool = null;
  }
}
