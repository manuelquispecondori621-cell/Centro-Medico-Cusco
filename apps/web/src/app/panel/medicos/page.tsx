'use client';

import * as React from 'react';
import { SearchInput } from '@/components/ui/search-input';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { Link2, Plus, UserPlus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { PasswordInput } from '@/components/ui/password-input';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type AdminUserRecord,
  clinicalApi,
  type DoctorRecord,
  type SpecialtyRecord,
} from '@/lib/clinical-api';

type CreateDoctorMode = 'existing_user' | 'new_user';

export default function DoctorsPage(): React.JSX.Element {
  const [doctors, setDoctors] = React.useState<DoctorRecord[]>([]);
  const [specialties, setSpecialties] = React.useState<SpecialtyRecord[]>([]);
  const [users, setUsers] = React.useState<AdminUserRecord[]>([]);
  const [canManageDoctors, setCanManageDoctors] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const debouncedQuery = useDebouncedValue(query, 250);
  const [loading, setLoading] = React.useState(true);
  const [showCreate, setShowCreate] = React.useState(false);
  const [createMode, setCreateMode] = React.useState<CreateDoctorMode>('new_user');
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const [form, setForm] = React.useState({
    userId: '',
    username: '',
    temporaryPassword: '',
    firstName: '',
    lastName: '',
    secondLastName: '',
    email: '',
    phone: '',
    shortCode: '',
    cmpNumber: '',
    rneNumber: '',
    availabilityMode: 'FIXED' as 'FIXED' | 'ON_CALL',
    signatureText: '',
    specialtyId: '',
  });

  const loadData = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    const params = new URLSearchParams();
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());

    const meRes = await clinicalApi.me();
    const perms = meRes.ok && meRes.data ? meRes.data.user.permissions : [];
    const canManage = perms.includes('doctors.manage');
    const canReadUsers = perms.includes('users.read') || perms.includes('users.manage');
    setCanManageDoctors(canManage);

    const [docRes, specRes, usersRes] = await Promise.all([
      clinicalApi.listDoctors(params),
      clinicalApi.listSpecialties(new URLSearchParams({ isActive: 'true' })),
      canReadUsers
        ? clinicalApi.listUsers(new URLSearchParams({ page: '1', pageSize: '100' }))
        : Promise.resolve(null),
    ]);

    setLoading(false);
    const loadedDoctors = docRes.ok && docRes.data ? docRes.data.items : [];
    setDoctors(loadedDoctors);
    if (specRes.ok && specRes.data) setSpecialties(specRes.data);
    if (usersRes && usersRes.ok && usersRes.data) {
      setUsers(usersRes.data.items);
      const linkedIds = new Set(loadedDoctors.map((d) => d.userId));
      const hasUnlinkedMedico = usersRes.data.items.some(
        (u) => !linkedIds.has(u.id) && u.roles.some((r) => r.code === 'MEDICO'),
      );
      if (hasUnlinkedMedico) {
        setCreateMode('existing_user');
      }
    }
  }, [debouncedQuery]);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      if (!active) return;
      await loadData();
    })();
    return () => {
      active = false;
    };
  }, [loadData]);

  const unlinkedUsers = React.useMemo(() => {
    const linkedIds = new Set(doctors.map((d) => d.userId));
    return users
      .filter((u) => !linkedIds.has(u.id))
      .sort((a, b) => {
        const aMed = a.roles.some((r) => r.code === 'MEDICO') ? 0 : 1;
        const bMed = b.roles.some((r) => r.code === 'MEDICO') ? 0 : 1;
        if (aMed !== bMed) return aMed - bMed;
        return a.username.localeCompare(b.username);
      });
  }, [users, doctors]);

  async function handleCreateDoctor(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const baseClinicalPayload: Record<string, unknown> = {
      shortCode: form.shortCode.trim(),
      cmpNumber: form.cmpNumber.trim(),
      availabilityMode: form.availabilityMode,
      ...(form.rneNumber.trim() ? { rneNumber: form.rneNumber.trim() } : {}),
      ...(form.signatureText.trim() ? { signatureText: form.signatureText.trim() } : {}),
      ...(form.specialtyId
        ? { specialties: [{ specialtyId: form.specialtyId, isPrimary: true }] }
        : {}),
    };

    const payload: Record<string, unknown> =
      createMode === 'existing_user'
        ? {
            userId: form.userId,
            ...baseClinicalPayload,
          }
        : {
            username: form.username.trim(),
            temporaryPassword: form.temporaryPassword,
            firstName: form.firstName.trim(),
            lastName: form.lastName.trim(),
            ...(form.secondLastName.trim() ? { secondLastName: form.secondLastName.trim() } : {}),
            email: form.email.trim(),
            ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
            ...baseClinicalPayload,
          };

    const res = await clinicalApi.createDoctor(payload);

    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo registrar el médico');
      return;
    }

    setNotice(`Perfil médico registrado y vinculado: ${res.data.fullName} (${res.data.shortCode})`);
    setShowCreate(false);
    setForm({
      userId: '',
      username: '',
      temporaryPassword: '',
      firstName: '',
      lastName: '',
      secondLastName: '',
      email: '',
      phone: '',
      shortCode: '',
      cmpNumber: '',
      rneNumber: '',
      availabilityMode: 'FIXED',
      signatureText: '',
      specialtyId: '',
    });
    await loadData();
  }

  async function handleToggleAvailabilityMode(doctor: DoctorRecord): Promise<void> {
    setError(null);
    const nextMode = doctor.availabilityMode === 'ON_CALL' ? 'FIXED' : 'ON_CALL';
    const res = await clinicalApi.updateDoctor(doctor.id, { availabilityMode: nextMode });
    if (!res.ok) {
      setError(res.error ?? 'No se pudo cambiar la modalidad del médico');
      return;
    }
    setNotice(
      `Modalidad de ${doctor.fullName} cambiada a ${
        nextMode === 'ON_CALL' ? 'Por llamada (bajo coordinación)' : 'Fijo / Permanente'
      }`,
    );
    await loadData();
  }

  async function handleToggleStatus(doctor: DoctorRecord): Promise<void> {
    setError(null);
    const res = await clinicalApi.updateDoctorStatus(doctor.id, !doctor.isActive);
    if (!res.ok) {
      setError(res.error ?? 'No se pudo cambiar el estado del médico');
      return;
    }
    setNotice('Estado del médico actualizado');
    await loadData();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        eyebrow="Finanzas y Staff · Registro Profesional"
        title="Médicos"
        description="Administración de profesionales, código corto único operativo, CMP, RNE, especialidades y vinculación con cuentas de acceso."
        actions={
          canManageDoctors ? (
            <Button onClick={() => setShowCreate((prev) => !prev)}>
              <Plus className="h-4 w-4" />
              {showCreate ? 'Ocultar formulario' : 'Registrar Médico'}
            </Button>
          ) : null
        }
      />

      {error ? <Alert variant="error">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      {showCreate && canManageDoctors ? (
        <Card>
          <CardHeader>
            <CardTitle>Registrar Perfil Médico</CardTitle>
            <CardDescription>
              Puede vincular una cuenta ya creada en Usuarios (por ejemplo, un usuario con rol
              MEDICO sin ficha profesional) o crear la cuenta y el perfil médico en un solo paso.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={createMode === 'existing_user' ? 'default' : 'outline'}
                onClick={() => setCreateMode('existing_user')}
              >
                <Link2 className="h-4 w-4" />
                Vincular cuenta existente ({unlinkedUsers.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={createMode === 'new_user' ? 'default' : 'outline'}
                onClick={() => setCreateMode('new_user')}
              >
                <UserPlus className="h-4 w-4" />
                Crear usuario y perfil médico juntos
              </Button>
            </div>

            <form
              onSubmit={(e) => void handleCreateDoctor(e)}
              className="grid gap-4 md:grid-cols-3"
            >
              {createMode === 'existing_user' ? (
                <div className="space-y-1 md:col-span-3">
                  <Label htmlFor="doctor-existing-user">Cuenta de usuario a vincular</Label>
                  <Select
                    id="doctor-existing-user"
                    value={form.userId}
                    onChange={(e) => setForm({ ...form, userId: e.target.value })}
                    required
                  >
                    <option value="">Seleccione una cuenta sin perfil médico...</option>
                    {unlinkedUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        @{u.username} — {u.firstName} {u.lastName} (
                        {u.roles.map((r) => r.code).join(', ') || 'Sin rol'})
                      </option>
                    ))}
                  </Select>
                </div>
              ) : (
                <>
                  <div className="space-y-1">
                    <Label>Usuario de acceso</Label>
                    <Input
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Contraseña temporal (mín. 6 caracteres)</Label>
                    <PasswordInput
                      value={form.temporaryPassword}
                      onChange={(e) => setForm({ ...form, temporaryPassword: e.target.value })}
                      placeholder="Mínimo 6 caracteres"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Correo de contacto</Label>
                    <Input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Nombres</Label>
                    <Input
                      value={form.firstName}
                      onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Apellido paterno</Label>
                    <Input
                      value={form.lastName}
                      onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Apellido materno</Label>
                    <Input
                      value={form.secondLastName}
                      onChange={(e) => setForm({ ...form, secondLastName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Teléfono de contacto</Label>
                    <Input
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                </>
              )}

              <div className="space-y-1">
                <Label>Código corto único</Label>
                <Input
                  value={form.shortCode}
                  onChange={(e) => setForm({ ...form, shortCode: e.target.value })}
                  placeholder="Ej. DR-MQ01"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>CMP</Label>
                <Input
                  value={form.cmpNumber}
                  onChange={(e) => setForm({ ...form, cmpNumber: e.target.value })}
                  placeholder="Ej. 54321"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>RNE (opcional)</Label>
                <Input
                  value={form.rneNumber}
                  onChange={(e) => setForm({ ...form, rneNumber: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Modalidad de atención</Label>
                <Select
                  value={form.availabilityMode}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      availabilityMode: e.target.value as 'FIXED' | 'ON_CALL',
                    })
                  }
                >
                  <option value="FIXED">Fijo / Permanente en clínica</option>
                  <option value="ON_CALL">Por llamada (bajo coordinación)</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Especialidad principal</Label>
                <Select
                  value={form.specialtyId}
                  onChange={(e) => setForm({ ...form, specialtyId: e.target.value })}
                >
                  <option value="">Seleccionar especialidad...</option>
                  {specialties.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label>Texto de firma / sello profesional</Label>
                <Input
                  value={form.signatureText}
                  onChange={(e) => setForm({ ...form, signatureText: e.target.value })}
                  placeholder="Ej. Dr. Manuel Quispe — Medicina General"
                />
              </div>
              <div className="flex justify-end gap-2 md:col-span-3">
                <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Guardar Médico</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <SearchInput
        placeholder="Buscar por nombre, código corto, CMP o RNE..."
        value={query}
        onChange={setQuery}
        loading={loading}
        containerClassName="max-w-md"
      />

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Nombre Completo</TableHead>
            <TableHead>CMP / RNE</TableHead>
            <TableHead>Especialidades</TableHead>
            <TableHead>Modalidad</TableHead>
            <TableHead>Contacto</TableHead>
            <TableHead>Estado</TableHead>
            {canManageDoctors ? <TableHead>Acción</TableHead> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell
                colSpan={canManageDoctors ? 7 : 6}
                className="text-center text-muted-foreground"
              >
                Cargando médicos...
              </TableCell>
            </TableRow>
          ) : doctors.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={canManageDoctors ? 7 : 6}
                className="text-center text-muted-foreground"
              >
                No hay médicos registrados.
              </TableCell>
            </TableRow>
          ) : (
            doctors.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="font-mono text-xs font-semibold">{d.shortCode}</TableCell>
                <TableCell>
                  <div className="font-medium">{d.fullName}</div>
                  {d.signatureText ? (
                    <div className="text-xs text-muted-foreground">Firma: {d.signatureText}</div>
                  ) : null}
                </TableCell>
                <TableCell className="text-xs">
                  <div>CMP: {d.cmpNumber}</div>
                  <div>RNE: {d.rneNumber ?? '—'}</div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {d.specialties.map((s) => (
                      <Badge key={s.specialtyId} variant={s.isPrimary ? 'default' : 'secondary'}>
                        {s.name}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={d.availabilityMode === 'ON_CALL' ? 'warning' : 'outline'}>
                    {d.availabilityMode === 'ON_CALL' ? 'Por llamada' : 'Fijo / Permanente'}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs">
                  <div>{d.contact.email}</div>
                  <div>{d.contact.phone ?? '—'}</div>
                </TableCell>
                <TableCell>
                  <Badge variant={d.isActive ? 'success' : 'warning'}>
                    {d.isActive ? 'Activo' : 'Inactivo'}
                  </Badge>
                </TableCell>
                {canManageDoctors ? (
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleToggleAvailabilityMode(d)}
                      >
                        {d.availabilityMode === 'ON_CALL' ? 'Pasar a Fijo' : 'Pasar a Por llamada'}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void handleToggleStatus(d)}>
                        {d.isActive ? 'Desactivar' : 'Activar'}
                      </Button>
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}
