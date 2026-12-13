import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { DependencyCheckResult } from '@clinica/shared';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async checkHealth(): Promise<DependencyCheckResult> {
    const startedAt = Date.now();
    try {
      await this.$queryRaw`SELECT 1`;
      return {
        status: 'up',
        latencyMs: Date.now() - startedAt,
      };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'No se pudo conectar con PostgreSQL';
      this.logger.warn(`PostgreSQL health check failed: ${message}`);
      return {
        status: 'down',
        latencyMs: Date.now() - startedAt,
        message: 'PostgreSQL no disponible',
      };
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
