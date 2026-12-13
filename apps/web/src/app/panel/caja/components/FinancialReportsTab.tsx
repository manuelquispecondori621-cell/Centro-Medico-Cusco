'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  type CashClosuresReport,
  type CashDifferencesReport,
  type DailyIncomeReport,
  type DoctorRecord,
  type DoctorProductionReport,
  type IncomeByMethodReport,
  type PendingPaymentsReport,
  type TopServicesReport,
  type UnsettledFeesReport,
  clinicalApi,
} from '@/lib/clinical-api';
import { todayLimaIso } from '../money-ui';

type ReportKey =
  | 'daily-income'
  | 'income-by-method'
  | 'doctor-production'
  | 'top-services'
  | 'pending-payments'
  | 'cash-closures'
  | 'cash-differences'
  | 'unsettled-fees';

const REPORT_OPTIONS: Array<{ key: ReportKey; label: string }> = [
  { key: 'daily-income', label: '1. Ingresos por día' },
  { key: 'income-by-method', label: '2. Ingresos por método' },
  { key: 'doctor-production', label: '3. Producción por médico' },
  { key: 'top-services', label: '4. Servicios más utilizados' },
  { key: 'pending-payments', label: '5. Pagos pendientes' },
  { key: 'cash-closures', label: '6. Cierres de caja' },
  { key: 'cash-differences', label: '7. Diferencias de caja' },
  { key: 'unsettled-fees', label: '8. Honorarios por liquidar' },
];

interface Props {
  doctors: DoctorRecord[];
}

