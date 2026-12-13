import { Injectable } from '@nestjs/common';
import { SYSTEM_TIMEZONE, type LivenessResponse, type ReadinessResponse } from '@clinica/shared';
import { PrismaService } from '../../core/database/prisma.service';
import { MinioStorageService } from '../../core/storage/minio-storage.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MinioStorageService,
  ) {}

  getLiveness(): LivenessResponse {
    return {
      status: 'ok',
      service: '@clinica/api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      timezone: process.env['TZ'] ?? SYSTEM_TIMEZONE,
    };
  }

  async getReadiness(): Promise<ReadinessResponse> {
    const [database, storage] = await Promise.all([
      this.prisma.checkHealth(),
      this.storage.checkHealth(),
    ]);

    const isReady = database.status === 'up' && storage.status === 'up';

    return {
      status: isReady ? 'ready' : 'not_ready',
      service: '@clinica/api',
      timestamp: new Date().toISOString(),
      timezone: process.env['TZ'] ?? SYSTEM_TIMEZONE,
      dependencies: {
        database,
        storage,
      },
    };
  }
}
