'use client';

import * as React from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  FileUp,
  History,
  Paperclip,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { PrintableDocumentModal } from '@/components/documents/PrintableDocumentModal';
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
import { Textarea } from '@/components/ui/textarea';
import {
  type AncillaryOrderRecord,
  clinicalApi,
  type LinkedDocumentSummary,
} from '@/lib/clinical-api';

interface OrderDetailWorkspaceProps {
  order: AncillaryOrderRecord;
  canChangeStatus?: boolean;
  canWriteResults?: boolean;
  canValidate: boolean;
  canManageDocuments: boolean;
  onUpdated: (updated: AncillaryOrderRecord) => void;
  onOpenDocument: (docId: string) => Promise<void>;
}

const TRAY_BADGE: Record<string, string> = {
  PENDIENTE: 'border-amber-300 bg-amber-100 text-amber-900',
  EN_PROCESO: 'border-indigo-300 bg-indigo-100 text-indigo-900',
  COMPLETADA: 'border-emerald-300 bg-emerald-100 text-emerald-900',
  CANCELADA: 'border-rose-300 bg-rose-100 text-rose-900',
};

export function OrderDetailWorkspace({
  order,
  canChangeStatus = true,
  canWriteResults = true,
  canValidate,
  canManageDocuments,
  onUpdated,
  onOpenDocument,
}: OrderDetailWorkspaceProps): React.JSX.Element {
  const [busy, setBusy] = React.useState(false);
  const [printOpen, setPrintOpen] = React.useState(false);
  const [showManualReport, setShowManualReport] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [statusNotes, setStatusNotes] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState<LinkedDocumentSummary | null>(null);
  const [deleteReason, setDeleteReason] = React.useState('');
  const [previewDoc, setPreviewDoc] = React.useState<{
    title: string;
    mimeType: string;
    url: string;
  } | null>(null);
  const [structuredRows, setStructuredRows] = React.useState<
    Array<{ parameter: string; value: string; unit: string; reference: string; abnormal: boolean }>
  >(() =>
    (order.studyLines ?? []).slice(0, 6).map((ln) => ({
      parameter: ln.name,
      value: '',
      unit: '',
      reference: '',
      abnormal: false,
    })),
  );
  const [reportForm, setReportForm] = React.useState({
    reportTitle: `Informe de ${order.requestedStudyName}`,
    reportContent: '',
    summaryText: '',
    observations: '',
    isCriticalAbnormal: false,
    authorizeNow: false,
  });

  async function handlePreviewDocument(doc: LinkedDocumentSummary): Promise<void> {
    setBusy(true);
    const res = await clinicalApi.downloadDocument(doc.id);
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo cargar la vista previa del documento');
      return;
    }
    const url = URL.createObjectURL(res.data);
    setPreviewDoc({
      title: doc.originalFilename,
      mimeType: doc.mimeType,
      url,
    });
  }

  function closePreview(): void {
    if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url);
    setPreviewDoc(null);
  }

  async function refreshOrder(): Promise<void> {
    const res = await clinicalApi.getAncillaryOrder(order.id);
    if (res.ok && res.data) {
      onUpdated(res.data);
    }
  }

  async function handleStatusChange(nextStatus: string): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await clinicalApi.changeAncillaryOrderStatus(order.id, {
      status: nextStatus,
      ...(statusNotes.trim() ? { notes: statusNotes.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo cambiar el estado de la orden');
      return;
    }
    setStatusNotes('');
    setNotice(`Estado actualizado a ${res.data.trayStatus}`);
    onUpdated(res.data);
  }

  const studyLines = order.studyLines ?? [];

  function getDocsForStudyLine(lineName: string): LinkedDocumentSummary[] {
    const prefix = lineName.trim().toLowerCase();
    return order.attachments.filter((doc) => doc.title.toLowerCase().startsWith(prefix));
  }

  function getUnavailableResultForStudyLine(lineName: string) {
    const target = `no disponible — ${lineName.trim().toLowerCase()}`;
    return order.results.find(
      (r) =>
        (r.reportTitle ?? '').trim().toLowerCase() === target ||
        ((r.summaryText ?? '').toUpperCase().includes('NO_DISPONIBLE') &&
          (r.reportTitle ?? '').toLowerCase().includes(lineName.trim().toLowerCase())),
    );
  }

  async function handleMarkStudyUnavailable(studyName: string): Promise<void> {
    const reason = window.prompt(
      `Motivo por el cual "${studyName}" no se realiza / no está disponible aquí (opcional):`,
      'No disponible en laboratorio / derivar a laboratorio externo',
    );
    if (reason === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    if (canWriteResults) {
      const res = await clinicalApi.createAncillaryResult(order.id, {
        reportTitle: `No disponible — ${studyName}`,
        reportContent: reason.trim() || 'Prueba no disponible en este laboratorio.',
        summaryText: 'NO_DISPONIBLE',
        authorizeNow: Boolean(canValidate),
      });
      if (!res.ok) {
        setBusy(false);
        setError(res.error ?? 'No se pudo registrar la no disponibilidad');
        return;
      }
    }

    // Verificar si ya todos los exámenes quedaron resueltos (con archivo o marcados no disponibles)
    const resolvedCount = studyLines.filter((ln) => {
      if (ln.name === studyName) return true;
      return (
        getDocsForStudyLine(ln.name).length > 0 || Boolean(getUnavailableResultForStudyLine(ln.name))
      );
    }).length;
    const allResolved = studyLines.length <= 1 || resolvedCount >= studyLines.length;

    if (canChangeStatus && order.trayStatus !== 'COMPLETADA') {
      if (allResolved) {
        await clinicalApi.changeAncillaryOrderStatus(order.id, {
          status: 'COMPLETADA',
          notes: `Orden cerrada (${studyName}: no disponible)`,
        });
      } else if (order.trayStatus === 'PENDIENTE') {
        await clinicalApi.changeAncillaryOrderStatus(order.id, {
          status: 'EN_PROCESO',
          notes: `${studyName}: marcado como no disponible`,
        });
      }
    }

    setBusy(false);
    setNotice(
      `"${studyName}" marcado como No disponible. El médico verá este aviso en su consultorio.`,
    );
    await refreshOrder();
  }

  async function handleUploadMachineResult(
    e: React.ChangeEvent<HTMLInputElement>,
    studyName?: string,
  ): Promise<void> {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const targetLabel = studyName?.trim() || 'Resultado de equipo';
    const uploadRes = await clinicalApi.uploadOrderAttachments(order.id, files, targetLabel);
    e.target.value = '';
    if (!uploadRes.ok || !uploadRes.data) {
      setBusy(false);
      setError(uploadRes.error ?? 'No se pudo subir el archivo de resultados');
      return;
    }

    const uploadedIds = uploadRes.data.documents.map((d) => d.id);
    const fileNames = files.map((f) => f.name).join(', ');

    // Crear registro de resultado vinculado al archivo de la máquina
    if (canWriteResults) {
      await clinicalApi.createAncillaryResult(order.id, {
        reportTitle: studyName
          ? `Resultado — ${studyName}`
          : `Resultado de equipo — ${order.requestedStudyName}`,
        reportContent: `Archivo(s) emitido(s) por equipo de laboratorio (${targetLabel}): ${fileNames}`,
        authorizeNow: Boolean(canValidate),
        documentIds: uploadedIds,
      });
    }

    // Determinar si ya todos los exámenes de la orden tienen archivo cargado o fueron marcados no disponibles
    const alreadyCoveredCount = studyLines.filter((ln) => {
      if (studyName && ln.name === studyName) return true;
      return (
        getDocsForStudyLine(ln.name).length > 0 ||
        Boolean(getUnavailableResultForStudyLine(ln.name))
      );
    }).length;
    const allStudiesCovered =
      studyLines.length <= 1 || !studyName || alreadyCoveredCount >= studyLines.length;

    if (canChangeStatus && order.trayStatus !== 'COMPLETADA') {
      if (allStudiesCovered) {
        await clinicalApi.changeAncillaryOrderStatus(order.id, {
          status: 'COMPLETADA',
          notes: `Resultados completos subidos (${fileNames})`,
        });
      } else if (order.trayStatus === 'PENDIENTE') {
        await clinicalApi.changeAncillaryOrderStatus(order.id, {
          status: 'EN_PROCESO',
          notes: `Archivo parcial cargado para ${targetLabel} (${fileNames})`,
        });
      }
    }

    setBusy(false);
    const remaining = Math.max(0, studyLines.length - alreadyCoveredCount);
    setNotice(
      allStudiesCovered
        ? `✓ Archivo(s) subido(s) y orden marcada como COMPLETADA. El médico ya puede ver todos los resultados en su consultorio.`
        : `✓ Archivo cargado para "${targetLabel}". Faltan ${remaining} examen(es) por subir (la orden pasó a EN PROCESO).`,
    );
    await refreshOrder();
  }

  async function handleUploadResultFiles(
    resultId: string,
    e: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await clinicalApi.uploadResultAttachments(resultId, files);
    setBusy(false);
    e.target.value = '';
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudieron adjuntar archivos al resultado');
      return;
    }
    setNotice(`${res.data.uploadedCount} adjunto(s) vinculados al resultado y a la orden.`);
    await refreshOrder();
  }

  async function handleUploadNewVersion(
    doc: LinkedDocumentSummary,
    e: React.ChangeEvent<HTMLInputElement>,
  ): Promise<void> {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    const res = await clinicalApi.uploadDocumentVersion(
      doc.id,
      file,
      `Nueva versión cargada desde ${order.orderNumber}`,
    );
    setBusy(false);
    e.target.value = '';
    if (!res.ok) {
      setError(res.error ?? 'No se pudo cargar la nueva versión');
      return;
    }
    setNotice(`Nueva versión v${doc.currentVersionNumber + 1} registrada conservando historial.`);
    await refreshOrder();
  }

  function handleLogicalDeleteDoc(doc: LinkedDocumentSummary): void {
    setDeleteTarget(doc);
    setDeleteReason('');
  }

  async function confirmLogicalDeleteDoc(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!deleteTarget || deleteReason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    const res = await clinicalApi.deleteDocument(deleteTarget.id, deleteReason.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'No se pudo eliminar lógicamente el documento');
      return;
    }
    setDeleteTarget(null);
    setDeleteReason('');
    setNotice('Documento marcado como eliminado lógicamente (auditado).');
    await refreshOrder();
  }

  async function handleCreateResult(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const filledRows = structuredRows.filter((r) => r.parameter.trim() && r.value.trim());
    const autoReport =
      reportForm.reportContent.trim() ||
      filledRows
        .map(
          (r) =>
            `${r.parameter}: ${r.value}${r.unit ? ` ${r.unit}` : ''}${r.reference ? ` (Ref: ${r.reference})` : ''}${r.abnormal ? ' [ANORMAL]' : ''}`,
        )
        .join('\n');
    const res = await clinicalApi.createAncillaryResult(order.id, {
      reportTitle: reportForm.reportTitle.trim(),
      reportContent: autoReport,
      ...(reportForm.summaryText.trim() ? { summaryText: reportForm.summaryText.trim() } : {}),
      ...(reportForm.observations.trim() ? { observations: reportForm.observations.trim() } : {}),
      ...(filledRows.length > 0 ? { structuredValues: { parameters: filledRows } } : {}),
      isCriticalAbnormal: reportForm.isCriticalAbnormal,
      authorizeNow: canValidate && reportForm.authorizeNow,
      documentIds: order.attachments.map((a) => a.id),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo registrar el informe');
      return;
    }
    setReportForm({
      reportTitle: `Informe de ${order.requestedStudyName}`,
      reportContent: '',
      summaryText: '',
      observations: '',
      isCriticalAbnormal: false,
      authorizeNow: false,
    });
    setNotice('Informe de resultado registrado y vinculado a paciente, atención y orden.');
    onUpdated(res.data);
  }

  async function handleAuthorizeResult(resultId: string): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await clinicalApi.authorizeAncillaryResult(resultId, {
      markOrderCompleted: true,
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo autorizar el resultado');
      return;
    }
    setNotice('Resultado autorizado y liberado para consulta desde Historia Clínica.');
    onUpdated(res.data);
  }

  return (
    <div className="space-y-4">
      <Card className="border-primary/40">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-base">{order.orderNumber}</CardTitle>
                <Badge variant="outline">{order.ancillaryTypeLabel}</Badge>
                <Badge variant="outline" className={TRAY_BADGE[order.trayStatus] ?? ''}>
                  {order.trayStatus}
                </Badge>
                <Badge variant="secondary">{order.priority}</Badge>
              </div>
              <CardDescription className="mt-1">
                {order.requestedStudyName} · Paciente: <strong>{order.patient.fullName}</strong> (HC{' '}
                {order.patient.medicalRecordNumber})
              </CardDescription>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setPrintOpen(true)}>
              <Printer className="h-3.5 w-3.5" />
              Imprimir Orden / Resultado
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-3 text-xs">
          {error ? <Alert variant="error">{error}</Alert> : null}
          {notice ? <Alert variant="success">{notice}</Alert> : null}

          <div className="grid grid-cols-1 gap-2 rounded-md border border-border bg-muted/20 p-3 sm:grid-cols-2">
            <div>
              <span className="text-muted-foreground">Médico solicitante:</span>
              <p className="font-medium text-foreground">
                {order.orderedByDoctor
                  ? `Dr(a). ${order.orderedByDoctor.fullName} (CMP ${order.orderedByDoctor.cmpNumber})`
                  : 'Orden ambulatoria directa'}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Atención vinculada:</span>
              <p className="font-medium text-foreground">
                {order.consultation
                  ? `${order.consultation.consultationCode} · ${order.consultation.specialtyName}`
                  : 'Sin atención vinculada'}
              </p>
            </div>
            {order.clinicalIndication ? (
              <div className="sm:col-span-2">
                <span className="text-muted-foreground">Indicación clínica:</span>
                <p className="text-foreground">{order.clinicalIndication}</p>
              </div>
            ) : null}
            {order.observations ? (
              <div className="sm:col-span-2">
                <span className="text-muted-foreground">Observaciones de orden:</span>
                <p className="text-foreground">{order.observations}</p>
              </div>
            ) : null}
            {order.studyLines && order.studyLines.length > 0 ? (
              <div className="sm:col-span-2">
                <span className="text-muted-foreground">
                  Exámenes solicitados ({order.studyLines.length}):
                </span>
                <ul className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {order.studyLines.map((ln) => (
                    <li
                      key={ln.id}
                      className="rounded border border-border bg-background px-2 py-1 text-xs"
                    >
                      <span className="font-semibold text-primary">✓</span> {ln.name}
                      {ln.section ? (
                        <span className="ml-1 text-[10px] text-muted-foreground">
                          ({ln.section})
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {order.requestDetails ? (
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                {order.requestDetails.fastingRequired ? (
                  <Badge variant="outline" className="border-amber-400 bg-amber-50 text-amber-900">
                    Requiere ayuno (8-12 h)
                  </Badge>
                ) : null}
                {order.requestDetails.pregnancyStatus &&
                order.requestDetails.pregnancyStatus !== 'NO_APLICA' ? (
                  <Badge variant="outline">
                    Gestación: {String(order.requestDetails.pregnancyStatus)}
                  </Badge>
                ) : null}
                {order.requestDetails.currentMedications ? (
                  <Badge variant="outline">
                    Medicación actual: {String(order.requestDetails.currentMedications)}
                  </Badge>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Controles de estado de orden */}
          {canChangeStatus && order.trayStatus !== 'CANCELADA' ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Input
                className="h-8 max-w-xs text-xs"
                placeholder="Nota o motivo de cambio de estado..."
                value={statusNotes}
                onChange={(e) => setStatusNotes(e.target.value)}
              />
              {order.trayStatus === 'PENDIENTE' ? (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleStatusChange('EN_PROCESO')}
                >
                  Iniciar proceso
                </Button>
              ) : null}
              {order.trayStatus !== 'COMPLETADA' ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleStatusChange('COMPLETADA')}
                >
                  Marcar completada
                </Button>
              ) : null}
              {order.trayStatus !== 'COMPLETADA' ? (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  onClick={() => void handleStatusChange('CANCELADA')}
                >
                  Cancelar orden
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* ACCIÓN PRINCIPAL DE LABORATORIO: SUBIR ARCHIVO POR CADA EXAMEN / MÁQUINA */}
      {canManageDocuments && order.trayStatus !== 'CANCELADA' ? (
        <Card className="border-2 border-teal-500 bg-teal-50/35">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm text-[#163F73]">
                  Subir archivos de resultados por examen (PDF o Imagen)
                </CardTitle>
                <CardDescription className="text-xs">
                  Cada equipo genera su propio archivo. Suba el archivo correspondiente a cada
                  examen solicitado; cuando todos estén cargados, la orden se completará
                  automáticamente para el médico.
                </CardDescription>
              </div>
              {canChangeStatus &&
              order.trayStatus !== 'COMPLETADA' &&
              order.attachments.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  className="bg-emerald-700 text-white hover:bg-emerald-800"
                  disabled={busy}
                  onClick={() => void handleStatusChange('COMPLETADA')}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Enviar resultados al Médico
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {studyLines.length > 0 ? (
              <div className="space-y-2">
                {studyLines.map((ln) => {
                  const lineDocs = getDocsForStudyLine(ln.name);
                  const hasFile = lineDocs.length > 0;
                  const unavailableRes = getUnavailableResultForStudyLine(ln.name);
                  return (
                    <div
                      key={ln.id}
                      className={`rounded-lg border p-3 ${
                        hasFile
                          ? 'border-emerald-300 bg-emerald-50/50'
                          : unavailableRes
                            ? 'border-rose-300 bg-rose-50/50'
                            : 'border-border bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-foreground">{ln.name}</span>
                            {ln.section ? (
                              <span className="text-[10px] text-muted-foreground">
                                ({ln.section})
                              </span>
                            ) : null}
                            {hasFile ? (
                              <Badge variant="success" className="text-[10px]">
                                ✓ {lineDocs.length} archivo(s) cargado(s)
                              </Badge>
                            ) : unavailableRes ? (
                              <Badge
                                variant="outline"
                                className="border-rose-400 bg-rose-100 text-[10px] text-rose-900"
                              >
                                No disponible aquí
                              </Badge>
                            ) : (
                              <Badge variant="warning" className="text-[10px]">
                                Pendiente
                              </Badge>
                            )}
                          </div>
                          {unavailableRes?.reportContent ? (
                            <p className="mt-0.5 text-[11px] text-rose-800">
                              Motivo: {unavailableRes.reportContent}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#138092] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0f6b7a]">
                            <Upload className="h-3.5 w-3.5" />
                            {busy ? 'Subiendo...' : hasFile ? 'Agregar otro' : 'Subir archivo'}
                            <input
                              type="file"
                              multiple
                              accept=".pdf,.jpg,.jpeg,.png"
                              className="hidden"
                              disabled={busy}
                              onChange={(e) => void handleUploadMachineResult(e, ln.name)}
                            />
                          </Label>
                          {!hasFile && !unavailableRes && canWriteResults ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 border-rose-300 text-[11px] text-rose-700 hover:bg-rose-50"
                              disabled={busy}
                              onClick={() => void handleMarkStudyUnavailable(ln.name)}
                            >
                              No disponible
                            </Button>
                          ) : null}
                        </div>
                      </div>

                      {lineDocs.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-emerald-200/70 pt-2">
                          {lineDocs.map((doc) => (
                            <div
                              key={doc.id}
                              className="inline-flex items-center gap-1.5 rounded border border-border bg-white px-2 py-1 text-[11px]"
                            >
                              <span className="max-w-[200px] truncate font-medium text-foreground">
                                {doc.originalFilename}
                              </span>
                              <button
                                type="button"
                                className="text-primary hover:underline"
                                onClick={() => void handlePreviewDocument(doc)}
                              >
                                Ver
                              </button>
                              <button
                                type="button"
                                className="text-muted-foreground hover:text-foreground"
                                onClick={() => void onOpenDocument(doc.id)}
                              >
                                Abrir
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}

            {/* Opción general / combinada (por si una sola hoja/PDF trae varios resultados juntos) */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-teal-400 bg-white/80 px-3 py-2">
              <span className="text-[11px] text-muted-foreground">
                {studyLines.length > 0
                  ? '¿Su máquina generó un solo PDF combinado con varios exámenes juntos?'
                  : 'Suba uno o varios archivos (PDF, JPG o PNG) generados por el equipo.'}
              </span>
              <Label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#138092] bg-white px-3 py-1.5 text-xs font-semibold text-[#138092] hover:bg-teal-50">
                <Upload className="h-3.5 w-3.5" />
                {busy
                  ? 'Subiendo...'
                  : studyLines.length > 0
                    ? 'Subir archivo combinado'
                    : 'Subir archivo(s) de resultados'}
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => void handleUploadMachineResult(e)}
                />
              </Label>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* ARCHIVOS SUBIDOS (solo visible cuando ya existen archivos cargados) */}
      {order.attachments.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <Paperclip className="h-4 w-4 text-primary" />
              Archivos de Resultados Subidos ({order.attachments.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <ul className="divide-y divide-border rounded-md border border-border">
              {order.attachments.map((doc) => (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-2.5"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {doc.title}{' '}
                      <Badge variant="outline" className="ml-1 text-[10px]">
                        v{doc.currentVersionNumber}
                      </Badge>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {doc.originalFilename} · {doc.mimeType} · {(doc.sizeBytes / 1024).toFixed(1)}{' '}
                      KB · SHA-256: {doc.checksumSha256.slice(0, 12)}… · Por:{' '}
                      {doc.uploadedBy?.fullName ?? '-'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => void handlePreviewDocument(doc)}
                    >
                      <Eye className="h-3 w-3" />
                      Ver
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => void onOpenDocument(doc.id)}
                    >
                      <Download className="h-3 w-3" />
                      Abrir
                    </Button>
                    {canManageDocuments ? (
                      <>
                        <Label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2 text-xs hover:bg-muted">
                          <FileUp className="h-3 w-3" />
                          Nueva versión
                          <input
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="hidden"
                            disabled={busy}
                            onChange={(e) => void handleUploadNewVersion(doc, e)}
                          />
                        </Label>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-7 p-0 text-rose-600"
                          title="Eliminación lógica"
                          onClick={() => void handleLogicalDeleteDoc(doc)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {/* INFORMES Y RESULTADOS */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Informes y Resultados ({order.results.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          {order.results.map((res) => (
            <div key={res.id} className="space-y-2 rounded-md border border-border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <strong className="text-sm text-foreground">
                    {res.reportTitle ?? res.resultCode}
                  </strong>
                  <Badge variant={res.isAuthorized ? 'success' : 'warning'}>
                    {res.isAuthorized ? 'Autorizado (HCE)' : 'Preliminar'}
                  </Badge>
                  {res.isCriticalAbnormal ? (
                    <Badge variant="outline" className="border-rose-400 bg-rose-100 text-rose-900">
                      Valor Crítico
                    </Badge>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5">
                  {canManageDocuments ? (
                    <Label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2 text-xs hover:bg-muted">
                      <Upload className="h-3 w-3" />
                      Adjuntar
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        disabled={busy}
                        onChange={(e) => void handleUploadResultFiles(res.id, e)}
                      />
                    </Label>
                  ) : null}
                  {!res.isAuthorized && canValidate ? (
                    <Button
                      size="sm"
                      className="h-7 text-xs"
                      disabled={busy}
                      onClick={() => void handleAuthorizeResult(res.id)}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Autorizar resultado
                    </Button>
                  ) : null}
                </div>
              </div>

              {res.reportContent ? (
                <p className="whitespace-pre-wrap rounded bg-card p-2 text-foreground">
                  {res.reportContent}
                </p>
              ) : null}
              {res.observations ? (
                <p className="text-muted-foreground">
                  <strong>Observaciones:</strong> {res.observations}
                </p>
              ) : null}
              <p className="text-[11px] text-muted-foreground">
                Responsable: <strong>{res.performedBy?.fullName ?? '-'}</strong>
                {res.authorizedBy ? ` · Autorizado por: ${res.authorizedBy.fullName}` : ''}
              </p>

              {res.attachments.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {res.attachments.map((att) => (
                    <Button
                      key={att.id}
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => void onOpenDocument(att.id)}
                    >
                      <Download className="h-3 w-3" />
                      {att.originalFilename} (v{att.currentVersionNumber})
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}

          {/* Formulario opcional para digitar informe manual (colapsado por defecto) */}
          {canWriteResults && order.trayStatus !== 'CANCELADA' ? (
            <div className="rounded-md border border-border">
              <button
                type="button"
                onClick={() => setShowManualReport((v) => !v)}
                className="flex w-full items-center justify-between px-3 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <span>¿Desea digitar valores o un informe escrito manualmente? (Opcional)</span>
                <span>{showManualReport ? 'Ocultar ▲' : 'Mostrar ▼'}</span>
              </button>
              {showManualReport ? (
                <form
                  onSubmit={(e) => void handleCreateResult(e)}
                  className="space-y-2.5 border-t border-border p-3"
                >
              <p className="font-semibold text-foreground">Registrar informe de resultado</p>
              <div>
                <Label className="text-xs">Título del informe *</Label>
                <Input
                  required
                  value={reportForm.reportTitle}
                  onChange={(e) => setReportForm((s) => ({ ...s, reportTitle: e.target.value }))}
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <Label className="text-xs">Valores estructurados (parámetros de laboratorio)</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px]"
                    onClick={() =>
                      setStructuredRows((prev) => [
                        ...prev,
                        { parameter: '', value: '', unit: '', reference: '', abnormal: false },
                      ])
                    }
                  >
                    <Plus className="h-3 w-3" />
                    Agregar parámetro
                  </Button>
                </div>
                {structuredRows.length > 0 ? (
                  <div className="space-y-1.5 rounded-md border border-border/70 bg-muted/20 p-2">
                    {structuredRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 items-center gap-1.5">
                        <Input
                          className="col-span-4 h-7 text-xs"
                          placeholder="Parámetro (ej. Hemoglobina)"
                          value={row.parameter}
                          onChange={(e) =>
                            setStructuredRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, parameter: e.target.value } : r,
                              ),
                            )
                          }
                        />
                        <Input
                          className="col-span-2 h-7 text-xs"
                          placeholder="Valor"
                          value={row.value}
                          onChange={(e) =>
                            setStructuredRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)),
                            )
                          }
                        />
                        <Input
                          className="col-span-2 h-7 text-xs"
                          placeholder="Unidad"
                          value={row.unit}
                          onChange={(e) =>
                            setStructuredRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)),
                            )
                          }
                        />
                        <Input
                          className="col-span-2 h-7 text-xs"
                          placeholder="Rango ref."
                          value={row.reference}
                          onChange={(e) =>
                            setStructuredRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, reference: e.target.value } : r,
                              ),
                            )
                          }
                        />
                        <label className="col-span-1 flex items-center justify-center gap-1 text-[10px]">
                          <input
                            type="checkbox"
                            title="Fuera de rango"
                            checked={row.abnormal}
                            onChange={(e) =>
                              setStructuredRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, abnormal: e.target.checked } : r,
                                ),
                              )
                            }
                          />
                          Alt
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="col-span-1 h-7 px-1 text-destructive"
                          onClick={() =>
                            setStructuredRows((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              <div>
                <Label className="text-xs">Informe / Hallazgos *</Label>
                <Textarea
                  rows={3}
                  required={structuredRows.every((r) => !r.value.trim())}
                  placeholder="Describa los hallazgos o resultados obtenidos (o complete la tabla superior)..."
                  value={reportForm.reportContent}
                  onChange={(e) => setReportForm((s) => ({ ...s, reportContent: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Conclusión / Resumen</Label>
                  <Input
                    value={reportForm.summaryText}
                    onChange={(e) => setReportForm((s) => ({ ...s, summaryText: e.target.value }))}
                  />
                </div>
                <div>
                  <Label className="text-xs">Observaciones</Label>
                  <Input
                    value={reportForm.observations}
                    onChange={(e) => setReportForm((s) => ({ ...s, observations: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={reportForm.isCriticalAbnormal}
                    onChange={(e) =>
                      setReportForm((s) => ({ ...s, isCriticalAbnormal: e.target.checked }))
                    }
                  />
                  Marcar alerta de valor crítico
                </label>
                {canValidate ? (
                  <label className="flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={reportForm.authorizeNow}
                      onChange={(e) =>
                        setReportForm((s) => ({ ...s, authorizeNow: e.target.checked }))
                      }
                    />
                    Autorizar y liberar inmediatamente a Historia Clínica
                  </label>
                ) : null}
              </div>
              <Button type="submit" size="sm" disabled={busy}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Guardar informe
              </Button>
            </form>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* HISTORIAL DE ESTADOS (colapsado por defecto para no saturar) */}
      <details className="rounded-lg border border-border bg-card">
        <summary className="flex cursor-pointer items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
          <History className="h-4 w-4 text-primary" />
          Historial de Estados de la Orden ({order.statusHistory.length})
        </summary>
        <div className="border-t border-border p-3">
          <ul className="space-y-1.5 text-xs">
            {order.statusHistory.map((h) => (
              <li
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5"
              >
                <div>
                  <span className="font-semibold text-foreground">
                    {h.previousTrayStatus ? `${h.previousTrayStatus} → ` : ''}
                    {h.newTrayStatus}
                  </span>
                  {h.notes ? <p className="text-muted-foreground">{h.notes}</p> : null}
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {h.changedBy?.fullName ?? '-'} ·{' '}
                  {new Date(h.changedAt).toLocaleString('es-PE', { timeZone: 'America/Lima' })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </details>
      <PrintableDocumentModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        documentTypeLabel={
          order.results.length > 0
            ? `RESULTADO DE ${order.ancillaryTypeLabel.toUpperCase()}`
            : `ORDEN AUXILIAR — ${order.ancillaryTypeLabel.toUpperCase()}`
        }
        documentCode={order.orderNumber}
        issuedAtLabel={`Solicitado: ${order.orderedAt.slice(0, 16).replace('T', ' ')}`}
        doctorSignature={
          order.orderedByDoctor
            ? {
                fullName: order.orderedByDoctor.fullName,
                cmpNumber: order.orderedByDoctor.cmpNumber,
              }
            : null
        }
      >
        <div className="print-avoid-break grid gap-3 rounded-lg border border-[#D6E1E8] bg-[#F7FAFC] p-3.5 text-xs sm:grid-cols-3">
          <div className="sm:col-span-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
              Paciente
            </p>
            <p className="mt-0.5 text-sm font-bold text-[#142638]">{order.patient.fullName}</p>
            <p className="mt-0.5 text-[#536778]">
              Historia Clínica:{' '}
              <strong className="font-semibold text-[#163F73]">
                {order.patient.medicalRecordNumber}
              </strong>
            </p>
            <p className="mt-2 text-[#142638]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                Estudio solicitado:{' '}
              </span>
              <strong className="font-bold text-[#163F73]">{order.requestedStudyName}</strong>
            </p>
            {order.clinicalIndication ? (
              <p className="mt-1 text-[#536778]">
                <strong className="font-semibold text-[#142638]">Indicación clínica:</strong>{' '}
                {order.clinicalIndication}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5 border-t border-[#D6E1E8] pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                Área / Tipo
              </p>
              <p className="font-semibold text-[#138092]">{order.ancillaryTypeLabel}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                Prioridad
              </p>
              <p className="font-semibold text-[#142638]">{order.priority}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#7A8D9C]">
                Estado
              </p>
              <p className="font-semibold text-[#142638]">{order.trayStatus}</p>
            </div>
          </div>
        </div>

        {order.results.length > 0 ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 border-b border-[#D6E1E8] pb-1.5">
              <span className="h-3.5 w-1 rounded-full bg-[#138092]" />
              <p className="text-xs font-bold uppercase tracking-wider text-[#163F73]">
                Informes y Resultados Clínicos
              </p>
            </div>
            {order.results.map((r) => (
              <div
                key={r.id}
                className="print-avoid-break rounded-lg border border-[#D6E1E8] border-l-[3.5px] border-l-[#138092] bg-white p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7EEF3] pb-2">
                  <p className="text-[13px] font-bold text-[#142638]">{r.reportTitle}</p>
                  <span className="rounded border border-[#B8DFE4] bg-[#EDF7F8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#163F73]">
                    {r.status}
                  </span>
                </div>
                {r.summaryText ? (
                  <p className="mt-2 rounded bg-[#F7FAFC] px-2.5 py-1.5 text-[#142638]">
                    <strong className="text-[#163F73]">Resumen:</strong> {r.summaryText}
                  </p>
                ) : null}
                <p className="mt-2 whitespace-pre-wrap leading-relaxed text-[#142638]">
                  {r.reportContent}
                </p>
                {r.observations ? (
                  <p className="mt-2 border-t border-[#E7EEF3] pt-2 italic text-[#245B85]">
                    <strong className="not-italic font-semibold">Observaciones:</strong>{' '}
                    {r.observations}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#D6E1E8] bg-[#F7FAFC] p-4 text-center text-xs text-[#536778]">
            Orden emitida para realización de estudio auxiliar. Pendiente de informe de resultados.
          </div>
        )}
      </PrintableDocumentModal>

      {/* Visor inline de PDF / Imagen */}
      <Dialog open={Boolean(previewDoc)} onOpenChange={(open) => (!open ? closePreview() : null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{previewDoc?.title ?? 'Vista previa de documento'}</DialogTitle>
            <DialogDescription>
              Archivo privado almacenado en MinIO con verificación de integridad SHA-256.
            </DialogDescription>
          </DialogHeader>
          {previewDoc ? (
            previewDoc.mimeType.startsWith('image/') ? (
              <div className="flex max-h-[70vh] justify-center overflow-auto rounded-md border bg-muted/30 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  className="max-h-[65vh] object-contain"
                />
              </div>
            ) : (
              <iframe
                src={previewDoc.url}
                title={previewDoc.title}
                className="h-[70vh] w-full rounded-md border"
              />
            )
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={closePreview}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Diálogo de borrado lógico auditado (reemplaza window.prompt) */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => (!open ? setDeleteTarget(null) : null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar documento lógicamente</DialogTitle>
            <DialogDescription>
              El archivo &quot;{deleteTarget?.originalFilename}&quot; quedará marcado como revocado
              conservando el registro de auditoría.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void confirmLogicalDeleteDoc(e)} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Motivo de eliminación (mín. 3 caracteres) *</Label>
              <Input
                required
                minLength={3}
                placeholder="Ej. Archivo subido por error / reemplazado por informe corregido"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={busy}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={busy || deleteReason.trim().length < 3}
              >
                Confirmar eliminación
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
