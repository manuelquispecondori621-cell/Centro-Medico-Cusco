'use client';

import * as React from 'react';
import { ArrowDownCircle, ArrowUpCircle, Lock, Unlock } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { type CashRegisterItem, clinicalApi } from '@/lib/clinical-api';
import { formatCentsPen, tryParseCents } from '../money-ui';

interface Props {
  registers: CashRegisterItem[];
  onRefresh: () => Promise<void>;
}

export function CashShiftCard({ registers, onRefresh }: Props): React.JSX.Element {
  const [selectedRegisterId, setSelectedRegisterId] = React.useState<string>('');
  const [openingBalancePen, setOpeningBalancePen] = React.useState('200.00');
  const [openNotes, setOpenNotes] = React.useState('');

  const [movementType, setMovementType] = React.useState<'EXPENSE_OUTFLOW' | 'MANUAL_ADJUSTMENT'>(
    'EXPENSE_OUTFLOW',
  );
  const [direction, setDirection] = React.useState<'INFLOW' | 'OUTFLOW'>('OUTFLOW');
  const [movementAmountPen, setMovementAmountPen] = React.useState('');
  const [movementDesc, setMovementDesc] = React.useState('');

  const [countedCashPen, setCountedCashPen] = React.useState('');
  const [closeNotes, setCloseNotes] = React.useState('');

  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const activeRegister = registers.find((r) => r.id === selectedRegisterId) ?? registers[0] ?? null;
  const activeClosure = activeRegister?.activeClosure ?? null;

  const expectedCents = activeClosure ? tryParseCents(activeClosure.expectedCashPen) : null;
  const countedCents = tryParseCents(countedCashPen);
  const previewDiffCents =
    expectedCents !== null && countedCents !== null ? countedCents - expectedCents : null;

  async function handleOpen(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeRegister) return;
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.openCashClosure({
      cashRegisterId: activeRegister.id,
      openingBalancePen: openingBalancePen.trim(),
      notes: openNotes.trim() || undefined,
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo abrir la caja.' });
      return;
    }
    setOpenNotes('');
    setFeedback({
      variant: 'success',
      text: `Turno ${res.data.closureNumber} abierto con fondo inicial S/ ${res.data.openingBalancePen}.`,
    });
    await onRefresh();
  }

  async function handleMovement(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeClosure) return;
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.createCashMovement(activeClosure.id, {
      movementType,
      direction: movementType === 'EXPENSE_OUTFLOW' ? 'OUTFLOW' : direction,
      amountPen: movementAmountPen.trim(),
      description: movementDesc.trim(),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo registrar el movimiento.',
      });
      return;
    }
    setMovementAmountPen('');
    setMovementDesc('');
    setFeedback({
      variant: 'success',
      text: `Movimiento registrado. Efectivo esperado en caja: S/ ${res.data.expectedCashPen}.`,
    });
    await onRefresh();
  }

  async function handleClose(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeClosure) return;
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.closeCashClosure(activeClosure.id, {
      countedCashPen: countedCashPen.trim(),
      notes: closeNotes.trim() || undefined,
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo cerrar la caja.' });
      return;
    }
    setCountedCashPen('');
    setCloseNotes('');
    setFeedback({
      variant: 'success',
      text: `Cierre ${res.data.closureNumber} completado. Diferencia: S/ ${res.data.differencePen ?? '0.00'}.`,
    });
    await onRefresh();
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            Control de Turno y Arqueo de Caja (PEN)
            {activeClosure ? (
              <Badge variant="success">CAJA ABIERTA · {activeClosure.closureNumber}</Badge>
            ) : (
              <Badge variant="warning">CAJA CERRADA</Badge>
            )}
          </CardTitle>
          <CardDescription>
            Apertura, ingresos/egresos de efectivo y cierre con cálculo exacto de diferencias.
          </CardDescription>
        </div>

        <div className="flex items-center gap-2">
          <Label htmlFor="register-select" className="text-xs">
            Caja:
          </Label>
          <select
            id="register-select"
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
            value={activeRegister?.id ?? ''}
            onChange={(e) => setSelectedRegisterId(e.target.value)}
          >
            {registers.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} — {r.name}
              </option>
            ))}
          </select>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

        {!activeClosure ? (
          <form onSubmit={handleOpen} className="grid gap-3 sm:grid-cols-4 sm:items-end">
            <div className="space-y-1">
              <Label htmlFor="opening-balance">Fondo inicial efectivo (S/)</Label>
              <Input
                id="opening-balance"
                value={openingBalancePen}
                onChange={(e) => setOpeningBalancePen(e.target.value)}
                placeholder="200.00"
                required
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="opening-notes">Observaciones de apertura</Label>
              <Input
                id="opening-notes"
                value={openNotes}
                onChange={(e) => setOpenNotes(e.target.value)}
                placeholder="Turno mañana / billetes sencillos..."
              />
            </div>
            <Button type="submit" disabled={busy || !activeRegister}>
              <Unlock className="mr-2 h-4 w-4" />
              Abrir Caja
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border border-border bg-muted/40 p-3">
                <div className="text-xs text-muted-foreground">Fondo inicial</div>
                <div className="text-xl font-bold">S/ {activeClosure.openingBalancePen}</div>
              </div>
              <div className="rounded-md border border-border bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                <div className="text-xs text-muted-foreground">Efectivo esperado en gaveta</div>
                <div className="text-xl font-bold text-emerald-700 dark:text-emerald-400">
                  S/ {activeClosure.expectedCashPen}
                </div>
              </div>
              <div className="rounded-md border border-border bg-sky-50/70 p-3 dark:bg-sky-950/30">
                <div className="text-xs text-muted-foreground">
                  No-efectivo (Yape / Plin / POS / Transf.)
                </div>
                <div className="text-xl font-bold text-sky-700 dark:text-sky-400">
                  S/ {activeClosure.totalNonCashPen}
                </div>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <form
                onSubmit={handleMovement}
                className="space-y-3 rounded-md border border-border p-3"
              >
                <div className="text-sm font-semibold">Registrar movimiento de caja</div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <select
                      className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                      value={movementType}
                      onChange={(e) =>
                        setMovementType(e.target.value as 'EXPENSE_OUTFLOW' | 'MANUAL_ADJUSTMENT')
                      }
                    >
                      <option value="EXPENSE_OUTFLOW">Egreso / Gasto</option>
                      <option value="MANUAL_ADJUSTMENT">Ajuste manual</option>
                    </select>
                  </div>
                  {movementType === 'MANUAL_ADJUSTMENT' ? (
                    <div className="space-y-1">
                      <Label className="text-xs">Sentido</Label>
                      <select
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                        value={direction}
                        onChange={(e) => setDirection(e.target.value as 'INFLOW' | 'OUTFLOW')}
                      >
                        <option value="INFLOW">Ingreso (+)</option>
                        <option value="OUTFLOW">Egreso (-)</option>
                      </select>
                    </div>
                  ) : null}
                  <div className="space-y-1">
                    <Label className="text-xs">Monto (S/)</Label>
                    <Input
                      value={movementAmountPen}
                      onChange={(e) => setMovementAmountPen(e.target.value)}
                      placeholder="15.00"
                      required
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={movementDesc}
                    onChange={(e) => setMovementDesc(e.target.value)}
                    placeholder="Motivo / comprobante del movimiento (mín. 5 caracteres)"
                    required
                  />
                  <Button type="submit" variant="outline" disabled={busy}>
                    {movementType === 'EXPENSE_OUTFLOW' || direction === 'OUTFLOW' ? (
                      <ArrowDownCircle className="mr-1.5 h-4 w-4" />
                    ) : (
                      <ArrowUpCircle className="mr-1.5 h-4 w-4" />
                    )}
                    Registrar
                  </Button>
                </div>
              </form>

              <form
                onSubmit={handleClose}
                className="space-y-3 rounded-md border border-border p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Cerrar turno y arquear efectivo</span>
                  {previewDiffCents !== null ? (
                    <Badge
                      variant={
                        previewDiffCents === 0n
                          ? 'success'
                          : previewDiffCents < 0n
                            ? 'warning'
                            : 'default'
                      }
                    >
                      {previewDiffCents === 0n
                        ? 'Cuadre exacto (S/ 0.00)'
                        : previewDiffCents < 0n
                          ? `Faltante S/ ${formatCentsPen(previewDiffCents)}`
                          : `Sobrante +S/ ${formatCentsPen(previewDiffCents)}`}
                    </Badge>
                  ) : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Efectivo contado (S/)</Label>
                    <Input
                      value={countedCashPen}
                      onChange={(e) => setCountedCashPen(e.target.value)}
                      placeholder={activeClosure.expectedCashPen}
                      required
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Notas de cierre / conciliación</Label>
                    <Input
                      value={closeNotes}
                      onChange={(e) => setCloseNotes(e.target.value)}
                      placeholder="Detalle del arqueo o diferencia..."
                    />
                  </div>
                </div>
                <Button type="submit" disabled={busy}>
                  <Lock className="mr-2 h-4 w-4" />
                  Cerrar Caja (Inmutable)
                </Button>
              </form>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
