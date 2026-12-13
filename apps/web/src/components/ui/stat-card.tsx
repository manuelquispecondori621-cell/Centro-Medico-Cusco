'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, type LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export type StatCardTone = 'navy' | 'teal' | 'gold' | 'emerald' | 'danger';

const TONE_STYLES: Record<StatCardTone, { iconBg: string; valueText: string; topBorder: string }> =
  {
    navy: {
      iconBg: 'bg-[#123D67]/10 text-[#123D67]',
      valueText: 'text-[#123D67]',
      topBorder: 'border-t-[#123D67]',
    },
    teal: {
      iconBg: 'bg-[#239E9C]/12 text-[#239E9C]',
      valueText: 'text-[#172B3A]',
      topBorder: 'border-t-[#239E9C]',
    },
    gold: {
      iconBg: 'bg-[#D9B96C]/20 text-[#9A7A2C]',
      valueText: 'text-[#172B3A]',
      topBorder: 'border-t-[#D9B96C]',
    },
    emerald: {
      iconBg: 'bg-emerald-50 text-emerald-700',
      valueText: 'text-emerald-800',
      topBorder: 'border-t-emerald-600',
    },
    danger: {
      iconBg: 'bg-red-50 text-red-700',
      valueText: 'text-red-700',
      topBorder: 'border-t-red-600',
    },
  };

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  tone?: StatCardTone;
  description?: string;
  href?: string;
  hrefLabel?: string;
  loading?: boolean;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'navy',
  description,
  href,
  hrefLabel,
  loading = false,
  className,
}: StatCardProps): React.JSX.Element {
  const styles = TONE_STYLES[tone];

  return (
    <Card
      className={cn('border-t-2 transition-shadow hover:shadow-md', styles.topBorder, className)}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              {label}
            </p>
            {loading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <div
                className={cn('text-2xl font-bold tracking-tight tabular-nums', styles.valueText)}
              >
                {value}
              </div>
            )}
          </div>
          {Icon ? (
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                styles.iconBg,
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
          ) : null}
        </div>

        {description || href ? (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
            {description ? (
              <span className="truncate text-muted-foreground">{description}</span>
            ) : (
              <span />
            )}
            {href ? (
              <Link
                href={href}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#123D67] hover:text-[#239E9C] hover:underline"
              >
                {hrefLabel ?? 'Ver detalle'}
                <ArrowRight className="h-3 w-3" />
              </Link>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
