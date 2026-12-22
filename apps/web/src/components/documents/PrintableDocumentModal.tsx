'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { BrandHeader } from '@/components/brand/BrandHeader';
import { BrandSymbol } from '@/components/brand/BrandSymbol';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { clinicalApi } from '@/lib/clinical-api';

export interface PrintableDoctorSignature {
  fullName: string;
  specialtyName?: string | null;
  cmpNumber?: string | null;
  rneNumber?: string | null;
}

export interface PrintableDocumentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentTypeLabel: string;
  documentCode?: string;
  issuedAtLabel?: string;
  doctorSignature?: PrintableDoctorSignature | null;
  footerNote?: string;
  children: React.ReactNode;
}

export function PrintableDocumentModal({
  open,
  onOpenChange,
  documentTypeLabel,
  documentCode,
  issuedAtLabel,
  doctorSignature,
  footerNote,
  children,
}: PrintableDocumentModalProps): React.JSX.Element {
  const configQuery = useQuery({
    queryKey: ['system-config'],
    enabled: open,
    queryFn: async () => {
      const res = await clinicalApi.getSystemConfig();
      return res.ok && res.data ? res.data : null;
    },
    staleTime: 5 * 60_000,
  });

  const clinicName = configQuery.data?.clinicName || 'Centro Médico Cusco';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="print-dialog-shell max-h-[92vh] max-w-4xl overflow-y-auto bg-[#EDF2F5] p-4 sm:p-6">
        <DialogHeader className="no-print">
          <DialogTitle className="text-[#163F73]">
            Documento Institucional — {documentTypeLabel}
          </DialogTitle>
          <DialogDescription>
            Formato clínico A4 de {clinicName} listo para imprimir o guardar como PDF.
          </DialogDescription>
        </DialogHeader>

        {/* Hoja clínica A4 con marca de agua sutil */}
        <article className="print-sheet print-document-sheet relative overflow-hidden rounded-lg border border-[#D6E1E8] bg-white px-6 py-5 text-[#142638] shadow-md sm:px-8 sm:py-7">
          {/* Marca de agua institucional muy sutil */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.035]"
          >
            <BrandSymbol size={310} theme="color" />
          </div>

          <div className="relative z-10 space-y-5">
            <BrandHeader
              config={configQuery.data}
              documentTypeLabel={documentTypeLabel}
              documentCode={documentCode}
              issuedAtLabel={issuedAtLabel}
            />

            <div className="space-y-4 text-sm leading-relaxed">{children}</div>

            {doctorSignature ? (
              <div className="print-avoid-break mt-10 flex justify-end pt-8">
                <div className="w-64 border-t-[1.5px] border-[#163F73] pt-2 text-center">
                  <p className="text-xs font-bold text-[#142638]">
                    Dr(a). {doctorSignature.fullName}
                  </p>
                  {doctorSignature.specialtyName ? (
                    <p className="text-[11px] font-semibold text-[#138092]">
                      {doctorSignature.specialtyName}
                    </p>
                  ) : null}
                  <p className="mt-0.5 text-[11px] text-[#536778]">
                    {[
                      doctorSignature.cmpNumber ? `CMP: ${doctorSignature.cmpNumber}` : 'CMP: ______',
                      doctorSignature.rneNumber ? `RNE: ${doctorSignature.rneNumber}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="mt-1.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#7A8D9C]">
                    Firma y Sello Médico
                  </p>
                </div>
              </div>
            ) : null}

            <footer className="print-avoid-break mt-6 border-t border-[#D6E1E8] pt-3">
              <div className="flex flex-col items-center justify-between gap-1 text-center text-[10.5px] text-[#7A8D9C] sm:flex-row sm:text-left">
                <span>
                  {footerNote ??
                    `${clinicName} · Documento clínico confidencial (Ley N° 26842 — Ley General de Salud)`}
                </span>
                {documentCode ? (
                  <span className="font-mono font-semibold text-[#163F73]">{documentCode}</span>
                ) : null}
              </div>
            </footer>
          </div>
        </article>

        <DialogFooter className="no-print">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button
            type="button"
            className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            Imprimir / Guardar PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
