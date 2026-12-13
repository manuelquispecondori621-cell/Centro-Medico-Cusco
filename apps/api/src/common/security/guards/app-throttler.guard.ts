import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const headers = req['headers'] as Record<string, string | string[] | undefined> | undefined;
    const cfIp = headers?.['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim().length > 0) {
      return cfIp.trim();
    }

    const xff = headers?.['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim().length > 0) {
      const firstIp = xff.split(',')[0]?.trim();
      if (firstIp) {
        return firstIp;
      }
    }

    const ips = req['ips'];
    if (Array.isArray(ips) && typeof ips[0] === 'string' && ips[0].length > 0) {
      return ips[0];
    }

    const ip = req['ip'];
    return typeof ip === 'string' && ip.length > 0 ? ip : 'unknown';
  }
}
