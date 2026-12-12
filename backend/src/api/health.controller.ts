import { Controller, Get, HttpStatus, Inject, Res } from '@nestjs/common';
import type { Response } from 'express';
import { SqlRunnerService } from '../runner/sql-runner.service';

@Controller('api/health')
export class HealthController {
  constructor(@Inject(SqlRunnerService) private readonly runner: SqlRunnerService) {}

  @Get()
  async getHealth(@Res() res: Response): Promise<void> {
    const report = await this.runner.checkHealth();
    const statusCode = report.connected ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
    res.status(statusCode).json({
      status: report.connected ? 'ok' : 'degraded',
      sqlServer: {
        connected: report.connected,
        productVersion: report.productVersion,
        edition: report.edition,
      },
      databases: {
        standard: { name: report.standardDbName, connected: report.standardConnected },
        edge: { name: report.edgeDbName, connected: report.edgeConnected },
      },
    });
  }
}
