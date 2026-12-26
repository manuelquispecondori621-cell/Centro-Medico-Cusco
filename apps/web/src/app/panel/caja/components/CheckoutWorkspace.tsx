'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { DocumentLookupButton } from '@/components/lookup/DocumentLookupButton';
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

  // Paso 2: Servicio / Tarifa + extras automáticos de Laboratorio y Receta (Farmacia)
  const [saleServiceId, setSaleServiceId] = React.useState('');
  const [saleDoctorId, setSaleDoctorId] = React.useState('');
  const [saleQty, setSaleQty] = React.useState('1');
  const [includeConsultation, setIncludeConsultation] = React.useState(true);
  const [includeLab, setIncludeLab] = React.useState(false);
  const [labPricePen, setLabPricePen] = React.useState('35.00');
  const [includePharmacy, setIncludePharmacy] = React.useState(false);
  const [pharmacyPricePen, setPharmacyPricePen] = React.useState('25.00');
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
    'BOLETA',
  );
  const [autoPrintOnCheckout, setAutoPrintOnCheckout] = React.useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('clinica_caja_autoprint');
    return saved === null ? true : saved === 'true';
  });
  const [payerDocNumber, setPayerDocNumber] = React.useState('');
  const [payerName, setPayerName] = React.useState('');
  const [payerAddress, setPayerAddress] = React.useState('');
  const [payerEmail, setPayerEmail] = React.useState('');
  const [rucSunatMeta, setRucSunatMeta] = React.useState<{
    estado: string;
    condicion: string;
  } | null>(null);
  const [payerLookupMsg, setPayerLookupMsg] = React.useState<{
    variant: 'info' | 'success' | 'warning';
    text: string;
  } | null>(null);
  const [retryingPaymentId, setRetryingPaymentId] = React.useState<string | null>(null);

  // Cobro de saldo pendiente existente (solo si el usuario elige uno)
  const [showPending, setShowPending] = React.useState(false);
  const [payingExistingObligation, setPayingExistingObligation] =
    React.useState<FinancialObligationItem | null>(null);

  // Anular / Devolver en modal limpio
  const [actionPayment, setActionPayment] = React.useState<PaymentRecordItem | null>(null);
  const [actionMode, setActionMode] = React.useState<'VOID' | 'REFUND'>('VOID');
  const [actionAmountPen, setActionAmountPen] = React.useState('');
  const [actionReason, setActionReason] = React.useState('');

  // Impresión de comprobante + receta recién cobrada
  const [printPayments, setPrintPayments] = React.useState<PaymentRecordItem[]>([]);
  const [printAutoTrigger, setPrintAutoTrigger] = React.useState(false);
  const [lastPaidPrescriptionId, setLastPaidPrescriptionId] = React.useState<string | null>(null);

  // Alerta en vivo de pacientes finalizados / con receta emitida listos para cobrar
  const readyToChargeQuery = useQuery({
    queryKey: ['cash', 'ready-to-charge-workspace'],
    queryFn: async () => {
      const res = await clinicalApi.listReadyToCharge();
      return res.ok && res.data ? res.data.items : [];
    },
    refetchInterval: 8_000,
  });
  const readyToChargeItems = readyToChargeQuery.data ?? [];

  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const selectedService = tariff.find((s) => s.id === saleServiceId) ?? null;
  const labTariffService =
    tariff.find((s) => s.code === 'LAB-EXA') ??
    tariff.find((s) => s.name.toLowerCase().includes('laboratorio')) ??
    tariff[0] ??
    null;
  const pharmacyTariffService =
    tariff.find((s) => s.code === 'FARM-REC') ??
    tariff.find((s) => s.name.toLowerCase().includes('farmacia') || s.name.toLowerCase().includes('medic')) ??
    tariff[0] ??
    null;

  const qtyNum = Math.max(1, Number.parseInt(saleQty, 10) || 1);
  const unitCents = selectedService ? (tryParseCents(selectedService.basePricePen) ?? 0n) : 0n;
  const discountCents = showDiscount ? (tryParseCents(saleDiscountPen) ?? 0n) : 0n;
  const consultNetCents =
    includeConsultation && selectedService
      ? unitCents * BigInt(qtyNum) > discountCents
        ? unitCents * BigInt(qtyNum) - discountCents
        : 0n
      : 0n;
  const labCents = includeLab ? (tryParseCents(labPricePen) ?? 0n) : 0n;
  const pharmacyCents = includePharmacy ? (tryParseCents(pharmacyPricePen) ?? 0n) : 0n;

  const computedTotalCents = payingExistingObligation
    ? (tryParseCents(payingExistingObligation.pendingAmountPen) ?? 0n)
    : consultNetCents + labCents + pharmacyCents;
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
      setIncludeConsultation(true);
      const hasLab = (data.ancillaryOrders ?? []).length > 0;
      const pendingRxs = (data.prescriptions ?? []).filter(
        (rx) => rx.pharmacyPaymentStatus === 'PENDING_PAYMENT',
      );
      const hasPendingRx = pendingRxs.length > 0;
      setIncludeLab(hasLab);
      setIncludePharmacy(hasPendingRx);
      if (labTariffService?.basePricePen) setLabPricePen(labTariffService.basePricePen);
      const estimatedRxTotal = pendingRxs.reduce(
        (acc, rx) => acc + (rx.estimatedTotalPen ? Number(rx.estimatedTotalPen) : 0),
        0,
      );
      if (estimatedRxTotal > 0) {
        setPharmacyPricePen(estimatedRxTotal.toFixed(2));
      } else if (pharmacyTariffService?.basePricePen) {
        setPharmacyPricePen(pharmacyTariffService.basePricePen);
      }
      // Solo activar modo "saldo pendiente previo" si NO hay laboratorio ni receta nueva detectada
      if (!hasLab && !hasPendingRx && data.pendingObligations.length > 0) {
        setPayingExistingObligation(data.pendingObligations[0]!);
      }
    },
    [lookupCode, labTariffService?.basePricePen, pharmacyTariffService?.basePricePen],
  );

  async function handleOpenPrescriptionPdf(rxId: string): Promise<void> {
    const tab = window.open('', '_blank');
    const res = await clinicalApi.downloadPrescriptionPdf(rxId);
    if (!res.ok || !res.data) {
      if (tab) tab.close();
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo abrir el PDF de la receta.' });
      return;
    }
    const url = URL.createObjectURL(res.data);
    if (tab) tab.location.href = url;
    else window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  }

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
    if (
      !payingExistingObligation &&
      (!salePatientId || ((!includeConsultation || !saleServiceId) && !includeLab && !includePharmacy))
    ) {
      setFeedback({
        variant: 'error',
        text: 'Selecciona un paciente y al menos un concepto a cobrar (Consulta, Laboratorio o Receta).',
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
      const paidReceipts: PaymentRecordItem[] = [];

      if (payingExistingObligation) {
        const payRes = await clinicalApi.payObligation(payingExistingObligation.id, {
          cashClosureId: activeClosureId,
          idempotencyKey: `POS-${payingExistingObligation.id.slice(0, 8)}-${Date.now()}`,
          receiptType,
          ...(receiptType === 'BOLETA' && /^\d{8}$/.test(payerDocNumber.trim())
            ? { payerDocumentType: 'DNI' as const }
            : {}),
          ...(payerDocNumber.trim() ? { payerDocumentNumber: payerDocNumber.trim() } : {}),
          ...(payerName.trim() ? { payerName: payerName.trim() } : {}),
          ...(payerAddress.trim() ? { payerAddress: payerAddress.trim() } : {}),
          ...(payerEmail.trim() ? { payerEmail: payerEmail.trim() } : {}),
          legs: paymentLegs,
        });
        if (!payRes.ok || !payRes.data) {
          setBusy(false);
          setFeedback({ variant: 'error', text: payRes.error ?? 'No se pudo completar el cobro.' });
          return;
        }
        if (payRes.data.payments[0]) paidReceipts.push(payRes.data.payments[0]);
      } else {
        // Armar los conceptos marcados (Consulta + Laboratorio + Receta Farmacia)
        const itemsToCharge: Array<{
          serviceId: string;
          quantity: number;
          unitPricePen?: string;
          discountPen?: string;
          discountReason?: string;
          amountCents: bigint;
          isPharmacy?: boolean;
        }> = [];

        if (includeConsultation && saleServiceId && consultNetCents > 0n) {
          itemsToCharge.push({
            serviceId: saleServiceId,
            quantity: qtyNum,
            discountPen: showDiscount ? saleDiscountPen.trim() || '0.00' : '0.00',
            discountReason: showDiscount ? saleDiscountReason.trim() || undefined : undefined,
            amountCents: consultNetCents,
          });
        }
        if (includeLab && labTariffService && labCents > 0n) {
          itemsToCharge.push({
            serviceId: labTariffService.id,
            quantity: 1,
            unitPricePen: formatCentsPen(labCents),
            amountCents: labCents,
          });
        }
        if (includePharmacy && pharmacyTariffService && pharmacyCents > 0n) {
          itemsToCharge.push({
            serviceId: pharmacyTariffService.id,
            quantity: 1,
            unitPricePen: formatCentsPen(pharmacyCents),
            amountCents: pharmacyCents,
            isPharmacy: true,
          });
        }

        if (itemsToCharge.length === 0) {
          setBusy(false);
          setFeedback({ variant: 'error', text: 'El monto a cobrar debe ser mayor a S/ 0.00.' });
          return;
        }

        for (let idx = 0; idx < itemsToCharge.length; idx++) {
          const item = itemsToCharge[idx]!;
          const oblRes = await clinicalApi.createDirectSaleObligation({
            patientId: salePatientId,
            serviceId: item.serviceId,
            performingDoctorId: saleDoctorId || undefined,
            quantity: item.quantity,
            ...(item.unitPricePen ? { unitPricePen: item.unitPricePen } : {}),
            ...(item.discountPen ? { discountPen: item.discountPen } : {}),
            ...(item.discountReason ? { discountReason: item.discountReason } : {}),
          });
          if (!oblRes.ok || !oblRes.data) {
            setBusy(false);
            setFeedback({
              variant: 'error',
              text: oblRes.error ?? 'No se pudo registrar uno de los servicios a cobrar.',
            });
            return;
          }

          const itemLegs =
            itemsToCharge.length === 1
              ? paymentLegs
              : [
                  {
                    paymentMethodCode: selectedMethodCode,
                    amountPen: formatCentsPen(item.amountCents),
                    externalReference: externalReference.trim() || undefined,
                  },
                ];

          const payRes = await clinicalApi.payObligation(oblRes.data.id, {
            cashClosureId: activeClosureId,
            idempotencyKey: `POS-${oblRes.data.id.slice(0, 8)}-${Date.now()}-${idx}`,
            receiptType,
            ...(receiptType === 'BOLETA' && /^\d{8}$/.test(payerDocNumber.trim())
              ? { payerDocumentType: 'DNI' as const }
              : {}),
            ...(payerDocNumber.trim() ? { payerDocumentNumber: payerDocNumber.trim() } : {}),
            ...(payerName.trim() ? { payerName: payerName.trim() } : {}),
            ...(payerAddress.trim() ? { payerAddress: payerAddress.trim() } : {}),
            ...(payerEmail.trim() ? { payerEmail: payerEmail.trim() } : {}),
            legs: itemLegs,
          });
          if (!payRes.ok || !payRes.data) {
            setBusy(false);
            setFeedback({
              variant: 'error',
              text: payRes.error ?? 'No se pudo completar el cobro.',
            });
            return;
          }
          if (payRes.data.payments[0]) paidReceipts.push(payRes.data.payments[0]);
        }

        // Si se cobró la Receta de Farmacia, marcarla automáticamente como PAGADA para que Farmacia la entregue
        if (includePharmacy && (lookupResult?.prescriptions ?? []).length > 0) {
          for (const rx of lookupResult!.prescriptions!) {
            if (rx.pharmacyPaymentStatus === 'PENDING_PAYMENT') {
              await clinicalApi.markPrescriptionPaid(rx.id);
            }
          }
        }
      }

      const rxIdToPrint = lookupResult?.prescriptions?.[0]?.id ?? null;
      const paidForPharmacy = includePharmacy;

      setBusy(false);

      // Reset limpio para el siguiente paciente
      setLookupCode('');
      setLookupResult(null);
      setSalePatientId('');
      setSaleServiceId('');
      setSaleDoctorId('');
      setSaleQty('1');
      setIncludeConsultation(true);
      setIncludeLab(false);
      setIncludePharmacy(false);
      setShowDiscount(false);
      setSaleDiscountPen('0.00');
      setSaleDiscountReason('');
      setExternalReference('');
      setSplitPayment(false);
      setPayingExistingObligation(null);
      setPayerAddress('');
      setPayerEmail('');
      setRucSunatMeta(null);
      setPayerLookupMsg(null);
      setLastPaidPrescriptionId(rxIdToPrint);

      setFeedback({
        variant: 'success',
        text: paidForPharmacy
          ? `¡Cobro realizado! Comprobante listo y receta habilitada en Farmacia (el paciente recoge con su DNI).`
          : `¡Cobro realizado! Comprobante ${paidReceipts[0]?.receiptDisplayNumber ?? paidReceipts[0]?.paymentNumber ?? ''} listo para imprimir.`,
      });

      if (paidReceipts.length > 0) {
        setPrintAutoTrigger(autoPrintOnCheckout);
        setPrintPayments(paidReceipts);
      }

      await readyToChargeQuery.refetch();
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

  async function handleRetryElectronicBilling(paymentId: string): Promise<void> {
    setRetryingPaymentId(paymentId);
    setFeedback(null);
    const res = await clinicalApi.retryElectronicBilling(paymentId);
    setRetryingPaymentId(null);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo reenviar el comprobante a SUNAT.',
      });
      await onRefresh();
      return;
    }
    setFeedback({
      variant: 'success',
      text:
        res.data.externalCpeStatus === 'ACCEPTED' || res.data.externalCpeStatus === 'SENT'
          ? `Comprobante enviado correctamente (${res.data.externalSeriesNumber ?? res.data.paymentNumber}).`
          : `Estado actualizado: ${res.data.externalCpeStatus ?? 'PENDING'}${res.data.externalErrorMessage ? ` — ${res.data.externalErrorMessage}` : ''}`,
    });
    await onRefresh();
  }

  function renderSunatBadge(p: PaymentRecordItem): React.JSX.Element {
    const status = p.externalCpeStatus ?? 'NOT_APPLICABLE';
    if (p.billingMode !== 'ELECTRONIC' || status === 'NOT_APPLICABLE') {
      return <Badge variant="outline" className="text-[10px]">Interno</Badge>;
    }
    if (status === 'ACCEPTED') {
      return <Badge variant="success" className="text-[10px]">Aceptado SUNAT</Badge>;
    }
    if (status === 'SENT') {
      return <Badge variant="success" className="text-[10px]">Enviado SUNAT</Badge>;
    }
    if (status === 'PENDING') {
      return <Badge variant="warning" className="text-[10px]">Pendiente</Badge>;
    }
    if (status === 'VOIDED') {
      return <Badge variant="outline" className="text-[10px]">Anulado SUNAT</Badge>;
    }
    if (status === 'REJECTED') {
      return (
        <Badge
          variant="outline"
          className="border-red-200 bg-red-50 text-[10px] text-red-700"
        >
          Rechazado
        </Badge>
      );
    }
    return (
      <Badge
        variant="outline"
        className="border-red-200 bg-red-50 text-[10px] text-red-700"
        title={p.externalErrorMessage ?? undefined}
      >
        Error SUNAT
      </Badge>
    );
  }

  return (
    <div className="space-y-5">
      {feedback ? (
        <div className="space-y-2">
          <Alert variant={feedback.variant}>{feedback.text}</Alert>
          {feedback.variant === 'success' && lastPaidPrescriptionId ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs">
              <span className="font-semibold text-emerald-950">
                Receta médica del paciente lista para imprimir en Recepción:
              </span>
              <Button
                type="button"
                size="sm"
                className="h-7 bg-emerald-700 text-xs text-white hover:bg-emerald-800"
                onClick={() => void handleOpenPrescriptionPdf(lastPaidPrescriptionId)}
              >
                <Printer className="mr-1.5 h-3.5 w-3.5" />
                Imprimir Receta PDF
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ALERTA EN VIVO: PACIENTES QUE ACABAN DE SALIR DEL MÉDICO LISTOS PARA COBRAR */}
      {readyToChargeItems.length > 0 ? (
        <Card className="border-2 border-amber-400 bg-amber-50/70 shadow-sm">
          <CardContent className="space-y-2.5 p-3.5">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <BellRing className="h-4 w-4 text-amber-700" />
              Alerta de Cobro: {readyToChargeItems.length} paciente(s) con consulta finalizada o
              receta lista
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {readyToChargeItems.map((item) => (
                <div
                  key={item.consultationId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-foreground">
                      {item.patientFullName}{' '}
                      <span className="font-normal text-muted-foreground">
                        {item.dni ? `· DNI ${item.dni}` : `· ${item.medicalRecordNumber}`}
                      </span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.specialtyName} · Dr(a). {item.doctorName}
                      {item.labOrdersCount > 0 ? ` · ${item.labOrdersCount} Lab` : ''}
                      {item.prescriptionCount > 0 ? ` · Receta emitida` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.latestPrescriptionId ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => void handleOpenPrescriptionPdf(item.latestPrescriptionId!)}
                      >
                        <Printer className="h-3 w-3" />
                        Receta
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 bg-[#0C2947] px-2.5 text-[11px] text-white hover:bg-[#123D67]"
                      onClick={() => {
                        setLookupCode(item.appointmentCode);
                        void handleLookupAttention(item.appointmentCode);
                      }}
                    >
                      Cobrar ahora →
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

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
                      setLookupCode(p.medicalRecordNumber);
                      void handleLookupAttention(p.medicalRecordNumber);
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
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
                    <span>
                      <strong className="text-emerald-900">{lookupResult.patient.fullName}</strong>{' '}
                      · {lookupResult.patient.medicalRecordNumber}
                      {lookupResult.appointment
                        ? ` · ${lookupResult.appointment.specialty.name} (${lookupResult.appointment.doctor.fullName})`
                        : ''}
                    </span>
                    {lookupResult.suggestedService ? (
                      <Badge variant="success">
                        Consulta: {lookupResult.suggestedService.name} — S/{' '}
                        {lookupResult.suggestedService.basePricePen}
                      </Badge>
                    ) : null}
                  </div>

                  {/* Conceptos detectados automáticamente de la atención: Consulta + Laboratorio + Receta (siempre visible) */}
                  {!payingExistingObligation ? (
                    <div className="space-y-2 rounded-lg border border-teal-300 bg-teal-50/40 p-3 text-xs">
                      <p className="font-bold text-[#163F73]">
                        Conceptos detectados en esta atención (marque lo que va a cobrar ahora):
                      </p>

                      {/* Consulta */}
                      <label className="flex items-center justify-between gap-2 rounded border border-border bg-white px-2.5 py-2">
                        <span className="flex items-center gap-2 font-medium">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-teal-600"
                            checked={includeConsultation}
                            onChange={(e) => setIncludeConsultation(e.target.checked)}
                          />
                          Consulta médica ({selectedService?.name ?? 'Seleccionar abajo'})
                        </span>
                        <span className="font-mono font-bold text-[#163F73]">
                          S/ {formatCentsPen(consultNetCents)}
                        </span>
                      </label>

                      {/* Laboratorio */}
                      {(lookupResult.ancillaryOrders ?? []).length > 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border bg-white px-2.5 py-2">
                          <label className="flex min-w-0 flex-1 items-start gap-2">
                            <input
                              type="checkbox"
                              className="mt-0.5 h-4 w-4 accent-teal-600"
                              checked={includeLab}
                              onChange={(e) => setIncludeLab(e.target.checked)}
                            />
                            <div className="min-w-0">
                              <span className="font-semibold text-foreground">
                                Exámenes de Laboratorio ({lookupResult.ancillaryOrders!.length}{' '}
                                orden)
                              </span>
                              <p className="text-[11px] text-muted-foreground">
                                {lookupResult.ancillaryOrders!
                                  .map((o) => o.requestedStudyName)
                                  .join(' · ')}
                              </p>
                            </div>
                          </label>
                          <div className="flex items-center gap-1">
                            <span className="text-muted-foreground">S/</span>
                            <Input
                              type="number"
                              step="0.50"
                              min="0"
                              disabled={!includeLab}
                              className="h-7 w-24 text-right font-mono text-xs"
                              value={labPricePen}
                              onChange={(e) => setLabPricePen(e.target.value)}
                            />
                          </div>
                        </div>
                      ) : null}

                      {/* Receta / Farmacia: el paciente decide si compra aquí o solo imprime su receta */}
                      {(lookupResult.prescriptions ?? []).length > 0 ? (
                        <div className="space-y-2 rounded border border-border bg-white px-2.5 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-foreground">
                                  Receta Médica ({lookupResult.prescriptions![0]?.prescriptionNumber})
                                </span>
                                {lookupResult.prescriptions![0]?.pharmacyPaymentStatus ===
                                'PAID_READY' ? (
                                  <Badge variant="success" className="text-[10px]">
                                    Pagada · Lista en Farmacia
                                  </Badge>
                                ) : lookupResult.prescriptions![0]?.pharmacyPaymentStatus ===
                                  'DISPENSED' ? (
                                  <Badge variant="secondary" className="text-[10px]">
                                    Entregada en Farmacia
                                  </Badge>
                                ) : null}
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                {lookupResult.prescriptions!
                                  .flatMap((rx) =>
                                    rx.items.map(
                                      (it) =>
                                        `${it.name} (${it.totalQuantity} ${it.quantityUnit}${
                                          it.lineTotalPen ? ` · S/ ${it.lineTotalPen}` : ''
                                        })`,
                                    ),
                                  )
                                  .join(' · ')}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() =>
                                void handleOpenPrescriptionPdf(lookupResult.prescriptions![0]!.id)
                              }
                            >
                              <Printer className="h-3 w-3" />
                              Imprimir Receta PDF
                            </Button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                            <div className="flex flex-wrap gap-3">
                              <label className="flex cursor-pointer items-center gap-1.5 font-medium text-emerald-900">
                                <input
                                  type="radio"
                                  name="rxBuyChoice"
                                  checked={includePharmacy}
                                  onChange={() => setIncludePharmacy(true)}
                                />
                                Pagar aquí (recoge en Farmacia con DNI)
                              </label>
                              <label className="flex cursor-pointer items-center gap-1.5 font-medium text-muted-foreground">
                                <input
                                  type="radio"
                                  name="rxBuyChoice"
                                  checked={!includePharmacy}
                                  onChange={() => setIncludePharmacy(false)}
                                />
                                Solo imprimir receta (comprará afuera)
                              </label>
                            </div>
                            {includePharmacy ? (
                              <div className="flex items-center gap-1">
                                <span className="text-muted-foreground">S/</span>
                                <Input
                                  type="number"
                                  step="0.50"
                                  min="0"
                                  className="h-7 w-24 text-right font-mono text-xs"
                                  value={pharmacyPricePen}
                                  onChange={(e) => setPharmacyPricePen(e.target.value)}
                                />
                              </div>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </div>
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
              <div className="space-y-3 rounded-xl border border-[#D6E1E8] bg-[#F7FAFC] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Comprobante</Label>
                      <select
                        className="h-9 rounded-md border border-input bg-white px-2.5 text-sm"
                        value={receiptType}
                        onChange={(e) => {
                          const next = e.target.value as 'NOTA_VENTA' | 'BOLETA' | 'FACTURA';
                          setReceiptType(next);
                          setRucSunatMeta(null);
                          setPayerLookupMsg(null);
                        }}
                      >
                        <option value="NOTA_VENTA">Nota de Venta</option>
                        <option value="BOLETA">Boleta de Venta</option>
                        <option value="FACTURA">Factura (con RUC)</option>
                      </select>
                    </div>

                    {receiptType === 'FACTURA' ? (
                      <>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">RUC (11 dígitos)</Label>
                          <div className="flex items-center gap-1.5">
                            <Input
                              className="h-9 w-36 bg-white font-mono"
                              value={payerDocNumber}
                              onChange={(e) => {
                                setPayerDocNumber(e.target.value);
                                setRucSunatMeta(null);
                                setPayerLookupMsg(null);
                              }}
                              placeholder="20XXXXXXXXX"
                              maxLength={11}
                              required
                            />
                            <DocumentLookupButton
                              mode="RUC"
                              value={payerDocNumber}
                              label="Buscar SUNAT"
                              onStatusMessage={setPayerLookupMsg}
                              onResult={(res) => {
                                if (!res.found || !res.data) return;
                                setPayerName(res.data.razonSocial);
                                setPayerAddress(res.data.direccion);
                                setRucSunatMeta({
                                  estado: res.data.estado,
                                  condicion: res.data.condicion,
                                });
                              }}
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Razón Social</Label>
                          <Input
                            className="h-9 w-56 bg-white"
                            value={payerName}
                            onChange={(e) => setPayerName(e.target.value)}
                            placeholder="Empresa S.A.C."
                            required
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Dirección fiscal</Label>
                          <Input
                            className="h-9 w-64 bg-white"
                            value={payerAddress}
                            onChange={(e) => setPayerAddress(e.target.value)}
                            placeholder="Av. / Jr. / Calle..."
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Email (opcional)</Label>
                          <Input
                            type="email"
                            className="h-9 w-48 bg-white"
                            value={payerEmail}
                            onChange={(e) => setPayerEmail(e.target.value)}
                            placeholder="facturacion@empresa.pe"
                          />
                        </div>
                      </>
                    ) : null}

                    {receiptType === 'BOLETA' ? (
                      <>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">
                            DNI pagador (opcional)
                          </Label>
                          <div className="flex items-center gap-1.5">
                            <Input
                              className="h-9 w-32 bg-white font-mono"
                              value={payerDocNumber}
                              onChange={(e) => {
                                setPayerDocNumber(e.target.value);
                                setPayerLookupMsg(null);
                              }}
                              placeholder="8 dígitos"
                              maxLength={12}
                            />
                            <DocumentLookupButton
                              mode="DNI"
                              value={payerDocNumber}
                              label="RENIEC"
                              onStatusMessage={setPayerLookupMsg}
                              onResult={(res) => {
                                if (!res.found || !res.data) return;
                                setPayerName(res.data.nombreCompleto);
                              }}
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">
                            Nombre pagador (opcional)
                          </Label>
                          <Input
                            className="h-9 w-52 bg-white"
                            value={payerName}
                            onChange={(e) => setPayerName(e.target.value)}
                            placeholder="Si paga un tercero"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Email (opcional)</Label>
                          <Input
                            type="email"
                            className="h-9 w-48 bg-white"
                            value={payerEmail}
                            onChange={(e) => setPayerEmail(e.target.value)}
                            placeholder="correo@ejemplo.com"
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

                      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground select-none">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-slate-300 accent-[#163F73]"
                          checked={autoPrintOnCheckout}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setAutoPrintOnCheckout(next);
                            if (typeof window !== 'undefined') {
                              window.localStorage.setItem('clinica_caja_autoprint', String(next));
                            }
                          }}
                        />
                        <span>Imprimir boleta al instante</span>
                      </label>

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

                {(rucSunatMeta || payerLookupMsg) ? (
                  <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-2 text-xs">
                    {rucSunatMeta ? (
                      <>
                        <Badge
                          variant={rucSunatMeta.estado === 'ACTIVO' ? 'success' : 'outline'}
                          className={
                            rucSunatMeta.estado === 'ACTIVO'
                              ? undefined
                              : 'border-red-200 bg-red-50 text-red-700'
                          }
                        >
                          ESTADO: {rucSunatMeta.estado}
                        </Badge>
                        <Badge
                          variant={
                            rucSunatMeta.condicion === 'HABIDO' ? 'success' : 'warning'
                          }
                        >
                          CONDICIÓN: {rucSunatMeta.condicion}
                        </Badge>
                      </>
                    ) : null}
                    {payerLookupMsg ? (
                      <span
                        className={
                          payerLookupMsg.variant === 'success'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }
                      >
                        {payerLookupMsg.text}
                      </span>
                    ) : null}
                  </div>
                ) : null}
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
                <th className="py-2 pr-3">Estado SUNAT</th>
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
                  <td colSpan={8} className="py-6 text-center text-muted-foreground">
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
                      <div>{p.externalSeriesNumber ?? p.receiptDisplayNumber ?? p.paymentNumber}</div>
                      {p.externalSeriesNumber ? (
                        <div className="text-[10px] font-normal text-muted-foreground">
                          Ref: {p.receiptDisplayNumber ?? p.paymentNumber}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-col items-start gap-1">
                        {renderSunatBadge(p)}
                        {(p.sunatPdfUrl || p.sunatTicketPdfUrl || p.sunatXmlUrl || p.sunatCdrUrl) ? (
                          <div className="flex flex-wrap gap-1">
                            {p.sunatPdfUrl ? (
                              <a
                                href={p.sunatPdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#163F73] underline"
                              >
                                PDF A4
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : null}
                            {p.sunatTicketPdfUrl ? (
                              <a
                                href={p.sunatTicketPdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#163F73] underline"
                              >
                                Ticket
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : null}
                            {p.sunatXmlUrl ? (
                              <a
                                href={p.sunatXmlUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-teal-700 underline"
                              >
                                XML
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : null}
                            {p.sunatCdrUrl ? (
                              <a
                                href={p.sunatCdrUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 underline"
                              >
                                CDR
                                <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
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
                        {(p.externalCpeStatus === 'ERROR' || p.externalCpeStatus === 'PENDING') &&
                        p.status === 'COMPLETED' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={retryingPaymentId === p.id}
                            title="Reintentar envío SUNAT"
                            onClick={() => void handleRetryElectronicBilling(p.id)}
                          >
                            <RefreshCw
                              className={`mr-1 h-3.5 w-3.5 ${retryingPaymentId === p.id ? 'animate-spin' : ''}`}
                            />
                            Reintentar SUNAT
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setPrintAutoTrigger(false);
                            setPrintPayments([p]);
                          }}
                        >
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

      <ReceiptPrintModal
        payments={printPayments}
        autoPrint={printAutoTrigger}
        onClose={() => {
          setPrintPayments([]);
          setPrintAutoTrigger(false);
        }}
      />
    </div>
  );
}
