'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  CheckCircle2,
  ClipboardPaste,
  HelpCircle,
  ImagePlus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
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
import { type SupportTicketItem, clinicalApi } from '@/lib/clinical-api';

const CATEGORY_OPTIONS: Array<{ value: SupportTicketItem['category']; label: string }> = [
  { value: 'ERROR_SISTEMA', label: 'Error del sistema / Pantalla' },
  { value: 'ERROR_COBRO', label: 'Problema en Caja / Boleta' },
  { value: 'ERROR_CLINICO', label: 'Problema en Consulta / Historia / Receta' },
  { value: 'SUGERENCIA', label: 'Sugerencia o mejora' },
  { value: 'OTRO', label: 'Otro motivo' },
];

const STATUS_BADGE: Record<
  SupportTicketItem['status'],
  { label: string; variant: 'warning' | 'default' | 'success' | 'outline' }
> = {
  OPEN: { label: 'Pendiente', variant: 'warning' },
  IN_PROGRESS: { label: 'En revisión', variant: 'default' },
  RESOLVED: { label: 'Resuelto', variant: 'success' },
  CLOSED: { label: 'Cerrado', variant: 'outline' },
};

export function FloatingSupportWidget(): React.JSX.Element {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [tab, setTab] = React.useState<'new' | 'mine'>('new');

  const [category, setCategory] =
    React.useState<SupportTicketItem['category']>('ERROR_SISTEMA');
  const [priority, setPriority] = React.useState<SupportTicketItem['priority']>('MEDIA');
  const [reporterName, setReporterName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [screenshotFile, setScreenshotFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [dragActive, setDragActive] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    enabled: open,
    queryFn: async () => {
      const res = await clinicalApi.me();
      return res.ok && res.data ? res.data.user : null;
    },
    staleTime: 60_000,
    retry: false,
  });

  const myTicketsQuery = useQuery({
    queryKey: ['support', 'mine'],
    enabled: open && Boolean(meQuery.data) && tab === 'mine',
    queryFn: async () => {
      const res = await clinicalApi.listMySupportTickets();
      return res.ok && res.data ? res.data.items : [];
    },
  });

  const isLoggedIn = Boolean(meQuery.data);

  const attachFile = React.useCallback((file: File | null) => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (!file) {
      setScreenshotFile(null);
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFeedback({
        variant: 'error',
        text: 'Formato no soportado. Usa una captura en PNG, JPG o WEBP.',
      });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setFeedback({
        variant: 'error',
        text: 'La imagen supera los 10 MB permitidos.',
      });
      return;
    }
    setFeedback(null);
    setScreenshotFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }, []);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Permitir pegar captura con Ctrl+V cuando el modal está abierto
  React.useEffect(() => {
    if (!open || tab !== 'new') return;
    function onPaste(event: ClipboardEvent): void {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png';
            const pastedFile = new File([blob], `captura-portapapeles.${ext}`, {
              type: blob.type,
            });
            attachFile(pastedFile);
            break;
          }
        }
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, tab, attachFile]);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (description.trim().length < 5) {
      setFeedback({
        variant: 'error',
        text: 'Por favor describe brevemente el problema o mensaje (mínimo 5 caracteres).',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append('category', category);
      formData.append('priority', priority);
      formData.append('description', description.trim());
      formData.append(
        'pageUrl',
        typeof window !== 'undefined' ? window.location.pathname + window.location.search : pathname,
      );
      if (typeof navigator !== 'undefined') {
        formData.append('userAgent', navigator.userAgent);
      }
      if (!isLoggedIn && reporterName.trim()) {
        formData.append('reporterName', reporterName.trim());
      }
      if (screenshotFile) {
        formData.append('screenshot', screenshotFile);
      }

      const res = await clinicalApi.createSupportTicket(formData);
      setSubmitting(false);

      if (!res.ok || !res.data) {
        setFeedback({
          variant: 'error',
          text: res.error ?? 'No se pudo enviar el reporte. Intenta nuevamente.',
        });
        return;
      }

      setDescription('');
      attachFile(null);
      setFeedback({
        variant: 'success',
        text: `¡Reporte enviado a soporte! Código de seguimiento: ${res.data.ticketCode}`,
      });
      if (isLoggedIn) {
        void myTicketsQuery.refetch();
      }
    } catch {
      setSubmitting(false);
      setFeedback({
        variant: 'error',
        text: 'Error de conexión al enviar el reporte a soporte.',
      });
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label="Soporte técnico y ayuda"
        title="Reportar fallo a soporte o ver manuales"
        onClick={() => {
          setFeedback(null);
          setOpen(true);
        }}
        className="no-print fixed right-5 bottom-5 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-[#163F73] text-white shadow-lg ring-4 ring-[#163F73]/20 transition-all hover:scale-105 hover:bg-[#0E2C52] focus:outline-none focus:ring-[#1F99A8]/50"
      >
        <HelpCircle className="h-6 w-6" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#163F73]">
              <HelpCircle className="h-5 w-5 text-[#1F99A8]" />
              Soporte Técnico y Ayuda
            </DialogTitle>
            <DialogDescription>
              Reporta cualquier fallo del sistema adjuntando una captura de pantalla y tu
              descripción. La pantalla actual ({pathname}) se registra automáticamente.
            </DialogDescription>
          </DialogHeader>

          {isLoggedIn ? (
            <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={tab === 'new' ? 'default' : 'ghost'}
                  onClick={() => setTab('new')}
                >
                  Nuevo reporte
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={tab === 'mine' ? 'default' : 'ghost'}
                  onClick={() => setTab('mine')}
                >
                  Mis reportes
                </Button>
              </div>
              <Link
                href="/panel/manuales"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#1F99A8]/40 bg-[#EDF7F8] px-2.5 py-1 text-xs font-semibold text-[#163F73] hover:bg-[#DDF0F2]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#1F99A8]" />
                Manuales y Videos
              </Link>
            </div>
          ) : null}

          {tab === 'new' ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

              {!isLoggedIn ? (
                <div className="space-y-1.5">
                  <Label htmlFor="support-reporter-name">Tu nombre o usuario (opcional)</Label>
                  <Input
                    id="support-reporter-name"
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    placeholder="Ej. María López — Recepción"
                  />
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="support-category">Tipo de reporte</Label>
                  <select
                    id="support-category"
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as SupportTicketItem['category'])
                    }
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="support-priority">Prioridad</Label>
                  <select
                    id="support-priority"
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as SupportTicketItem['priority'])
                    }
                  >
                    <option value="ALTA">Alta (me impide trabajar)</option>
                    <option value="MEDIA">Media (fallo parcial)</option>
                    <option value="BAJA">Baja (consulta o mejora)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="support-description">
                  Descripción del error o mensaje <span className="text-red-600">*</span>
                </Label>
                <textarea
                  id="support-description"
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Cuéntanos qué estabas haciendo, qué pasó o qué necesitas..."
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#163F73]/30"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Captura de pantalla (opcional, recomendado)</Label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => attachFile(e.target.files?.[0] ?? null)}
                />

                {previewUrl && screenshotFile ? (
                  <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-foreground">
                        {screenshotFile.name} ({(screenshotFile.size / 1024).toFixed(0)} KB)
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                        onClick={() => attachFile(null)}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Quitar
                      </Button>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Vista previa de captura"
                      className="max-h-48 w-full rounded-md border border-border object-contain bg-white"
                    />
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      const file = e.dataTransfer.files?.[0] ?? null;
                      if (file) attachFile(file);
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-5 text-center transition-colors ${
                      dragActive
                        ? 'border-[#1F99A8] bg-[#EDF7F8]'
                        : 'border-border bg-muted/20 hover:border-[#163F73]/50 hover:bg-muted/40'
                    }`}
                  >
                    <ImagePlus className="h-6 w-6 text-[#163F73]" />
                    <p className="text-xs font-medium text-foreground">
                      Haz clic para subir una captura o arrástrala aquí
                    </p>
                    <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <ClipboardPaste className="h-3 w-3" />
                      También puedes pegar directo con <kbd className="rounded bg-muted px-1">Ctrl+V</kbd> (PNG, JPG, WEBP · máx. 10 MB)
                    </p>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#163F73] text-white hover:bg-[#0E2C52]"
                >
                  {submitting ? (
                    <>
                      <Upload className="mr-1.5 h-4 w-4 animate-pulse" />
                      Enviando...
                    </>
                  ) : (
                    <>
                      <Send className="mr-1.5 h-4 w-4" />
                      Enviar a Soporte
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <div className="space-y-3">
              {myTicketsQuery.isLoading ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Cargando tus reportes...
                </p>
              ) : (myTicketsQuery.data ?? []).length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                  Aún no has enviado reportes a soporte.
                </div>
              ) : (
                <div className="max-h-[48vh] space-y-2.5 overflow-y-auto pr-1">
                  {(myTicketsQuery.data ?? []).map((t) => {
                    const badge = STATUS_BADGE[t.status];
                    return (
                      <div
                        key={t.id}
                        className="rounded-lg border border-border bg-card p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#163F73]">
                            {t.ticketCode}
                          </span>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </div>
                        <p className="text-foreground whitespace-pre-wrap">{t.description}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span>Ruta: {t.pageUrl}</span>
                          <span>{t.createdAt.slice(0, 16).replace('T', ' ')}</span>
                        </div>
                        {t.adminNotes ? (
                          <div className="mt-1 rounded-md border border-emerald-200 bg-emerald-50 p-2 text-[11px] text-emerald-900">
                            <span className="inline-flex items-center gap-1 font-semibold">
                              <CheckCircle2 className="h-3 w-3" /> Respuesta de soporte:
                            </span>{' '}
                            {t.adminNotes}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
