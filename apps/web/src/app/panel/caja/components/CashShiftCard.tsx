'use client';

import * as React from 'react';
import { ArrowDownCircle, Lock, Unlock } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { type CashRegisterItem, clinicalApi } from '@/lib/clinical-api';
import { formatCentsPen, tryParseCents } from '../money-ui';

interface Props {
  registers: CashRegisterItem[];
  onRefresh: () => Promise<void>;
}

export function CashShiftCard({ registers, onRefresh }: Props): React.JSX.Element {
  const [selectedRegisterId, setSelectedRegisterId] = React.useState<string>('');
  const [openingBalancePen, setOpeningBalancePen] = React.useState('0.00');

  const [movementOpen, setMovementOpen] = React.useState(false);
  const [movementType, setMovementType] = React.useState<'EXPENSE_OUTFLOW' | 'MANUAL_ADJUSTMENT'>(
    'EXPENSE_OUTFLOW',
  );
  const [direction, setDirection] = React.useState<'INFLOW' | 'OUTFLOW'>('OUTFLOW');
  const [movementAmountPen, setMovementAmountPen] = React.useState('');
  const [movementDesc, setMovementDesc] = React.useState('');

  const [closeOpen, setCloseOpen] = React.useState(false);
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
      openingBalancePen: openingBalancePen.trim() || '0.00',
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo abrir la caja.' });
      return;
    }
    setFeedback({
      variant: 'success',
      text: `Caja abierta (${res.data.closureNumber}). Ya puedes cobrar.`,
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
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo registrar el movimiento.' });
      return;
    }
    setMovementAmountPen('');
    setMovementDesc('');
    setMovementOpen(false);
    setFeedback({ variant: 'success', text: 'Movimiento registrado en caja.' });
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
    setCloseOpen(false);
    setFeedback({
      variant: 'success',
      text: `Caja cerrada (${res.data.closureNumber}). Diferencia: S/ ${res.data.differencePen ?? '0.00'}.`,
    });
    await onRefresh();
  }

  return (
    <div className="space-y-2">
      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

      {activeClosure ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">Caja abierta</Badge>
            <span className="font-medium text-foreground">
              {activeRegister?.name ?? 'Caja Principal'}
            </span>
            <span className="text-xs text-muted-foreground">
              · Efectivo en caja: <strong>S/ {activeClosure.expectedCashPen}</strong> · Digitales:{' '}
              <strong>S/ {activeClosure.totalNonCashPen}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 text-xs text-muted-foreground"
              onClick={() => setMovementOpen(true)}
            >
              <ArrowDownCircle className="mr-1 h-3.5 w-3.5" />
              Registrar egreso
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => {
                setCountedCashPen(activeClosure.expectedCashPen);
                setCloseOpen(true);
              }}
            >
              <Lock className="mr-1 h-3.5 w-3.5" />
              Cerrar caja
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleOpen}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50/70 px-4 py-3 text-sm"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="warning">Caja cerrada</Badge>
            <span className="text-foreground">Abre la caja para empezar a cobrar hoy.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {registers.length > 1 ? (
              <select
                className="h-8 rounded-md border border-input bg-white px-2 text-xs"
                value={activeRegister?.id ?? ''}
                onChange={(e) => setSelectedRegisterId(e.target.value)}
              >
                {registers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name}
                  </option>
                ))}
              </select>
            ) : null}
            <div className="flex items-center gap-1.5">
              <Label htmlFor="opening-balance" className="text-xs text-muted-foreground">
                Fondo inicial (S/):
              </Label>
              <Input
                id="opening-balance"
                className="h-8 w-24 bg-white text-right text-sm"
                value={openingBalancePen}
                onChange={(e) => setOpeningBalancePen(e.target.value)}
                required
              />
            </div>
            <Button
              type="submit"
              size="sm"
              disabled={busy || !activeRegister}
              className="h-8 bg-[#163F73] text-white hover:bg-[#0E2C52]"
            >
              <Unlock className="mr-1.5 h-3.5 w-3.5" />
              Abrir Caja
            </Button>
          </div>
        </form>
      )}

      {/* Modal discreto de egreso/ajuste */}
      <Dialog open={movementOpen} onOpenChange={setMovementOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar egreso o ajuste de caja</DialogTitle>
            <DialogDescription>
              Úsalo solo para gastos menores de caja chica o retiros de efectivo.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleMovement} className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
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
              <div className="space-y-1">
                <Label className="text-xs">Monto (S/)</Label>
                <Input
                  value={movementAmountPen}
                  onChange={(e) => setMovementAmountPen(e.target.value)}
                  placeholder="20.00"
                  required
                />
              </div>
            </div>
            {movementType === 'MANUAL_ADJUSTMENT' ? (
              <div className="space-y-1">
                <Label className="text-xs">Dirección</Label>
                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as 'INFLOW' | 'OUTFLOW')}
                >
                  <option value="OUTFLOW">Salida de efectivo</option>
                  <option value="INFLOW">Ingreso de efectivo</option>
                </select>
              </div>
            ) : null}
            <div className="space-y-1">
              <Label className="text-xs">Motivo / Descripción</Label>
              <Input
                value={movementDesc}
                onChange={(e) => setMovementDesc(e.target.value)}
                placeholder="Ej. Compra de papel térmico"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMovementOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal discreto de cierre de caja */}
      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cerrar turno de caja</DialogTitle>
            <DialogDescription>
              Efectivo esperado: <strong>S/ {activeClosure?.expectedCashPen ?? '0.00'}</strong> ·
              Pagos digitales (Yape/Plin/POS):{' '}
              <strong>S/ {activeClosure?.totalNonCashPen ?? '0.00'}</strong>
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleClose} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Efectivo físico contado (S/)</Label>
              <Input
                value={countedCashPen}
                onChange={(e) => setCountedCashPen(e.target.value)}
                placeholder="0.00"
                required
              />
              {previewDiffCents !== null ? (
                <p className="text-xs text-muted-foreground">
                  Diferencia:{' '}
                  <strong
                    className={
                      previewDiffCents === 0n
                        ? 'text-emerald-700'
                        : previewDiffCents < 0n
                          ? 'text-red-600'
                          : 'text-amber-700'
                    }
                  >
                    S/ {formatCentsPen(previewDiffCents)}
                  </strong>
                </p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Observaciones (opcional)</Label>
              <Input
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
                placeholder="Todo conforme al cierre"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCloseOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                Confirmar cierre de caja
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
