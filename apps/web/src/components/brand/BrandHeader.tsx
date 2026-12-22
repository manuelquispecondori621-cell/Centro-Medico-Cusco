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
 * Encabezado membretado institucional reutilizable para documentos médicos, informes,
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
    { label: 'Dir.', value: config?.clinicAddress },
    { label: 'Tel.', value: config?.clinicPhone },
    { label: 'WhatsApp', value: config?.clinicWhatsapp },
    { label: 'Correo', value: config?.clinicEmail },
  ];
  const populatedContacts = contactItems.filter((item) => Boolean(item.value?.trim()));

  return (
    <header className={cn('bg-white text-[#142638]', className)}>
      {/* Banda superior tricolor oficial */}
      <div className="flex h-1.5 w-full overflow-hidden rounded-t-md">
        <div className="h-full w-[62%] bg-[#163F73]" />
        <div className="h-full w-[26%] bg-[#138092]" />
        <div className="h-full w-[12%] bg-[#E7AE39]" />
      </div>

      <div className="flex flex-col gap-4 pb-3.5 pt-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <BrandLogo
            orientation="horizontal"
            theme={theme}
            secondaryVariant={secondaryVariant}
            clinicName={clinicName}
            customSubtitle={customSubtitle}
            establishedLabel={establishedLabel}
            symbolSize={56}
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-0.5 text-[11px] text-[#536778]">
            {populatedContacts.length > 0 ? (
              populatedContacts.map((item, idx) => (
                <React.Fragment key={item.label}>
                  {idx > 0 ? <span className="text-[#CBD5E1]">·</span> : null}
                  <span>
                    <strong className="font-semibold text-[#163F73]">{item.label}:</strong>{' '}
                    {item.value}
                  </span>
                </React.Fragment>
              ))
            ) : (
              <span className="text-[#7A8D9C]">
                Establecimiento de Salud Privado · Atención Ambulatoria Especializada
              </span>
            )}
          </div>
        </div>

        {documentTypeLabel || documentCode || issuedAtLabel ? (
          <div className="shrink-0 overflow-hidden rounded-lg border border-[#D6E1E8] bg-[#F7FAFC] text-left sm:min-w-[215px] sm:text-center">
            {documentTypeLabel ? (
              <div className="bg-[#163F73] px-3.5 py-1.5">
                <p className="font-brand text-[11px] font-bold uppercase tracking-[0.14em] text-white">
                  {documentTypeLabel}
                </p>
              </div>
            ) : null}
            <div className="space-y-0.5 px-3.5 py-2">
              {documentCode ? (
                <p className="font-mono text-sm font-bold tracking-tight text-[#138092]">
                  {documentCode}
                </p>
              ) : null}
              {issuedAtLabel ? (
                <p className="text-[11px] text-[#536778] tabular-nums">{issuedAtLabel}</p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Doble línea divisoria clínica */}
      <div className="space-y-0.5">
        <div className="h-[1.5px] w-full bg-[#163F73]" />
        <div className="h-[0.5px] w-full bg-[#138092]/70" />
      </div>
    </header>
  );
}
