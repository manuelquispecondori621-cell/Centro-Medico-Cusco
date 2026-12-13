'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, Download, Eye, RefreshCw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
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
import { Select } from '@/components/ui/select';
import { type ClinicalDocumentRecord, type PatientRecord, clinicalApi } from '@/lib/clinical-api';
import { PatientQuickPicker } from '../agenda/components/PatientQuickPicker';

export default function DocumentsPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [docTypeFilter, setDocTypeFilter] = React.useState('');
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [selectedDoc, setSelectedDoc] = React.useState<ClinicalDocumentRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ClinicalDocumentRecord | null>(null);
  const [deleteReason, setDeleteReason] = React.useState('');

  const [uploadPatient, setUploadPatient] = React.useState<PatientRecord | null>(null);
  const [uploadTitle, setUploadTitle] = React.useState('');
  const [uploadType, setUploadType] = React.useState('ANCILLARY_RESULT_REPORT');
  const [uploadFile, setUploadFile] = React.useState<File | null>(null);
  const [versionFile, setVersionFile] = React.useState<File | null>(null);
  const [versionNotes, setVersionNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const [integrityResult, setIntegrityResult] = React.useState<{
    matches: boolean;
    expectedSha256: string;
    actualSha256: string;
  } | null>(null);

  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await clinicalApi.me();
      return res.ok && res.data ? res.data.user : null;
    },
  });
  const canManageDocs = Boolean(meQuery.data?.permissions.includes('documents.manage'));

  const docsQuery = useQuery({
    queryKey: ['documents', docTypeFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (docTypeFilter) params.set('documentType', docTypeFilter);
      const res = await clinicalApi.listDocuments(params);
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error consultando documentos');
      return res.data;
    },
  });

  async function handleUpload(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!uploadFile || !uploadTitle.trim()) return;
    setBusy(true);
    setFeedback(null);
    const fd = new FormData();
    fd.append('file', uploadFile);
    fd.append('title', uploadTitle.trim());
    fd.append('documentType', uploadType);
    if (uploadPatient) fd.append('patientId', uploadPatient.id);
    const res = await clinicalApi.uploadDocument(fd);
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo cargar el archivo privado.' });
      return;
    }
    setUploadOpen(false);
    setUploadTitle('');
    setUploadFile(null);
    setFeedback({
      variant: 'success',
      text: `Documento ${res.data.documentCode} archivado en MinIO privado (SHA-256 verificado).`,
    });
    await queryClient.invalidateQueries({ queryKey: ['documents'] });
  }

  async function handleDownload(docId: string, versionNumber?: number): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.downloadDocument(docId, versionNumber);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'Descarga no autorizada o fallida.' });
      return;
    }
    const url = URL.createObjectURL(res.data);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function handleVerifyIntegrity(docId: string): Promise<void> {
    setBusy(true);
    const res = await clinicalApi.verifyDocumentIntegrity(docId);
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo verificar integridad.' });
      return;
    }
    setIntegrityResult({
      matches: res.data.matches,
      expectedSha256: res.data.expectedSha256,
      actualSha256: res.data.actualSha256,
    });
  }

  async function handleUploadVersion(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!selectedDoc || !versionFile) return;
    setBusy(true);
    const res = await clinicalApi.uploadDocumentVersion(
      selectedDoc.id,
      versionFile,
      versionNotes.trim() || undefined,
    );
    setBusy(false);
    if (!res.ok) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo subir la nueva versión.' });
      return;
    }
    setVersionFile(null);
    setVersionNotes('');
    const refreshed = await clinicalApi.getDocument(selectedDoc.id);
    if (refreshed.ok && refreshed.data) setSelectedDoc(refreshed.data);
    await queryClient.invalidateQueries({ queryKey: ['documents'] });
    setFeedback({ variant: 'success', text: 'Nueva versión inmutable registrada correctamente.' });
  }

  async function handleConfirmDelete(): Promise<void> {
    if (!deleteTarget || deleteReason.trim().length < 3) return;
    setBusy(true);
    const res = await clinicalApi.deleteDocument(deleteTarget.id, deleteReason.trim());
    setBusy(false);
    if (!res.ok) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo eliminar el documento.' });
      return;
    }
    setDeleteTarget(null);
    setDeleteReason('');
    setSelectedDoc(null);
    setFeedback({ variant: 'success', text: 'Documento revocado mediante eliminación lógica.' });
    await queryClient.invalidateQueries({ queryKey: ['documents'] });
  }

  const columns = React.useMemo<ColumnDef<ClinicalDocumentRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'documentCode',
        header: 'Código',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-primary">
            {row.original.documentCode}
          </span>
        ),
      },
      {
        accessorKey: 'title',
        header: 'Título / Archivo',
        cell: ({ row }) => (
          <div>
            <p className="font-medium">{row.original.title}</p>
            <p className="text-xs text-muted-foreground">{row.original.originalFilename}</p>
          </div>
        ),
      },
      {
        accessorKey: 'documentType',
        header: 'Tipo',
        cell: ({ row }) => <Badge variant="outline">{row.original.documentType}</Badge>,
      },
      {
        accessorKey: 'currentVersionNumber',
        header: 'Versión',
        cell: ({ row }) => <Badge variant="secondary">v{row.original.currentVersionNumber}</Badge>,
      },
      {
        accessorKey: 'checksumSha256',
        header: 'SHA-256',
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-muted-foreground">
            {row.original.checksumSha256.slice(0, 14)}…
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Acciones',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setIntegrityResult(null);
                setSelectedDoc(row.original);
              }}
            >
              <Eye className="h-3.5 w-3.5" />
              Versiones
            </Button>
            <Button size="sm" onClick={() => void handleDownload(row.original.id)}>
              <Download className="h-3.5 w-3.5" />
              Descargar
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Almacenamiento Privado MinIO + PostgreSQL"
        title="Documentos"
        description="Repositorio documental privado sin buckets públicos: validación binaria real (PDF, JPG, JPEG, PNG), versionado inmutable y hash SHA-256."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void docsQuery.refetch()}>
              <RefreshCw className="h-4 w-4" />
              Actualizar
            </Button>
            {canManageDocs ? (
              <Button size="sm" onClick={() => setUploadOpen(true)}>
                <Upload className="h-4 w-4" />
                Subir Documento
              </Button>
            ) : null}
          </>
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}
      {docsQuery.error ? (
        <Alert variant="error">
          {docsQuery.error instanceof Error ? docsQuery.error.message : 'Error'}
        </Alert>
      ) : null}

      <DataTable
        columns={columns}
        data={docsQuery.data ?? []}
        loading={docsQuery.isLoading}
        searchPlaceholder="Buscar por código, título o archivo..."
        toolbar={
          <Select
            value={docTypeFilter}
            onChange={(e) => setDocTypeFilter(e.target.value)}
            className="h-9 w-56"
          >
            <option value="">Todos los tipos documentales</option>
            <option value="ANCILLARY_RESULT_REPORT">Informe Auxiliar</option>
            <option value="PRESCRIPTION_PDF">Receta Médica PDF</option>
            <option value="INFORMED_CONSENT">Consentimiento Informado</option>
            <option value="EXTERNAL_MEDICAL_RECORD">Historia Externa</option>
            <option value="OTHER">Otro</option>
          </Select>
        }
        emptyTitle="Sin documentos registrados"
        emptyDescription="Suba un PDF o imagen clínica; el archivo se cifra en tránsito y se almacena en MinIO privado."
      />

      {/* Upload Document Modal */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Subir Documento Privado</DialogTitle>
            <DialogDescription>
              Solo formatos PDF, JPG, JPEG o PNG con validación de firma binaria real y SHA-256.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleUpload(e)} className="space-y-3">
            <PatientQuickPicker selectedPatient={uploadPatient} onSelect={setUploadPatient} />
            <div className="space-y-1">
              <Label className="text-xs">Título del documento</Label>
              <Input
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="Ej. Consentimiento informado de procedimiento"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tipo documental</Label>
              <Select value={uploadType} onChange={(e) => setUploadType(e.target.value)}>
                <option value="ANCILLARY_RESULT_REPORT">Informe Auxiliar</option>
                <option value="INFORMED_CONSENT">Consentimiento Informado</option>
                <option value="EXTERNAL_MEDICAL_RECORD">Historia Externa</option>
                <option value="OTHER">Otro</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Archivo (PDF, JPG, JPEG, PNG)</Label>
              <Input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy || !uploadFile}>
                {busy ? 'Subiendo...' : 'Subir a MinIO Privado'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Version History & Integrity Inspector Modal */}
      <Dialog open={Boolean(selectedDoc)} onOpenChange={(o) => !o && setSelectedDoc(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {selectedDoc?.documentCode} · {selectedDoc?.title}
            </DialogTitle>
            <DialogDescription>
              Historial inmutable de versiones y verificación criptográfica SHA-256 contra MinIO.
            </DialogDescription>
          </DialogHeader>
          {selectedDoc ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleVerifyIntegrity(selectedDoc.id)}
                  disabled={busy}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Verificar Integridad SHA-256
                </Button>
                {canManageDocs ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setDeleteTarget(selectedDoc)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Eliminación Lógica
                  </Button>
                ) : null}
              </div>

              {integrityResult ? (
                <Alert variant={integrityResult.matches ? 'success' : 'error'}>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="h-4 w-4" />
                    {integrityResult.matches
                      ? `Integridad íntegra: SHA-256 coincide (${integrityResult.actualSha256.slice(0, 20)}…)`
                      : 'ALERTA: discrepancia de hash SHA-256 detectada.'}
                  </span>
                </Alert>
              ) : null}

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Versiones ({selectedDoc.versions.length})
                </p>
                {selectedDoc.versions.map((v) => (
                  <div
                    key={v.versionNumber}
                    className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold">v{v.versionNumber}</span> · {v.mimeType} ·{' '}
                      {Math.round(v.sizeBytes / 1024)} KB
                      {v.changeNotes ? (
                        <p className="text-muted-foreground">{v.changeNotes}</p>
                      ) : null}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleDownload(selectedDoc.id, v.versionNumber)}
                    >
                      <Download className="h-3.5 w-3.5" />v{v.versionNumber}
                    </Button>
                  </div>
                ))}
              </div>

              {canManageDocs ? (
                <form
                  onSubmit={(e) => void handleUploadVersion(e)}
                  className="space-y-2 rounded-lg border border-border bg-muted/30 p-3"
                >
                  <p className="text-xs font-semibold">
                    Subir nueva versión (v{selectedDoc.currentVersionNumber + 1})
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => setVersionFile(e.target.files?.[0] ?? null)}
                      required
                    />
                    <Input
                      value={versionNotes}
                      onChange={(e) => setVersionNotes(e.target.value)}
                      placeholder="Nota de cambio..."
                    />
                  </div>
                  <Button size="sm" type="submit" disabled={busy || !versionFile}>
                    Subir nueva versión
                  </Button>
                </form>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Confirmar eliminación lógica"
        description={`Se revocará el documento ${deleteTarget?.documentCode ?? ''}. Los documentos vinculados a recetas o resultados autorizados están protegidos.`}
        confirmLabel="Revocar documento"
        variant="destructive"
        loading={busy}
        onConfirm={handleConfirmDelete}
      >
        <div className="space-y-1">
          <Label className="text-xs">Motivo obligatorio (auditoría)</Label>
          <Input
            value={deleteReason}
            onChange={(e) => setDeleteReason(e.target.value)}
            placeholder="Ej. Archivo cargado por error en paciente equivocado"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
