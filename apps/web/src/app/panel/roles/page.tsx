'use client';

import * as React from 'react';
import { zodResolver } from '@/lib/zod-form-resolver';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Plus, Save, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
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
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { type PermissionRecord, type RoleRecord, clinicalApi } from '@/lib/clinical-api';
import { cn } from '@/lib/utils';

const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Mínimo 3 caracteres')
    .max(60)
    .regex(/^[A-Z0-9_]+$/, 'Use solo MAYÚSCULAS, números y guion bajo'),
  name: z.string().trim().min(3, 'Ingrese nombre del rol').max(100),
  description: z.string().trim().max(255).optional(),
});

type CreateRoleValues = z.infer<typeof createRoleSchema>;

export default function RolesAndPermissionsPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [selectedRoleId, setSelectedRoleId] = React.useState<string | null>(null);
  const [draftPermCodes, setDraftPermCodes] = React.useState<string[]>([]);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    variant: 'success' | 'error';
    text: string;
  } | null>(null);

  const roleForm = useForm<CreateRoleValues>({
    resolver: zodResolver(createRoleSchema),
    defaultValues: { code: '', name: '', description: '' },
  });

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: async () => {
      const res = await clinicalApi.listRoles();
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error cargando roles');
      return res.data;
    },
  });

  const permissionsQuery = useQuery({
    queryKey: ['permissions'],
    queryFn: async () => {
      const res = await clinicalApi.listPermissions();
      if (!res.ok || !res.data) throw new Error(res.error ?? 'Error cargando permisos');
      return res.data;
    },
  });

  const roles = rolesQuery.data ?? [];
  const selectedRole: RoleRecord | null =
    roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null;

  const groupedPermissions = React.useMemo(() => {
    const map = new Map<string, PermissionRecord[]>();
    for (const p of permissionsQuery.data ?? []) {
      const list = map.get(p.module) ?? [];
      list.push(p);
      map.set(p.module, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [permissionsQuery.data]);

  function selectRole(role: RoleRecord): void {
    setSelectedRoleId(role.id);
    setDraftPermCodes(role.permissions.map((p) => p.code));
    setFeedback(null);
  }

  const effectivePermCodes =
    selectedRole && selectedRole.id === selectedRoleId
      ? draftPermCodes
      : (selectedRole?.permissions.map((p) => p.code) ?? []);

  async function handleSavePermissions(): Promise<void> {
    if (!selectedRole || selectedRole.isSystem) return;
    setSaving(true);
    setFeedback(null);
    const res = await clinicalApi.updateRolePermissions(selectedRole.id, effectivePermCodes);
    setSaving(false);
    if (!res.ok) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudieron guardar los permisos.' });
      return;
    }
    setFeedback({
      variant: 'success',
      text: `Permisos del rol ${selectedRole.code} actualizados correctamente.`,
    });
    await queryClient.invalidateQueries({ queryKey: ['roles'] });
  }

  async function onCreateRole(values: CreateRoleValues): Promise<void> {
    setFeedback(null);
    const res = await clinicalApi.createRole({
      code: values.code,
      name: values.name,
      ...(values.description ? { description: values.description } : {}),
    });
    if (!res.ok || !res.data) {
      setFeedback({ variant: 'error', text: res.error ?? 'No se pudo crear el rol.' });
      return;
    }
    setCreateOpen(false);
    roleForm.reset();
    setFeedback({ variant: 'success', text: `Rol personalizado ${res.data.code} creado.` });
    await queryClient.invalidateQueries({ queryKey: ['roles'] });
    selectRole(res.data);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Control de Acceso Basado en Roles (RBAC)"
        title="Roles y permisos"
        description="Matriz granular de privilegios por módulo. Los roles del sistema (ADMIN, RECEPCION, MEDICO, AUXILIAR) están protegidos contra alteraciones destructivas."
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Nuevo Rol Personalizado
          </Button>
        }
      />

      {feedback ? <Alert variant={feedback.variant}>{feedback.text}</Alert> : null}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Roles List */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Roles Registrados ({roles.length})</CardTitle>
            <CardDescription>
              Seleccione un rol para inspeccionar o editar sus permisos.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {rolesQuery.isLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              roles.map((role) => {
                const isSelected = selectedRole?.id === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => selectRole(role)}
                    className={cn(
                      'w-full rounded-lg border p-3 text-left transition-colors',
                      isSelected
                        ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                        : 'border-border hover:bg-muted/50',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-foreground">
                        {role.code}
                      </span>
                      <div className="flex items-center gap-1">
                        {role.isSystem ? (
                          <Badge variant="secondary" className="text-[10px]">
                            <Lock className="mr-1 h-2.5 w-2.5" />
                            Sistema
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">
                            Personalizado
                          </Badge>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 text-sm font-medium">{role.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {role.permissions.length} permiso(s) asignado(s)
                    </p>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Permission Matrix */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Matriz de Permisos · {selectedRole?.code ?? '—'}
              </CardTitle>
              <CardDescription>
                {selectedRole?.isSystem
                  ? 'Rol base protegido por política de seguridad. Cree un rol personalizado para perfiles a medida.'
                  : 'Active o desactive los permisos granulares y guarde los cambios.'}
              </CardDescription>
            </div>
            {selectedRole && !selectedRole.isSystem ? (
              <Button size="sm" onClick={() => void handleSavePermissions()} disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Guardando...' : 'Guardar Permisos'}
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            {permissionsQuery.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              groupedPermissions.map(([moduleName, perms]) => (
                <div key={moduleName} className="rounded-lg border border-border p-3">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-primary">
                    Módulo: {moduleName}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {perms.map((p) => {
                      const checked = effectivePermCodes.includes(p.code);
                      const disabled = Boolean(selectedRole?.isSystem);
                      return (
                        <label
                          key={p.id}
                          className={cn(
                            'flex items-start gap-2 rounded-md border border-border/60 p-2 text-xs',
                            disabled
                              ? 'bg-muted/30 opacity-80'
                              : 'cursor-pointer hover:bg-muted/40',
                          )}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => {
                              if (!selectedRole || selectedRole.isSystem) return;
                              if (selectedRoleId !== selectedRole.id) {
                                setSelectedRoleId(selectedRole.id);
                              }
                              setDraftPermCodes((prev) => {
                                const base =
                                  selectedRoleId === selectedRole.id ? prev : effectivePermCodes;
                                return base.includes(p.code)
                                  ? base.filter((c) => c !== p.code)
                                  : [...base, p.code];
                              });
                            }}
                          />
                          <div>
                            <p className="font-mono font-semibold text-foreground">{p.code}</p>
                            <p className="text-muted-foreground">{p.description ?? p.action}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create Role Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo Rol Personalizado</DialogTitle>
            <DialogDescription>
              Cree un rol institucional y luego asigne permisos granulares en la matriz.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={roleForm.handleSubmit(onCreateRole)} className="space-y-3" noValidate>
            <div className="space-y-1">
              <Label>Código (MAYÚSCULAS)</Label>
              <Input {...roleForm.register('code')} placeholder="SUPERVISOR_CAJA" />
              {roleForm.formState.errors.code ? (
                <p className="text-xs text-red-600">{roleForm.formState.errors.code.message}</p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label>Nombre descriptivo</Label>
              <Input {...roleForm.register('name')} placeholder="Supervisor de Caja" />
              {roleForm.formState.errors.name ? (
                <p className="text-xs text-red-600">{roleForm.formState.errors.name.message}</p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label>Descripción (opcional)</Label>
              <Input {...roleForm.register('description')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={roleForm.formState.isSubmitting}>
                Crear Rol
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
