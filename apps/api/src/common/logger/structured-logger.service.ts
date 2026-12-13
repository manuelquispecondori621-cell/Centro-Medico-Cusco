import { Injectable, LoggerService } from '@nestjs/common';
import { SYSTEM_TIMEZONE } from '@clinica/shared';
import { redactSensitiveData } from '../utils/redact-sensitive';

type LogLevel = 'info' | 'warn' | 'error' | 'debug' | 'verbose';

@Injectable()
export class StructuredLoggerService implements LoggerService {
  private readonly silent: boolean;

  constructor() {
    this.silent = process.env['LOG_SILENT'] === 'true';
  }

  log(message: unknown, context?: string): void {
    this.emit('info', message, context);
  }

  warn(message: unknown, context?: string): void {
    this.emit('warn', message, context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.emit('error', message, context, trace);
  }

  debug(message: unknown, context?: string): void {
    if (process.env['NODE_ENV'] !== 'production') {
      this.emit('debug', message, context);
    }
  }

  verbose(message: unknown, context?: string): void {
    if (process.env['NODE_ENV'] !== 'production') {
      this.emit('verbose', message, context);
    }
  }

  private emit(level: LogLevel, message: unknown, context?: string, trace?: string): void {
    if (this.silent && level !== 'error') {
      return;
    }

    const entry: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      timezone: process.env['TZ'] ?? SYSTEM_TIMEZONE,
      level,
      service: '@clinica/api',
      context: context ?? 'Application',
      message: typeof message === 'string' ? message : redactSensitiveData(message),
    };

    if (trace) {
      entry['trace'] = trace.slice(0, 1000);
    }

    const serialized = `${JSON.stringify(entry)}\n`;
    if (level === 'error') {
      process.stderr.write(serialized);
    } else {
      process.stdout.write(serialized);
    }
  }
}
