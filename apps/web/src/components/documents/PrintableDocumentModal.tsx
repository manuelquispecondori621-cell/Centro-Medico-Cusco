'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { BrandHeader } from '@/components/brand/BrandHeader';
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto print-sheet">
        <DialogHeader className="no-print">
          <DialogTitle className="text-[#123D67]">
            Vista Institucional Imprimible — {documentTypeLabel}
          </DialogTitle>
          <DialogDescription>
            Formato corporativo de Centro Médico Cusco listo para impresión o guardado como PDF.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 rounded-xl border border-border bg-white p-5 text-[#172B3A] shadow-sm print-sheet">
          <BrandHeader
            config={configQuery.data}
            documentTypeLabel={documentTypeLabel}
            documentCode={documentCode}
            issuedAtLabel={issuedAtLabel}
          />

          <div className="space-y-4 text-sm">{children}</div>

          {doctorSignature ? (
            <div className="mt-8 flex justify-end pt-6">
              <div className="w-64 border-t border-[#123D67] pt-2 text-center">
                <p className="text-xs font-bold text-[#172B3A]">
                  Dr(a). {doctorSignature.fullName}
                </p>
                {doctorSignature.specialtyName ? (
                  <p className="text-[11px] text-muted-foreground">
                    {doctorSignature.specialtyName}
                  </p>
                ) : null}
                <p className="text-[11px] text-muted-foreground">
                  {[
                    doctorSignature.cmpNumber ? `CMP: ${doctorSignature.cmpNumber}` : 'CMP: ______',
                    doctorSignature.rneNumber ? `RNE: ${doctorSignature.rneNumber}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                  Firma y Sello Médico
                </p>
              </div>
            </div>
          ) : null}

          <footer className="border-t border-border pt-3 text-center text-[11px] text-muted-foreground">
            {footerNote ??
              `Documento generado por ${configQuery.data?.clinicName || 'Centro Médico Cusco'} · Sistema de Gestión Clínica Local`}
          </footer>
        </div>

        <DialogFooter className="no-print">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Imprimir / Guardar PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
