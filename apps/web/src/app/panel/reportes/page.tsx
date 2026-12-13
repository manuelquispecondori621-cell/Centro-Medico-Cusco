'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Printer, RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PrintableDocumentModal } from '@/components/documents/PrintableDocumentModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { Select } from '@/components/ui/select';
import { StatCard } from '@/components/ui/stat-card';
import { clinicalApi } from '@/lib/clinical-api';
import { FinancialReportsTab } from '../caja/components/FinancialReportsTab';
import { todayLimaIso } from '../caja/money-ui';

export default function FinancialReportsPage(): React.JSX.Element {
  const today = todayLimaIso();
  const [dateFrom, setDateFrom] = React.useState(today);
  const [dateTo, setDateTo] = React.useState(today);
  const [doctorId, setDoctorId] = React.useState('');
  const [printOpen, setPrintOpen] = React.useState(false);

  const doctorsQuery = useQuery({
    queryKey: ['reports', 'doctors'],
    queryFn: async () => {
      const res = await clinicalApi.listDoctors();
      return res.ok && res.data ? res.data.items : [];
    },
  });

  const buildParams = React.useCallback(() => {
    const p = new URLSearchParams();
    if (dateFrom) p.set('dateFrom', dateFrom);
    if (dateTo) p.set('dateTo', dateTo);
    if (doctorId) p.set('doctorId', doctorId);
    return p;
  }, [dateFrom, dateTo, doctorId]);

  const dailyQuery = useQuery({
    queryKey: ['reports', 'daily-income', dateFrom, dateTo, doctorId],
    queryFn: async () => {
      const res = await clinicalApi.reportDailyIncome(buildParams());
      return res.ok && res.data ? res.data : null;
    },
  });

  const methodQuery = useQuery({
    queryKey: ['reports', 'income-by-method', dateFrom, dateTo, doctorId],
    queryFn: async () => {
      const res = await clinicalApi.reportIncomeByMethod(buildParams());
      return res.ok && res.data ? res.data : null;
    },
  });

  const pendingQuery = useQuery({
    queryKey: ['reports', 'pending', dateFrom, dateTo, doctorId],
    queryFn: async () => {
      const res = await clinicalApi.reportPendingPayments(buildParams());
      return res.ok && res.data ? res.data : null;
    },
  });

  const unsettledQuery = useQuery({
    queryKey: ['reports', 'unsettled-fees', dateFrom, dateTo, doctorId],
    queryFn: async () => {
      const res = await clinicalApi.reportUnsettledFees(buildParams());
      return res.ok && res.data ? res.data : null;
    },
  });

  const dailyChartData = React.useMemo(
    () =>
      (dailyQuery.data?.items ?? []).map((item) => ({
        fecha: item.date,
        neto: Number(item.netIncomePen),
        efectivo: Number(item.cashNetPen),
        noEfectivo: Number(item.nonCashNetPen),
      })),
    [dailyQuery.data],
  );

  const methodChartData = React.useMemo(
    () =>
      (methodQuery.data?.items ?? []).map((m) => ({
        metodo: m.paymentMethodName,
        neto: Number(m.netIncomePen),
      })),
    [methodQuery.data],
  );

  function refreshCharts(): void {
    void dailyQuery.refetch();
    void methodQuery.refetch();
    void pendingQuery.refetch();
    void unsettledQuery.refetch();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Inteligencia Financiera y Producción"
        title="Reportes"
        description="Gráficos interactivos y los 8 reportes oficiales consultados en vivo desde PostgreSQL en Soles (PEN)."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setPrintOpen(true)}>
              <Printer className="h-4 w-4" />
              Imprimir Reporte
            </Button>
            <Button variant="outline" size="sm" onClick={refreshCharts}>
              <RefreshCw className="h-4 w-4" />
              Actualizar gráficos
            </Button>
          </div>
        }
      />

      {/* Global Filters */}
      <Card>
        <CardContent className="grid gap-3 pt-5 sm:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Desde</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Hasta</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">Profesional médico</Label>
            <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">Todos los médicos</option>
              {(doctorsQuery.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.shortCode} — {d.fullName}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Executive KPI Summary */}
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard
          label="Ingresos Netos (PEN)"
          value={`S/ ${dailyQuery.data?.summary.netIncomePen ?? '0.00'}`}
          tone="emerald"
        />
        <StatCard
          label="Devoluciones"
          value={`S/ ${dailyQuery.data?.summary.refundedPen ?? '0.00'}`}
          tone="gold"
        />
        <StatCard
          label="Pagos Pendientes"
          value={`S/ ${pendingQuery.data?.summary.totalPendingPen ?? '0.00'}`}
          tone="teal"
        />
        <StatCard
          label="Honorarios por Liquidar"
          value={`S/ ${unsettledQuery.data?.summary.totalUnsettledFeesPen ?? '0.00'}`}
          tone="navy"
        />
      </div>

      {/* Recharts Visual Analytics */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Ingresos Netos por Día</CardTitle>
              <Badge variant="outline">PEN</Badge>
            </div>
            <CardDescription>Efectivo vs medios digitales por fecha</CardDescription>
          </CardHeader>
          <CardContent className="h-64 w-full">
            {dailyChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Sin ingresos en el rango seleccionado.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E9ED" />
                  <XAxis dataKey="fecha" tick={{ fontSize: 11, fill: '#647583' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#647583' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="neto"
                    name="Neto (S/)"
                    stroke="#123D67"
                    fill="#EAF2F8"
                    strokeWidth={2.2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Recaudación por Método de Pago</CardTitle>
              <Badge variant="outline">Efectivo · Yape · Plin · POS · Transf.</Badge>
            </div>
            <CardDescription>Distribución neta exacta en Soles</CardDescription>
          </CardHeader>
          <CardContent className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={methodChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E9ED" />
                <XAxis dataKey="metodo" tick={{ fontSize: 10, fill: '#647583' }} />
                <YAxis tick={{ fontSize: 11, fill: '#647583' }} />
                <Tooltip />
                <Bar dataKey="neto" name="Neto (S/)" fill="#239E9C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Detailed 8 Reports Explorer */}
      <FinancialReportsTab doctors={doctorsQuery.data ?? []} />

      <PrintableDocumentModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        documentTypeLabel="REPORTE ADMINISTRATIVO"
        documentCode={`${dateFrom} / ${dateTo}`}
        issuedAtLabel={`Generado: ${today}`}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-border p-3">
            <p className="text-[11px] text-muted-foreground">Ingresos Netos</p>
            <p className="font-mono text-base font-bold text-[#123D67]">
              S/ {dailyQuery.data?.summary.netIncomePen ?? '0.00'}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-[11px] text-muted-foreground">Devoluciones</p>
            <p className="font-mono text-base font-bold">
              S/ {dailyQuery.data?.summary.refundedPen ?? '0.00'}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-[11px] text-muted-foreground">Pagos Pendientes</p>
            <p className="font-mono text-base font-bold">
              S/ {pendingQuery.data?.summary.totalPendingPen ?? '0.00'}
            </p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-[11px] text-muted-foreground">Honorarios por Liquidar</p>
            <p className="font-mono text-base font-bold text-[#239E9C]">
              S/ {unsettledQuery.data?.summary.totalUnsettledFeesPen ?? '0.00'}
            </p>
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F7F8] text-[#123D67]">
              <tr>
                <th className="p-2.5 font-semibold">Método de pago</th>
                <th className="p-2.5 text-right font-semibold">Recaudación Neta (PEN)</th>
              </tr>
            </thead>
            <tbody>
              {(methodQuery.data?.items ?? []).map((m) => (
                <tr key={m.paymentMethodCode} className="border-t border-border">
                  <td className="p-2.5">{m.paymentMethodName}</td>
                  <td className="p-2.5 text-right font-mono font-semibold">S/ {m.netIncomePen}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PrintableDocumentModal>
    </div>
  );
}
