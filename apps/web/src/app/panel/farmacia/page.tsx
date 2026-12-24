'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock3, ExternalLink, PackageCheck, Pill, RefreshCw } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { clinicalApi, type PrescriptionRecord } from '@/lib/clinical-api';

type FilterTab = 'PAID_READY' | 'PENDING_PAYMENT' | 'DISPENSED' | 'ALL';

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
      const res = await clinicalApi.listPrescriptions(new URLSearchParams({ limit: '100' }));
      if (!res.ok || !res.data) {
        throw new Error(res.error ?? 'No se pudieron cargar las recetas de farmacia');
      }
      return res.data.items;
    },
    refetchInterval: 10_000,
  });

  const allItems = rxQuery.data ?? [];

  const counts = React.useMemo(() => {
    let paidReady = 0;
    let pendingPayment = 0;
    let dispensed = 0;
    for (const rx of allItems) {
      const st = rx.pharmacyPaymentStatus ?? 'PENDING_PAYMENT';
      if (st === 'PAID_READY') paidReady += 1;
      else if (st === 'DISPENSED') dispensed += 1;
      else pendingPayment += 1;
    }
    return { paidReady, pendingPayment, dispensed, total: allItems.length };
  }, [allItems]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((rx) => {
      const st = rx.pharmacyPaymentStatus ?? 'PENDING_PAYMENT';
      if (activeTab !== 'ALL' && st !== activeTab) return false;
      if (!q) return true;
      const hay = [
        rx.prescriptionNumber,
        rx.patient?.fullName ?? '',
        rx.patient?.medicalRecordNumber ?? '',
        rx.patient?.primaryDocument ?? '',
        rx.doctor?.fullName ?? '',
        ...rx.items.map((i) => i.medicationNameSnapshot),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allItems, activeTab, search]);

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
        title="Entrega de Medicamentos"
        description="Entregue únicamente recetas ya cobradas en Recepción/Caja. Farmacia no realiza cobros."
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

      {/* Filtros directos por estado de pago / entrega */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'PAID_READY' as const, label: 'Listas para entregar', count: counts.paidReady },
            {
              id: 'PENDING_PAYMENT' as const,
              label: 'Esperando pago en Caja',
              count: counts.pendingPayment,
            },
            { id: 'DISPENSED' as const, label: 'Entregadas', count: counts.dispensed },
            { id: 'ALL' as const, label: 'Todas', count: counts.total },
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

        <Input
          className="h-8 w-64 text-xs"
          placeholder="Buscar por paciente, DNI, HC o receta..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {rxQuery.isLoading ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Cargando recetas...
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            {activeTab === 'PAID_READY'
              ? 'No hay recetas pagadas pendientes de entrega en este momento.'
              : 'No hay recetas en esta categoría.'}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((rx) => {
            const st = rx.pharmacyPaymentStatus ?? 'PENDING_PAYMENT';
            return (
              <Card
                key={rx.id}
                className={
                  st === 'PAID_READY'
                    ? 'border-2 border-emerald-400 bg-emerald-50/20'
                    : st === 'PENDING_PAYMENT'
                      ? 'border-amber-300 bg-amber-50/20'
                      : 'border-border bg-card'
                }
              >
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#163F73]">
                          {rx.prescriptionNumber}
                        </span>
                        {st === 'PAID_READY' ? (
                          <Badge variant="success">✓ Pagada en Caja · Lista para entregar</Badge>
                        ) : st === 'DISPENSED' ? (
                          <Badge variant="secondary">📦 Entregada</Badge>
                        ) : (
                          <Badge variant="warning">
                            <Clock3 className="mr-1 h-3 w-3" />
                            Esperando pago en Caja
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-bold text-foreground">
                        {rx.patient?.fullName ?? 'Paciente'}{' '}
                        <span className="text-xs font-normal text-muted-foreground">
                          · HC {rx.patient?.medicalRecordNumber ?? '-'}
                          {rx.patient?.primaryDocument ? ` · DNI ${rx.patient.primaryDocument}` : ''}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Médico: Dr(a). {rx.doctor?.fullName ?? '-'} · Emitida:{' '}
                        {new Date(rx.issuedAt).toLocaleString('es-PE', {
                          timeZone: 'America/Lima',
                        })}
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

                      {st === 'PAID_READY' ? (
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

                  {st === 'PENDING_PAYMENT' ? (
                    <p className="rounded bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900">
                      Indique al paciente pasar por Recepción / Caja para abonar esta receta antes
                      de entregarle los medicamentos.
                    </p>
                  ) : null}

                  {st === 'DISPENSED' && rx.dispensedAt ? (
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
