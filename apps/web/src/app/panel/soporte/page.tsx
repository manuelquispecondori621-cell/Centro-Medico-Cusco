'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Eye, LifeBuoy, RefreshCw, Search } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { PageHeader } from '@/components/ui/page-header';
import { type SupportTicketItem, clinicalApi } from '@/lib/clinical-api';

const STATUS_META: Record<
  SupportTicketItem['status'],
  { label: string; variant: 'warning' | 'default' | 'success' | 'outline' }
> = {
  OPEN: { label: 'Pendiente', variant: 'warning' },
  IN_PROGRESS: { label: 'En revisión', variant: 'default' },
  RESOLVED: { label: 'Resuelto', variant: 'success' },
  CLOSED: { label: 'Cerrado', variant: 'outline' },
};

const CATEGORY_LABELS: Record<SupportTicketItem['category'], string> = {
  ERROR_SISTEMA: 'Error del sistema',
  ERROR_COBRO: 'Caja / Boleta',
  ERROR_CLINICO: 'Clínico / Receta',
  SUGERENCIA: 'Sugerencia',
  OTRO: 'Otro',
};

export default function SupportInboxPage(): React.JSX.Element {
  const [statusFilter, setStatusFilter] = React.useState<string>('');
  const [search, setSearch] = React.useState('');
  const [selected, setSelected] = React.useState<SupportTicketItem | null>(null);
  const [editStatus, setEditStatus] = React.useState<SupportTicketItem['status']>('OPEN');
  const [editNotes, setEditNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const ticketsQuery = useQuery({
    queryKey: ['support', 'tickets', statusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await clinicalApi.listSupportTickets(params);
      return res.ok && res.data ? res.data.items : [];
    },
  });

  const tickets = ticketsQuery.data ?? [];

  function openDetail(ticket: SupportTicketItem): void {
    setSelected(ticket);
    setEditStatus(ticket.status);
    setEditNotes(ticket.adminNotes ?? '');
    setFeedback(null);
  }

  async function handleSaveTicket(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setFeedback(null);
    const res = await clinicalApi.updateSupportTicket(selected.id, {
      status: editStatus,
      adminNotes: editNotes,
    });
    setSaving(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo actualizar el ticket.' });
      return;
    }
    setSelected(res.data);
    setFeedback({ variant: 'success', text: `Ticket ${res.data.ticketCode} actualizado.` });
    await ticketsQuery.refetch();
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Administración"
        title="Bandeja de Soporte Técnico"
        description="Reportes de errores, capturas de pantalla y sugerencias enviadas por el personal desde el botón flotante (?)."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void ticketsQuery.refetch()}
          >
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Actualizar
          </Button>
        }
      />

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <LifeBuoy className="h-4 w-4 text-[#1F99A8]" />
              Tickets recibidos ({tickets.length})
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="h-9 w-56 pl-8 text-sm"
                  placeholder="Buscar código, usuario o texto..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">Todos los estados</option>
                <option value="OPEN">Pendientes</option>
                <option value="IN_PROGRESS">En revisión</option>
                <option value="RESOLVED">Resueltos</option>
                <option value="CLOSED">Cerrados</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2 pr-3">Código</th>
                <th className="py-2 pr-3">Fecha</th>
                <th className="py-2 pr-3">Usuario / Rol</th>
                <th className="py-2 pr-3">Categoría</th>
                <th className="py-2 pr-3">Descripción</th>
                <th className="py-2 pr-3">Captura</th>
                <th className="py-2 pr-3">Estado</th>
                <th className="py-2 text-right">Acción</th>
              </tr>
            </thead>
            <tbody>
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-muted-foreground">
                    No hay reportes de soporte con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => {
                  const st = STATUS_META[t.status];
                  return (
                    <tr key={t.id} className="border-b border-border/50">
                      <td className="py-2.5 pr-3 font-mono text-xs font-bold text-[#163F73]">
                        {t.ticketCode}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs text-muted-foreground">
                        {t.createdAt.slice(0, 16).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 pr-3 text-xs">
                        <div className="font-medium">{t.reporterName ?? 'Anónimo'}</div>
                        <div className="text-[11px] text-muted-foreground">{t.reporterRole}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-xs">{CATEGORY_LABELS[t.category]}</td>
                      <td className="max-w-xs truncate py-2.5 pr-3 text-xs">{t.description}</td>
                      <td className="py-2.5 pr-3 text-xs">
                        {t.hasScreenshot ? (
                          <Badge variant="outline">Sí adjunta</Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={st.variant}>{st.label}</Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <Button size="sm" variant="outline" onClick={() => openDetail(t)}>
                          <Eye className="mr-1 h-3.5 w-3.5" />
                          Ver
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {selected ? (
            <form onSubmit={(e) => void handleSaveTicket(e)} className="space-y-4">
              <DialogHeader>
                <DialogTitle className="text-[#163F73]">
                  Ticket {selected.ticketCode} · {CATEGORY_LABELS[selected.category]}
                </DialogTitle>
                <DialogDescription>
                  Enviado por {selected.reporterName ?? 'Usuario'} ({selected.reporterRole}) desde{' '}
                  <span className="font-mono">{selected.pageUrl}</span>
                </DialogDescription>
              </DialogHeader>

              {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

              <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm whitespace-pre-wrap">
                {selected.description}
              </div>

              {selected.hasScreenshot ? (
                <div className="space-y-1.5">
                  <Label>Captura de pantalla adjunta</Label>
                  <a
                    href={clinicalApi.getSupportTicketScreenshotUrl(selected.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block overflow-hidden rounded-lg border border-border bg-white p-1"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={clinicalApi.getSupportTicketScreenshotUrl(selected.id)}
                      alt={`Captura de ${selected.ticketCode}`}
                      className="max-h-96 w-full object-contain"
                    />
                  </a>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Estado del ticket</Label>
                  <select
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as SupportTicketItem['status'])
                    }
                  >
                    <option value="OPEN">Pendiente</option>
                    <option value="IN_PROGRESS">En revisión</option>
                    <option value="RESOLVED">Resuelto</option>
                    <option value="CLOSED">Cerrado</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>Prioridad reportada</Label>
                  <Input value={selected.priority} disabled />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Respuesta / Notas de soporte (visibles para el usuario)</Label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Indica la solución aplicada o comentarios para el usuario..."
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setSelected(null)}>
                  Cerrar
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
                >
                  <CheckCircle2 className="mr-1.5 h-4 w-4" />
                  {saving ? 'Guardando...' : 'Guardar cambios'}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
