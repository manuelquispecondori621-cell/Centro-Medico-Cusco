'use client';

import * as React from 'react';
import { SearchInput } from '@/components/ui/search-input';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { useLiveRefresh } from '@/lib/hooks/use-live-refresh';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, UserCheck, UserX } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { DocumentLookupButton } from '@/components/lookup/DocumentLookupButton';
import { clinicalApi, type PatientRecord } from '@/lib/clinical-api';

export default function PatientsPage(): React.JSX.Element {
  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const res = await clinicalApi.me();
      return res.ok && res.data ? res.data.user : null;
    },
  });
  const perms = meQuery.data?.permissions ?? [];
  const canManagePatients = perms.includes('patients.manage');
  const canWriteClinical =
    canManagePatients ||
    perms.includes('consultations.write') ||
    perms.includes('vital_signs.write');

  const [patients, setPatients] = React.useState<PatientRecord[]>([]);
  const [selected, setSelected] = React.useState<PatientRecord | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  // Search filters
  const [queryText, setQueryText] = React.useState('');
  const debouncedQueryText = useDebouncedValue(queryText, 250);
  const [docTypeFilter, setDocTypeFilter] = React.useState('');
  const [docNumberFilter, setDocNumberFilter] = React.useState('');
  const debouncedDocNumber = useDebouncedValue(docNumberFilter, 250);
  const [statusFilter, setStatusFilter] = React.useState('');

  // Create patient form
  const [showCreate, setShowCreate] = React.useState(false);
  const [dniLookupFeedback, setDniLookupFeedback] = React.useState<{
    variant: 'info' | 'success' | 'warning';
    text: string;
  } | null>(null);
  const [form, setForm] = React.useState({
    identifierType: 'DNI',
    identifierNumber: '',
    firstName: '',
    lastName: '',
    secondLastName: '',
    birthDate: '',
    biologicalSex: 'FEMALE',
    phone: '',
    whatsappPhone: '',
    whatsappOptIn: false,
    email: '',
    addressLine: '',
    emergencyName: '',
    emergencyRelation: '',
    emergencyPhone: '',
  });

  // Sub-record quick forms for selected patient
  const [allergyForm, setAllergyForm] = React.useState({
    allergenType: 'MEDICATION',
    allergenName: '',
    severity: 'MODERATE',
    reactionDescription: '',
  });
  const [historyForm, setHistoryForm] = React.useState({
    category: 'PATHOLOGICAL',
    conditionName: '',
    familyRelationship: '',
    notes: '',
  });

  const loadPatients = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: '1', pageSize: '50' });
    if (debouncedQueryText.trim()) params.set('q', debouncedQueryText.trim());
    if (docTypeFilter) params.set('identifierType', docTypeFilter);
    if (debouncedDocNumber.trim()) params.set('identifierNumber', debouncedDocNumber.trim());
    if (statusFilter) params.set('isActive', statusFilter);

    const res = await clinicalApi.listPatients(params);
    setLoading(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'Error al consultar pacientes');
      return;
    }
    setPatients(res.data.items);
  }, [debouncedQueryText, docTypeFilter, debouncedDocNumber, statusFilter]);

  React.useEffect(() => {
    let active = true;
    void (async () => {
      const params = new URLSearchParams({ page: '1', pageSize: '50' });
      if (debouncedQueryText.trim()) params.set('q', debouncedQueryText.trim());
      if (docTypeFilter) params.set('identifierType', docTypeFilter);
      if (debouncedDocNumber.trim()) params.set('identifierNumber', debouncedDocNumber.trim());
      if (statusFilter) params.set('isActive', statusFilter);

      const res = await clinicalApi.listPatients(params);
      if (!active) return;
      setLoading(false);
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Error al consultar pacientes');
        return;
      }
      setPatients(res.data.items);
    })();
    return () => {
      active = false;
    };
  }, [debouncedQueryText, docTypeFilter, debouncedDocNumber, statusFilter]);

  // Auto-actualizar lista silenciosamente cada 12s solo cuando no se está registrando ni editando un paciente
  useLiveRefresh(
    async () => {
      const params = new URLSearchParams({ page: '1', pageSize: '50' });
      if (debouncedQueryText.trim()) params.set('q', debouncedQueryText.trim());
      if (docTypeFilter) params.set('identifierType', docTypeFilter);
      if (debouncedDocNumber.trim()) params.set('identifierNumber', debouncedDocNumber.trim());
      if (statusFilter) params.set('isActive', statusFilter);
      const res = await clinicalApi.listPatients(params);
      if (res.ok && res.data) {
        setPatients(res.data.items);
      }
    },
    { enabled: !showCreate && !selected, intervalMs: 12_000 },
  );

  async function handleCreatePatient(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const payload: Record<string, unknown> = {
      identifierType: form.identifierType,
      identifierNumber: form.identifierNumber.trim(),
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      ...(form.secondLastName.trim() ? { secondLastName: form.secondLastName.trim() } : {}),
      birthDate: form.birthDate,
      biologicalSex: form.biologicalSex,
      ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
      ...(form.whatsappPhone.trim() ? { whatsappPhone: form.whatsappPhone.trim() } : {}),
      whatsappOptIn: form.whatsappOptIn,
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
      ...(form.addressLine.trim() ? { addressLine: form.addressLine.trim() } : {}),
      ...(form.emergencyName.trim() && form.emergencyPhone.trim()
        ? {
            emergencyContacts: [
              {
                fullName: form.emergencyName.trim(),
                relationship: form.emergencyRelation.trim() || 'Familiar',
                phone: form.emergencyPhone.trim(),
                isEmergencyContact: true,
              },
            ],
          }
        : {}),
    };

    const res = await clinicalApi.createPatient(payload);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo registrar el paciente');
      return;
    }

    setNotice(`Paciente registrado correctamente (HC: ${res.data.medicalRecordNumber})`);
    setShowCreate(false);
    setDniLookupFeedback(null);
    setSelected(res.data);
    setForm({
      identifierType: 'DNI',
      identifierNumber: '',
      firstName: '',
      lastName: '',
      secondLastName: '',
      birthDate: '',
      biologicalSex: 'FEMALE',
      phone: '',
      whatsappPhone: '',
      whatsappOptIn: false,
      email: '',
      addressLine: '',
      emergencyName: '',
      emergencyRelation: '',
      emergencyPhone: '',
    });
    await loadPatients();
  }

  async function handleToggleStatus(patient: PatientRecord): Promise<void> {
    setError(null);
    const res = await clinicalApi.updatePatientStatus(patient.id, !patient.isActive);
    if (!res.ok || !res.data) {
      setError(res.error ?? 'No se pudo actualizar el estado del paciente');
      return;
    }
    setSelected(res.data);
    setNotice(`Estado actualizado a ${res.data.isActive ? 'Activo' : 'Inactivo'}`);
    await loadPatients();
  }

  async function handleAddAllergy(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!selected) return;
    setError(null);
    const res = await clinicalApi.addPatientAllergy(selected.id, {
      allergenType: allergyForm.allergenType,
      allergenName: allergyForm.allergenName.trim(),
      severity: allergyForm.severity,
      ...(allergyForm.reactionDescription.trim()
        ? { reactionDescription: allergyForm.reactionDescription.trim() }
        : {}),
    });
    if (!res.ok) {
      setError(res.error ?? 'No se pudo registrar la alergia');
      return;
    }
    setAllergyForm({
      allergenType: 'MEDICATION',
      allergenName: '',
      severity: 'MODERATE',
      reactionDescription: '',
    });
    const refreshed = await clinicalApi.getPatient(selected.id);
    if (refreshed.ok && refreshed.data) setSelected(refreshed.data);
    setNotice('Alergia registrada en PostgreSQL');
  }

  async function handleAddHistory(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!selected) return;
    setError(null);
    const res = await clinicalApi.addPatientMedicalHistory(selected.id, {
      category: historyForm.category,
      conditionName: historyForm.conditionName.trim(),
      ...(historyForm.category === 'FAMILY' && historyForm.familyRelationship.trim()
        ? { familyRelationship: historyForm.familyRelationship.trim() }
        : {}),
      ...(historyForm.notes.trim() ? { notes: historyForm.notes.trim() } : {}),
    });
    if (!res.ok) {
      setError(res.error ?? 'No se pudo registrar el antecedente');
      return;
    }
    setHistoryForm({
      category: 'PATHOLOGICAL',
      conditionName: '',
      familyRelationship: '',
      notes: '',
    });
    const refreshed = await clinicalApi.getPatient(selected.id);
    if (refreshed.ok && refreshed.data) setSelected(refreshed.data);
    setNotice('Antecedente clínico registrado en PostgreSQL');
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Pacientes</h1>
          <p className="text-sm text-muted-foreground">
            {canManagePatients
              ? 'Registro, búsqueda por DNI/CE o nombres, edad calculada, contactos de emergencia, alergias y antecedentes.'
              : 'Consulta de ficha clínica, búsqueda por DNI/CE o nombres, edad calculada, alergias y antecedentes.'}
          </p>
        </div>
        {canManagePatients ? (
          <Button onClick={() => setShowCreate((prev) => !prev)}>
            <Plus className="h-4 w-4" />
            {showCreate ? 'Ocultar formulario' : 'Registrar Paciente'}
          </Button>
        ) : null}
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}
      {notice ? <Alert variant="success">{notice}</Alert> : null}

      {canManagePatients && showCreate ? (
        <Card>
          <CardHeader>
            <CardTitle>Nuevo Paciente</CardTitle>
            <CardDescription>
              Validación automática de DNI peruano (8 dígitos), Carnet de Extranjería y prevención
              de duplicados.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void handleCreatePatient(e)}
              className="grid gap-4 md:grid-cols-3"
            >
              <div className="space-y-1">
                <Label htmlFor="p-doc-type">Tipo de documento</Label>
                <Select
                  id="p-doc-type"
                  value={form.identifierType}
                  onChange={(e) => setForm({ ...form, identifierType: e.target.value })}
                >
                  <option value="DNI">DNI</option>
                  <option value="CARNET_EXTRANJERIA">Carnet de Extranjería (CE)</option>
                  <option value="PASSPORT">Pasaporte</option>
                  <option value="PTP_CPP">PTP / CPP</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-doc-num">Número de documento</Label>
                <div className="flex gap-2">
                  <Input
                    id="p-doc-num"
                    value={form.identifierNumber}
                    onChange={(e) => {
                      setForm({ ...form, identifierNumber: e.target.value });
                      setDniLookupFeedback(null);
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === 'Enter' &&
                        form.identifierType === 'DNI' &&
                        /^\d{8}$/.test(form.identifierNumber.trim())
                      ) {
                        e.preventDefault();
                        const btn = document.getElementById('p-dni-lookup-btn');
                        btn?.click();
                      }
                    }}
                    required
                  />
                  {form.identifierType === 'DNI' ? (
                    <span
                      id="p-dni-lookup-wrapper"
                      onClick={(e) => {
                        const button = e.currentTarget.querySelector('button');
                        if (button && !button.id) button.id = 'p-dni-lookup-btn';
                      }}
                    >
                      <DocumentLookupButton
                        mode="DNI"
                        value={form.identifierNumber}
                        label="RENIEC"
                        onStatusMessage={setDniLookupFeedback}
                        onResult={(res) => {
                          if (!res.found || !res.data) return;
                          const d = res.data;
                          setForm((prev) => ({
                            ...prev,
                            firstName: d.nombres || prev.firstName,
                            lastName: d.apellidoPaterno || prev.lastName,
                            secondLastName: d.apellidoMaterno || prev.secondLastName,
                            birthDate: d.fechaNacimiento || prev.birthDate,
                            biologicalSex: d.sexo || prev.biologicalSex,
                          }));
                        }}
                      />
                    </span>
                  ) : null}
                </div>
                {dniLookupFeedback ? (
                  <p
                    className={`text-xs ${
                      dniLookupFeedback.variant === 'success'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {dniLookupFeedback.text}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-birth">Fecha de nacimiento</Label>
                <Input
                  id="p-birth"
                  type="date"
                  value={form.birthDate}
                  onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-first">Nombres</Label>
                <Input
                  id="p-first"
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-last">Apellido paterno</Label>
                <Input
                  id="p-last"
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-second-last">Apellido materno</Label>
                <Input
                  id="p-second-last"
                  value={form.secondLastName}
                  onChange={(e) => setForm({ ...form, secondLastName: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-sex">Sexo biológico</Label>
                <Select
                  id="p-sex"
                  value={form.biologicalSex}
                  onChange={(e) => setForm({ ...form, biologicalSex: e.target.value })}
                >
                  <option value="FEMALE">Femenino</option>
                  <option value="MALE">Masculino</option>
                  <option value="INTERSEX">Intersexual</option>
                  <option value="UNDETERMINED">No determinado</option>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-phone">Teléfono</Label>
                <Input
                  id="p-phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-wa">WhatsApp</Label>
                <Input
                  id="p-wa"
                  value={form.whatsappPhone}
                  onChange={(e) => setForm({ ...form, whatsappPhone: e.target.value })}
                  placeholder="+51..."
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label htmlFor="p-addr">Dirección</Label>
                <Input
                  id="p-addr"
                  value={form.addressLine}
                  onChange={(e) => setForm({ ...form, addressLine: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-email">Correo electrónico (Email)</Label>
                <Input
                  id="p-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="Opcional (envío de comprobantes)"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-em-name">Contacto de emergencia (Nombre)</Label>
                <Input
                  id="p-em-name"
                  value={form.emergencyName}
                  onChange={(e) => setForm({ ...form, emergencyName: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-em-rel">Parentesco</Label>
                <Input
                  id="p-em-rel"
                  value={form.emergencyRelation}
                  onChange={(e) => setForm({ ...form, emergencyRelation: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-em-phone">Teléfono emergencia</Label>
                <Input
                  id="p-em-phone"
                  value={form.emergencyPhone}
                  onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 md:col-span-3">
                <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>
                  Cancelar
                </Button>
                <Button type="submit">Guardar Paciente</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Búsqueda de Pacientes</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-5">
          <div className="md:col-span-2">
            <SearchInput
              placeholder="Buscar por nombres, apellidos o N° HC..."
              value={queryText}
              onChange={setQueryText}
              loading={loading}
            />
          </div>
          <Select value={docTypeFilter} onChange={(e) => setDocTypeFilter(e.target.value)}>
            <option value="">Todos los docs.</option>
            <option value="DNI">DNI</option>
            <option value="CARNET_EXTRANJERIA">CE</option>
            <option value="PASSPORT">Pasaporte</option>
          </Select>
          <Input
            placeholder="N° DNI / CE"
            value={docNumberFilter}
            onChange={(e) => setDocNumberFilter(e.target.value)}
          />
          <div className="flex gap-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">Todos</option>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
            </Select>
            <Button variant="secondary" onClick={() => void loadPatients()}>
              <Search className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Historia Clínica</TableHead>
            <TableHead>Documento</TableHead>
            <TableHead>Paciente</TableHead>
            <TableHead>Nac. / Edad</TableHead>
            <TableHead>Teléfono / WhatsApp</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={7} className="text-center text-muted-foreground">
                Cargando pacientes desde PostgreSQL...
              </TableCell>
            </TableRow>
          ) : patients.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="text-center text-muted-foreground">
                No se encontraron pacientes con los filtros aplicados.
              </TableCell>
            </TableRow>
          ) : (
            patients.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-xs">{p.medicalRecordNumber}</TableCell>
                <TableCell>
                  {p.primaryIdentifier
                    ? `${p.primaryIdentifier.identifierType}: ${p.primaryIdentifier.identifierNumber}`
                    : '—'}
                </TableCell>
                <TableCell className="font-medium">{p.fullName}</TableCell>
                <TableCell>
                  <div className="text-xs">{p.birthDate}</div>
                  <div className="text-xs font-semibold text-primary">{p.calculatedAge.label}</div>
                </TableCell>
                <TableCell className="text-xs">
                  <div>Tel: {p.phone ?? '—'}</div>
                  <div>WA: {p.whatsappPhone ?? '—'}</div>
                </TableCell>
                <TableCell>
                  <Badge variant={p.isActive ? 'success' : 'warning'}>
                    {p.isActive ? 'Activo' : 'Inactivo'}
                  </Badge>
                </TableCell>
                <TableCell className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setSelected(p)}>
                    Ficha
                  </Button>
                  {canManagePatients ? (
                    <Button size="sm" variant="ghost" onClick={() => void handleToggleStatus(p)}>
                      {p.isActive ? (
                        <UserX className="h-4 w-4" />
                      ) : (
                        <UserCheck className="h-4 w-4" />
                      )}
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      {selected ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle>
                    Ficha: {selected.fullName} ({selected.calculatedAge.label})
                  </CardTitle>
                  <CardDescription>
                    HC {selected.medicalRecordNumber} · Dirección:{' '}
                    {selected.addressLine ?? 'Sin registro'}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      window.location.href = `/panel/historia-clinica?patientId=${selected.id}`;
                    }}
                  >
                    Ver Historia
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const res = await clinicalApi.downloadPatientBlankRecordPdf(selected.id);
                      if (res.ok && res.data) {
                        const url = URL.createObjectURL(res.data);
                        window.open(url, '_blank', 'noopener,noreferrer');
                        setTimeout(() => URL.revokeObjectURL(url), 60_000);
                      }
                    }}
                  >
                    HC en blanco
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const res = await clinicalApi.downloadPatientBlankPrescriptionPdf(
                        selected.id,
                      );
                      if (res.ok && res.data) {
                        const url = URL.createObjectURL(res.data);
                        window.open(url, '_blank', 'noopener,noreferrer');
                        setTimeout(() => URL.revokeObjectURL(url), 60_000);
                      }
                    }}
                  >
                    Receta a mano
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h3 className="mb-1 text-xs font-semibold uppercase text-muted-foreground">
                  Alergias registradas ({selected.allergies.length})
                </h3>
                <ul className="space-y-1 text-sm">
                  {selected.allergies.map((a) => (
                    <li key={a.id} className="rounded border border-border px-2 py-1">
                      <strong>{a.allergenName}</strong> ({a.severity}) —{' '}
                      {a.reactionDescription ?? 'Sin descripción'}
                    </li>
                  ))}
                </ul>
              </div>
              {canWriteClinical ? (
                <form
                  onSubmit={(e) => void handleAddAllergy(e)}
                  className="space-y-2 border-t pt-3"
                >
                  <Label>Agregar Alergia</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      value={allergyForm.allergenType}
                      onChange={(e) =>
                        setAllergyForm({ ...allergyForm, allergenType: e.target.value })
                      }
                    >
                      <option value="MEDICATION">Medicamento</option>
                      <option value="FOOD">Alimento</option>
                      <option value="ENVIRONMENTAL">Ambiental</option>
                      <option value="LATEX">Látex</option>
                      <option value="OTHER">Otro</option>
                    </Select>
                    <Select
                      value={allergyForm.severity}
                      onChange={(e) => setAllergyForm({ ...allergyForm, severity: e.target.value })}
                    >
                      <option value="MILD">Leve</option>
                      <option value="MODERATE">Moderada</option>
                      <option value="SEVERE">Severa</option>
                      <option value="LIFE_THREATENING">Riesgo vital</option>
                    </Select>
                  </div>
                  <Input
                    placeholder="Alérgeno (ej. Penicilina)"
                    value={allergyForm.allergenName}
                    onChange={(e) =>
                      setAllergyForm({ ...allergyForm, allergenName: e.target.value })
                    }
                    required
                  />
                  <Input
                    placeholder="Reacción observada"
                    value={allergyForm.reactionDescription}
                    onChange={(e) =>
                      setAllergyForm({ ...allergyForm, reactionDescription: e.target.value })
                    }
                  />
                  <Button size="sm" type="submit">
                    Registrar Alergia
                  </Button>
                </form>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Antecedentes Personales y Familiares</CardTitle>
              <CardDescription>
                Personales: {selected.personalHistories.length} · Familiares:{' '}
                {selected.familyHistories.length}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="space-y-1 text-sm">
                {[...selected.personalHistories, ...selected.familyHistories].map((h) => (
                  <li key={h.id} className="rounded border border-border px-2 py-1">
                    <Badge variant="outline" className="mr-2">
                      {h.category}
                    </Badge>
                    <strong>{h.conditionName}</strong>
                    {'familyRelationship' in h && h.familyRelationship
                      ? ` (${h.familyRelationship})`
                      : ''}
                  </li>
                ))}
              </ul>
              {canWriteClinical ? (
                <form
                  onSubmit={(e) => void handleAddHistory(e)}
                  className="space-y-2 border-t pt-3"
                >
                  <Label>Agregar Antecedente</Label>
                  <Select
                    value={historyForm.category}
                    onChange={(e) => setHistoryForm({ ...historyForm, category: e.target.value })}
                  >
                    <option value="PATHOLOGICAL">Personal — Patológico</option>
                    <option value="SURGICAL">Personal — Quirúrgico</option>
                    <option value="PHARMACOLOGICAL">Personal — Farmacológico</option>
                    <option value="HABITS">Personal — Hábitos</option>
                    <option value="FAMILY">Familiar</option>
                  </Select>
                  <Input
                    placeholder="Condición o diagnóstico"
                    value={historyForm.conditionName}
                    onChange={(e) =>
                      setHistoryForm({ ...historyForm, conditionName: e.target.value })
                    }
                    required
                  />
                  {historyForm.category === 'FAMILY' ? (
                    <Input
                      placeholder="Parentesco (ej. Padre, Madre)"
                      value={historyForm.familyRelationship}
                      onChange={(e) =>
                        setHistoryForm({ ...historyForm, familyRelationship: e.target.value })
                      }
                    />
                  ) : null}
                  <Textarea
                    placeholder="Observaciones clínicas"
                    value={historyForm.notes}
                    onChange={(e) => setHistoryForm({ ...historyForm, notes: e.target.value })}
                  />
                  <Button size="sm" type="submit">
                    Registrar Antecedente
                  </Button>
                </form>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
