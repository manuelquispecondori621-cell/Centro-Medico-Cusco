'use client';

import * as React from 'react';
import { SearchInput } from '@/components/ui/search-input';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { UserCheck, UserPlus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { clinicalApi, type PatientRecord } from '@/lib/clinical-api';

interface PatientQuickPickerProps {
  selectedPatient: PatientRecord | null;
  onSelect: (patient: PatientRecord | null) => void;
}

export function PatientQuickPicker({
  selectedPatient,
  onSelect,
}: PatientQuickPickerProps): React.JSX.Element {
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<PatientRecord[]>([]);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [showNewForm, setShowNewForm] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [newPatient, setNewPatient] = React.useState({
    firstName: '',
    lastName: '',
    secondLastName: '',
    birthDate: '1990-01-01',
    biologicalSex: 'FEMALE',
    identifierType: 'DNI',
    identifierNumber: '',
    phone: '',
    whatsappPhone: '',
    whatsappOptIn: true,
  });

  const debouncedQuery = useDebouncedValue(query, 250);
  const [searchTick, setSearchTick] = React.useState(0);

  React.useEffect(() => {
    if (showNewForm) return;
    let cancelled = false;
    const params = new URLSearchParams({ pageSize: '8', isActive: 'true' });
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
    void clinicalApi.listPatients(params).then((res) => {
      if (cancelled) return;
      setLoadedKey(`${debouncedQuery}|${searchTick}`);
      if (res.ok && res.data) setResults(res.data.items);
    });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, searchTick, showNewForm]);

  const searching = loadedKey !== `${debouncedQuery}|${searchTick}`;

  function handleSearch(): void {
    setSearchTick((n) => n + 1);
  }

  async function handleCreatePatient(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setFormError(null);
    setCreating(true);
    const res = await clinicalApi.createPatient({
      firstName: newPatient.firstName.trim(),
      lastName: newPatient.lastName.trim(),
      ...(newPatient.secondLastName.trim()
        ? { secondLastName: newPatient.secondLastName.trim() }
        : {}),
      birthDate: newPatient.birthDate,
      biologicalSex: newPatient.biologicalSex,
      identifierType: newPatient.identifierType,
      identifierNumber: newPatient.identifierNumber.trim(),
      ...(newPatient.phone.trim() ? { phone: newPatient.phone.trim() } : {}),
      ...(newPatient.whatsappPhone.trim()
        ? { whatsappPhone: newPatient.whatsappPhone.trim() }
        : newPatient.phone.trim()
          ? { whatsappPhone: newPatient.phone.trim() }
          : {}),
      whatsappOptIn: newPatient.whatsappOptIn,
    });
    setCreating(false);
    if (!res.ok || !res.data) {
      setFormError(res.error ?? 'No se pudo registrar al paciente');
      return;
    }
    onSelect(res.data);
    setShowNewForm(false);
    setNewPatient({
      firstName: '',
      lastName: '',
      secondLastName: '',
      birthDate: '1990-01-01',
      biologicalSex: 'FEMALE',
      identifierType: 'DNI',
      identifierNumber: '',
      phone: '',
      whatsappPhone: '',
      whatsappOptIn: true,
    });
  }

  if (selectedPatient) {
    return (
      <div className="rounded-lg border border-emerald-300 bg-emerald-50/70 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
              <UserCheck className="h-4 w-4 text-emerald-700" />
              {selectedPatient.fullName}
            </div>
            <p className="text-xs text-emerald-900">
              HC: <strong>{selectedPatient.medicalRecordNumber}</strong> ·{' '}
              {selectedPatient.primaryIdentifier
                ? `${selectedPatient.primaryIdentifier.identifierType} ${selectedPatient.primaryIdentifier.identifierNumber}`
                : 'Sin documento'}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {selectedPatient.phone ? (
                <Badge variant="outline" className="text-[11px]">
                  Tel: {selectedPatient.phone}
                </Badge>
              ) : null}
              <Badge
                variant={selectedPatient.whatsappOptIn ? 'secondary' : 'outline'}
                className="text-[11px]"
              >
                {selectedPatient.whatsappOptIn ? 'WhatsApp autorizado' : 'Sin opt-in WhatsApp'}
              </Badge>
            </div>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => onSelect(null)}>
            Cambiar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Paciente
        </Label>
        <Button
          type="button"
          size="sm"
          variant={showNewForm ? 'secondary' : 'outline'}
          onClick={() => setShowNewForm((prev) => !prev)}
        >
          <UserPlus className="h-3.5 w-3.5" />
          {showNewForm ? 'Volver a buscar' : 'Registrar nuevo'}
        </Button>
      </div>

      {!showNewForm ? (
        <div className="space-y-2">
          <div className="flex gap-2">
            <SearchInput
              placeholder="Buscar por DNI, CE, nombres, apellidos o HC..."
              value={query}
              onChange={setQuery}
              onEnter={handleSearch}
              loading={searching}
            />
          </div>

          {results.length > 0 ? (
            <ul className="max-h-44 divide-y divide-border overflow-y-auto rounded-md border border-border bg-card">
              {results.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-muted"
                    onClick={() => onSelect(p)}
                  >
                    <div>
                      <p className="font-medium text-foreground">{p.fullName}</p>
                      <p className="text-muted-foreground">
                        {p.primaryIdentifier
                          ? `${p.primaryIdentifier.identifierType} ${p.primaryIdentifier.identifierNumber}`
                          : 'Sin doc.'}{' '}
                        · HC {p.medicalRecordNumber}
                      </p>
                    </div>
                    <span className="font-medium text-primary">Seleccionar</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">
              Busque un paciente existente o use &quot;Registrar nuevo&quot; para admisión rápida.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 border-t border-border pt-2.5">
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">Nombres *</Label>
              <Input
                value={newPatient.firstName}
                onChange={(e) => setNewPatient((s) => ({ ...s, firstName: e.target.value }))}
                required
              />
            </div>
            <div>
              <Label className="text-xs">Apellido paterno *</Label>
              <Input
                value={newPatient.lastName}
                onChange={(e) => setNewPatient((s) => ({ ...s, lastName: e.target.value }))}
                required
              />
            </div>
            <div>
              <Label className="text-xs">Apellido materno</Label>
              <Input
                value={newPatient.secondLastName}
                onChange={(e) => setNewPatient((s) => ({ ...s, secondLastName: e.target.value }))}
              />
            </div>
            <div>
              <Label className="text-xs">Fecha nacimiento *</Label>
              <Input
                type="date"
                value={newPatient.birthDate}
                onChange={(e) => setNewPatient((s) => ({ ...s, birthDate: e.target.value }))}
                required
              />
            </div>
            <div>
              <Label className="text-xs">Tipo doc.</Label>
              <Select
                value={newPatient.identifierType}
                onChange={(e) => setNewPatient((s) => ({ ...s, identifierType: e.target.value }))}
              >
                <option value="DNI">DNI</option>
                <option value="CARNET_EXTRANJERIA">Carnet Extranjería</option>
                <option value="PASSPORT">Pasaporte</option>
                <option value="PTP_CPP">PTP / CPP</option>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Nro. documento *</Label>
              <Input
                value={newPatient.identifierNumber}
                onChange={(e) => setNewPatient((s) => ({ ...s, identifierNumber: e.target.value }))}
                placeholder="8 dígitos DNI"
                required
              />
            </div>
            <div>
              <Label className="text-xs">Sexo biológico</Label>
              <Select
                value={newPatient.biologicalSex}
                onChange={(e) => setNewPatient((s) => ({ ...s, biologicalSex: e.target.value }))}
              >
                <option value="FEMALE">Femenino</option>
                <option value="MALE">Masculino</option>
                <option value="INTERSEX">Intersexual</option>
                <option value="UNDETERMINED">No determinado</option>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Celular / WhatsApp</Label>
              <Input
                value={newPatient.phone}
                onChange={(e) =>
                  setNewPatient((s) => ({
                    ...s,
                    phone: e.target.value,
                    whatsappPhone: e.target.value,
                  }))
                }
                placeholder="999888777"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={newPatient.whatsappOptIn}
              onChange={(e) => setNewPatient((s) => ({ ...s, whatsappOptIn: e.target.checked }))}
            />
            Autoriza recordatorios manuales por WhatsApp (wa.me)
          </label>

          <Button
            type="button"
            size="sm"
            className="w-full"
            disabled={creating}
            onClick={(e) => void handleCreatePatient(e)}
          >
            {creating ? 'Registrando...' : 'Guardar paciente y seleccionar'}
          </Button>
        </div>
      )}
    </div>
  );
}
