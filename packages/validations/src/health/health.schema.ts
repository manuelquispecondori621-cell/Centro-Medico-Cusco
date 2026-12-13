import { z } from 'zod';

export const dependencyStateSchema = z.enum(['up', 'down', 'degraded', 'unconfigured']);

export const dependencyCheckResultSchema = z.object({
  status: dependencyStateSchema,
  latencyMs: z.number().nonnegative().optional(),
  message: z.string().optional(),
});

export const livenessResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string().min(1),
  timestamp: z.string().datetime(),
  uptimeSeconds: z.number().nonnegative(),
  timezone: z.string().min(1),
});

export const readinessResponseSchema = z.object({
  status: z.enum(['ready', 'not_ready']),
  service: z.string().min(1),
  timestamp: z.string().datetime(),
  timezone: z.string().min(1),
  dependencies: z.object({
    database: dependencyCheckResultSchema,
    storage: dependencyCheckResultSchema,
  }),
});
