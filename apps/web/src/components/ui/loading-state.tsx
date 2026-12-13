'use client';

import * as React from 'react';
import { BrandSymbol } from '@/components/brand';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export interface LoadingStateProps {
  label?: string;
  variant?: 'panel' | 'inline';
  className?: string;
}

export function LoadingState({
  label = 'Cargando información clínica...',
  variant = 'panel',
  className,
}: LoadingStateProps): React.JSX.Element {
  if (variant === 'inline') {
    return (
      <div
        className={cn('flex items-center gap-2.5 py-6 text-xs text-muted-foreground', className)}
      >
        <BrandSymbol size={24} theme="color" className="animate-pulse" />
        <span>{label}</span>
      </div>
    );
  }

  return (
    <div className={cn('space-y-4', className)} aria-busy="true" aria-label={label}>
      <div className="flex items-center gap-3">
        <BrandSymbol size={34} theme="color" className="animate-pulse" />
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3.5 w-72" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  );
}
