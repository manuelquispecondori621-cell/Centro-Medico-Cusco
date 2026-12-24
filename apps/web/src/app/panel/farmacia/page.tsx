'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, PackageCheck, Pill, RefreshCw, Search } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { clinicalApi, type PrescriptionRecord } from '@/lib/clinical-api';

type FilterTab = 'PAID_READY' | 'DISPENSED';

export default function PharmacyPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = React.useState<FilterTab>('PAID_READY');
  const [search, setSearch] = React.useState('');
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const rxQuery = useQuery({
    queryKey: ['pharmacy', 'prescriptions'],
    queryFn: async () => {
      const res = await clinicalApi.listPrescriptions(new URLSearchParams({ pageSize: '100' }));
      if (!res.ok || !res.data) {
        throw new Error(res.error ?? 'No se pudieron cargar las recetas pagadas de farmacia');
      }
      // Farmacia SOLO muestra recetas ya PAGADAS en Caja (nunca pendientes de pago)
      return res.data.items.filter(
        (rx) => rx.pharmacyPaymentStatus === 'PAID_READY' || rx.pharmacyPaymentStatus === 'DISPENSED',
      );
    },
    refetchInterval: 8_000,
  });

  const paidItems = rxQuery.data ?? [];

  const counts = React.useMemo(() => {
    let paidReady = 0;
    let dispensed = 0;
    for (const rx of paidItems) {
      if (rx.pharmacyPaymentStatus === 'DISPENSED') dispensed += 1;
      else paidReady += 1;
    }
    return { paidReady, dispensed };
  }, [paidItems]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return paidItems.filter((rx) => {
      if (rx.pharmacyPaymentStatus !== activeTab) return false;
      if (!q) return true;
      const hay = [
        rx.patient?.primaryDocument ?? '',
        rx.patient?.fullName ?? '',
        rx.patient?.medicalRecordNumber ?? '',
        rx.prescriptionNumber,
        rx.doctor?.fullName ?? '',
        ...rx.items.map((i) => i.medicationNameSnapshot),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [paidItems, activeTab, search]);

  async function handleOpenPdfInNewTab(rxId: string): Promise<void> {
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

  async function handleDispense(rx: PrescriptionRecord): Promise<void> {
    setBusyId(rx.id);
    setFeedback(null);
    const res = await clinicalApi.dispensePrescription(rx.id);
    setBusyId(null);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo registrar la entrega de medicamentos.',
      });
      return;
    }
    setFeedback({
      variant: 'success',
      text: `✓ Medicamentos de la receta ${rx.prescriptionNumber} entregados a ${rx.patient?.fullName ?? 'paciente'}.`,
    });
    await queryClient.invalidateQueries({ queryKey: ['pharmacy', 'prescriptions'] });
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Farmacia · Dispensación"
        title="Entrega de Medicamentos (Recetas Pagadas)"
        description="Aquí aparecen únicamente las recetas ya pagadas en Recepción/Caja. Solicite el DNI del paciente para entregar."
        actions={
          <Button variant="outline" size="sm" onClick={() => void rxQuery.refetch()}>
            <RefreshCw className="h-4 w-4" />
            Actualizar
          </Button>
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}
      {rxQuery.error ? (
        <Alert variant="error">
          {rxQuery.error instanceof Error ? rxQuery.error.message : 'Error cargando recetas'}
        </Alert>
      ) : null}

      {/* Buscador principal por DNI del paciente */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white p-3">
        <div className="relative min-w-[260px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9 text-sm"
            placeholder="Ingrese DNI del paciente, nombre o N° de Receta..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'PAID_READY' as const, label: 'Listas para entregar', count: counts.paidReady },
            { id: 'DISPENSED' as const, label: 'Entregadas', count: counts.dispensed },
          ].map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#0C2947] bg-[#0C2947] text-white'
                    : 'border-border bg-white text-foreground hover:bg-muted'
                }`}
              >
                {t.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? 'bg-teal-400 text-slate-950' : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {rxQuery.isLoading ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Cargando recetas pagadas...
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            {activeTab === 'PAID_READY'
              ? 'No hay recetas pagadas pendientes de entrega. Si un paciente llega sin aparecer aquí, indíquele pasar por Recepción / Caja.'
              : 'Aún no hay recetas entregadas.'}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((rx) => {
            const isDispensed = rx.pharmacyPaymentStatus === 'DISPENSED';
            return (
              <Card
                key={rx.id}
                className={
                  isDispensed
                    ? 'border-border bg-card'
                    : 'border-2 border-emerald-400 bg-emerald-50/20'
                }
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#163F73]">
                          {rx.prescriptionNumber}
                        </span>
                        {isDispensed ? (
                          <Badge variant="secondary">Entregada</Badge>
                        ) : (
                          <Badge variant="success">✓ PAGADO EN CAJA · Listo para entregar</Badge>
                        )}
                      </div>
                      <p className="mt-1 text-base font-bold text-foreground">
                        {rx.patient?.fullName ?? 'Paciente'}
                        {rx.patient?.primaryDocument ? (
                          <span className="ml-2 rounded bg-[#163F73]/10 px-2 py-0.5 font-mono text-xs font-bold text-[#163F73]">
                            DNI: {rx.patient.primaryDocument}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        HC {rx.patient?.medicalRecordNumber ?? '-'} · Médico: Dr(a).{' '}
                        {rx.doctor?.fullName ?? '-'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleOpenPdfInNewTab(rx.id)}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Ver / Imprimir Receta
                      </Button>

                      {!isDispensed ? (
                        <Button
                          type="button"
                          size="sm"
                          className="bg-emerald-700 text-white hover:bg-emerald-800"
                          disabled={busyId === rx.id}
                          onClick={() => void handleDispense(rx)}
                        >
                          <PackageCheck className="h-4 w-4" />
                          {busyId === rx.id ? 'Registrando...' : 'Entregar medicamentos ✓'}
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {/* Lista exacta de medicamentos a entregar */}
                  <div className="rounded-md border border-border bg-white p-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#163F73]">
                      <Pill className="h-3.5 w-3.5 text-[#138092]" />
                      Medicamentos a entregar ({rx.items.length}):
                    </p>
                    <ul className="divide-y divide-border text-xs">
                      {rx.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                        >
                          <div>
                            <span className="font-semibold text-foreground">
                              {item.medicationNameSnapshot} {item.concentrationSnapshot ?? ''}
                            </span>
                            <p className="text-[11px] text-muted-foreground">
                              {item.dose} · {item.frequency} · {item.duration} (Vía:{' '}
                              {item.administrationRoute})
                            </p>
                          </div>
                          <Badge variant="outline" className="font-mono text-xs font-bold">
                            Entregar: {item.totalQuantity} {item.quantityUnit}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {isDispensed && rx.dispensedAt ? (
                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Entregado el{' '}
                      {new Date(rx.dispensedAt).toLocaleString('es-PE', {
                        timeZone: 'America/Lima',
                      })}
                      {rx.dispensedBy ? ` por ${rx.dispensedBy.fullName}` : ''}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
