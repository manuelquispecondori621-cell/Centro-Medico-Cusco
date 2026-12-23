'use client';

import * as React from 'react';
import { Plus, Printer, Receipt, RotateCcw, Search, Trash2, XCircle } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  // Vínculo Atención <-> Caja: búsqueda rápida por N° de atención / Ticket / HC / DNI
  const [lookupCode, setLookupCode] = React.useState(initialLookupCode);
  const [lookupResult, setLookupResult] = React.useState<CashAttentionLookupResult | null>(null);
  const [lookingUp, setLookingUp] = React.useState(false);

  // New direct sale / obligation form
  const [salePatientId, setSalePatientId] = React.useState('');
  const [saleServiceId, setSaleServiceId] = React.useState('');
  const [saleDoctorId, setSaleDoctorId] = React.useState('');
  const [saleQty, setSaleQty] = React.useState('1');
  const [saleDiscountPen, setSaleDiscountPen] = React.useState('0.00');
  const [saleDiscountReason, setSaleDiscountReason] = React.useState('');

  // Selected obligation for combined / partial payment
  const [selectedObligationId, setSelectedObligationId] = React.useState<string | null>(null);
  const [receiptType, setReceiptType] = React.useState<'NOTA_VENTA' | 'BOLETA' | 'FACTURA'>(
    'NOTA_VENTA',
  );
  const [payerDocNumber, setPayerDocNumber] = React.useState('');
  const [payerName, setPayerName] = React.useState('');
  const [legs, setLegs] = React.useState<PaymentLegDraft[]>([
    { id: 'leg-1', paymentMethodCode: 'CASH', amountPen: '', externalReference: '' },
  ]);
  const [idempotencyKey, setIdempotencyKey] = React.useState('');

  // Void / Refund controls
  const [actionPaymentId, setActionPaymentId] = React.useState<string | null>(null);
  const [actionMode, setActionMode] = React.useState<'VOID' | 'REFUND'>('REFUND');
  const [actionAmountPen, setActionAmountPen] = React.useState('');
  const [actionReason, setActionReason] = React.useState('');
  const [printPayment, setPrintPayment] = React.useState<PaymentRecordItem | null>(null);

  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const selectedObligation = obligations.find((o) => o.id === selectedObligationId) ?? null;

  const totalLegsCents = legs.reduce((acc, l) => {
    const c = tryParseCents(l.amountPen);
    return acc + (c ?? 0n);
  }, 0n);

  function selectForPayment(obl: FinancialObligationItem): void {
    setSelectedObligationId(obl.id);
    setLegs([
      {
        id: `leg-${Date.now()}`,
        paymentMethodCode: paymentMethods[0]?.code ?? 'CASH',
        amountPen: obl.pendingAmountPen,
        externalReference: '',
      },
    ]);
    setIdempotencyKey(`UI-${obl.obligationCode ?? obl.id.slice(0, 8)}-${Date.now()}`);
    setFeedback(null);
  }

  function addLeg(): void {
    const fallbackMethod = paymentMethods.find((m) => m.code === 'YAPE')?.code ?? 'YAPE';
    setLegs((prev) => [
      ...prev,
      {
        id: `leg-${Date.now()}-${prev.length + 1}`,
        paymentMethodCode: fallbackMethod,
        amountPen: '',
        externalReference: '',
      },
    ]);
  }

  function removeLeg(id: string): void {
    setLegs((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  }

  async function handleCreateDirectSale(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!salePatientId || !saleServiceId) return;
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.createDirectSaleObligation({
      patientId: salePatientId,
      serviceId: saleServiceId,
      performingDoctorId: saleDoctorId || undefined,
      quantity: Number.parseInt(saleQty, 10) || 1,
      discountPen: saleDiscountPen.trim() || '0.00',
      discountReason: saleDiscountReason.trim() || undefined,
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo generar la obligación.',
      });
      return;
    }
    setSaleDiscountPen('0.00');
    setSaleDiscountReason('');
    setFeedback({
      variant: 'success',
      text: `Obligación ${res.data.obligationCode ?? ''} generada por S/ ${res.data.subtotalPen}.`,
    });
    await onRefresh();
    selectForPayment(res.data);
  }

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
      if (data.appointment?.doctor?.id) {
        setSaleDoctorId(data.appointment.doctor.id);
      }
      if (data.suggestedService?.id) {
        setSaleServiceId(data.suggestedService.id);
      }
      if (data.pendingObligations.length > 0) {
        selectForPayment(data.pendingObligations[0]!);
      }
      setFeedback({
        variant: 'success',
        text: `Datos cargados automáticamente: ${data.patient.fullName} (${data.patient.medicalRecordNumber})${
          data.appointment ? ` · Atención ${data.appointment.appointmentCode}` : ''
        }.`,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lookupCode, paymentMethods],
  );

  React.useEffect(() => {
    if (initialLookupCode.trim()) {
      void handleLookupAttention(initialLookupCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLookupCode]);

  async function handlePayObligation(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!selectedObligation) return;
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.payObligation(selectedObligation.id, {
      cashClosureId: activeClosureId ?? undefined,
      idempotencyKey: idempotencyKey.trim() || undefined,
      receiptType,
      ...(payerDocNumber.trim() ? { payerDocumentNumber: payerDocNumber.trim() } : {}),
      ...(payerName.trim() ? { payerName: payerName.trim() } : {}),
      legs: legs.map((l) => ({
        paymentMethodCode: l.paymentMethodCode,
        amountPen: l.amountPen.trim(),
        externalReference: l.externalReference.trim() || undefined,
      })),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo registrar el pago.',
      });
      return;
    }
    const count = res.data.payments.length;
    setFeedback({
      variant: 'success',
      text: res.data.idempotentReplay
        ? 'Reintento idempotente detectado: se devolvieron los pagos ya registrados sin duplicar.'
        : `Se registraron ${count} pago(s) independiente(s). Saldo pendiente: S/ ${res.data.obligation.pendingAmountPen}.`,
    });
    if (res.data.obligation.obligationStatus === 'PAID') {
      setSelectedObligationId(null);
    }
    if (res.data.payments[0]) {
      setPrintPayment(res.data.payments[0]);
    }
    await onRefresh();
  }

  async function handlePaymentAction(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!actionPaymentId) return;
    setBusy(true);
    setFeedback(null);
    const res =
      actionMode === 'VOID'
        ? await clinicalApi.voidPayment(actionPaymentId, actionReason.trim())
        : await clinicalApi.refundPayment(actionPaymentId, {
            amountPen: actionAmountPen.trim(),
            reason: actionReason.trim(),
            cashClosureId: activeClosureId ?? undefined,
          });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo procesar la operación.',
      });
      return;
    }
    setActionPaymentId(null);
    setActionAmountPen('');
    setActionReason('');
    setFeedback({
      variant: 'success',
      text:
        actionMode === 'VOID'
          ? `Pago ${res.data.paymentNumber} anulado correctamente.`
          : `Devolución aplicada sobre pago ${res.data.paymentNumber} (estado: ${res.data.status}).`,
    });
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

      {/* Vínculo Atención <-> Caja: búsqueda en 1 paso por N° Atención, Ticket, HC o DNI */}
      <Card className="border-[#163F73]/25 bg-[#F7FAFC]">
        <CardHeader className="pb-2">
          <CardTitle className="text-base text-[#163F73]">
            Cobro Rápido por N° de Atención / Ticket / HC / DNI
          </CardTitle>
          <CardDescription>
            Ingrese el código generado en recepción (ej. CIT-..., T-001, HC-... o DNI) para jalar
            automáticamente los datos del paciente, médico y tarifa sugerida.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleLookupAttention();
            }}
            className="flex flex-wrap gap-2"
          >
            <Input
              value={lookupCode}
              onChange={(e) => setLookupCode(e.target.value)}
              placeholder="Ej. CIT-20261223-A1B2C3, T-001, HC-2026-123456 o DNI..."
              className="max-w-md bg-white font-mono text-sm"
            />
            <Button
              type="submit"
              disabled={lookingUp || !lookupCode.trim()}
              className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
            >
              <Search className="mr-1.5 h-4 w-4" />
              {lookingUp ? 'Buscando...' : 'Jalar datos del paciente'}
            </Button>
          </form>

          {lookupResult ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#B8DFE4] bg-white px-3.5 py-2.5 text-xs">
              <div className="space-y-0.5">
                <p className="font-bold text-[#142638]">
                  {lookupResult.patient.fullName}{' '}
                  <span className="font-mono font-normal text-[#163F73]">
                    ({lookupResult.patient.medicalRecordNumber})
                  </span>
                </p>
                <p className="text-[#536778]">
                  {lookupResult.patient.primaryIdentifier
                    ? `${lookupResult.patient.primaryIdentifier.identifierType}: ${lookupResult.patient.primaryIdentifier.identifierNumber}`
                    : 'Sin documento'}{' '}
                  {lookupResult.appointment
                    ? `· Atención: ${lookupResult.appointment.appointmentCode}${
                        lookupResult.appointment.ticketNumber
                          ? ` (${lookupResult.appointment.ticketNumber})`
                          : ''
                      } · ${lookupResult.appointment.specialty.name} · ${lookupResult.appointment.doctor.fullName}`
                    : ''}
                </p>
              </div>
              {lookupResult.suggestedService ? (
                <Badge variant="success">
                  Tarifa sugerida: {lookupResult.suggestedService.name} — S/{' '}
                  {lookupResult.suggestedService.basePricePen}
                </Badge>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Crear venta directa / obligación */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nueva Venta Directa / Obligación</CardTitle>
            <CardDescription>
              Separa la deuda del pago. No altera el estado clínico de ninguna cita.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateDirectSale} className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="sale-patient" className="text-xs">
                    Paciente
                  </Label>
                  <select
                    id="sale-patient"
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    value={salePatientId}
                    onChange={(e) => setSalePatientId(e.target.value)}
                    required
                  >
                    <option value="">Seleccionar paciente...</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.medicalRecordNumber} — {p.firstName} {p.lastName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="sale-service" className="text-xs">
                    Servicio del tarifario
                  </Label>
                  <select
                    id="sale-service"
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    value={saleServiceId}
                    onChange={(e) => setSaleServiceId(e.target.value)}
                    required
                  >
                    <option value="">Seleccionar servicio...</option>
                    {tariff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name} (S/ {s.basePricePen})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs">Médico (opcional)</Label>
                  <select
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    value={saleDoctorId}
                    onChange={(e) => setSaleDoctorId(e.target.value)}
                  >
                    <option value="">Sin médico</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.shortCode} — {d.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Cantidad</Label>
                  <Input
                    type="number"
                    min={1}
                    value={saleQty}
                    onChange={(e) => setSaleQty(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Descuento (S/)</Label>
                  <Input
                    value={saleDiscountPen}
                    onChange={(e) => setSaleDiscountPen(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <Input
                  value={saleDiscountReason}
                  onChange={(e) => setSaleDiscountReason(e.target.value)}
                  placeholder="Motivo del descuento (obligatorio si descuento > 0.00)"
                />
                <Button type="submit" disabled={busy}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Generar Deuda
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Cobro completo, parcial o combinado */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Cobro Completo, Parcial o Combinado (Multi-Método)
            </CardTitle>
            <CardDescription>
              Ejemplo: S/ 100.00 pagado S/ 60.00 Efectivo + S/ 40.00 Yape crea 2 pagos
              independientes.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedObligation ? (
              <p className="text-sm text-muted-foreground">
                Seleccione una obligación pendiente o parcial de la tabla inferior para cobrar.
              </p>
            ) : (
              <form onSubmit={handlePayObligation} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 p-2.5 text-sm">
                  <div>
                    <span className="font-semibold">{selectedObligation.service.name}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {selectedObligation.obligationCode}
                    </span>
                  </div>
                  <Badge variant="warning">Saldo: S/ {selectedObligation.pendingAmountPen}</Badge>
                </div>

                {/* Tipo de Comprobante (Nota de Venta / Boleta / Factura) */}
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo de comprobante</Label>
                    <select
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                      value={receiptType}
                      onChange={(e) =>
                        setReceiptType(e.target.value as 'NOTA_VENTA' | 'BOLETA' | 'FACTURA')
                      }
                    >
                      <option value="NOTA_VENTA">Nota de Venta (Ticket 80mm / A4)</option>
                      <option value="BOLETA">Boleta de Venta (Interna)</option>
                      <option value="FACTURA">Factura (Interna con RUC)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {receiptType === 'FACTURA' ? 'RUC Cliente' : 'DNI / Doc. (opcional)'}
                    </Label>
                    <Input
                      value={payerDocNumber}
                      onChange={(e) => setPayerDocNumber(e.target.value)}
                      placeholder={receiptType === 'FACTURA' ? '11 dígitos RUC' : 'DNI paciente'}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {receiptType === 'FACTURA' ? 'Razón Social' : 'Nombre en comprobante'}
                    </Label>
                    <Input
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      placeholder="Nombre o razón social"
                    />
                  </div>
                </div>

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
                            {m.name}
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
                        placeholder="60.00"
                        required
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
                        placeholder="Ref. / N° operación"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="col-span-1"
                        onClick={() => removeLeg(leg.id)}
                        disabled={legs.length <= 1}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={addLeg}>
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Agregar otro método
                  </Button>
                  <div className="text-sm font-semibold">
                    Total a cobrar: S/ {formatCentsPen(totalLegsCents)}
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button type="submit" disabled={busy || !activeClosureId}>
                    <Receipt className="mr-1.5 h-4 w-4" />
                    Registrar {legs.length > 1 ? `Pago Combinado (${legs.length})` : 'Pago'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setSelectedObligationId(null)}
                  >
                    Cancelar
                  </Button>
                </div>
                {!activeClosureId ? (
                  <p className="text-xs text-amber-600">
                    Debe abrir una caja antes de registrar cobros.
                  </p>
                ) : null}
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tabla de Obligaciones */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Obligaciones Financieras (Citas y Ventas Directas)
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2 pr-3">Código</th>
                <th className="py-2 pr-3">Paciente</th>
                <th className="py-2 pr-3">Servicio</th>
                <th className="py-2 pr-3">Neto</th>
                <th className="py-2 pr-3">Pagado</th>
                <th className="py-2 pr-3">Saldo</th>
                <th className="py-2 pr-3">Estado</th>
                <th className="py-2">Acción</th>
              </tr>
            </thead>
            <tbody>
              {obligations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-4 text-center text-muted-foreground">
                    Sin obligaciones registradas.
                  </td>
                </tr>
              ) : (
                obligations.map((o) => (
                  <tr key={o.id} className="border-b border-border/50">
                    <td className="py-2 pr-3 font-mono text-xs">{o.obligationCode ?? '—'}</td>
                    <td className="py-2 pr-3">
                      {o.patient ? `${o.patient.firstName} ${o.patient.lastName}` : '—'}
                    </td>
                    <td className="py-2 pr-3">{o.service.name}</td>
                    <td className="py-2 pr-3 font-medium">S/ {o.subtotalPen}</td>
                    <td className="py-2 pr-3">S/ {o.paidAmountPen}</td>
                    <td className="py-2 pr-3 font-semibold">S/ {o.pendingAmountPen}</td>
                    <td className="py-2 pr-3">
                      <Badge
                        variant={
                          o.obligationStatus === 'PAID'
                            ? 'success'
                            : o.obligationStatus === 'PARTIAL'
                              ? 'warning'
                              : 'outline'
                        }
                      >
                        {o.obligationStatus}
                      </Badge>
                    </td>
                    <td className="py-2">
                      {o.obligationStatus === 'PENDING' || o.obligationStatus === 'PARTIAL' ? (
                        <Button size="sm" variant="outline" onClick={() => selectForPayment(o)}>
                          Cobrar
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Pagos registrados + Anulación / Devolución */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Pagos Independientes, Anulaciones y Devoluciones
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 overflow-x-auto">
          {actionPaymentId ? (
            <form
              onSubmit={handlePaymentAction}
              className="grid gap-2 rounded-md border border-border bg-muted/40 p-3 sm:grid-cols-4 sm:items-end"
            >
              {actionMode === 'REFUND' ? (
                <div className="space-y-1">
                  <Label className="text-xs">Monto a devolver (S/)</Label>
                  <Input
                    value={actionAmountPen}
                    onChange={(e) => setActionAmountPen(e.target.value)}
                    placeholder="20.00"
                    required
                  />
                </div>
              ) : null}
              <div
                className={
                  actionMode === 'REFUND' ? 'space-y-1 sm:col-span-2' : 'space-y-1 sm:col-span-3'
                }
              >
                <Label className="text-xs">
                  Justificación obligatoria ({actionMode === 'VOID' ? 'Anulación' : 'Devolución'})
                </Label>
                <Input
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Motivo auditable (mín. 5 caracteres)"
                  required
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={busy}>
                  Confirmar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setActionPaymentId(null)}
                >
                  Cancelar
                </Button>
              </div>
            </form>
          ) : null}

          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2 pr-3">N° Pago</th>
                <th className="py-2 pr-3">Método</th>
                <th className="py-2 pr-3">Total</th>
                <th className="py-2 pr-3">Devuelto</th>
                <th className="py-2 pr-3">Neto</th>
                <th className="py-2 pr-3">Estado</th>
                <th className="py-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-4 text-center text-muted-foreground">
                    Sin pagos registrados.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="border-b border-border/50">
                    <td className="py-2 pr-3 font-mono text-xs">{p.paymentNumber}</td>
                    <td className="py-2 pr-3">{p.paymentMethodName}</td>
                    <td className="py-2 pr-3">S/ {p.totalAmountPen}</td>
                    <td className="py-2 pr-3">S/ {p.refundedAmountPen}</td>
                    <td className="py-2 pr-3 font-semibold">S/ {p.netAmountPen}</td>
                    <td className="py-2 pr-3">
                      <Badge
                        variant={
                          p.status === 'COMPLETED'
                            ? 'success'
                            : p.status === 'PARTIALLY_REFUNDED'
                              ? 'warning'
                              : 'outline'
                        }
                      >
                        {p.status}
                      </Badge>
                    </td>
                    <td className="flex flex-wrap gap-1.5 py-2">
                      <Button size="sm" variant="outline" onClick={() => setPrintPayment(p)}>
                        <Printer className="mr-1 h-3.5 w-3.5" />
                        Comprobante
                      </Button>
                      {p.status === 'COMPLETED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setActionPaymentId(p.id);
                            setActionMode('VOID');
                            setActionReason('');
                          }}
                        >
                          <XCircle className="mr-1 h-3.5 w-3.5" />
                          Anular
                        </Button>
                      ) : null}
                      {p.status === 'COMPLETED' || p.status === 'PARTIALLY_REFUNDED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setActionPaymentId(p.id);
                            setActionMode('REFUND');
                            setActionAmountPen(p.netAmountPen);
                            setActionReason('');
                          }}
                        >
                          <RotateCcw className="mr-1 h-3.5 w-3.5" />
                          Devolver
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <ReceiptPrintModal payment={printPayment} onClose={() => setPrintPayment(null)} />
    </div>
  );
}
