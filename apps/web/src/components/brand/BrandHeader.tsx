'use client';

import * as React from 'react';
import type { SystemConfigRecord } from '@/lib/clinical-api';
import { cn } from '@/lib/utils';
import { BrandLogo } from './BrandLogo';

export interface BrandHeaderProps {
  config?: SystemConfigRecord | null;
  documentTypeLabel?: string;
  documentCode?: string;
  issuedAtLabel?: string;
  theme?: 'light' | 'mono';
  className?: string;
}

/**
 * Encabezado institucional reutilizable para documentos médicos, informes,
 * órdenes auxiliares, reportes administrativos y comprobantes internos de pago.
 * Nunca inventa datos de contacto no configurados.
 */
export function BrandHeader({
  config,
  documentTypeLabel,
  documentCode,
  issuedAtLabel,
  theme = 'light',
  className,
}: BrandHeaderProps): React.JSX.Element {
  const clinicName = config?.clinicName || 'Centro Médico Cusco';
  const secondaryVariant = config?.clinicTaglineVariant ?? 'tagline';
  const customSubtitle = config?.clinicSubtitle || 'TU BIENESTAR, NUESTRA PASIÓN Y COMPROMISO.';
  const establishedLabel = config?.clinicEstablishedLabel || 'DESDE 2026';

  const contactItems = [
    { label: 'RUC', value: config?.clinicRuc },
    { label: 'Dirección', value: config?.clinicAddress },
    { label: 'Teléfono', value: config?.clinicPhone },
    { label: 'WhatsApp', value: config?.clinicWhatsapp },
    { label: 'Correo', value: config?.clinicEmail },
  ];
  const populatedContacts = contactItems.filter((item) => Boolean(item.value?.trim()));

  return (
    <header
      className={cn(
        'overflow-hidden rounded-xl border border-border bg-white text-foreground',
        className,
      )}
    >
      {/* Top corporate bar */}
      <div className="flex h-1.5 w-full">
        <div className="h-full w-3/5 bg-[#123D67]" />
        <div className="h-full w-[28%] bg-[#239E9C]" />
        <div className="h-full w-[12%] bg-[#D9B96C]" />
      </div>

      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2">
          <BrandLogo
            orientation="horizontal"
            theme={theme}
            secondaryVariant={secondaryVariant}
            clinicName={clinicName}
            customSubtitle={customSubtitle}
            establishedLabel={establishedLabel}
            symbolSize={54}
          />
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            {populatedContacts.length > 0 ? (
              populatedContacts.map((item) => (
                <span key={item.label}>
                  <strong className="font-semibold text-foreground">{item.label}:</strong>{' '}
                  {item.value}
                </span>
              ))
            ) : (
              <span className="italic">
                Dirección / Teléfono / WhatsApp / Correo / RUC: Espacios configurables en Ajustes
                Institucionales
              </span>
            )}
          </div>
        </div>

        {documentTypeLabel || documentCode || issuedAtLabel ? (
          <div className="shrink-0 rounded-lg border border-border bg-[#F5F7F8] px-3.5 py-2.5 text-left sm:min-w-[205px] sm:text-right">
            {documentTypeLabel ? (
              <p className="font-brand text-xs font-bold uppercase tracking-wider text-[#123D67]">
                {documentTypeLabel}
              </p>
            ) : null}
            {documentCode ? (
              <p className="mt-0.5 font-mono text-sm font-bold text-[#239E9C]">{documentCode}</p>
            ) : null}
            {issuedAtLabel ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                {issuedAtLabel}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  );
}
