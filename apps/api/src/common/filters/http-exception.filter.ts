import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { REQUEST_ID_HEADER, type ApiErrorResponse } from '@clinica/shared';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const statusCode =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    let message = 'Error interno del servidor';
    let code = 'INTERNAL_SERVER_ERROR';

    if (exception instanceof HttpException) {
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const record = exceptionResponse as Record<string, unknown>;
        if (typeof record['message'] === 'string') {
          message = record['message'];
        } else if (Array.isArray(record['message'])) {
          message = record['message'].join('; ');
        }
        if (typeof record['code'] === 'string') {
          code = record['code'].toUpperCase().replace(/\s+/g, '_');
        } else if (typeof record['error'] === 'string') {
          code = record['error'].toUpperCase().replace(/\s+/g, '_');
        }
      }
      if (code === 'INTERNAL_SERVER_ERROR') {
        code = `HTTP_${statusCode}`;
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    }

    const requestIdHeader =
      response.getHeader(REQUEST_ID_HEADER) ?? request.headers[REQUEST_ID_HEADER];
    const requestId = typeof requestIdHeader === 'string' ? requestIdHeader : undefined;

    const payload: ApiErrorResponse = {
      success: false,
      error: {
        code,
        message,
        statusCode,
      },
      timestamp: new Date().toISOString(),
      path: request.url,
      ...(requestId ? { requestId } : {}),
    };

    response.status(statusCode).json(payload);
  }
}
