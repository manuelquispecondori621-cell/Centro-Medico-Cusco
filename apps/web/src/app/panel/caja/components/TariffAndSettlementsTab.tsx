'use client';

import * as React from 'react';
import { CheckCircle2, Pencil, Plus, Save, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  type DoctorRecord,
  type DoctorSettlementItem,
  type TariffServiceItem,
  clinicalApi,
} from '@/lib/clinical-api';
import { todayLimaIso } from '../money-ui';

interface Props {
  tariff: TariffServiceItem[];
  doctors: DoctorRecord[];
  settlements: DoctorSettlementItem[];
  canManagePayments?: boolean;
  canManageSettlements?: boolean;
  onRefresh: () => Promise<void>;
}

export function TariffAndSettlementsTab({
  tariff,
  doctors,
  settlements,
  canManagePayments = true,
  canManageSettlements = true,
  onRefresh,
}: Props): React.JSX.Element {
  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [serviceType, setServiceType] = React.useState('MEDICAL_CONSULTATION');
  const [basePricePen, setBasePricePen] = React.useState('100.00');
  const [doctorFeePct, setDoctorFeePct] = React.useState('50.00');

  // Edición en línea de un servicio del tarifario (solo Admin)
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editPricePen, setEditPricePen] = React.useState('');
  const [editFeePct, setEditFeePct] = React.useState('');

  const canEditTariff = canManageSettlements && canManagePayments;

  const today = todayLimaIso();
  const [settleDoctorId, setSettleDoctorId] = React.useState('');
  const [periodStart, setPeriodStart] = React.useState(today);
  const [periodEnd, setPeriodEnd] = React.useState(today);
  const [retentionsPen, setRetentionsPen] = React.useState('0.00');
  const [settleNotes, setSettleNotes] = React.useState('');

  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  async function handleCreateTariff(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.createTariff({
      code: code.trim(),
      name: name.trim(),
      serviceType,
      basePricePen: basePricePen.trim(),
      defaultDoctorFeePct: doctorFeePct.trim() || '0.00',
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo crear el servicio.',
      });
      return;
    }
    setCode('');
    setName('');
    setFeedback({ variant: 'success', text: `Servicio ${res.data.code} creado en el tarifario.` });
    await onRefresh();
  }

  function startEditTariff(s: TariffServiceItem): void {
    setEditingId(s.id);
    setEditName(s.name);
    setEditPricePen(s.basePricePen);
    setEditFeePct(s.defaultDoctorFeePct);
  }

  async function handleSaveEditTariff(id: string): Promise<void> {
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.updateTariff(id, {
      name: editName.trim(),
      basePricePen: editPricePen.trim(),
      defaultDoctorFeePct: editFeePct.trim() || '0.00',
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo actualizar el servicio.' });
      return;
    }
    setEditingId(null);
    setFeedback({
      variant: 'success',
      text: `Tarifa "${res.data.name}" actualizada a S/ ${res.data.basePricePen}.`,
    });
    await onRefresh();
  }

  async function handleCreateSettlement(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!settleDoctorId) return;
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.createDoctorSettlement({
      doctorId: settleDoctorId,
      periodStart,
      periodEnd,
      retentionsPen: retentionsPen.trim() || '0.00',
      notes: settleNotes.trim() || undefined,
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo generar la liquidación.',
      });
      return;
    }
    setSettleNotes('');
    setFeedback({
      variant: 'success',
      text: `Liquidación ${res.data.settlementNumber} creada por neto S/ ${res.data.netPayablePen}.`,
    });
    await onRefresh();
  }

  async function handleStatus(
    id: string,
    status: 'APPROVED' | 'PAID' | 'CANCELLED',
  ): Promise<void> {
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.updateDoctorSettlementStatus(id, { status });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo actualizar el estado.',
      });
      return;
    }
    setFeedback({
      variant: 'success',
      text: `Liquidación ${res.data.settlementNumber} actualizada a ${res.data.status}.`,
    });
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

      <div className={canManageSettlements ? 'grid gap-4 lg:grid-cols-2' : 'grid gap-4'}>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tarifario Clínico (PEN)</CardTitle>
            <CardDescription>
              Precios exactos en Soles y porcentaje de honorario médico por servicio.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canEditTariff ? (
              <form onSubmit={handleCreateTariff} className="grid gap-2 sm:grid-cols-2">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Código (ej. CONS-MED-01)"
                  required
                />
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nombre del servicio"
                  required
                />
                <select
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                >
                  <option value="MEDICAL_CONSULTATION">Consulta Médica</option>
                  <option value="PROCEDURE">Procedimiento</option>
                  <option value="LABORATORY">Laboratorio</option>
                  <option value="IMAGING">Imágenes</option>
                  <option value="ANCILLARY_OTHER">Otro / Farmacia</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={basePricePen}
                    onChange={(e) => setBasePricePen(e.target.value)}
                    placeholder="Precio S/"
                    required
                  />
                  <Input
                    value={doctorFeePct}
                    onChange={(e) => setDoctorFeePct(e.target.value)}
                    placeholder="% Honorario"
                  />
                </div>
                <Button type="submit" className="sm:col-span-2" disabled={busy}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Agregar al Tarifario
                </Button>
              </form>
            ) : (
              <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                Vista de consulta. Solo el <strong>Administrador</strong> puede crear o modificar
                precios del tarifario.
              </p>
            )}

            <div className="max-h-80 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-1.5 pr-2">Código</th>
                    <th className="py-1.5 pr-2">Servicio</th>
                    <th className="py-1.5 pr-2">Precio</th>
                    <th className="py-1.5 pr-2">Hon. %</th>
                    {canEditTariff ? <th className="py-1.5 text-right">Editar</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {tariff.map((s) => {
                    const isEditing = editingId === s.id;
                    return (
                      <tr key={s.id} className="border-b border-border/40">
                        <td className="py-1.5 pr-2 font-mono">{s.code}</td>
                        <td className="py-1.5 pr-2">
                          {isEditing ? (
                            <Input
                              className="h-7 text-xs"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                            />
                          ) : (
                            s.name
                          )}
                        </td>
                        <td className="py-1.5 pr-2 font-semibold">
                          {isEditing ? (
                            <Input
                              type="number"
                              step="0.50"
                              min="0"
                              className="h-7 w-24 font-mono text-xs"
                              value={editPricePen}
                              onChange={(e) => setEditPricePen(e.target.value)}
                            />
                          ) : (
                            `S/ ${s.basePricePen}`
                          )}
                        </td>
                        <td className="py-1.5 pr-2">
                          {isEditing ? (
                            <Input
                              type="number"
                              step="1"
                              min="0"
                              max="100"
                              className="h-7 w-16 font-mono text-xs"
                              value={editFeePct}
                              onChange={(e) => setEditFeePct(e.target.value)}
                            />
                          ) : (
                            `${s.defaultDoctorFeePct}%`
                          )}
                        </td>
                        {canEditTariff ? (
                          <td className="py-1.5 text-right">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 px-2 text-xs"
                                  disabled={busy}
                                  onClick={() => void handleSaveEditTariff(s.id)}
                                >
                                  <Save className="h-3 w-3" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-xs"
                                  onClick={() => setEditingId(null)}
                                >
                                  <X className="h-3 w-3" />
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => startEditTariff(s)}
                              >
                                <Pencil className="h-3 w-3" />
                              </Button>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {canManageSettlements ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Liquidación de Honorarios Médicos</CardTitle>
              <CardDescription>
                Consolida asignaciones cobradas no liquidadas con cálculo exacto y retenciones.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleCreateSettlement} className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Médico</Label>
                  <select
                    className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                    value={settleDoctorId}
                    onChange={(e) => setSettleDoctorId(e.target.value)}
                    required
                  >
                    <option value="">Seleccionar médico...</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.shortCode} — {d.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Desde</Label>
                  <Input
                    type="date"
                    value={periodStart}
                    onChange={(e) => setPeriodStart(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Hasta</Label>
                  <Input
                    type="date"
                    value={periodEnd}
                    onChange={(e) => setPeriodEnd(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Retenciones (S/)</Label>
                  <Input
                    value={retentionsPen}
                    onChange={(e) => setRetentionsPen(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Notas</Label>
                  <Input
                    value={settleNotes}
                    onChange={(e) => setSettleNotes(e.target.value)}
                    placeholder="Renta 4ta / referencia"
                  />
                </div>
                <Button type="submit" className="sm:col-span-2" disabled={busy}>
                  Generar Liquidación (Borrador)
                </Button>
              </form>

              <div className="max-h-64 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-1.5 pr-2">N°</th>
                      <th className="py-1.5 pr-2">Médico</th>
                      <th className="py-1.5 pr-2">Neto</th>
                      <th className="py-1.5 pr-2">Estado</th>
                      <th className="py-1.5">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {settlements.map((s) => (
                      <tr key={s.id} className="border-b border-border/40">
                        <td className="py-1.5 pr-2 font-mono">{s.settlementNumber}</td>
                        <td className="py-1.5 pr-2">{s.doctor.fullName}</td>
                        <td className="py-1.5 pr-2 font-semibold">S/ {s.netPayablePen}</td>
                        <td className="py-1.5 pr-2">
                          <Badge
                            variant={
                              s.status === 'PAID'
                                ? 'success'
                                : s.status === 'APPROVED'
                                  ? 'default'
                                  : 'outline'
                            }
                          >
                            {s.status}
                          </Badge>
                        </td>
                        <td className="flex gap-1 py-1.5">
                          {s.status === 'DRAFT' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleStatus(s.id, 'APPROVED')}
                              disabled={busy}
                            >
                              Aprobar
                            </Button>
                          ) : null}
                          {s.status === 'DRAFT' || s.status === 'APPROVED' ? (
                            <Button
                              size="sm"
                              onClick={() => void handleStatus(s.id, 'PAID')}
                              disabled={busy}
                            >
                              <CheckCircle2 className="mr-1 h-3 w-3" />
                              Pagar
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
