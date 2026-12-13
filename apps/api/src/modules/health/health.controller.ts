import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { LivenessResponse, ReadinessResponse } from '@clinica/shared';
import { Public } from '../../common/security/security.decorators';
import { HealthService } from './health.service';

@ApiTags('Health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  @ApiOperation({ summary: 'Sonda de vida del proceso API' })
  getLiveness(): LivenessResponse {
    return this.healthService.getLiveness();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Sonda de disponibilidad de PostgreSQL y MinIO' })
  async getReadiness(@Res() response: Response): Promise<void> {
    const report: ReadinessResponse = await this.healthService.getReadiness();
    const statusCode = report.status === 'ready' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;

    response.status(statusCode).json(report);
  }
}
