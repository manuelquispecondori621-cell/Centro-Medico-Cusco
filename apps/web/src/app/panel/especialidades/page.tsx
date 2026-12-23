'use client';

import * as React from 'react';
import { Plus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { clinicalApi, type DoctorRecord, type SpecialtyRecord } from '@/lib/clinical-api';

export default function SpecialtiesPage(): React.JSX.Element {
  const [specialties, setSpecialties] = React.useState<SpecialtyRecord[]>([]);
  const [doctors, setDoctors] = React.useState<DoctorRecord[]>([]);
  const [search, setSearch] = React.useState('');
  const [selected, setSelected] = React.useState<SpecialtyRecord | null>(null);
  const [assignedDoctorIds, setAssignedDoctorIds] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    code: '',
    name: '',
    description: '',
    defaultDurationMin: '20',
  });

  const loadData = React.useCallback(async (): Promise<void> => {
    const [specRes, docRes] = await Promise.all([
      clinicalApi.listSpecialties(),
      clinicalApi.listDoctors(new URLSearchParams({ isActive: 'true' })),
    ]);
    if (specRes.ok && specRes.data) setSpecialties(specRes.data);
    if (docRes.ok && docRes.data) setDoctors(docRes.data.items);
  }, []);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      const [specRes, docRes] = await Promise.all([
        clinicalApi.listSpecialties(),
        clinicalApi.listDoctors(new URLSearchParams({ isActive: 'true' })),
      ]);
      if (!active) return;
      if (specRes.ok && specRes.data) setSpecialties(specRes.data);
      if (docRes.ok && docRes.data) setDoctors(docRes.data.items);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleCreate(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await clinicalApi.createSpecialty({
      code: form.code.trim(),
      name: form.name.trim(),
      ...(form.description.trim() ? { description: form.description.trim() } : {}),
      defaultDurationMin: Number(form.defaultDurationMin) || 20,
    });
    if (!res.ok) {
      setError(res.error ?? 'No se pudo crear la especialidad');
      return;
    }
    setForm({ code: '', name: '', description: '', defaultDurationMin: '20' });
    setNotice('Especialidad creada correctamente');
    await loadData();
  }

  async function handleToggle(spec: SpecialtyRecord): Promise<void> {
    setError(null);
    const res = await clinicalApi.updateSpecialtyStatus(spec.id, !spec.isActive);
    if (!res.ok) {
      setError(res.error ?? 'No se pudo cambiar el estado');
      return;
    }
    setNotice(`Especialidad ${res.data?.isActive ? 'activada' : 'desactivada'}`);
    await loadData();
  }

  function openDoctorLink(spec: SpecialtyRecord): void {
    setSelected(spec);
    setAssignedDoctorIds(spec.doctors.map((d) => d.doctorId));
  }

  function toggleDoctorId(doctorId: string): void {
    setAssignedDoctorIds((prev) =>
      prev.includes(doctorId) ? prev.filter((id) => id !== doctorId) : [...prev, doctorId],
    );
  }

  async function handleSaveDoctors(): Promise<void> {
    if (!selected) return;
    setError(null);
    const res = await clinicalApi.assignSpecialtyDoctors(selected.id, assignedDoctorIds);
    if (!res.ok) {
      setError(res.error ?? 'No se pudieron actualizar los médicos relacionados');
      return;
    }
    setNotice('Médicos relacionados actualizados en PostgreSQL');
    setSelected(null);
    await loadData();
  }

  const filteredSpecialties = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return specialties;
    return specialties.filter(
      (s) =>
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        (s.description ?? '').toLowerCase().includes(q),
    );
  }, [specialties, search]);

  const activeCount = React.useMemo(
    () => specialties.filter((s) => s.isActive).length,
    [specialties],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#163F73]">Especialidades Médicas</h1>
          <p className="text-sm text-muted-foreground">
            Catálogo completo de especialidades médicas, quirúrgicas y de apoyo clínico ({activeCount}{' '}
            activas de {specialties.length}).
          </p>
        </div>
        <div className="w-full sm:w-72">
          <Input
            placeholder="Buscar especialidad o código..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registrar Especialidad</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleCreate(e)} className="grid gap-3 md:grid-cols-5">
            <div className="space-y-1">
              <Label>Código</Label>
              <Input
                placeholder="CARDIO"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label>Nombre</Label>
              <Input
                placeholder="Cardiología"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Duración base (min)</Label>
              <Input
                type="number"
                min={5}
                max={240}
                value={form.defaultDurationMin}
                onChange={(e) => setForm({ ...form, defaultDurationMin: e.target.value })}
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full">
                <Plus className="h-4 w-4" />
                Crear
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Especialidad</TableHead>
            <TableHead>Duración base</TableHead>
            <TableHead>Médicos relacionados</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredSpecialties.map((s) => (
            <TableRow key={s.id}>
              <TableCell className="font-mono text-xs font-semibold">{s.code}</TableCell>
              <TableCell className="font-medium">{s.name}</TableCell>
              <TableCell>{s.defaultDurationMin} min</TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {s.doctors.length === 0 ? (
                    <span className="text-xs text-muted-foreground">Sin médicos</span>
                  ) : (
                    s.doctors.map((d) => (
                      <Badge key={d.doctorId} variant="outline">
                        {d.shortCode} · {d.fullName}
                      </Badge>
                    ))
                  )}
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={s.isActive ? 'success' : 'warning'}>
                  {s.isActive ? 'Activa' : 'Inactiva'}
                </Badge>
              </TableCell>
              <TableCell className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => openDoctorLink(s)}>
                  Médicos
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void handleToggle(s)}>
                  {s.isActive ? 'Desactivar' : 'Activar'}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {selected ? (
        <Card>
          <CardHeader>
            <CardTitle>Relacionar Médicos — {selected.name}</CardTitle>
            <CardDescription>
              Seleccione los médicos activos habilitados para atender en esta especialidad.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 md:grid-cols-2">
              {doctors.map((doc) => (
                <label
                  key={doc.id}
                  className="flex cursor-pointer items-center gap-2 rounded border border-border p-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={assignedDoctorIds.includes(doc.id)}
                    onChange={() => toggleDoctorId(doc.id)}
                  />
                  <span className="font-mono text-xs">{doc.shortCode}</span>
                  <span>{doc.fullName}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <Button onClick={() => void handleSaveDoctors()}>Guardar relación</Button>
              <Button variant="outline" onClick={() => setSelected(null)}>
                Cancelar
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
