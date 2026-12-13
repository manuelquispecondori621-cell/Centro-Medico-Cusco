import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { type Observable, tap } from 'rxjs';
import { REQUEST_ID_HEADER } from '@clinica/shared';
import { StructuredLoggerService } from '../logger/structured-logger.service';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: StructuredLoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const startedAt = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          this.logAccess(request, response, startedAt);
        },
        error: () => {
          this.logAccess(request, response, startedAt);
        },
      }),
    );
  }

  private logAccess(request: Request, response: Response, startedAt: number): void {
    const requestId = response.getHeader(REQUEST_ID_HEADER);
    this.logger.log(
      {
        event: 'http_access',
        requestId: typeof requestId === 'string' ? requestId : undefined,
        method: request.method,
        path: request.originalUrl || request.url,
        statusCode: response.statusCode,
        durationMs: Date.now() - startedAt,
        actorUserId: request.user?.userId ?? null,
        ip: request.ip,
      },
      'HttpAccess',
    );
  }
}
