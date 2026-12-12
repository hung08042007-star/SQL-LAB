import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadRuntimeConfig } from './config/env';

async function bootstrap(): Promise<void> {
  const config = loadRuntimeConfig();
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] });

  app.enableCors({
    origin: config.frontendOrigins,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  });

  await app.listen(config.apiPort, config.apiHost);
  console.log(`IT004 Backend API listening on http://${config.apiHost}:${config.apiPort}`);
}

bootstrap().catch((err) => {
  console.error('Failed to start IT004 Backend API:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
