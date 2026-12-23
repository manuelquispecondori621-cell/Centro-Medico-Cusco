'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, Printer, Receipt } from 'lucide-react';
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
import { type PaymentRecordItem, clinicalApi } from '@/lib/clinical-api';
import { amountPenToWords } from '../amount-in-words';

interface Props {
  payment: PaymentRecordItem | null;
  onClose: () => void;
}

const RECEIPT_TITLES: Record<string, string> = {
  NOTA_VENTA: 'NOTA DE VENTA',
  BOLETA: 'BOLETA DE VENTA',
  FACTURA: 'FACTURA',
};

export function ReceiptPrintModal({ payment, onClose }: Props): React.JSX.Element | null {
  const [format, setFormat] = React.useState<'80mm' | 'A4'>('80mm');

  const configQuery = useQuery({
    queryKey: ['system-config'],
    enabled: Boolean(payment),
    queryFn: async () => {
      const res = await clinicalApi.getSystemConfig();
      return res.ok && res.data ? res.data : null;
    },
    staleTime: 5 * 60_000,
  });

  if (!payment) return null;

  const cfg = configQuery.data;
  const clinicName = cfg?.clinicName || 'Centro Médico Cusco';
  const receiptType = payment.receiptType ?? 'NOTA_VENTA';
  const receiptTitle = RECEIPT_TITLES[receiptType] ?? 'NOTA DE VENTA';
  const displayNumber = payment.receiptDisplayNumber ?? payment.paymentNumber;
  const issuedStr = payment.paidAt.slice(0, 16).replace('T', ' ');
  const patientName =
    payment.payerName ||
    (payment.patient ? `${payment.patient.firstName} ${payment.patient.lastName}` : 'Paciente');
  const patientDoc = payment.payerDocumentNumber || payment.patient?.medicalRecordNumber || '—';
  const cashierName = payment.cashier
    ? `${payment.cashier.firstName} ${payment.cashier.lastName}`
    : 'Caja';

  const taxNum = Number.parseFloat(payment.taxPen ?? '0');
  const subtotalNum = Number.parseFloat(payment.subtotalPen ?? payment.totalAmountPen);
  const totalNum = Number.parseFloat(payment.totalAmountPen);
  const isTaxed = taxNum > 0;
  const words = amountPenToWords(totalNum);

  const items =
    payment.allocations && payment.allocations.length > 0
      ? payment.allocations
      : [
          {
            id: 'default',
            serviceName: 'Atención / Servicio médico',
            quantity: 1,
            allocatedAmountPen: payment.totalAmountPen,
          },
        ];

  const isNotaVenta = receiptType === 'NOTA_VENTA';

  return (
    <Dialog open={Boolean(payment)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="print-dialog-shell max-h-[92vh] max-w-4xl overflow-y-auto bg-[#EDF2F5] p-4 sm:p-6">
        <DialogHeader className="no-print">
          <DialogTitle className="text-[#163F73]">
            Comprobante de Caja — {receiptTitle} {displayNumber}
          </DialogTitle>
          <DialogDescription>
            Seleccione formato Ticket Térmico 80mm (impresora CBX de mostrador) o Hoja A4.
          </DialogDescription>
        </DialogHeader>

        <div className="no-print flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={format === '80mm' ? 'default' : 'outline'}
            onClick={() => setFormat('80mm')}
          >
            <Receipt className="mr-1.5 h-4 w-4" />
            Ticket Térmico 80mm
          </Button>
          <Button
            type="button"
            size="sm"
            variant={format === 'A4' ? 'default' : 'outline'}
            onClick={() => setFormat('A4')}
          >
            <FileText className="mr-1.5 h-4 w-4" />
            Formato A4
          </Button>
        </div>

        {format === '80mm' ? (
          <article className="print-sheet mx-auto w-[302px] rounded-md border border-slate-300 bg-white p-3.5 font-mono text-[11px] leading-snug text-black shadow-sm">
            <div className="border-b border-dashed border-black pb-2 text-center">
              <p className="text-xs font-bold uppercase">{clinicName}</p>
              {cfg?.clinicRuc ? <p>RUC: {cfg.clinicRuc}</p> : null}
              {cfg?.clinicAddress ? <p className="text-[10px]">{cfg.clinicAddress}</p> : null}
              {cfg?.clinicPhone ? <p className="text-[10px]">Tel: {cfg.clinicPhone}</p> : null}
            </div>

            <div className="border-b border-dashed border-black py-2 text-center">
              <p className="font-bold">{receiptTitle}</p>
              <p className="text-xs font-bold">{displayNumber}</p>
              <p className="text-[10px]">Ref. Interna: {payment.paymentNumber}</p>
            </div>

            <div className="space-y-0.5 border-b border-dashed border-black py-2 text-[10.5px]">
              <p>
                <strong>Fecha:</strong> {issuedStr}
              </p>
              <p>
                <strong>Cliente/Pac.:</strong> {patientName}
              </p>
              <p>
                <strong>Doc./HC:</strong> {patientDoc}
              </p>
              <p>
                <strong>Medio Pago:</strong> {payment.paymentMethodName}
                {payment.externalReference ? ` (${payment.externalReference})` : ''}
              </p>
              <p>
                <strong>Cajero:</strong> {cashierName}
              </p>
            </div>

            <table className="w-full border-b border-dashed border-black py-1.5 text-[10.5px]">
              <thead>
                <tr className="border-b border-dashed border-black text-left">
                  <th className="py-1">Cant.</th>
                  <th className="py-1">Descripción</th>
                  <th className="py-1 text-right">Imp.</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-1 align-top">{it.quantity ?? 1}</td>
                    <td className="py-1 pr-1 align-top">
                      {it.serviceName ?? 'Servicio clínico'}
                    </td>
                    <td className="py-1 text-right align-top">
                      {it.allocatedAmountPen}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-0.5 border-b border-dashed border-black py-2 text-[10.5px]">
              {isTaxed ? (
                <>
                  <div className="flex justify-between">
                    <span>OP. GRAVADA:</span>
                    <span>S/ {subtotalNum.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>IGV (18.00%):</span>
                    <span>S/ {taxNum.toFixed(2)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <span>OP. EXONERADA / INAFECTA:</span>
                  <span>S/ {totalNum.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs font-bold">
                <span>TOTAL A PAGAR:</span>
                <span>S/ {payment.totalAmountPen}</span>
              </div>
              <p className="pt-1 text-[9.5px]">{words}</p>
            </div>

            {cfg?.clinicBankAccounts ? (
              <div className="border-b border-dashed border-black py-1.5 text-[9.5px]">
                <p className="font-bold">CUENTAS / PAGOS:</p>
                <p className="whitespace-pre-wrap">{cfg.clinicBankAccounts}</p>
              </div>
            ) : null}

            <div className="pt-2 text-center text-[9.5px]">
              {isNotaVenta ? (
                <p className="font-bold">
                  *** DOCUMENTO INTERNO — CANJEAR POR COMPROBANTE ELECTRÓNICO SI LO REQUIERE ***
                </p>
              ) : null}
              {cfg?.clinicReceiptFooter ? (
                <p className="mt-1">{cfg.clinicReceiptFooter}</p>
              ) : null}
              <p className="mt-1.5">Gracias por su preferencia</p>
            </div>
          </article>
        ) : (
          <article className="print-sheet print-document-sheet relative overflow-hidden rounded-lg border border-[#D6E1E8] bg-white px-6 py-5 text-[#142638] shadow-md sm:px-8 sm:py-7">
            <div className="space-y-5">
              <BrandHeader
                config={cfg}
                documentTypeLabel={receiptTitle}
                documentCode={displayNumber}
                issuedAtLabel={`Fecha de emisión: ${issuedStr}`}
              />

              <div className="grid gap-3 rounded-lg border border-[#D6E1E8] bg-[#F7FAFC] p-3.5 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                    Paciente / Cliente
                  </p>
                  <p className="mt-0.5 font-bold text-[#142638]">{patientName}</p>
                  <p className="mt-0.5 text-[#536778]">Documento / HC: {patientDoc}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                    Pago y Caja
                  </p>
                  <p className="font-semibold text-[#163F73]">
                    {payment.paymentMethodName}
                    {payment.externalReference ? ` · Ref: ${payment.externalReference}` : ''}
                  </p>
                  <p className="text-[#536778]">
                    Cajero: {cashierName} · Ref. interna: {payment.paymentNumber}
                  </p>
                </div>
              </div>

              <div className="overflow-hidden rounded-lg border border-[#D6E1E8]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#163F73] text-[10.5px] uppercase tracking-wider text-white">
                    <tr>
                      <th className="w-16 px-3 py-2.5 font-bold">Cant.</th>
                      <th className="px-3 py-2.5 font-bold">Descripción del Servicio</th>
                      <th className="w-32 px-3 py-2.5 text-right font-bold">Importe (PEN)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it) => (
                      <tr key={it.id} className="border-t border-[#E7EEF3]">
                        <td className="px-3 py-2.5 font-mono">{it.quantity ?? 1}</td>
                        <td className="px-3 py-2.5 font-medium text-[#142638]">
                          {it.serviceName ?? 'Servicio clínico'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                          S/ {it.allocatedAmountPen}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-[#D6E1E8] bg-[#F7FAFC] p-3 text-xs">
                  <p className="font-semibold text-[#163F73]">{words}</p>
                  {cfg?.clinicBankAccounts ? (
                    <div className="border-t border-[#D6E1E8] pt-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                        Cuentas Bancarias / Yape / Plin
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-[11px] text-[#142638]">
                        {cfg.clinicBankAccounts}
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="overflow-hidden rounded-lg border border-[#D6E1E8] text-xs">
                  <table className="w-full">
                    <tbody>
                      {isTaxed ? (
                        <>
                          <tr className="border-b border-[#E7EEF3]">
                            <td className="px-3 py-2 text-[#536778]">Op. Gravada</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              S/ {subtotalNum.toFixed(2)}
                            </td>
                          </tr>
                          <tr className="border-b border-[#E7EEF3]">
                            <td className="px-3 py-2 text-[#536778]">IGV (18.00%)</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              S/ {taxNum.toFixed(2)}
                            </td>
                          </tr>
                        </>
                      ) : (
                        <tr className="border-b border-[#E7EEF3]">
                          <td className="px-3 py-2 text-[#536778]">Op. Exonerada / Inafecta</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            S/ {totalNum.toFixed(2)}
                          </td>
                        </tr>
                      )}
                      <tr className="bg-[#EDF7F8]">
                        <td className="px-3 py-2.5 font-bold uppercase text-[#163F73]">
                          Total Pagado
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-base font-bold text-[#163F73] tabular-nums">
                          S/ {payment.totalAmountPen}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <footer className="border-t border-[#D6E1E8] pt-3 text-[10.5px] text-[#7A8D9C]">
                {isNotaVenta ? (
                  <p className="font-semibold text-[#163F73]">
                    Nota de Venta interna — Puede solicitar su canje por comprobante electrónico en
                    admisión.
                  </p>
                ) : null}
                <p className="mt-0.5">
                  {cfg?.clinicReceiptFooter ||
                    `${clinicName} · Comprobante interno de control de caja (aún sin emisión electrónica SUNAT).`}
                </p>
              </footer>
            </div>
          </article>
        )}

        <DialogFooter className="no-print">
          <Button type="button" variant="outline" onClick={onClose}>
            Cerrar
          </Button>
          <Button
            type="button"
            className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
            onClick={() => window.print()}
          >
            <Printer className="h-4 w-4" />
            Imprimir ({format})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
