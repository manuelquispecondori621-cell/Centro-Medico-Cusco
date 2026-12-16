'use client';

import * as React from 'react';
import {
  CheckCircle2,
  Download,
  FileUp,
  History,
  Paperclip,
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
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [statusNotes, setStatusNotes] = React.useState('');
  const [reportForm, setReportForm] = React.useState({
    reportTitle: `Informe de ${order.requestedStudyName}`,
    reportContent: '',
    summaryText: '',
    observations: '',
    isCriticalAbnormal: false,
    authorizeNow: false,
  });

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

  async function handleUploadOrderFiles(e: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await clinicalApi.uploadOrderAttachments(order.id, files);
    setBusy(false);
    e.target.value = '';
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudieron subir los adjuntos');
      return;
    }
    setNotice(
      `${res.data.uploadedCount} archivo(s) subidos a MinIO privado con validación SHA-256.`,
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

  async function handleLogicalDeleteDoc(doc: LinkedDocumentSummary): Promise<void> {
    const reason = window.prompt(
      `Indique el motivo para eliminar lógicamente "${doc.originalFilename}":`,
    );
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    const res = await clinicalApi.deleteDocument(doc.id, reason.trim());
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'No se pudo eliminar lógicamente el documento');
      return;
    }
    setNotice('Documento marcado como eliminado lógicamente (auditado).');
    await refreshOrder();
  }

  async function handleCreateResult(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await clinicalApi.createAncillaryResult(order.id, {
      reportTitle: reportForm.reportTitle.trim(),
      reportContent: reportForm.reportContent.trim(),
      ...(reportForm.summaryText.trim() ? { summaryText: reportForm.summaryText.trim() } : {}),
      ...(reportForm.observations.trim() ? { observations: reportForm.observations.trim() } : {}),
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

      {/* ADJUNTOS MÚLTIPLES (MINIO PRIVADO) */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <Paperclip className="h-4 w-4 text-primary" />
                Adjuntos Privados de la Orden ({order.attachments.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Formatos permitidos: PDF, JPG, JPEG, PNG. Validación binaria real y verificación
                SHA-256.
              </CardDescription>
            </div>
            {canManageDocuments ? (
              <Label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90">
                <Upload className="h-3.5 w-3.5" />
                Subir adjuntos (múltiples)
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="hidden"
                  disabled={busy}
                  onChange={(e) => void handleUploadOrderFiles(e)}
                />
              </Label>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {order.attachments.length === 0 ? (
            <p className="text-muted-foreground">Sin archivos adjuntos aún.</p>
          ) : (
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
          )}
        </CardContent>
      </Card>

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

          {/* Formulario para nuevo informe */}
          {canWriteResults && order.trayStatus !== 'CANCELADA' ? (
            <form
              onSubmit={(e) => void handleCreateResult(e)}
              className="space-y-2.5 rounded-md border border-border p-3"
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
                <Label className="text-xs">Informe / Hallazgos *</Label>
                <Textarea
                  rows={3}
                  required
                  placeholder="Describa los hallazgos o resultados obtenidos..."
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
        </CardContent>
      </Card>

      {/* HISTORIAL DE ESTADOS */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-sm">
            <History className="h-4 w-4 text-primary" />
            Historial de Estados de la Orden
          </CardTitle>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>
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
        <div className="rounded-lg border border-border bg-[#F5F7F8] p-3 text-xs">
          <p className="font-semibold text-[#123D67]">
            Paciente: {order.patient.fullName} (HC: {order.patient.medicalRecordNumber})
          </p>
          <p className="mt-1 text-muted-foreground">
            Estudio solicitado: <strong>{order.requestedStudyName}</strong> · Prioridad:{' '}
            {order.priority} · Estado: {order.trayStatus}
          </p>
          {order.clinicalIndication ? (
            <p className="mt-1 text-muted-foreground">
              Indicación clínica: {order.clinicalIndication}
            </p>
          ) : null}
        </div>
        {order.results.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#123D67]">
              Informes y Resultados Registrados
            </p>
            {order.results.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border border-border border-l-4 border-l-[#239E9C] p-3 text-xs"
              >
                <p className="font-semibold text-[#172B3A]">
                  {r.reportTitle} ({r.status})
                </p>
                {r.summaryText ? (
                  <p className="mt-1 text-muted-foreground">Resumen: {r.summaryText}</p>
                ) : null}
                <p className="mt-1 whitespace-pre-wrap">{r.reportContent}</p>
                {r.observations ? (
                  <p className="mt-1 italic text-[#245B85]">Observaciones: {r.observations}</p>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs italic text-muted-foreground">
            Orden pendiente de informe de resultados.
          </p>
        )}
      </PrintableDocumentModal>
    </div>
  );
}
