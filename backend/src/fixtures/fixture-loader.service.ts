import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { getRepoRoot } from '../config/env';
import {
  ProblemFixture,
  ProblemsFileV1,
  PublicProblemSummary,
  SchemaMetadata,
} from './fixture-types';

@Injectable()
export class FixtureLoaderService {
  private readonly data: ProblemsFileV1;
  private readonly byId: Map<string, ProblemFixture>;

  constructor() {
    const filePath = path.join(getRepoRoot(), 'fixtures', 'v1', 'problems.v1.json');
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as ProblemsFileV1;

    if (!parsed.fixtureVersion || !Array.isArray(parsed.problems) || !parsed.schema) {
      throw new Error('Invalid fixtures/v1/problems.v1.json structure');
    }

    this.data = parsed;
    this.byId = new Map(parsed.problems.map((p) => [p.id, p]));
  }

  getFixtureVersion(): string {
    return this.data.fixtureVersion;
  }

  getAttribution(): string {
    return this.data.attribution;
  }

  getSchemaMetadata(): SchemaMetadata {
    return this.data.schema;
  }

  listPublicProblems(): PublicProblemSummary[] {
    return this.data.problems.map((p) => ({
      id: p.id,
      code: p.code,
      title: p.title,
      topic: p.topic,
      difficulty: p.difficulty,
      orderSensitive: p.orderSensitive,
      expectedColumns: p.expectedColumns,
    }));
  }

  getProblemById(id: string): ProblemFixture | undefined {
    return this.byId.get(id);
  }
}
