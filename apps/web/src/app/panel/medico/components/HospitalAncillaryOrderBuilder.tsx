'use client';

import * as React from 'react';
import { CheckSquare, FlaskConical, Plus, Sparkles, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchInput } from '@/components/ui/search-input';
import { Select } from '@/components/ui/select';
import {
  type AncillaryStudyCatalogItem,
  type AncillaryStudyPanelRecord,
  type AncillaryStudySection,
  clinicalApi,
} from '@/lib/clinical-api';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';

export interface HospitalOrderSubmitPayload {
  ancillaryType: string;
  priority: string;
  studyIds: string[];
  customStudies: string[];
  clinicalIndication: string;
  observations: string;
  requestDetails: {
    fastingRequired: boolean;
    pregnancyStatus: string;
    lastMenstrualPeriod?: string;
    currentMedications?: string;
    specimenNotes?: string;
  };
}

interface HospitalAncillaryOrderBuilderProps {
  busy: boolean;
  suggestedPanelCodes?: string[];
  defaultIndication?: string;
  onSubmitOrder: (payload: HospitalOrderSubmitPayload) => Promise<boolean>;
}

export function HospitalAncillaryOrderBuilder({
  busy,
  suggestedPanelCodes = [],
  defaultIndication = '',
  onSubmitOrder,
}: HospitalAncillaryOrderBuilderProps): React.JSX.Element {
  const [ancillaryType, setAncillaryType] = React.useState('LABORATORIO');
  const [priority, setPriority] = React.useState('ROUTINE');
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebouncedValue(search, 220);

  const [sections, setSections] = React.useState<AncillaryStudySection[]>([]);
  const [panels, setPanels] = React.useState<AncillaryStudyPanelRecord[]>([]);
  const [loading, setLoading] = React.useState(false);

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [studyIndex, setStudyIndex] = React.useState<Map<string, AncillaryStudyCatalogItem>>(
    new Map(),
  );
  const [customInput, setCustomInput] = React.useState('');
  const [customStudies, setCustomStudies] = React.useState<string[]>([]);

  const [clinicalIndication, setClinicalIndication] = React.useState('');
  const [observations, setObservations] = React.useState('');
  const [fastingOverride, setFastingOverride] = React.useState<boolean | null>(null);
  const [pregnancyStatus, setPregnancyStatus] = React.useState('NO_APLICA');
  const [lastMenstrualPeriod, setLastMenstrualPeriod] = React.useState('');
  const [currentMedications, setCurrentMedications] = React.useState('');
  const [specimenNotes, setSpecimenNotes] = React.useState('');

  React.useEffect(() => {
    let active = true;
    void (async () => {
      setLoading(true);
      const res = await clinicalApi.getAncillaryStudyCatalog(ancillaryType, debouncedSearch);
      if (!active) return;
      setLoading(false);
      if (res.ok && res.data) {
        setSections(res.data.sections);
        setPanels(res.data.panels);
        setStudyIndex((prev) => {
          const next = new Map(prev);
          for (const sec of res.data!.sections) {
            for (const st of sec.studies) next.set(st.id, st);
          }
          return next;
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [ancillaryType, debouncedSearch]);

  function handleChangeType(nextType: string): void {
    setAncillaryType(nextType);
    setSelectedIds(new Set());
    setCustomStudies([]);
    setSearch('');
  }

  function toggleStudy(id: string): void {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function applyPanel(panel: AncillaryStudyPanelRecord): void {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allPresent = panel.studyIds.every((id) => next.has(id));
      if (allPresent) {
        for (const id of panel.studyIds) next.delete(id);
      } else {
        for (const id of panel.studyIds) next.add(id);
      }
      return next;
    });
  }

  function handleAddCustom(): void {
    const clean = customInput.trim();
    if (clean.length < 2) return;
    if (!customStudies.includes(clean)) {
      setCustomStudies((prev) => [...prev, clean]);
    }
    setCustomInput('');
  }

  const selectedStudiesList = Array.from(selectedIds)
    .map((id) => studyIndex.get(id))
    .filter((s): s is AncillaryStudyCatalogItem => Boolean(s));

  const autoFasting = selectedStudiesList.some((s) => s.requiresFasting);
  const fastingRequired = fastingOverride ?? autoFasting;
  const totalSelected = selectedIds.size + customStudies.length;

  const suggestedCodeSet = new Set(suggestedPanelCodes);
  const sortedPanels = [...panels].sort((a, b) => {
    const aSug = suggestedCodeSet.has(a.code) ? 0 : 1;
    const bSug = suggestedCodeSet.has(b.code) ? 0 : 1;
    return aSug - bSug;
  });

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (totalSelected === 0) return;
    const ok = await onSubmitOrder({
      ancillaryType,
      priority,
      studyIds: Array.from(selectedIds),
      customStudies,
      clinicalIndication: (clinicalIndication || defaultIndication).trim(),
      observations: observations.trim(),
      requestDetails: {
        fastingRequired,
        pregnancyStatus,
        ...(lastMenstrualPeriod.trim() ? { lastMenstrualPeriod: lastMenstrualPeriod.trim() } : {}),
        ...(currentMedications.trim() ? { currentMedications: currentMedications.trim() } : {}),
        ...(specimenNotes.trim() ? { specimenNotes: specimenNotes.trim() } : {}),
      },
    });
    if (ok) {
      setSelectedIds(new Set());
      setCustomStudies([]);
      setObservations('');
      setSpecimenNotes('');
      setFastingOverride(null);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 rounded-lg border border-border bg-muted/15 p-3">
      {/* Cabecera: tipo + prioridad + buscador en vivo */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <div>
          <Label className="text-xs">Tipo de solicitud</Label>
          <Select value={ancillaryType} onChange={(e) => handleChangeType(e.target.value)}>
            <option value="LABORATORIO">Laboratorio Clínico</option>
            <option value="ECOGRAFIA">Ecografía</option>
            <option value="RADIOGRAFIA">Radiografía</option>
            <option value="OTROS">Otros Auxiliares (ECG, Espirometría)</option>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Prioridad</Label>
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="ROUTINE">Rutina</option>
            <option value="URGENT">Urgente</option>
            <option value="STAT">STAT / Emergencia</option>
          </Select>
        </div>
        <div className="sm:col-span-2">
          <Label className="text-xs">Buscar examen o perfil (en vivo)</Label>
          <SearchInput
            value={search}
            onChange={setSearch}
            loading={loading}
            placeholder="Escriba para filtrar: hemograma, glucosa, orina, tiroides, tórax..."
          />
        </div>
      </div>

      {/* Perfiles / paneles rápidos (1 clic marca todos los exámenes del perfil) */}
      {sortedPanels.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Perfiles / Paquetes rápidos (clic para marcar todo el perfil)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sortedPanels.map((panel) => {
              const isSuggested = suggestedCodeSet.has(panel.code);
              const allChecked =
                panel.studyIds.length > 0 && panel.studyIds.every((id) => selectedIds.has(id));
              return (
                <button
                  key={panel.id}
                  type="button"
                  title={panel.description ?? panel.studyNames.join(', ')}
                  onClick={() => applyPanel(panel)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    allChecked
                      ? 'border-primary bg-primary text-primary-foreground'
                      : isSuggested
                        ? 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-border bg-background text-foreground hover:bg-muted'
                  }`}
                >
                  {isSuggested ? <Sparkles className="h-3 w-3" /> : <CheckSquare className="h-3 w-3" />}
                  {panel.name} ({panel.studyIds.length})
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Hoja hospitalaria con secciones y casillas (checkboxes) */}
      <div className="grid max-h-[420px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 md:grid-cols-2 lg:grid-cols-3">
        {sections.map((sec) => {
          const checkedInSec = sec.studies.filter((s) => selectedIds.has(s.id)).length;
          return (
            <div
              key={sec.section}
              className="rounded-md border border-border bg-background p-2.5 shadow-xs"
            >
              <div className="mb-1.5 flex items-center justify-between border-b border-border pb-1">
                <span className="text-xs font-bold uppercase tracking-wide text-primary">
                  {sec.sectionLabel}
                </span>
                {checkedInSec > 0 ? (
                  <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                    {checkedInSec}
                  </Badge>
                ) : null}
              </div>
              <div className="space-y-1">
                {sec.studies.map((st) => {
                  const checked = selectedIds.has(st.id);
                  return (
                    <label
                      key={st.id}
                      className={`flex cursor-pointer items-start gap-1.5 rounded px-1 py-0.5 text-xs transition-colors ${
                        checked ? 'bg-primary/10 font-medium text-foreground' : 'hover:bg-muted/60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-3.5 w-3.5 accent-primary"
                        checked={checked}
                        onChange={() => toggleStudy(st.id)}
                      />
                      <span className="flex-1 leading-tight">
                        {st.name}
                        {st.requiresFasting ? (
                          <span className="ml-1 rounded bg-amber-100 px-1 text-[9px] font-semibold text-amber-800">
                            Ayuno
                          </span>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
        {!loading && sections.length === 0 ? (
          <p className="col-span-full py-4 text-center text-xs text-muted-foreground">
            No se encontraron exámenes con ese filtro. Puede agregar un examen manual abajo.
          </p>
        ) : null}
      </div>

      {/* Examen adicional fuera de lista */}
      <div className="flex gap-2">
        <Input
          className="h-8 text-xs"
          placeholder="¿Otro examen no listado? Escríbalo aquí y pulse Agregar..."
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustom();
            }
          }}
        />
        <Button type="button" size="sm" variant="outline" onClick={handleAddCustom}>
          <Plus className="h-3.5 w-3.5" />
          Agregar otro
        </Button>
      </div>

      {/* Resumen de exámenes seleccionados */}
      {totalSelected > 0 ? (
        <div className="rounded-md border border-primary/30 bg-primary/5 p-2">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-semibold text-primary">
              Exámenes seleccionados ({totalSelected})
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedIds(new Set());
                setCustomStudies([]);
              }}
              className="text-[11px] text-muted-foreground underline hover:text-foreground"
            >
              Limpiar selección
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {selectedStudiesList.map((st) => (
              <span
                key={st.id}
                className="inline-flex items-center gap-1 rounded bg-background px-2 py-0.5 text-[11px] border border-border"
              >
                {st.name}
                <button type="button" onClick={() => toggleStudy(st.id)} aria-label="Quitar">
                  <X className="h-3 w-3 text-muted-foreground hover:text-rose-600" />
                </button>
              </span>
            ))}
            {customStudies.map((name, idx) => (
              <span
                key={`${name}-${idx}`}
                className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] border border-amber-300"
              >
                {name}
                <button
                  type="button"
                  onClick={() => setCustomStudies((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <X className="h-3 w-3 text-muted-foreground hover:text-rose-600" />
                </button>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {/* Datos clínicos de la solicitud (tipo hoja hospitalaria) */}
      <div className="grid grid-cols-1 gap-2 rounded-md border border-border bg-background p-2.5 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Label className="text-xs">Indicación clínica / Presunción diagnóstica</Label>
          <Input
            className="h-8 text-xs"
            placeholder={
              defaultIndication || 'Ej. Descarte de anemia, control metabólico, sospecha de ITU...'
            }
            value={clinicalIndication}
            onChange={(e) => setClinicalIndication(e.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs">Condición de gestación</Label>
          <Select
            className="h-8 text-xs"
            value={pregnancyStatus}
            onChange={(e) => setPregnancyStatus(e.target.value)}
          >
            <option value="NO_APLICA">No aplica</option>
            <option value="NO">No gestante</option>
            <option value="SI">Gestante</option>
            <option value="DESCONOCIDO">Por descartar</option>
          </Select>
        </div>
        {pregnancyStatus === 'SI' ? (
          <div>
            <Label className="text-xs">FUR (Fecha última regla)</Label>
            <Input
              type="date"
              className="h-8 text-xs"
              value={lastMenstrualPeriod}
              onChange={(e) => setLastMenstrualPeriod(e.target.value)}
            />
          </div>
        ) : null}
        <div>
          <Label className="text-xs">Medicación actual relevante</Label>
          <Input
            className="h-8 text-xs"
            placeholder="Ej. Anticoagulantes, antibióticos, levotiroxina..."
            value={currentMedications}
            onChange={(e) => setCurrentMedications(e.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs">Observaciones / preparación / sitio</Label>
          <Input
            className="h-8 text-xs"
            placeholder="Ej. Rodilla derecha, 8-12 h ayuno, primera orina..."
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
          />
        </div>
        <div className="flex items-end pb-1">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primary"
              checked={fastingRequired}
              onChange={(e) => setFastingOverride(e.target.checked)}
            />
            Requiere ayuno (8 a 12 h)
            {autoFasting ? (
              <span className="text-[10px] text-amber-700">(auto)</span>
            ) : null}
          </label>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-[11px] text-muted-foreground">
          Los exámenes marcados se guardan como líneas estructuradas en la orden y pasan directo a
          la bandeja de Laboratorio / Imágenes.
        </p>
        <Button type="submit" size="sm" disabled={busy || totalSelected === 0}>
          <FlaskConical className="h-4 w-4" />
          Emitir Orden ({totalSelected} examen{totalSelected === 1 ? '' : 'es'})
        </Button>
      </div>
    </form>
  );
}
