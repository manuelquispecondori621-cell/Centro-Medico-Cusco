import * as React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FilterBarProps {
  title?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function FilterBar({
  title,
  children,
  actions,
  className,
}: FilterBarProps): React.JSX.Element {
  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-white p-4 shadow-[var(--shadow-card)]',
        className,
      )}
    >
      {title || actions ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2.5">
          {title ? (
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#123D67]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#239E9C]" />
              <span>{title}</span>
            </div>
          ) : (
            <div />
          )}
          {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">{children}</div>
    </div>
  );
}
