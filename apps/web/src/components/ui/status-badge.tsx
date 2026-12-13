import * as React from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'info' | 'teal' | 'warning' | 'success' | 'danger' | 'neutral' | 'gold';

const STATUS_TONE_CLASSES: Record<StatusTone, string> = {
  info: 'border-[#245B85]/25 bg-[#EAF2F8] text-[#123D67]',
  teal: 'border-[#239E9C]/30 bg-[#EAF6F6] text-[#116362]',
  warning: 'border-amber-300/80 bg-amber-50 text-amber-900',
  success: 'border-emerald-300/80 bg-emerald-50 text-emerald-900',
  danger: 'border-red-300/80 bg-red-50 text-red-800',
  neutral: 'border-[#E2E9ED] bg-[#F5F7F8] text-[#4B5F6F]',
  gold: 'border-[#D9B96C]/60 bg-[#FAF4E4] text-[#7A5E1C]',
};

const STATUS_DOT_CLASSES: Record<StatusTone, string> = {
  info: 'bg-[#245B85]',
  teal: 'bg-[#239E9C]',
  warning: 'bg-amber-500',
  success: 'bg-emerald-600',
  danger: 'bg-red-600',
  neutral: 'bg-[#647583]',
  gold: 'bg-[#D9B96C]',
};

export interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  withDot?: boolean;
  className?: string;
}

export function StatusBadge({
  label,
  tone = 'neutral',
  withDot = true,
  className,
}: StatusBadgeProps): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        STATUS_TONE_CLASSES[tone],
        className,
      )}
    >
      {withDot ? (
        <span
          className={cn('h-1.5 w-1.5 rounded-full', STATUS_DOT_CLASSES[tone])}
          aria-hidden="true"
        />
      ) : null}
      <span>{label}</span>
    </span>
  );
}
