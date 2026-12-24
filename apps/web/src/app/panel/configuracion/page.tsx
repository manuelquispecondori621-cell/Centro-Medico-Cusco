'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@/lib/zod-form-resolver';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Building2, Database, Eye, FileSpreadsheet, KeyRound, Save, ScrollText, Server } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { BrandLogo } from '@/components/brand';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { PasswordInput } from '@/components/ui/password-input';
import { Select } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CatalogImportModal } from '../medico/components/CatalogImportModal';
import { fetchApiReadiness } from '@/lib/api-client';
import { type AuditLogRecord, type UserSessionRecord, clinicalApi } from '@/lib/clinical-api';

const configSchema = z.object({
  clinicName: z.string().trim().min(3, 'Ingrese el nombre de la clínica').max(200),
  clinicSubtitle: z.string().trim().max(250).optional(),
  clinicTaglineVariant: z.enum(['tagline', 'health', 'custom']).optional(),
  clinicEstablishedLabel: z.string().trim().max(60).optional(),
  clinicRuc: z
    .string()
    .trim()
    .regex(/^(\d{11})?$/, 'El RUC debe tener 11 dígitos o quedar vacío')
    .optional(),
  clinicAddress: z.string().trim().max(255).optional(),
  clinicPhone: z.string().trim().max(50).optional(),
  clinicWhatsapp: z.string().trim().max(50).optional(),
  clinicEmail: z.string().trim().max(150).optional(),
  clinicBankAccounts: z.string().trim().max(500).optional(),
  clinicReceiptFooter: z.string().trim().max(500).optional(),
  receiptSeriesNotaVenta: z.string().trim().max(10).optional(),
  receiptSeriesBoleta: z.string().trim().max(10).optional(),
  receiptSeriesFactura: z.string().trim().max(10).optional(),
});

const ownPasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Ingrese su contraseña actual'),
  newPassword: z.string().min(6, 'Mínimo 6 caracteres').max(128),
});

type ConfigValues = z.infer<typeof configSchema>;
type OwnPasswordValues = z.infer<typeof ownPasswordSchema>;

