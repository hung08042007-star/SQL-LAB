import { Module } from '@nestjs/common';
import { HealthController } from './api/health.controller';
import { ProblemsController } from './api/problems.controller';
import { FixtureLoaderService } from './fixtures/fixture-loader.service';
import { GradingService } from './grader/grading.service';
import { SqlRunnerService } from './runner/sql-runner.service';

@Module({
  controllers: [HealthController, ProblemsController],
  providers: [FixtureLoaderService, SqlRunnerService, GradingService],
})
export class AppModule {}
