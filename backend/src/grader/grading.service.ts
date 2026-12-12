import { Inject, Injectable } from '@nestjs/common';
import {
  EdgeDatasetResult,
  GradingErrorDetail,
  OverallVerdict,
  ProblemFixture,
  StandardDatasetResult,
  SubmissionResponse,
} from '../fixtures/fixture-types';
import { validateSingleSelectSql } from '../runner/sql-guard';
import { SqlRunnerService } from '../runner/sql-runner.service';
import { compareForEdge, compareForStandard } from './result-comparator';

function skippedEdgeResult(): EdgeDatasetResult {
  return {
    dataset: 'edge',
    isHidden: true,
    verdict: 'SKIPPED',
    executionTimeMs: 0,
    actualRowCount: null,
    actualColumns: null,
    actualPreview: null,
    previewTruncated: false,
    diff: null,
    error: null,
  };
}

function errorStandardResult(
  verdict: 'SQL_ERROR' | 'TIMEOUT' | 'SYSTEM_ERROR',
  error: GradingErrorDetail,
  executionTimeMs: number,
): StandardDatasetResult {
  return {
    dataset: 'standard',
    isHidden: false,
    verdict,
    executionTimeMs,
    actualRowCount: null,
    expectedRowCount: null,
    actualColumns: null,
    actualPreview: null,
    previewTruncated: false,
    diff: null,
    error,
  };
}

function sanitizeEdgeError(
  verdict: 'SQL_ERROR' | 'TIMEOUT' | 'SYSTEM_ERROR',
  error: GradingErrorDetail,
): GradingErrorDetail {
  if (verdict === 'TIMEOUT') {
    return {
      code: error.code,
      message: 'Query exceeded execution timeout on hidden Edge-Case dataset.',
    };
  }
  if (verdict === 'SYSTEM_ERROR') {
    return {
      code: error.code,
      message: 'SQL Server sandbox infrastructure error while running hidden Edge-Case dataset.',
    };
  }
  return {
    code: error.code,
    message:
      'Query raised a runtime SQL error on the hidden Edge-Case dataset (raw details hidden to prevent data leakage).',
  };
}

function errorEdgeResult(
  verdict: 'SQL_ERROR' | 'TIMEOUT' | 'SYSTEM_ERROR',
  error: GradingErrorDetail,
  executionTimeMs: number,
): EdgeDatasetResult {
  return {
    dataset: 'edge',
    isHidden: true,
    verdict,
    executionTimeMs,
    actualRowCount: null,
    actualColumns: null,
    actualPreview: null,
    previewTruncated: false,
    diff: null,
    error: sanitizeEdgeError(verdict, error),
  };
}

@Injectable()
export class GradingService {
  constructor(@Inject(SqlRunnerService) private readonly runner: SqlRunnerService) {}

  async gradeSubmission(problem: ProblemFixture, sqlText: string): Promise<SubmissionResponse> {
    const started = Date.now();

    // 1. Pre-execution token-level single-SELECT UX guard
    const guard = validateSingleSelectSql(sqlText);
    if (!guard.ok) {
      const error: GradingErrorDetail = {
        code: guard.code ?? 'SINGLE_SELECT_REQUIRED',
        message: guard.message ?? 'Only a single SELECT query is allowed.',
      };
      return {
        problemId: problem.id,
        verdict: 'SQL_ERROR',
        summary: error.message,
        executionTimeMs: Date.now() - started,
        datasets: {
          standard: errorStandardResult('SQL_ERROR', error, 0),
          edge: skippedEdgeResult(),
        },
      };
    }

    // 2. Execute on Standard DB (it004_ro_std -> IT004_QLBH_STD)
    const stdExec = await this.runner.executeSelect('standard', sqlText);
    if (!stdExec.ok) {
      // Short-circuit Edge as SKIPPED on SQL_ERROR / TIMEOUT / SYSTEM_ERROR
      const summary =
        stdExec.verdict === 'TIMEOUT'
          ? 'Query timed out on Standard dataset (Edge-Case check skipped).'
          : stdExec.verdict === 'SYSTEM_ERROR'
            ? 'SQL Server sandbox error while running Standard dataset.'
            : `SQL error on Standard dataset: ${stdExec.error.message}`;

      return {
        problemId: problem.id,
        verdict: stdExec.verdict,
        summary,
        executionTimeMs: Date.now() - started,
        datasets: {
          standard: errorStandardResult(stdExec.verdict, stdExec.error, stdExec.executionTimeMs),
          edge: skippedEdgeResult(),
        },
      };
    }

    const standardResult = compareForStandard({
      expectedColumns: problem.expectedColumns,
      expectedRows: problem.oracles.standard.expectedRows,
      orderSensitive: problem.orderSensitive,
      actualColumns: stdExec.columns,
      actualRows: stdExec.rows,
      executionTimeMs: stdExec.executionTimeMs,
    });

    // 3. Always run Edge DB (it004_ro_edge -> IT004_QLBH_EDGE) when Standard returned AC or WA
    const edgeExec = await this.runner.executeSelect('edge', sqlText);
    const edgeResult: EdgeDatasetResult = edgeExec.ok
      ? compareForEdge({
          expectedColumns: problem.expectedColumns,
          expectedRows: problem.oracles.edge.expectedRows,
          orderSensitive: problem.orderSensitive,
          actualColumns: edgeExec.columns,
          actualRows: edgeExec.rows,
          executionTimeMs: edgeExec.executionTimeMs,
        })
      : errorEdgeResult(edgeExec.verdict, edgeExec.error, edgeExec.executionTimeMs);

    // 4. Aggregate overall verdict (strict precedence: SYSTEM_ERROR > TIMEOUT > SQL_ERROR > AC > WA)
    let verdict: OverallVerdict;
    let summary: string;

    if (standardResult.verdict === 'SYSTEM_ERROR' || edgeResult.verdict === 'SYSTEM_ERROR') {
      verdict = 'SYSTEM_ERROR';
      summary = 'SQL Server sandbox infrastructure error.';
    } else if (standardResult.verdict === 'TIMEOUT' || edgeResult.verdict === 'TIMEOUT') {
      verdict = 'TIMEOUT';
      summary = 'Query exceeded execution timeout.';
    } else if (standardResult.verdict === 'SQL_ERROR' || edgeResult.verdict === 'SQL_ERROR') {
      verdict = 'SQL_ERROR';
      summary =
        standardResult.verdict === 'SQL_ERROR'
          ? (standardResult.error?.message ?? 'SQL execution error on Standard dataset.')
          : 'Query raised a runtime SQL error on the hidden Edge-Case dataset.';
    } else if (standardResult.verdict === 'AC' && edgeResult.verdict === 'AC') {
      verdict = 'AC';
      summary = 'Accepted: passed both Standard and hidden Edge-Case datasets.';
    } else if (standardResult.verdict === 'AC' && edgeResult.verdict === 'WA') {
      verdict = 'WA';
      summary = 'Passed Standard dataset, failed hidden Edge-Case dataset.';
    } else if (standardResult.verdict === 'WA' && edgeResult.verdict === 'AC') {
      verdict = 'WA';
      summary = 'Failed Standard dataset, passed hidden Edge-Case dataset.';
    } else {
      verdict = 'WA';
      summary = 'Wrong Answer: failed both Standard and hidden Edge-Case datasets.';
    }

    return {
      problemId: problem.id,
      verdict,
      summary,
      executionTimeMs: Date.now() - started,
      datasets: {
        standard: standardResult,
        edge: edgeResult,
      },
    };
  }
}
