import { NextResponse } from 'next/server';
import { SYSTEM_TIMEZONE } from '@clinica/shared';

export function GET(): NextResponse {
  return NextResponse.json(
    {
      status: 'ok',
      service: '@clinica/web',
      timestamp: new Date().toISOString(),
      timezone: process.env['TZ'] ?? SYSTEM_TIMEZONE,
    },
    { status: 200 },
  );
}
