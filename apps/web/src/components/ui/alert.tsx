import * as React from 'react';
import { cn } from '@/lib/utils';

export function Alert({
  variant = 'info',
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  variant?: 'info' | 'error' | 'success';
}): React.JSX.Element {
  const styles =
    variant === 'error'
      ? 'border-red-200 bg-red-50 text-red-900'
      : variant === 'success'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
        : 'border-sky-200 bg-sky-50 text-sky-900';

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('rounded-md border px-3 py-2 text-sm', styles, className)}
      {...props}
    />
  );
}
