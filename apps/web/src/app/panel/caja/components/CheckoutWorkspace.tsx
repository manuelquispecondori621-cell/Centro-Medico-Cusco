'use client';

import * as React from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  type CashAttentionLookupResult,
  type DoctorRecord,
  type FinancialObligationItem,
  type PatientRecord,
  type PaymentMethodItem,
  type PaymentRecordItem,
  type TariffServiceItem,
  clinicalApi,
} from '@/lib/clinical-api';
import { formatCentsPen, tryParseCents } from '../money-ui';
import { ReceiptPrintModal } from './ReceiptPrintModal';

interface PaymentLegDraft {
  id: string;
  paymentMethodCode: string;
  amountPen: string;
  externalReference: string;
}

interface Props {
  initialLookupCode?: string;
  activeClosureId: string | null;
  paymentMethods: PaymentMethodItem[];
  tariff: TariffServiceItem[];
  patients: PatientRecord[];
  doctors: DoctorRecord[];
  obligations: FinancialObligationItem[];
  payments: PaymentRecordItem[];
  onRefresh: () => Promise<void>;
}

const METHOD_SHORT_LABELS: Record<string, string> = {
  CASH: 'Efectivo',
  YAPE: 'Yape',
  PLIN: 'Plin',
  CARD_POS: 'Tarjeta POS',
  BANK_TRANSFER: 'Transferencia',
};

