'use client';

import * as React from 'react';
import { SearchInput } from '@/components/ui/search-input';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { zodResolver } from '@/lib/zod-form-resolver';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { KeyRound, Lock, Plus, RefreshCw, Shield, Unlock, UserCog } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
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
import { type AdminUserRecord, type UserSessionRecord, clinicalApi } from '@/lib/clinical-api';

const createUserSchema = z.object({
  username: z.string().trim().min(3, 'Mínimo 3 caracteres').max(60),
  email: z.string().trim().email('Correo electrónico inválido'),
  firstName: z.string().trim().min(2, 'Ingrese nombres'),
  lastName: z.string().trim().min(2, 'Ingrese apellido paterno'),
  secondLastName: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  temporaryPassword: z
    .string()
    .min(10, 'Mínimo 10 caracteres')
    .regex(/[A-Z]/, 'Debe incluir mayúscula')
    .regex(/[a-z]/, 'Debe incluir minúscula')
    .regex(/[0-9]/, 'Debe incluir número')
    .regex(/[^A-Za-z0-9]/, 'Debe incluir símbolo'),
});

type CreateUserValues = z.infer<typeof createUserSchema>;

export default function UsersPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebouncedValue(search, 250);
  const [statusFilter, setStatusFilter] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState('');

  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedRoleCodes, setSelectedRoleCodes] = React.useState<string[]>(['RECEPCION']);

  const [rolesModalUser, setRolesModalUser] = React.useState<AdminUserRecord | null>(null);
  const [editRoleCodes, setEditRoleCodes] = React.useState<string[]>([]);

  const [statusTarget, setStatusTarget] = React.useState<{
    user: AdminUserRecord;
    nextStatus: 'ACTIVE' | 'INACTIVE' | 'LOCKED';
  } | null>(null);
  const [statusReason, setStatusReason] = React.useState('');

  const [sessionsUser, setSessionsUser] = React.useState<AdminUserRecord | null>(null);
  const [sessions, setSessions] = React.useState<UserSessionRecord[]>([]);
  const [issuedCode, setIssuedCode] = React.useState<{
    username: string;
    code: string;
    expiresAt: string;
  } | null>(null);

  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const createForm = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      username: '',
      email: '',
      firstName: '',
      lastName: '',
      secondLastName: '',
      phone: '',
      temporaryPassword: '',
    },
  });

  const usersQuery = useQuery({
    queryKey: ['users', page, debouncedSearch, statusFilter, roleFilter],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (roleFilter) params.set('roleCode', roleFilter);
      const res = await clinicalApi.listUsers(params);
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error listando usuarios');
      return res.data;
    },
  });

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: async () => {
      const res = await clinicalApi.listRoles();
      return res.ok && res.data ? res.data : [];
    },
  });

  async function onCreateUser(values: CreateUserValues): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.createUser({
      ...values,
      ...(values.secondLastName ? { secondLastName: values.secondLastName } : {}),
      ...(values.phone ? { phone: values.phone } : {}),
      roleCodes: selectedRoleCodes,
    });
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo crear el usuario.' });
      return;
    }
    setCreateOpen(false);
    createForm.reset();
    setFeedback({
      variant: 'success',
      text: `Usuario @${res.data.username} creado con contraseña temporal (cambio obligatorio en primer inicio).`,
    });
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  }

  async function handleSaveRoles(): Promise<void> {
    if (!rolesModalUser) return;
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.assignUserRoles(rolesModalUser.id, editRoleCodes);
    setBusy(false);
    if (!res.ok) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudieron actualizar los roles.' });
      return;
    }
    setRolesModalUser(null);
    setFeedback({ variant: 'success', text: 'Roles actualizados correctamente.' });
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  }

  async function handleConfirmStatus(): Promise<void> {
    if (!statusTarget) return;
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.updateUserStatus(statusTarget.user.id, {
      status: statusTarget.nextStatus,
      ...(statusReason.trim() ? { reason: statusReason.trim() } : {}),
    });
    setBusy(false);
    if (!res.ok) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo cambiar el estado.' });
      return;
    }
    setStatusTarget(null);
    setStatusReason('');
    setFeedback({
      variant: 'success',
      text: 'Estado de usuario actualizado y sesiones sincronizadas.',
    });
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  }

  async function openSessions(u: AdminUserRecord): Promise<void> {
    setSessionsUser(u);
    setIssuedCode(null);
    const res = await clinicalApi.listUserSessions(u.id);
    setSessions(res.ok && res.data ? res.data : []);
  }

  async function handleIssueRecovery(u: AdminUserRecord): Promise<void> {
    setBusy(true);
    setFeedback(null);
    const res = await clinicalApi.adminIssueRecovery({
      userId: u.id,
      reason: 'Recuperación presencial emitida desde administración de usuarios',
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setFeedback({
        variant: 'error',
        text: res.error ?? 'No se pudo emitir el código de recuperación.',
      });
      return;
    }
    setIssuedCode({
      username: u.username,
      code: res.data.recoveryCode,
      expiresAt: res.data.expiresAt,
    });
  }

  const columns = React.useMemo<ColumnDef<AdminUserRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'username',
        header: 'Usuario',
        cell: ({ row }) => (
          <div>
            <p className="font-mono text-xs font-semibold text-primary">@{row.original.username}</p>
            <p className="text-xs text-muted-foreground">{row.original.email}</p>
          </div>
        ),
      },
      {
        id: 'fullName',
        header: 'Nombre Completo',
        accessorFn: (r) => `${r.firstName} ${r.lastName}`,
        cell: ({ row }) => (
          <span className="font-medium">
            {row.original.firstName} {row.original.lastName} {row.original.secondLastName ?? ''}
          </span>
        ),
      },
      {
        id: 'roles',
        header: 'Roles',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.roles.map((r) => (
              <Badge key={r.id} variant="secondary" className="text-[11px]">
                {r.code}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Estado',
        cell: ({ row }) => (
          <Badge
            variant={
              row.original.status === 'ACTIVE'
                ? 'success'
                : row.original.status === 'PENDING_PASSWORD_CHANGE'
                  ? 'warning'
                  : 'outline'
            }
          >
            {row.original.status}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Seguridad',
        enableSorting: false,
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setRolesModalUser(u);
                  setEditRoleCodes(u.roles.map((r) => r.code));
                }}
              >
                <Shield className="h-3.5 w-3.5" />
                Roles
              </Button>
              <Button size="sm" variant="outline" onClick={() => void openSessions(u)}>
                <KeyRound className="h-3.5 w-3.5" />
                Sesiones
              </Button>
              {u.status === 'ACTIVE' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setStatusTarget({ user: u, nextStatus: 'LOCKED' })}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Bloquear
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setStatusTarget({ user: u, nextStatus: 'ACTIVE' })}
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Activar
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Seguridad y Control de Accesos"
        title="Usuarios"
        description="Gestión de cuentas clínicas, asignación de roles RBAC, control de sesiones activas y emisión de códigos locales de recuperación."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void usersQuery.refetch()}>
              <RefreshCw className="h-4 w-4" />
              Actualizar
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Nuevo Usuario
            </Button>
          </>
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}
      {usersQuery.error ? (
        <Alert variant="error">
          {usersQuery.error instanceof Error ? usersQuery.error.message : 'Error'}
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          loading={usersQuery.isFetching}
          placeholder="Buscar por usuario, correo o nombre..."
          containerClassName="max-w-xs"
        />
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 w-44"
        >
          <option value="">Todos los estados</option>
          <option value="ACTIVE">Activos</option>
          <option value="PENDING_PASSWORD_CHANGE">Cambio pendiente</option>
          <option value="LOCKED">Bloqueados</option>
          <option value="INACTIVE">Inactivos</option>
        </Select>
        <Select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 w-44"
        >
          <option value="">Todos los roles</option>
          {(rolesQuery.data ?? []).map((r) => (
            <option key={r.id} value={r.code}>
              {r.code} — {r.name}
            </option>
          ))}
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={usersQuery.data?.items ?? []}
        loading={usersQuery.isLoading}
        hideSearch
        serverPagination={
          usersQuery.data
            ? {
                ...usersQuery.data.meta,
                onPageChange: setPage,
              }
            : undefined
        }
        emptyTitle="Sin usuarios encontrados"
      />

      {/* Create User Modal (RHF + Zod) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCog className="h-5 w-5 text-primary" />
              Crear Nuevo Usuario
            </DialogTitle>
            <DialogDescription>
              La contraseña temporal se cifra con Argon2id y exigirá rotación en el primer ingreso.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={createForm.handleSubmit(onCreateUser)} className="space-y-3" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Usuario</Label>
                <Input {...createForm.register('username')} placeholder="recepcion.lopez" />
                {createForm.formState.errors.username ? (
                  <p className="text-xs text-red-600">
                    {createForm.formState.errors.username.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Correo electrónico</Label>
                <Input {...createForm.register('email')} placeholder="lopez@clinica.local" />
                {createForm.formState.errors.email ? (
                  <p className="text-xs text-red-600">
                    {createForm.formState.errors.email.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Nombres</Label>
                <Input {...createForm.register('firstName')} />
                {createForm.formState.errors.firstName ? (
                  <p className="text-xs text-red-600">
                    {createForm.formState.errors.firstName.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Apellido Paterno</Label>
                <Input {...createForm.register('lastName')} />
                {createForm.formState.errors.lastName ? (
                  <p className="text-xs text-red-600">
                    {createForm.formState.errors.lastName.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Apellido Materno</Label>
                <Input {...createForm.register('secondLastName')} />
              </div>
              <div className="space-y-1">
                <Label>Teléfono</Label>
                <Input {...createForm.register('phone')} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Contraseña temporal segura</Label>
                <Input
                  type="password"
                  {...createForm.register('temporaryPassword')}
                  placeholder="Mín. 10 caracteres, mayúscula, minúscula, número y símbolo"
                />
                {createForm.formState.errors.temporaryPassword ? (
                  <p className="text-xs text-red-600">
                    {createForm.formState.errors.temporaryPassword.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Roles iniciales</Label>
              <div className="flex flex-wrap gap-2">
                {(rolesQuery.data ?? []).map((r) => {
                  const checked = selectedRoleCodes.includes(r.code);
                  return (
                    <label
                      key={r.id}
                      className="flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedRoleCodes((prev) =>
                            prev.includes(r.code)
                              ? prev.filter((c) => c !== r.code)
                              : [...prev, r.code],
                          )
                        }
                      />
                      <span className="font-semibold">{r.code}</span>
                    </label>
                  );
                })}
              </div>
              {selectedRoleCodes.includes('MEDICO') ? (
                <Alert variant="info" className="text-xs">
                  Nota para cuentas <strong>MEDICO</strong>: después de crear el usuario, vincúlelo
                  con su CMP y especialidad en <strong>Finanzas y Staff → Médicos</strong> (o
                  regístrelo en un solo paso directamente desde el módulo <strong>Médicos</strong>).
                </Alert>
              ) : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createForm.formState.isSubmitting}>
                Crear Usuario
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Roles Modal */}
      <Dialog open={Boolean(rolesModalUser)} onOpenChange={(o) => !o && setRolesModalUser(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Roles de @{rolesModalUser?.username}</DialogTitle>
            <DialogDescription>Seleccione los roles activos para este usuario.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {(rolesQuery.data ?? []).map((r) => (
              <label
                key={r.id}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-2.5 text-sm"
              >
                <div>
                  <p className="font-semibold">{r.code}</p>
                  <p className="text-xs text-muted-foreground">{r.name}</p>
                </div>
                <input
                  type="checkbox"
                  checked={editRoleCodes.includes(r.code)}
                  onChange={() =>
                    setEditRoleCodes((prev) =>
                      prev.includes(r.code) ? prev.filter((c) => c !== r.code) : [...prev, r.code],
                    )
                  }
                />
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRolesModalUser(null)}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSaveRoles()} disabled={busy}>
              Guardar Roles
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sessions & Recovery Modal */}
      <Dialog open={Boolean(sessionsUser)} onOpenChange={(o) => !o && setSessionsUser(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Sesiones y Recuperación · @{sessionsUser?.username}</DialogTitle>
            <DialogDescription>
              Revisión de sesiones registradas y emisión de código de recuperación presencial.
            </DialogDescription>
          </DialogHeader>
          {sessionsUser ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 p-3">
                <div className="text-xs">
                  <p className="font-semibold">Recuperación local administrada</p>
                  <p className="text-muted-foreground">
                    Genera un código de un solo uso sin revelar ni conocer la contraseña final.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleIssueRecovery(sessionsUser)}
                  disabled={busy}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Emitir código
                </Button>
              </div>

              {issuedCode ? (
                <Alert variant="success">
                  Código único para <strong>@{issuedCode.username}</strong>:{' '}
                  <code className="rounded bg-white px-2 py-0.5 font-mono font-bold">
                    {issuedCode.code}
                  </code>
                </Alert>
              ) : null}

              <div className="max-h-60 space-y-2 overflow-y-auto">
                {sessions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Sin sesiones registradas.</p>
                ) : (
                  sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-lg border border-border p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium">
                          {s.workstationName ?? 'Estación LAN'} · IP {s.ipAddress ?? '—'}
                        </p>
                        <p className="text-muted-foreground">
                          Emitida: {s.issuedAt.slice(0, 16).replace('T', ' ')}
                        </p>
                      </div>
                      {s.revokedAt ? (
                        <Badge variant="outline">Revocada</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={async () => {
                            await clinicalApi.revokeSession(s.id);
                            await openSessions(sessionsUser);
                          }}
                        >
                          Revocar
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onOpenChange={(o) => !o && setStatusTarget(null)}
        title={`Cambiar estado de @${statusTarget?.user.username ?? ''}`}
        description={`El usuario pasará a estado ${statusTarget?.nextStatus ?? ''} y sus sesiones activas serán revocadas si corresponde.`}
        confirmLabel="Confirmar cambio"
        variant={statusTarget?.nextStatus === 'ACTIVE' ? 'default' : 'destructive'}
        loading={busy}
        onConfirm={handleConfirmStatus}
      >
        <div className="space-y-1">
          <Label className="text-xs">Motivo (auditoría)</Label>
          <Input
            value={statusReason}
            onChange={(e) => setStatusReason(e.target.value)}
            placeholder="Ej. Cese temporal o reactivación de turno"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