export function FinancialReportsTab({ doctors }: Props): React.JSX.Element {
  const today = todayLimaIso();
  const [reportKey, setReportKey] = React.useState<ReportKey>('daily-income');
  const [dateFrom, setDateFrom] = React.useState(today);
  const [dateTo, setDateTo] = React.useState(today);
  const [doctorId, setDoctorId] = React.useState('');

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [dailyIncome, setDailyIncome] = React.useState<DailyIncomeReport | null>(null);
  const [byMethod, setByMethod] = React.useState<IncomeByMethodReport | null>(null);
  const [docProd, setDocProd] = React.useState<DoctorProductionReport | null>(null);
  const [topServices, setTopServices] = React.useState<TopServicesReport | null>(null);
  const [pendingPayments, setPendingPayments] = React.useState<PendingPaymentsReport | null>(null);
  const [closuresReport, setClosuresReport] = React.useState<CashClosuresReport | null>(null);
  const [diffReport, setDiffReport] = React.useState<CashDifferencesReport | null>(null);
  const [unsettledFees, setUnsettledFees] = React.useState<UnsettledFeesReport | null>(null);

  const runReport = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    if (doctorId) params.set('doctorId', doctorId);

    switch (reportKey) {
      case 'daily-income': {
        const res = await clinicalApi.reportDailyIncome(params);
        if (res.ok && res.data) setDailyIncome(res.data);
        else setError(res.error ?? 'Error cargando reporte.');
        break;
      }
      case 'income-by-method': {
        const res = await clinicalApi.reportIncomeByMethod(params);
        if (res.ok && res.data) setByMethod(res.data);
        else setError(res.error ?? 'Error cargando reporte.');
        break;
      }
      case 'doctor-production': {
        const res = await clinicalApi.reportDoctorProduction(params);
        if (res.ok && res.data) setDocProd(res.data);
        else setError(res.error ?? 'Error cargando reporte.');
        break;
      }
      case 'top-services': {
        const res = await clinicalApi.reportTopServices(params);
        if (res.ok && res.data) setTopServices(res.data);
        else setError(res.error ?? 'Error cargando reporte.');
        break;
      }
      case 'pending-payments': {
        const res = await clinicalApi.reportPendingPayments(params);
        if (res.ok && res.data) setPendingPayments(res.data);
        else setError(res.error ?? 'Error cargando reporte.');
        break;
      }
      case 'cash-closures': {
        const res = await clinicalApi.reportCashClosures(params);
        if (res.ok && res.data) setClosuresReport(res.data);
        else setError(res.error ?? 'Error cargando reporte.');
        break;
      }
      case 'cash-differences': {
        const res = await clinicalApi.reportCashDifferences(params);
        if (res.ok && res.data) setDiffReport(res.data);
        else setError(res.error ?? 'Error cargando reporte.');
        break;
      }
      case 'unsettled-fees': {
        const res = await clinicalApi.reportUnsettledFees(params);
        if (res.ok && res.data) setUnsettledFees(res.data);
        else setError(res.error ?? 'Error cargando reporte.');
        break;
      }
    }
    setLoading(false);
  }, [reportKey, dateFrom, dateTo, doctorId]);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      const params = new URLSearchParams();
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      if (doctorId) params.set('doctorId', doctorId);
      const res = await clinicalApi.reportDailyIncome(params);
      if (!active) return;
      if (res.ok && res.data) setDailyIncome(res.data);
    })();
    return () => {
      active = false;
    };
  }, [dateFrom, dateTo, doctorId]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Reportes Financieros Reales (PostgreSQL · PEN)</CardTitle>
        <CardDescription>
          Consultas directas con precisión decimal exacta y filtros por rango de fechas y médico.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-5 sm:items-end">
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">Reporte</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={reportKey}
              onChange={(e) => setReportKey(e.target.value as ReportKey)}
            >
              {REPORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Desde</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Hasta</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Médico</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
            >
              <option value="">Todos</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.shortCode} — {d.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Button type="button" onClick={() => void runReport()} disabled={loading}>
          <RefreshCw className="mr-1.5 h-4 w-4" />
          Consultar Reporte
        </Button>

        {error ? <Alert variant="error">{error}</Alert> : null}

        {reportKey === 'daily-income' && dailyIncome ? (
          <div className="space-y-2 overflow-x-auto">
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="success">Neto: S/ {dailyIncome.summary.netIncomePen}</Badge>
              <Badge variant="outline">Bruto: S/ {dailyIncome.summary.grossIncomePen}</Badge>
              <Badge variant="warning">Devoluciones: S/ {dailyIncome.summary.refundedPen}</Badge>
            </div>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Fecha</th>
                  <th className="py-2 pr-3">Pagos</th>
                  <th className="py-2 pr-3">Efectivo Neto</th>
                  <th className="py-2 pr-3">No-Efectivo Neto</th>
                  <th className="py-2">Total Neto</th>
                </tr>
              </thead>
              <tbody>
                {dailyIncome.items.map((row) => (
                  <tr key={row.date} className="border-b border-border/40">
                    <td className="py-1.5 pr-3 font-mono">{row.date}</td>
                    <td className="py-1.5 pr-3">{row.paymentCount}</td>
                    <td className="py-1.5 pr-3">S/ {row.cashNetPen}</td>
                    <td className="py-1.5 pr-3">S/ {row.nonCashNetPen}</td>
                    <td className="py-1.5 font-semibold">S/ {row.netIncomePen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {reportKey === 'income-by-method' && byMethod ? (
          <div className="space-y-2 overflow-x-auto">
            <Badge variant="success">Total Neto: S/ {byMethod.summary.netIncomePen}</Badge>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Método</th>
                  <th className="py-2 pr-3">Pagos</th>
                  <th className="py-2 pr-3">Bruto</th>
                  <th className="py-2 pr-3">Devuelto</th>
                  <th className="py-2">Neto</th>
                </tr>
              </thead>
              <tbody>
                {byMethod.items.map((row) => (
                  <tr key={row.paymentMethodCode} className="border-b border-border/40">
                    <td className="py-1.5 pr-3 font-medium">{row.paymentMethodName}</td>
                    <td className="py-1.5 pr-3">{row.paymentCount}</td>
                    <td className="py-1.5 pr-3">S/ {row.grossIncomePen}</td>
                    <td className="py-1.5 pr-3">S/ {row.refundedPen}</td>
                    <td className="py-1.5 font-semibold">S/ {row.netIncomePen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {reportKey === 'doctor-production' && docProd ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Médico</th>
                  <th className="py-2 pr-3">Servicios</th>
                  <th className="py-2 pr-3">Producido Neto</th>
                  <th className="py-2 pr-3">Honorario</th>
                  <th className="py-2">Por Liquidar</th>
                </tr>
              </thead>
              <tbody>
                {docProd.items.map((row) => (
                  <tr key={row.doctorId} className="border-b border-border/40">
                    <td className="py-1.5 pr-3 font-medium">{row.doctorName}</td>
                    <td className="py-1.5 pr-3">{row.serviceCount}</td>
                    <td className="py-1.5 pr-3">S/ {row.netProducedPen}</td>
                    <td className="py-1.5 pr-3">S/ {row.doctorFeePen}</td>
                    <td className="py-1.5 font-semibold">S/ {row.unsettledFeePen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {reportKey === 'top-services' && topServices ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Código</th>
                  <th className="py-2 pr-3">Servicio</th>
                  <th className="py-2 pr-3">Cantidad</th>
                  <th className="py-2 pr-3">Facturado</th>
                  <th className="py-2">Cobrado</th>
                </tr>
              </thead>
              <tbody>
                {topServices.items.map((row) => (
                  <tr key={row.serviceId} className="border-b border-border/40">
                    <td className="py-1.5 pr-3 font-mono text-xs">{row.code}</td>
                    <td className="py-1.5 pr-3">{row.name}</td>
                    <td className="py-1.5 pr-3">{row.totalQuantity}</td>
                    <td className="py-1.5 pr-3">S/ {row.billedAmountPen}</td>
                    <td className="py-1.5 font-semibold">S/ {row.collectedAmountPen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {reportKey === 'pending-payments' && pendingPayments ? (
          <div className="space-y-2 overflow-x-auto">
            <Badge variant="warning">
              Pendiente total: S/ {pendingPayments.summary.totalPendingPen} (
              {pendingPayments.summary.pendingCount})
            </Badge>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Código</th>
                  <th className="py-2 pr-3">Paciente</th>
                  <th className="py-2 pr-3">Servicio</th>
                  <th className="py-2 pr-3">Neto</th>
                  <th className="py-2">Saldo Pendiente</th>
                </tr>
              </thead>
              <tbody>
                {pendingPayments.items.map((row) => (
                  <tr key={row.obligationId} className="border-b border-border/40">
                    <td className="py-1.5 pr-3 font-mono text-xs">{row.obligationCode ?? '—'}</td>
                    <td className="py-1.5 pr-3">{row.patient?.fullName ?? '—'}</td>
                    <td className="py-1.5 pr-3">{row.serviceName}</td>
                    <td className="py-1.5 pr-3">S/ {row.subtotalPen}</td>
                    <td className="py-1.5 font-semibold">S/ {row.pendingAmountPen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {reportKey === 'cash-closures' && closuresReport ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-3">N° Cierre</th>
                  <th className="py-2 pr-3">Caja</th>
                  <th className="py-2 pr-3">Esperado</th>
                  <th className="py-2 pr-3">Contado</th>
                  <th className="py-2 pr-3">Diferencia</th>
                  <th className="py-2">No-Efectivo</th>
                </tr>
              </thead>
              <tbody>
                {closuresReport.items.map((row) => (
                  <tr key={row.id} className="border-b border-border/40">
                    <td className="py-1.5 pr-3 font-mono text-xs">{row.closureNumber}</td>
                    <td className="py-1.5 pr-3">{row.cashRegisterCode}</td>
                    <td className="py-1.5 pr-3">S/ {row.expectedCashPen}</td>
                    <td className="py-1.5 pr-3">
                      {row.countedCashPen ? `S/ ${row.countedCashPen}` : '—'}
                    </td>
                    <td className="py-1.5 pr-3 font-semibold">
                      {row.differencePen ? `S/ ${row.differencePen}` : '—'}
                    </td>
                    <td className="py-1.5">S/ {row.totalNonCashPen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {reportKey === 'cash-differences' && diffReport ? (
          <div className="space-y-2 overflow-x-auto">
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="warning">Faltantes: S/ {diffReport.summary.totalShortagePen}</Badge>
              <Badge variant="success">Sobrantes: S/ {diffReport.summary.totalOveragePen}</Badge>
              <Badge variant="outline">Neto: S/ {diffReport.summary.netDifferencePen}</Badge>
            </div>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Cierre</th>
                  <th className="py-2 pr-3">Tipo</th>
                  <th className="py-2 pr-3">Esperado</th>
                  <th className="py-2 pr-3">Contado</th>
                  <th className="py-2">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {diffReport.items.map((row) => (
                  <tr key={row.closureId} className="border-b border-border/40">
                    <td className="py-1.5 pr-3 font-mono text-xs">{row.closureNumber}</td>
                    <td className="py-1.5 pr-3">
                      <Badge variant={row.classification === 'FALTANTE' ? 'warning' : 'success'}>
                        {row.classification}
                      </Badge>
                    </td>
                    <td className="py-1.5 pr-3">S/ {row.expectedCashPen}</td>
                    <td className="py-1.5 pr-3">S/ {row.countedCashPen}</td>
                    <td className="py-1.5 font-semibold">S/ {row.differencePen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {reportKey === 'unsettled-fees' && unsettledFees ? (
          <div className="space-y-2 overflow-x-auto">
            <Badge variant="warning">
              Total por liquidar: S/ {unsettledFees.summary.totalUnsettledFeesPen}
            </Badge>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Médico</th>
                  <th className="py-2 pr-3">CMP</th>
                  <th className="py-2 pr-3">Producido Neto</th>
                  <th className="py-2">Honorario Pendiente</th>
                </tr>
              </thead>
              <tbody>
                {unsettledFees.items.map((row) => (
                  <tr key={row.doctorId} className="border-b border-border/40">
                    <td className="py-1.5 pr-3 font-medium">{row.doctorName}</td>
                    <td className="py-1.5 pr-3">{row.cmpNumber}</td>
                    <td className="py-1.5 pr-3">S/ {row.netProducedPen}</td>
                    <td className="py-1.5 font-semibold">S/ {row.unsettledFeePen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
