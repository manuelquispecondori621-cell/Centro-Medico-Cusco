import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { API_PREFIX } from '@clinica/shared';
import type { ApiEnv } from '@clinica/validations';
import { configureNestApp } from './app.bootstrap';
import { AppModule } from './app.module';
import { StructuredLoggerService } from './common/logger/structured-logger.service';

async function bootstrap(): Promise<void> {
  const logger = new StructuredLoggerService();
  const app = await NestFactory.create(AppModule, { logger });

  configureNestApp(app);

  const configService = app.get(ConfigService<ApiEnv, true>);
  const host = configService.get('API_HOST', { infer: true });
  const port = configService.get('API_PORT', { infer: true });

  await app.listen(port, host);
  logger.log(`API clínica escuchando en http://${host}:${port}/${API_PREFIX}`, 'Bootstrap');
}

void bootstrap();
