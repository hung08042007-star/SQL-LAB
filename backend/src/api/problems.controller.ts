import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Inject,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { FixtureLoaderService } from '../fixtures/fixture-loader.service';
import { PublicProblemDetail } from '../fixtures/fixture-types';
import { GradingService } from '../grader/grading.service';
import { SqlRunnerService } from '../runner/sql-runner.service';

interface SubmitRequestBody {
  problemId?: unknown;
  sql?: unknown;
}

@Controller('api')
export class ProblemsController {
  constructor(
    @Inject(FixtureLoaderService) private readonly fixtures: FixtureLoaderService,
    @Inject(SqlRunnerService) private readonly runner: SqlRunnerService,
    @Inject(GradingService) private readonly grader: GradingService,
  ) {}

  @Get('problems')
  listProblems() {
    return {
      fixtureVersion: this.fixtures.getFixtureVersion(),
      attribution: this.fixtures.getAttribution(),
      problems: this.fixtures.listPublicProblems(),
    };
  }

  @Get('problems/:id')
  async getProblemDetail(@Param('id') id: string, @Res() res: Response): Promise<void> {
    const problem = this.fixtures.getProblemById(id);
    if (!problem) {
      res.status(HttpStatus.NOT_FOUND).json({
        error: 'PROBLEM_NOT_FOUND',
        message: `Problem "${id}" does not exist.`,
      });
      return;
    }

    const schemaMeta = this.fixtures.getSchemaMetadata();
    try {
      const tables = await Promise.all(
        schemaMeta.tables.map(async (t) => ({
          name: t.name,
          columns: t.columns,
          sampleRows: await this.runner.fetchStandardTableSample(t.name, t.pkColumns, 20),
        })),
      );

      const detail: PublicProblemDetail = {
        id: problem.id,
        code: problem.code,
        title: problem.title,
        topic: problem.topic,
        difficulty: problem.difficulty,
        descriptionMd: problem.descriptionMd,
        orderSensitive: problem.orderSensitive,
        orderRule: problem.orderRule,
        expectedColumns: problem.expectedColumns,
        starterSql: problem.starterSql,
        schema: {
          name: schemaMeta.name,
          tables,
        },
      };

      res.status(HttpStatus.OK).json(detail);
    } catch {
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        error: 'DB_UNAVAILABLE',
        message: 'Unable to load Standard dataset preview from SQL Server.',
      });
    }
  }

  @Post('submissions')
  async submit(@Body() body: SubmitRequestBody, @Res() res: Response): Promise<void> {
    if (!body || typeof body.problemId !== 'string' || body.problemId.trim().length === 0) {
      res.status(HttpStatus.BAD_REQUEST).json({
        error: 'INVALID_INPUT',
        message: 'Field "problemId" must be a non-empty string.',
      });
      return;
    }

    const problem = this.fixtures.getProblemById(body.problemId.trim());
    if (!problem) {
      res.status(HttpStatus.NOT_FOUND).json({
        error: 'PROBLEM_NOT_FOUND',
        message: `Problem "${body.problemId}" does not exist.`,
      });
      return;
    }

    if (typeof body.sql !== 'string' || body.sql.trim().length === 0) {
      res.status(HttpStatus.BAD_REQUEST).json({
        error: 'INVALID_INPUT',
        message: 'Field "sql" must be a non-empty string.',
      });
      return;
    }

    const { maxSqlBytes } = this.runner.getLimits();
    if (Buffer.byteLength(body.sql, 'utf8') > maxSqlBytes) {
      res.status(HttpStatus.BAD_REQUEST).json({
        error: 'INVALID_INPUT',
        message: `Field "sql" exceeds maximum allowed size of ${maxSqlBytes} bytes.`,
      });
      return;
    }

    const result = await this.grader.gradeSubmission(problem, body.sql);
    const statusCode =
      result.verdict === 'SYSTEM_ERROR' ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.OK;
    res.status(statusCode).json(result);
  }
}