export function CheckoutWorkspace({
  initialLookupCode = '',
  activeClosureId,
  paymentMethods,
  tariff,
  patients,
  doctors,
  obligations,
  payments,
  onRefresh,
}: Props): React.JSX.Element {
  // Paso 1: Paciente / N° Atención
  const [lookupCode, setLookupCode] = React.useState(initialLookupCode);
  const [lookupResult, setLookupResult] = React.useState<CashAttentionLookupResult | null>(null);
  const [lookingUp, setLookingUp] = React.useState(false);
  const [salePatientId, setSalePatientId] = React.useState('');

  // Paso 2: Servicio / Tarifa
  const [saleServiceId, setSaleServiceId] = React.useState('');
  const [saleDoctorId, setSaleDoctorId] = React.useState('');
  const [saleQty, setSaleQty] = React.useState('1');
  const [showDiscount, setShowDiscount] = React.useState(false);
  const [saleDiscountPen, setSaleDiscountPen] = React.useState('0.00');
  const [saleDiscountReason, setSaleDiscountReason] = React.useState('');

  // Paso 3: Pago y Comprobante (1 clic por defecto; pago mixto opcional)
  const [selectedMethodCode, setSelectedMethodCode] = React.useState('CASH');
  const [externalReference, setExternalReference] = React.useState('');
  const [splitPayment, setSplitPayment] = React.useState(false);
  const [legs, setLegs] = React.useState<PaymentLegDraft[]>([
    { id: 'leg-1', paymentMethodCode: 'CASH', amountPen: '', externalReference: '' },
  ]);
  const [receiptType, setReceiptType] = React.useState<'NOTA_VENTA' | 'BOLETA' | 'FACTURA'>(
    'NOTA_VENTA',
  );
  const [payerDocNumber, setPayerDocNumber] = React.useState('');
  const [payerName, setPayerName] = React.useState('');

  // Cobro de saldo pendiente existente (solo si el usuario elige uno)
  const [showPending, setShowPending] = React.useState(false);
  const [payingExistingObligation, setPayingExistingObligation] =
    React.useState<FinancialObligationItem | null>(null);

  // Anular / Devolver en modal limpio
  const [actionPayment, setActionPayment] = React.useState<PaymentRecordItem | null>(null);
  const [actionMode, setActionMode] = React.useState<'VOID' | 'REFUND'>('VOID');
  const [actionAmountPen, setActionAmountPen] = React.useState('');
  const [actionReason, setActionReason] = React.useState('');

  // Impresión de comprobante
  const [printPayment, setPrintPayment] = React.useState<PaymentRecordItem | null>(null);

  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const selectedService = tariff.find((s) => s.id === saleServiceId) ?? null;
  const qtyNum = Math.max(1, Number.parseInt(saleQty, 10) || 1);
  const unitCents = selectedService ? (tryParseCents(selectedService.basePricePen) ?? 0n) : 0n;
  const discountCents = showDiscount ? (tryParseCents(saleDiscountPen) ?? 0n) : 0n;
  const computedTotalCents = payingExistingObligation
    ? (tryParseCents(payingExistingObligation.pendingAmountPen) ?? 0n)
    : unitCents * BigInt(qtyNum) > discountCents
      ? unitCents * BigInt(qtyNum) - discountCents
      : 0n;
  const computedTotalStr = formatCentsPen(computedTotalCents);

  const pendingObligations = React.useMemo(
    () =>
      obligations.filter(
        (o) => o.obligationStatus === 'PENDING' || o.obligationStatus === 'PARTIAL',
      ),
    [obligations],
  );

  const activeMethodObj = paymentMethods.find((m) => m.code === selectedMethodCode);

  const handleLookupAttention = React.useCallback(
    async (rawCode?: string): Promise<void> => {
      const code = (rawCode ?? lookupCode).trim();
      if (!code) return;
      setLookingUp(true);
      setFeedback(null);
      const res = await clinicalApi.lookupAttentionForCash(code);
      setLookingUp(false);
      if (!res.ok || !res.data) {
        setLookupResult(null);
        setFeedback({
          variant: 'error',
          text: res.error ?? `No se encontró atención ni paciente para "${code}".`,
        });
        return;
      }
      const data = res.data;
      setLookupResult(data);
      setSalePatientId(data.patient.id);
      setPayerName(data.patient.fullName);
      setPayerDocNumber(data.patient.primaryIdentifier?.identifierNumber ?? '');
      setPayingExistingObligation(null);
      if (data.appointment?.doctor?.id) {
        setSaleDoctorId(data.appointment.doctor.id);
      }
      if (data.suggestedService?.id) {
        setSaleServiceId(data.suggestedService.id);
      }
      if (data.pendingObligations.length > 0) {
        setPayingExistingObligation(data.pendingObligations[0]!);
      }
    },
    [lookupCode],
  );

  React.useEffect(() => {
    if (initialLookupCode.trim()) {
      void handleLookupAttention(initialLookupCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLookupCode]);

  function enableSplitPayment(): void {
    setSplitPayment(true);
    setLegs([
      {
        id: `leg-${Date.now()}-1`,
        paymentMethodCode: selectedMethodCode,
        amountPen: computedTotalStr,
        externalReference: '',
      },
      {
        id: `leg-${Date.now()}-2`,
        paymentMethodCode: selectedMethodCode === 'CASH' ? 'YAPE' : 'CASH',
        amountPen: '0.00',
        externalReference: '',
      },
    ]);
  }

  async function handleOneStepCheckout(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeClosureId) {
      setFeedback({ variant: 'error', text: 'Primero abre la caja en la barra superior.' });
      return;
    }
    if (!payingExistingObligation && (!salePatientId || !saleServiceId)) {
      setFeedback({
        variant: 'error',
        text: 'Selecciona un paciente y el servicio a cobrar.',
      });
      return;
    }

    const paymentLegs = splitPayment
      ? legs
          .filter((l) => (tryParseCents(l.amountPen) ?? 0n) > 0n)
          .map((l) => ({
            paymentMethodCode: l.paymentMethodCode,
            amountPen: l.amountPen.trim(),
            externalReference: l.externalReference.trim() || undefined,
          }))
      : [
          {
            paymentMethodCode: selectedMethodCode,
            amountPen: computedTotalStr,
            externalReference: externalReference.trim() || undefined,
          },
        ];

    if (paymentLegs.length === 0) {
      setFeedback({ variant: 'error', text: 'Ingresa un monto válido para cobrar.' });
      return;
    }

    setBusy(true);
    setFeedback(null);

    try {
      let targetObligationId = payingExistingObligation?.id ?? null;

      // Paso automático: si no es un saldo previo, crea la venta internamente en 1 solo clic
      if (!targetObligationId) {
        const oblRes = await clinicalApi.createDirectSaleObligation({
          patientId: salePatientId,
          serviceId: saleServiceId,
          performingDoctorId: saleDoctorId || undefined,
          quantity: qtyNum,
          discountPen: showDiscount ? saleDiscountPen.trim() || '0.00' : '0.00',
          discountReason: showDiscount ? saleDiscountReason.trim() || undefined : undefined,
        });
        if (!oblRes.ok || !oblRes.data) {
          setFeedback({
            variant: 'error',
            text: oblRes.error ?? 'No se pudo registrar el servicio a cobrar.',
          });
          setBusy(false);
          return;
        }
        targetObligationId = oblRes.data.id;
      }

      const payRes = await clinicalApi.payObligation(targetObligationId, {
        cashClosureId: activeClosureId,
        idempotencyKey: `POS-${targetObligationId.slice(0, 8)}-${Date.now()}`,
        receiptType,
        ...(payerDocNumber.trim() ? { payerDocumentNumber: payerDocNumber.trim() } : {}),
        ...(payerName.trim() ? { payerName: payerName.trim() } : {}),
        legs: paymentLegs,
      });

      setBusy(false);

      if (!payRes.ok || !payRes.data) {
        setFeedback({
          variant: 'error',
          text: payRes.error ?? 'No se pudo completar el cobro.',
        });
        return;
      }

      // Reset limpio para el siguiente paciente
      setLookupCode('');
      setLookupResult(null);
      setSalePatientId('');
      setSaleServiceId('');
      setSaleDoctorId('');
      setSaleQty('1');
      setShowDiscount(false);
      setSaleDiscountPen('0.00');
      setSaleDiscountReason('');
      setExternalReference('');
      setSplitPayment(false);
      setPayingExistingObligation(null);

      setFeedback({
        variant: 'success',
        text: `¡Cobro realizado! Comprobante ${payRes.data.payments[0]?.receiptDisplayNumber ?? payRes.data.payments[0]?.paymentNumber ?? ''} listo para imprimir.`,
      });

      if (payRes.data.payments[0]) {
        setPrintPayment(payRes.data.payments[0]);
      }

      await onRefresh();
    } catch {
      setBusy(false);
      setFeedback({ variant: 'error', text: 'Error de conexión al procesar el cobro.' });
    }
  }

  async function handlePaymentAction(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!actionPayment) return;
    setBusy(true);
    setFeedback(null);
    const res =
      actionMode === 'VOID'
        ? await clinicalApi.voidPayment(actionPayment.id, actionReason.trim())
        : await clinicalApi.refundPayment(actionPayment.id, {
            amountPen: actionAmountPen.trim(),
            reason: actionReason.trim(),
            cashClosureId: activeClosureId ?? undefined,
          });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo procesar la operación.' });
      return;
    }
    setActionPayment(null);
    setActionAmountPen('');
    setActionReason('');
    setFeedback({
      variant: 'success',
      text:
        actionMode === 'VOID'
          ? `Comprobante ${res.data.paymentNumber} anulado.`
          : `Devolución registrada sobre ${res.data.paymentNumber}.`,
    });
    await onRefresh();
  }

  return (
    <div className="space-y-5">
      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

      {/* TARJETA ÚNICA DE COBRO RÁPIDO (3 PASOS CLAROS, 1 CLIC PARA COBRAR) */}
      <Card className="border-[#163F73]/25 shadow-sm">
        <CardHeader className="border-b border-border/60 bg-[#F7FAFC] pb-4">
          <CardTitle className="text-lg text-[#163F73]">Cobrar atención o servicio</CardTitle>
          <CardDescription>
            Busca al paciente por código de atención, ticket, HC o DNI, elige el servicio y cobra en
            un solo paso.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form onSubmit={handleOneStepCheckout} className="space-y-5">
            {/* PASO 1: PACIENTE */}
            <div className="space-y-2.5">
              <Label className="text-xs font-bold uppercase tracking-wider text-[#163F73]">
                1. Paciente
              </Label>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="flex gap-2">
                  <Input
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleLookupAttention();
                      }
                    }}
                    placeholder="N° Atención (CIT-...), Ticket (T-001), HC o DNI"
                    className="font-mono text-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={lookingUp || !lookupCode.trim()}
                    onClick={() => void handleLookupAttention()}
                  >
                    <Search className="mr-1.5 h-4 w-4" />
                    {lookingUp ? '...' : 'Buscar'}
                  </Button>
                </div>

                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={salePatientId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setSalePatientId(pid);
                    setPayingExistingObligation(null);
                    const p = patients.find((x) => x.id === pid);
                    if (p) {
                      setPayerName(`${p.firstName} ${p.lastName}`);
                    }
                  }}
                  required={!payingExistingObligation}
                >
                  <option value="">O selecciona un paciente de la lista...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({p.medicalRecordNumber})
                    </option>
                  ))}
                </select>
              </div>

              {lookupResult ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
                  <span>
                    <strong className="text-emerald-900">{lookupResult.patient.fullName}</strong> ·{' '}
                    {lookupResult.patient.medicalRecordNumber}
                    {lookupResult.appointment
                      ? ` · ${lookupResult.appointment.specialty.name} (${lookupResult.appointment.doctor.fullName})`
                      : ''}
                  </span>
                  {lookupResult.suggestedService ? (
                    <Badge variant="success">
                      Tarifa sugerida: {lookupResult.suggestedService.name} — S/{' '}
                      {lookupResult.suggestedService.basePricePen}
                    </Badge>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* PASO 2: SERVICIO / TARIFA */}
            {payingExistingObligation ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-sm">
                <div>
                  <p className="font-semibold text-foreground">
                    Cobrando saldo pendiente: {payingExistingObligation.service.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Paciente: {payingExistingObligation.patient?.firstName}{' '}
                    {payingExistingObligation.patient?.lastName} · Saldo: S/{' '}
                    {payingExistingObligation.pendingAmountPen}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setPayingExistingObligation(null)}
                >
                  Cambiar a nuevo cobro
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold uppercase tracking-wider text-[#163F73]">
                    2. Servicio a cobrar
                  </Label>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline hover:text-foreground"
                    onClick={() => setShowDiscount((v) => !v)}
                  >
                    {showDiscount ? 'Quitar descuento' : '+ Aplicar descuento'}
                  </button>
                </div>

                <div className="grid gap-3 md:grid-cols-12">
                  <div className="md:col-span-6">
                    <select
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm font-medium"
                      value={saleServiceId}
                      onChange={(e) => setSaleServiceId(e.target.value)}
                      required
                    >
                      <option value="">Selecciona el servicio / tarifa...</option>
                      {tariff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — S/ {s.basePricePen}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-4">
                    <select
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={saleDoctorId}
                      onChange={(e) => setSaleDoctorId(e.target.value)}
                    >
                      <option value="">Médico (opcional)</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <Input
                      type="number"
                      min={1}
                      value={saleQty}
                      onChange={(e) => setSaleQty(e.target.value)}
                      className="h-10 text-center"
                      title="Cantidad"
                    />
                  </div>
                </div>

                {showDiscount ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={saleDiscountPen}
                      onChange={(e) => setSaleDiscountPen(e.target.value)}
                      placeholder="Descuento en S/ (ej. 10.00)"
                    />
                    <Input
                      value={saleDiscountReason}
                      onChange={(e) => setSaleDiscountReason(e.target.value)}
                      placeholder="Motivo del descuento (opcional)"
                    />
                  </div>
                ) : null}
              </div>
            )}

            {/* PASO 3: MEDIO DE PAGO Y COMPROBANTE */}
            <div className="space-y-3 border-t border-border/60 pt-4">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold uppercase tracking-wider text-[#163F73]">
                  3. Medio de pago y comprobante
                </Label>
                {!splitPayment ? (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline hover:text-foreground"
                    onClick={enableSplitPayment}
                  >
                    + Dividir en 2 medios de pago
                  </button>
                ) : (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline hover:text-foreground"
                    onClick={() => setSplitPayment(false)}
                  >
                    Usar un solo medio de pago
                  </button>
                )}
              </div>

              {!splitPayment ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-2">
                    {paymentMethods.map((m) => {
                      const active = selectedMethodCode === m.code;
                      return (
                        <button
                          key={m.code}
                          type="button"
                          onClick={() => setSelectedMethodCode(m.code)}
                          className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                            active
                              ? 'border-[#163F73] bg-[#163F73] text-white shadow-xs'
                              : 'border-border bg-white text-foreground hover:border-[#163F73]/50'
                          }`}
                        >
                          {METHOD_SHORT_LABELS[m.code] ?? m.name}
                        </button>
                      );
                    })}
                  </div>

                  {selectedMethodCode !== 'CASH' ? (
                    <Input
                      value={externalReference}
                      onChange={(e) => setExternalReference(e.target.value)}
                      placeholder={
                        activeMethodObj?.requiresReference
                          ? 'N° de operación / voucher (obligatorio)'
                          : 'N° de operación Yape/Plin (opcional)'
                      }
                      required={Boolean(activeMethodObj?.requiresReference)}
                      className="max-w-sm"
                    />
                  ) : null}
                </div>
              ) : (
                <div className="space-y-2">
                  {legs.map((leg) => (
                    <div key={leg.id} className="grid grid-cols-12 items-center gap-2">
                      <select
                        className="col-span-4 h-9 rounded-md border border-input bg-background px-2 text-sm"
                        value={leg.paymentMethodCode}
                        onChange={(e) =>
                          setLegs((prev) =>
                            prev.map((l) =>
                              l.id === leg.id ? { ...l, paymentMethodCode: e.target.value } : l,
                            ),
                          )
                        }
                      >
                        {paymentMethods.map((m) => (
                          <option key={m.code} value={m.code}>
                            {METHOD_SHORT_LABELS[m.code] ?? m.name}
                          </option>
                        ))}
                      </select>
                      <Input
                        className="col-span-3"
                        value={leg.amountPen}
                        onChange={(e) =>
                          setLegs((prev) =>
                            prev.map((l) =>
                              l.id === leg.id ? { ...l, amountPen: e.target.value } : l,
                            ),
                          )
                        }
                        placeholder="0.00"
                      />
                      <Input
                        className="col-span-4"
                        value={leg.externalReference}
                        onChange={(e) =>
                          setLegs((prev) =>
                            prev.map((l) =>
                              l.id === leg.id ? { ...l, externalReference: e.target.value } : l,
                            ),
                          )
                        }
                        placeholder="Referencia (opcional)"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="col-span-1"
                        disabled={legs.length <= 1}
                        onClick={() => setLegs((prev) => prev.filter((l) => l.id !== leg.id))}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setLegs((prev) => [
                        ...prev,
                        {
                          id: `leg-${Date.now()}`,
                          paymentMethodCode: 'YAPE',
                          amountPen: '0.00',
                          externalReference: '',
                        },
                      ])
                    }
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Agregar medio
                  </Button>
                </div>
              )}

              {/* Comprobante + Total + Botón grande de Cobro */}
              <div className="flex flex-col gap-3 rounded-xl border border-[#D6E1E8] bg-[#F7FAFC] p-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Comprobante</Label>
                    <select
                      className="h-9 rounded-md border border-input bg-white px-2.5 text-sm"
                      value={receiptType}
                      onChange={(e) =>
                        setReceiptType(e.target.value as 'NOTA_VENTA' | 'BOLETA' | 'FACTURA')
                      }
                    >
                      <option value="NOTA_VENTA">Nota de Venta</option>
                      <option value="BOLETA">Boleta de Venta</option>
                      <option value="FACTURA">Factura (con RUC)</option>
                    </select>
                  </div>

                  {receiptType === 'FACTURA' ? (
                    <>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">RUC</Label>
                        <Input
                          className="h-9 w-36 bg-white"
                          value={payerDocNumber}
                          onChange={(e) => setPayerDocNumber(e.target.value)}
                          placeholder="11 dígitos"
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Razón Social</Label>
                        <Input
                          className="h-9 w-52 bg-white"
                          value={payerName}
                          onChange={(e) => setPayerName(e.target.value)}
                          placeholder="Empresa S.A.C."
                          required
                        />
                      </div>
                    </>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-right">
                    <p className="text-[11px] font-semibold uppercase text-muted-foreground">
                      Total a cobrar
                    </p>
                    <p className="font-mono text-2xl font-bold text-[#163F73] tabular-nums">
                      S/ {computedTotalStr}
                    </p>
                  </div>

                  <Button
                    type="submit"
                    size="lg"
                    disabled={busy || !activeClosureId || computedTotalCents <= 0n}
                    className="h-11 bg-[#163F73] px-6 text-sm font-bold text-white hover:bg-[#0E2C52]"
                  >
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    {busy ? 'Cobrando...' : 'Cobrar e Imprimir'}
                  </Button>
                </div>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* SALDOS PENDIENTES (OCULTO POR DEFECTO, SOLO SUTIL SI EXISTEN) */}
      {pendingObligations.length > 0 ? (
        <div className="rounded-lg border border-border bg-white px-4 py-2.5">
          <button
            type="button"
            onClick={() => setShowPending((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <span>Saldos pendientes anteriores ({pendingObligations.length})</span>
            {showPending ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {showPending ? (
            <div className="mt-3 divide-y divide-border/60 text-sm">
              {pendingObligations.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <span className="font-medium">
                      {o.patient ? `${o.patient.firstName} ${o.patient.lastName}` : 'Paciente'}
                    </span>{' '}
                    · <span className="text-muted-foreground">{o.service.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="warning">Saldo: S/ {o.pendingAmountPen}</Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPayingExistingObligation(o);
                        setShowPending(false);
                      }}
                    >
                      Cobrar ahora
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ÚLTIMOS COBROS (LISTA SIMPLE Y LIMPIA) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Últimos cobros realizados</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2 pr-3">Hora</th>
                <th className="py-2 pr-3">Comprobante</th>
                <th className="py-2 pr-3">Paciente</th>
                <th className="py-2 pr-3">Servicio</th>
                <th className="py-2 pr-3">Pago</th>
                <th className="py-2 pr-3 text-right">Monto</th>
                <th className="py-2 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-muted-foreground">
                    Aún no hay cobros registrados.
                  </td>
                </tr>
              ) : (
                payments.slice(0, 20).map((p) => (
                  <tr key={p.id} className="border-b border-border/50">
                    <td className="py-2.5 pr-3 font-mono text-xs text-muted-foreground">
                      {p.paidAt.slice(11, 16)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs font-semibold">
                      {p.receiptDisplayNumber ?? p.paymentNumber}
                    </td>
                    <td className="py-2.5 pr-3">
                      {p.patient
                        ? `${p.patient.firstName} ${p.patient.lastName}`
                        : (p.payerName ?? '—')}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">
                      {p.allocations?.[0]?.serviceName ?? 'Servicio clínico'}
                    </td>
                    <td className="py-2.5 pr-3 text-xs">
                      {METHOD_SHORT_LABELS[p.paymentMethodCode] ?? p.paymentMethodName}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">
                      S/ {p.netAmountPen}
                      {p.status !== 'COMPLETED' ? (
                        <Badge variant="outline" className="ml-1.5 text-[10px]">
                          {p.status}
                        </Badge>
                      ) : null}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button size="sm" variant="outline" onClick={() => setPrintPayment(p)}>
                          <Printer className="mr-1 h-3.5 w-3.5" />
                          Imprimir
                        </Button>
                        {p.status === 'COMPLETED' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Anular pago"
                            onClick={() => {
                              setActionPayment(p);
                              setActionMode('VOID');
                              setActionReason('');
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
                          </Button>
                        ) : null}
                        {p.status === 'COMPLETED' || p.status === 'PARTIALLY_REFUNDED' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Devolver dinero"
                            onClick={() => {
                              setActionPayment(p);
                              setActionMode('REFUND');
                              setActionAmountPen(p.netAmountPen);
                              setActionReason('');
                            }}
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Modal limpio de Anulación / Devolución */}
      <Dialog open={Boolean(actionPayment)} onOpenChange={(o) => !o && setActionPayment(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {actionMode === 'VOID' ? 'Anular comprobante' : 'Devolver pago'}
            </DialogTitle>
            <DialogDescription>
              Comprobante: {actionPayment?.receiptDisplayNumber ?? actionPayment?.paymentNumber} ·
              Monto neto: S/ {actionPayment?.netAmountPen}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePaymentAction} className="space-y-3">
            {actionMode === 'REFUND' ? (
              <div className="space-y-1">
                <Label className="text-xs">Monto a devolver (S/)</Label>
                <Input
                  value={actionAmountPen}
                  onChange={(e) => setActionAmountPen(e.target.value)}
                  required
                />
              </div>
            ) : null}
            <div className="space-y-1">
              <Label className="text-xs">Motivo</Label>
              <Input
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Ej. Error de digitación o cancelación del paciente"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActionPayment(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Confirmar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ReceiptPrintModal payment={printPayment} onClose={() => setPrintPayment(null)} />
    </div>
  );
}
