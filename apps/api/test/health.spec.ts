import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { API_PREFIX, REQUEST_ID_HEADER } from '@clinica/shared';
import { livenessResponseSchema, readinessResponseSchema } from '@clinica/validations';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/database/prisma.service';
import { MinioStorageService } from '../src/core/storage/minio-storage.service';

describe('API Health Endpoints (Integration)', () => {
  let app: INestApplication;
  const mockPrisma = {
    checkHealth: jest.fn(),
    onModuleDestroy: jest.fn(),
  };
  const mockStorage = {
    checkHealth: jest.fn(),
  };

  beforeAll(async () => {
    process.env['NODE_ENV'] = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(MinioStorageService)
      .useValue(mockStorage)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_PREFIX);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health/live returns 200 with request id', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);

    expect(response.headers[REQUEST_ID_HEADER]).toBeDefined();
    const parsed = livenessResponseSchema.safeParse(response.body);
    expect(parsed.success).toBe(true);
  });

  it('GET /api/v1/health/ready returns 200 when PostgreSQL and MinIO are up', async () => {
    mockPrisma.checkHealth.mockResolvedValue({ status: 'up', latencyMs: 3 });
    mockStorage.checkHealth.mockResolvedValue({ status: 'up', latencyMs: 4 });

    const response = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    const parsed = readinessResponseSchema.safeParse(response.body);

    expect(parsed.success).toBe(true);
    expect(response.body.status).toBe('ready');
  });

  it('GET /api/v1/health/ready returns 503 when a dependency is down', async () => {
    mockPrisma.checkHealth.mockResolvedValue({
      status: 'down',
      latencyMs: 5,
      message: 'PostgreSQL no disponible',
    });
    mockStorage.checkHealth.mockResolvedValue({ status: 'up', latencyMs: 2 });

    const response = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    const parsed = readinessResponseSchema.safeParse(response.body);

    expect(parsed.success).toBe(true);
    expect(response.body.status).toBe('not_ready');
    expect(response.body.dependencies.database.status).toBe('down');
  });
});
