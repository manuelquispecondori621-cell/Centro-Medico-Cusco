'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { BrandSymbol, type BrandSymbolTheme } from './BrandSymbol';

export type BrandLogoOrientation = 'horizontal' | 'vertical' | 'compact' | 'symbol-only';
export type BrandLogoTheme = 'light' | 'dark' | 'mono';
export type BrandSecondaryVariant = 'tagline' | 'health' | 'custom' | 'none';

export interface BrandLogoProps {
  orientation?: BrandLogoOrientation;
  theme?: BrandLogoTheme;
  secondaryVariant?: BrandSecondaryVariant;
  clinicName?: string;
  customSubtitle?: string;
  establishedLabel?: string;
  symbolSize?: number;
  className?: string;
}

function splitInstitutionalName(rawName?: string): { prefix: string; main: string } {
  const cleaned = (rawName ?? 'Centro Médico Cusco').trim();
  if (cleaned.toLowerCase() === 'centro médico cusco') {
    return { prefix: 'CENTRO MÉDICO', main: 'CUSCO' };
  }
  const tokens = cleaned.split(/\s+/);
  if (tokens.length >= 2) {
    const main = tokens[tokens.length - 1]!.toUpperCase();
    const prefix = tokens.slice(0, -1).join(' ').toUpperCase();
    return { prefix, main };
  }
  return { prefix: 'CENTRO MÉDICO', main: cleaned.toUpperCase() };
}

export function BrandLogo({
  orientation = 'horizontal',
  theme = 'light',
  secondaryVariant = 'tagline',
  clinicName = 'Centro Médico Cusco',
  customSubtitle = 'TU BIENESTAR, NUESTRA PASIÓN Y COMPROMISO.',
  establishedLabel = 'DESDE 2026',
  symbolSize,
  className,
}: BrandLogoProps): React.JSX.Element {
  const symbolTheme: BrandSymbolTheme =
    theme === 'dark' ? 'dark' : theme === 'mono' ? 'mono-navy' : 'color';

  const resolvedSize =
    symbolSize ??
    (orientation === 'vertical'
      ? 88
      : orientation === 'compact'
        ? 38
        : orientation === 'symbol-only'
          ? 40
          : 56);

  if (orientation === 'symbol-only') {
    return (
      <BrandSymbol
        size={resolvedSize}
        theme={symbolTheme}
        className={className}
        title={clinicName}
      />
    );
  }

  const { prefix, main } = splitInstitutionalName(clinicName);
  const isDark = theme === 'dark';
  const isMono = theme === 'mono';

  const prefixColor = isDark ? 'text-[#66C6C2]' : isMono ? 'text-[#163F73]/85' : 'text-[#163F73]';
  const mainColor = isDark ? 'text-white' : 'text-[#163F73]';
  const secondaryColor = isDark
    ? 'text-[#C7DAE6]'
    : isMono
      ? 'text-[#163F73]/75'
      : 'text-[#163F73]/80';
  const tealBar = isMono ? 'bg-[#163F73]' : isDark ? 'bg-[#1CA3B8]' : 'bg-[#138092]';
  const goldBar = isMono ? 'bg-[#163F73]/50' : 'bg-[#E7AE39]';

  const renderSecondary = (): React.ReactNode => {
    if (secondaryVariant === 'none' || orientation === 'compact') return null;

    if (secondaryVariant === 'health') {
      return (
        <p
          className={cn(
            'font-brand text-[10px] font-bold uppercase tracking-[0.38em]',
            isDark ? 'text-[#E6C878]' : isMono ? 'text-[#123D67]' : 'text-[#239E9C]',
          )}
        >
          HEALTH
        </p>
      );
    }

    const subtitleText =
      secondaryVariant === 'custom'
        ? customSubtitle
        : customSubtitle || 'TU BIENESTAR, NUESTRA PASIÓN Y COMPROMISO.';

    return (
      <div
        className={cn(
          'flex flex-wrap items-center gap-x-2 gap-y-0.5',
          orientation === 'vertical' ? 'justify-center' : 'justify-start',
        )}
      >
        {subtitleText ? (
          <span
            className={cn('text-[10px] font-semibold uppercase tracking-[0.11em]', secondaryColor)}
          >
            {subtitleText}
          </span>
        ) : null}
        {establishedLabel ? (
          <span
            className={cn(
              'text-[10px] font-bold uppercase tracking-[0.22em]',
              isDark ? 'text-[#E6C878]' : isMono ? 'text-[#123D67]' : 'text-[#239E9C]',
            )}
          >
            {subtitleText ? `· ${establishedLabel}` : establishedLabel}
          </span>
        ) : null}
      </div>
    );
  };

  if (orientation === 'vertical') {
    return (
      <div className={cn('inline-flex flex-col items-center gap-3 text-center', className)}>
        <BrandSymbol size={resolvedSize} theme={symbolTheme} title={clinicName} />
        <div className="space-y-1">
          <p className={cn('font-brand text-xs font-semibold tracking-[0.32em]', prefixColor)}>
            {prefix}
          </p>
          <p
            className={cn(
              'font-brand text-4xl font-extrabold leading-none tracking-[0.12em]',
              mainColor,
            )}
          >
            {main}
          </p>
          <div className="mx-auto flex w-44 items-center gap-1 pt-1">
            <span className={cn('h-[3px] flex-1 rounded-full', tealBar)} />
            <span className={cn('h-[3px] w-12 rounded-full', goldBar)} />
          </div>
          <div className="pt-1">{renderSecondary()}</div>
        </div>
      </div>
    );
  }

  if (orientation === 'compact') {
    return (
      <div className={cn('inline-flex min-w-0 items-center gap-2.5', className)}>
        <BrandSymbol size={resolvedSize} theme={symbolTheme} title={clinicName} />
        <div className="min-w-0 leading-none">
          <p
            className={cn(
              'truncate font-brand text-[9.5px] font-semibold tracking-[0.24em]',
              prefixColor,
            )}
          >
            {prefix}
          </p>
          <p
            className={cn('truncate font-brand text-lg font-extrabold tracking-[0.1em]', mainColor)}
          >
            {main}
          </p>
          <div className="mt-0.5 flex w-20 items-center gap-0.5">
            <span className={cn('h-[2px] flex-1 rounded-full', tealBar)} />
            <span className={cn('h-[2px] w-5 rounded-full', goldBar)} />
          </div>
        </div>
      </div>
    );
  }

  // Horizontal full corporate lockup
  return (
    <div className={cn('inline-flex min-w-0 items-center gap-3.5', className)}>
      <BrandSymbol size={resolvedSize} theme={symbolTheme} title={clinicName} />
      <div className="min-w-0 space-y-0.5">
        <p className={cn('font-brand text-[11px] font-semibold tracking-[0.28em]', prefixColor)}>
          {prefix}
        </p>
        <p
          className={cn(
            'font-brand text-2xl font-extrabold leading-none tracking-[0.1em] sm:text-3xl',
            mainColor,
          )}
        >
          {main}
        </p>
        <div className="flex w-44 items-center gap-1 pt-0.5">
          <span className={cn('h-[2.5px] flex-1 rounded-full', tealBar)} />
          <span className={cn('h-[2.5px] w-10 rounded-full', goldBar)} />
        </div>
        {secondaryVariant !== 'none' ? <div className="pt-0.5">{renderSecondary()}</div> : null}
      </div>
    </div>
  );
}
