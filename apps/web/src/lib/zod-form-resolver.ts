import { zodResolver as baseZodResolver } from '@hookform/resolvers/zod';
import type { FieldValues, Resolver } from 'react-hook-form';
import type { z } from 'zod';

/**
 * Type-safe wrapper around `@hookform/resolvers/zod` that avoids exponential generic
 * unification between `@hookform/resolvers@3.x` and `react-hook-form@7.93+` in TypeScript 5.9.
 */
export function zodResolver<TValues extends FieldValues>(
  schema: z.ZodType<TValues, z.ZodTypeDef, unknown>,
): Resolver<TValues> {
  return (baseZodResolver as unknown as (s: unknown) => Resolver<TValues>)(schema);
}
