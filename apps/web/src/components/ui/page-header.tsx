import * as React from 'react';
import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  badges?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  badges,
  actions,
  className,
}: PageHeaderProps): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="space-y-1">
        {eyebrow ? (
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#239E9C]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D9B96C]" aria-hidden="true" />
            <span>{eyebrow}</span>
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-brand text-2xl font-bold tracking-tight text-[#123D67]">{title}</h1>
          {badges}
        </div>
        {description ? (
          <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