export default function ConfigurationPage(): React.JSX.Element {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [auditPage, setAuditPage] = React.useState(1);
  const [auditEntity, setAuditEntity] = React.useState('');
  const [selectedAudit, setSelectedAudit] = React.useState<AuditLogRecord | null>(null);
  const [logoutAllOpen, setLogoutAllOpen] = React.useState(false);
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

  const canManageConfig = Boolean(meQuery.data?.permissions.includes('users.manage'));
  const canReadAudit = Boolean(meQuery.data?.permissions.includes('audit.read'));
  const isAdminView = canManageConfig || canReadAudit;

  const configQuery = useQuery({
    queryKey: ['system-config'],
    enabled: canManageConfig,
    queryFn: async () => {
      const res = await clinicalApi.getSystemConfig();
      return res.ok && res.data ? res.data : null;
    },
  });

  const sessionsQuery = useQuery({
    queryKey: ['auth', 'own-sessions'],
    queryFn: async () => {
      const res = await clinicalApi.listOwnSessions();
      return res.ok && res.data ? res.data : [];
    },
  });

  const readinessQuery = useQuery({
    queryKey: ['health', 'ready'],
    enabled: isAdminView,
    queryFn: async () => {
      const res = await fetchApiReadiness();
      return res.data ?? null;
    },
  });

  const auditQuery = useQuery({
    queryKey: ['audit-logs', auditPage, auditEntity],
    enabled: canReadAudit,
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(auditPage), pageSize: '20' });
      if (auditEntity.trim()) params.set('entityName', auditEntity.trim());
      const res = await clinicalApi.listAuditLogs(params);
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error cargando auditoría');
      return res.data;
    },
  });

  const configForm = useForm<ConfigValues>({
    resolver: zodResolver(configSchema),
    values: {
      clinicName: configQuery.data?.clinicName ?? 'Centro Médico Cusco',
      clinicSubtitle:
        configQuery.data?.clinicSubtitle ?? 'TU BIENESTAR, NUESTRA PASIÓN Y COMPROMISO.',
      clinicTaglineVariant: configQuery.data?.clinicTaglineVariant ?? 'tagline',
      clinicEstablishedLabel: configQuery.data?.clinicEstablishedLabel ?? 'DESDE 2026',
      clinicRuc: configQuery.data?.clinicRuc ?? '',
      clinicAddress: configQuery.data?.clinicAddress ?? '',
      clinicPhone: configQuery.data?.clinicPhone ?? '',
      clinicWhatsapp: configQuery.data?.clinicWhatsapp ?? '',
      clinicEmail: configQuery.data?.clinicEmail ?? '',
      clinicBankAccounts: configQuery.data?.clinicBankAccounts ?? '',
      clinicReceiptFooter: configQuery.data?.clinicReceiptFooter ?? '',
      receiptSeriesNotaVenta: configQuery.data?.receiptSeriesNotaVenta ?? 'NV01',
      receiptSeriesBoleta: configQuery.data?.receiptSeriesBoleta ?? 'B001',
      receiptSeriesFactura: configQuery.data?.receiptSeriesFactura ?? 'F001',
    },
  });

  // eslint-disable-next-line react-hooks/incompatible-library
  const previewName = configForm.watch('clinicName') || 'Centro Médico Cusco';
  const previewVariant = configForm.watch('clinicTaglineVariant') ?? 'tagline';
  const previewSubtitle = configForm.watch('clinicSubtitle') ?? '';
  const previewEstablished = configForm.watch('clinicEstablishedLabel') ?? 'DESDE 2026';

  const passForm = useForm<OwnPasswordValues>({
    resolver: zodResolver(ownPasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

  async function onSaveConfig(values: ConfigValues): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.updateSystemConfig(values);
    if (!res.ok) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo guardar la configuración.' });
      return;
    }
    setFeedback({
      variant: 'success',
      text: 'Identidad institucional actualizada en PostgreSQL (reflejada en panel y recetas PDF).',
    });
    await queryClient.invalidateQueries({ queryKey: ['system-config'] });
  }

  async function onChangeOwnPassword(values: OwnPasswordValues): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.changePassword(values);
    if (!res.ok) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo cambiar la contraseña.' });
      return;
    }
    passForm.reset();
    setFeedback({
      variant: 'success',
      text: 'Contraseña actualizada correctamente y otras sesiones revocadas.',
    });
    await queryClient.invalidateQueries({ queryKey: ['auth', 'own-sessions'] });
  }

  const sessionColumns = React.useMemo<ColumnDef<UserSessionRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'workstationName',
        header: 'Estación',
        cell: ({ row }) => (
          <span className="font-medium">{row.original.workstationName ?? 'Equipo LAN'}</span>
        ),
      },
      {
        accessorKey: 'ipAddress',
        header: 'IP',
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.ipAddress ?? '—'}</span>
        ),
      },
      {
        accessorKey: 'issuedAt',
        header: 'Inicio',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.issuedAt.slice(0, 16).replace('T', ' ')}
          </span>
        ),
      },
      {
        accessorKey: 'revokedAt',
        header: 'Estado',
        cell: ({ row }) =>
          row.original.revokedAt ? (
            <Badge variant="outline">Revocada</Badge>
          ) : (
            <Badge variant="success">Activa</Badge>
          ),
      },
    ],
    [],
  );

  const auditColumns = React.useMemo<ColumnDef<AuditLogRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'occurredAt',
        header: 'Fecha',
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {row.original.occurredAt.slice(0, 19).replace('T', ' ')}
          </span>
        ),
      },
      {
        accessorKey: 'action',
        header: 'Acción',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">{row.original.action}</span>
        ),
      },
      {
        accessorKey: 'entityName',
        header: 'Entidad',
        cell: ({ row }) => <Badge variant="outline">{row.original.entityName}</Badge>,
      },
      {
        id: 'actor',
        header: 'Usuario',
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.actorUser ? `@${row.original.actorUser.username}` : 'Sistema'}
          </span>
        ),
      },
      {
        accessorKey: 'outcome',
        header: 'Resultado',
        cell: ({ row }) => (
          <Badge variant={row.original.outcome === 'SUCCESS' ? 'success' : 'warning'}>
            {row.original.outcome}
          </Badge>
        ),
      },
      {
        id: 'inspect',
        header: 'Detalle',
        enableSorting: false,
        cell: ({ row }) => (
          <Button size="sm" variant="ghost" onClick={() => setSelectedAudit(row.original)}>
            <Eye className="h-3.5 w-3.5" />
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={isAdminView ? 'Parámetros, Seguridad y Auditoría' : 'Seguridad de Cuenta Personal'}
        title={isAdminView ? 'Configuración' : 'Mi cuenta'}
        description={
          isAdminView
            ? 'Identidad institucional de la clínica, gestión de su cuenta y sesiones, salud de infraestructura LAN y bitácora inmutable.'
            : 'Gestión de contraseña personal y control de sesiones activas en la red de la clínica.'
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

      <Tabs
        key={canManageConfig ? 'admin' : isAdminView ? 'audit' : 'self'}
        defaultValue={canManageConfig ? 'institution' : 'security'}
      >
        <TabsList>
          {canManageConfig ? (
            <TabsTrigger value="institution">
              <Building2 className="h-4 w-4" />
              Institución
            </TabsTrigger>
          ) : null}
          {canManageConfig ? (
            <TabsTrigger value="catalogs">
              <FileSpreadsheet className="h-4 w-4" />
              Catálogos Excel
            </TabsTrigger>
          ) : null}
          <TabsTrigger value="security">
            <KeyRound className="h-4 w-4" />
            Mi Cuenta y Sesiones
          </TabsTrigger>
          {isAdminView ? (
            <TabsTrigger value="health">
              <Server className="h-4 w-4" />
              Infraestructura LAN
            </TabsTrigger>
          ) : null}
          {canManageConfig ? (
          <TabsContent value="catalogs" className="space-y-4">
            <CatalogImportModal onClose={() => undefined} />
          </TabsContent>
        ) : null}

        {canReadAudit ? (
            <TabsTrigger value="audit">
              <ScrollText className="h-4 w-4" />
              Bitácora de Auditoría
            </TabsTrigger>
          ) : null}
        </TabsList>

        {canManageConfig ? (
          <TabsContent value="institution" className="space-y-4">
            {/* Live Brand Identity Preview */}
            <Card>
              <CardHeader>
                <CardTitle>Vista Previa de Identidad Vectorial — Centro Médico Cusco</CardTitle>
                <CardDescription>
                  Cambie la variante secundaria sin rehacer el logotipo (Lema institucional vs
                  HEALTH). Los archivos vectoriales residen en <code>apps/web/public/brand/</code>.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 lg:grid-cols-2">
                <div className="flex flex-col justify-center rounded-xl border border-border bg-white p-5">
                  <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Versión Fondo Claro (Documentos y Web)
                  </p>
                  <BrandLogo
                    orientation="horizontal"
                    theme="light"
                    secondaryVariant={previewVariant}
                    clinicName={previewName}
                    customSubtitle={previewSubtitle}
                    establishedLabel={previewEstablished}
                    symbolSize={58}
                  />
                </div>
                <div className="flex flex-col justify-center rounded-xl border border-[#1B466E] bg-[#0C2947] p-5">
                  <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-[#9AB3C6]">
                    Versión Fondo Oscuro (Login y Sidebar)
                  </p>
                  <BrandLogo
                    orientation="horizontal"
                    theme="dark"
                    secondaryVariant={previewVariant}
                    clinicName={previewName}
                    customSubtitle={previewSubtitle}
                    establishedLabel={previewEstablished}
                    symbolSize={58}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Identidad Institucional y Datos Configurables</CardTitle>
                <CardDescription>
                  Estos valores se almacenan en PostgreSQL (system_metadata) y se reflejan en el
                  panel, recetas PDF, informes médicos, órdenes y comprobantes internos. Deje en
                  blanco los datos institucionales aún no definidos.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">
                    Zona horaria: {configQuery.data?.regionalTimezone ?? 'America/Lima'}
                  </Badge>
                  <Badge variant="outline">
                    Moneda: {configQuery.data?.regionalCurrency ?? 'PEN'}
                  </Badge>
                  <Badge variant="outline">
                    Región: {configQuery.data?.regionalLocale ?? 'es-PE'}
                  </Badge>
                </div>

                <form
                  onSubmit={configForm.handleSubmit(onSaveConfig)}
                  className="space-y-3"
                  noValidate
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Nombre de la Clínica</Label>
                      <Input disabled={!canManageConfig} {...configForm.register('clinicName')} />
                      {configForm.formState.errors.clinicName ? (
                        <p className="text-xs text-red-600">
                          {configForm.formState.errors.clinicName.message}
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label>Variante secundaria del logotipo</Label>
                      <Select
                        disabled={!canManageConfig}
                        {...configForm.register('clinicTaglineVariant')}
                      >
                        <option value="tagline">
                          Lema institucional + Año (TU BIENESTAR, NUESTRA PASIÓN Y COMPROMISO.)
                        </option>
                        <option value="health">Variante internacional (HEALTH)</option>
                        <option value="custom">Subtítulo personalizado</option>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Lema / Subtítulo Institucional</Label>
                      <Input
                        disabled={!canManageConfig}
                        {...configForm.register('clinicSubtitle')}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Etiqueta de fundación</Label>
                      <Input
                        disabled={!canManageConfig}
                        placeholder="DESDE 2026"
                        {...configForm.register('clinicEstablishedLabel')}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>RUC (11 dígitos)</Label>
                      <Input
                        disabled={!canManageConfig}
                        placeholder="Por configurar"
                        {...configForm.register('clinicRuc')}
                      />
                      {configForm.formState.errors.clinicRuc ? (
                        <p className="text-xs text-red-600">
                          {configForm.formState.errors.clinicRuc.message}
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label>Dirección física</Label>
                      <Input
                        disabled={!canManageConfig}
                        placeholder="Por configurar"
                        {...configForm.register('clinicAddress')}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Teléfono Central</Label>
                      <Input
                        disabled={!canManageConfig}
                        placeholder="Por configurar"
                        {...configForm.register('clinicPhone')}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>WhatsApp Institucional</Label>
                      <Input
                        disabled={!canManageConfig}
                        placeholder="Por configurar"
                        {...configForm.register('clinicWhatsapp')}
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Correo Institucional</Label>
                      <Input
                        type="email"
                        disabled={!canManageConfig}
                        placeholder="Por configurar"
                        {...configForm.register('clinicEmail')}
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Cuentas Bancarias / Yape / Plin (pie de comprobante)</Label>
                      <Input
                        disabled={!canManageConfig}
                        placeholder="Ej. BCP Ahorros Soles: 285-XXXX · CCI: 002-285-XXXX · Yape/Plin: 984XXXXXX"
                        {...configForm.register('clinicBankAccounts')}
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label>Política / Aviso al pie del comprobante</Label>
                      <Input
                        disabled={!canManageConfig}
                        placeholder="Nota de Venta interna. Solicite su canje por comprobante electrónico si lo requiere."
                        {...configForm.register('clinicReceiptFooter')}
                      />
                    </div>
                    <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label>Serie Nota de Venta</Label>
                        <Input
                          disabled={!canManageConfig}
                          placeholder="NV01"
                          {...configForm.register('receiptSeriesNotaVenta')}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Serie Boleta (interna)</Label>
                        <Input
                          disabled={!canManageConfig}
                          placeholder="B001"
                          {...configForm.register('receiptSeriesBoleta')}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Serie Factura (interna)</Label>
                        <Input
                          disabled={!canManageConfig}
                          placeholder="F001"
                          {...configForm.register('receiptSeriesFactura')}
                        />
                      </div>
                    </div>
                  </div>
                  {canManageConfig ? (
                    <Button type="submit" disabled={configForm.formState.isSubmitting}>
                      <Save className="h-4 w-4" />
                      Guardar Configuración
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Solo usuarios con permiso <code>users.manage</code> pueden editar la identidad
                      institucional.
                    </p>
                  )}
                </form>
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}

        <TabsContent value="security" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cambiar Mi Contraseña</CardTitle>
              <CardDescription>
                Al cambiar su contraseña se revocarán las demás sesiones abiertas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={passForm.handleSubmit(onChangeOwnPassword)}
                className="grid gap-3 sm:grid-cols-3 sm:items-end"
                noValidate
              >
                <div className="space-y-1">
                  <Label className="text-xs">Contraseña actual</Label>
                  <PasswordInput {...passForm.register('currentPassword')} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Nueva contraseña (mín. 6 caracteres)</Label>
                  <PasswordInput {...passForm.register('newPassword')} />
                  {passForm.formState.errors.newPassword ? (
                    <p className="text-xs text-red-600">
                      {passForm.formState.errors.newPassword.message}
                    </p>
                  ) : null}
                </div>
                <Button type="submit" disabled={passForm.formState.isSubmitting}>
                  Actualizar contraseña
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Mis Sesiones Registradas</CardTitle>
                <CardDescription>Control de dispositivos en red local LAN</CardDescription>
              </div>
              <Button variant="destructive" size="sm" onClick={() => setLogoutAllOpen(true)}>
                Cerrar todas mis sesiones
              </Button>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={sessionColumns}
                data={sessionsQuery.data ?? []}
                loading={sessionsQuery.isLoading}
                hideSearch
              />
            </CardContent>
          </Card>
        </TabsContent>

        {isAdminView ? (
          <TabsContent value="health">
            <div className="grid gap-4 sm:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Database className="h-4 w-4 text-primary" />
                    PostgreSQL
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <Badge
                    variant={
                      readinessQuery.data?.dependencies.database.status === 'up'
                        ? 'success'
                        : 'warning'
                    }
                  >
                    {readinessQuery.data?.dependencies.database.status ?? 'checking'}
                  </Badge>
                  <p className="text-xs text-muted-foreground">
                    Latencia: {readinessQuery.data?.dependencies.database.latencyMs ?? 0} ms
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Server className="h-4 w-4 text-teal-600" />
                    MinIO Almacenamiento Privado
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <Badge
                    variant={
                      readinessQuery.data?.dependencies.storage.status === 'up'
                        ? 'success'
                        : 'warning'
                    }
                  >
                    {readinessQuery.data?.dependencies.storage.status ?? 'checking'}
                  </Badge>
                  <p className="text-xs text-muted-foreground">
                    Latencia: {readinessQuery.data?.dependencies.storage.latencyMs ?? 0} ms
                  </p>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        ) : null}

        {canManageConfig ? (
          <TabsContent value="catalogs" className="space-y-4">
            <CatalogImportModal onClose={() => undefined} />
          </TabsContent>
        ) : null}

        {canReadAudit ? (
          <TabsContent value="audit" className="space-y-4">
            <Input
              value={auditEntity}
              onChange={(e) => {
                setAuditEntity(e.target.value);
                setAuditPage(1);
              }}
              placeholder="Filtrar por entidad (ej. users, appointments, payments)..."
              className="max-w-sm"
            />
            <DataTable
              columns={auditColumns}
              data={auditQuery.data?.items ?? []}
              loading={auditQuery.isLoading}
              hideSearch
              serverPagination={
                auditQuery.data
                  ? { ...auditQuery.data.meta, onPageChange: setAuditPage }
                  : undefined
              }
            />
          </TabsContent>
        ) : null}
      </Tabs>

      <Dialog open={Boolean(selectedAudit)} onOpenChange={(o) => !o && setSelectedAudit(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detalle de Auditoría · {selectedAudit?.action}</DialogTitle>
          </DialogHeader>
          <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-100">
            {JSON.stringify(selectedAudit, null, 2)}
          </pre>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={logoutAllOpen}
        onOpenChange={setLogoutAllOpen}
        title="Cerrar todas las sesiones activas"
        description="Se revocarán todas sus sesiones activas en todos los equipos de la red clínica."
        confirmLabel="Cerrar todas"
        variant="destructive"
        onConfirm={async () => {
          await clinicalApi.logoutAll();
          queryClient.clear();
          router.replace('/login');
        }}
      />
    </div>
  );
}
