'use client';

import * as React from 'react';
import { CheckSquare, ChevronDown, ChevronUp, FlaskConical, Plus, Sparkles, X } from 'lucide-react';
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
  patientSex?: string | null;
  suggestedPanelCodes?: string[];
  defaultIndication?: string;
  onSubmitOrder: (payload: HospitalOrderSubmitPayload) => Promise<boolean>;
}

const ANCILLARY_TYPES = [
  { id: 'LABORATORIO', label: 'Laboratorio' },
  { id: 'ECOGRAFIA', label: 'Ecografía' },
  { id: 'RADIOGRAFIA', label: 'Rayos X' },
  { id: 'TOMOGRAFIA', label: 'Tomografía (TAC)' },
  { id: 'RESONANCIA', label: 'Resonancia (RMN)' },
  { id: 'CARDIOLOGIA', label: 'Cardiología / EKG' },
  { id: 'ENDOSCOPIA', label: 'Endoscopía' },
  { id: 'ANATOMIA_PATOLOGICA', label: 'Anat. Patológica' },
  { id: 'PROCEDIMIENTOS', label: 'Procedimientos' },
  { id: 'OTROS', label: 'Otros' },
] as const;

export function HospitalAncillaryOrderBuilder({
  busy,
  patientSex,
  suggestedPanelCodes = [],
  defaultIndication = '',
  onSubmitOrder,
}: HospitalAncillaryOrderBuilderProps): React.JSX.Element {
  const [ancillaryType, setAncillaryType] = React.useState<string>('LABORATORIO');
  const [priority, setPriority] = React.useState('ROUTINE');
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebouncedValue(search, 220);

  const [sections, setSections] = React.useState<AncillaryStudySection[]>([]);
  const [panels, setPanels] = React.useState<AncillaryStudyPanelRecord[]>([]);
  const [activeSection, setActiveSection] = React.useState<string>('ALL');
  const [loading, setLoading] = React.useState(false);

  // Unified multi-area cart: switching Laboratorio <-> Ecografia <-> Rayos X NEVER erases selections!
  const [selectedByType, setSelectedByType] = React.useState<Record<string, Set<string>>>({});
  const [customByType, setCustomByType] = React.useState<Record<string, string[]>>({});
  const [studyIndex, setStudyIndex] = React.useState<Map<string, AncillaryStudyCatalogItem>>(
    new Map(),
  );
  const [customInput, setCustomInput] = React.useState('');

  // Progressive disclosure for low-frequency preanalytical details
  const [showPreanalytical, setShowPreanalytical] = React.useState(false);
  const [clinicalIndication, setClinicalIndication] = React.useState('');
  const [observations, setObservations] = React.useState('');
  const [fastingOverride, setFastingOverride] = React.useState<boolean | null>(null);
  const [pregnancyStatus, setPregnancyStatus] = React.useState('NO_APLICA');
  const [lastMenstrualPeriod, setLastMenstrualPeriod] = React.useState('');
  const [currentMedications, setCurrentMedications] = React.useState('');
  const [specimenNotes, setSpecimenNotes] = React.useState('');

  const isFemale = (patientSex ?? '').toUpperCase().startsWith('F');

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
        setActiveSection('ALL');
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

  const currentSelectedIds = selectedByType[ancillaryType] ?? new Set<string>();

  function toggleStudy(id: string, typeKey = ancillaryType): void {
    setSelectedByType((prev) => {
      const nextSet = new Set(prev[typeKey] ?? []);
      if (nextSet.has(id)) nextSet.delete(id);
      else nextSet.add(id);
      return { ...prev, [typeKey]: nextSet };
    });
  }

  function applyPanel(panel: AncillaryStudyPanelRecord): void {
    setSelectedByType((prev) => {
      const nextSet = new Set(prev[ancillaryType] ?? []);
      const allPresent = panel.studyIds.every((id) => nextSet.has(id));
      if (allPresent) {
        for (const id of panel.studyIds) nextSet.delete(id);
      } else {
        for (const id of panel.studyIds) nextSet.add(id);
      }
      return { ...prev, [ancillaryType]: nextSet };
    });
  }

  function handleAddCustom(): void {
    const clean = customInput.trim();
    if (clean.length < 2) return;
    setCustomByType((prev) => {
      const cur = prev[ancillaryType] ?? [];
      if (cur.includes(clean)) return prev;
      return { ...prev, [ancillaryType]: [...cur, clean] };
    });
    setCustomInput('');
  }

  function removeCustom(typeKey: string, name: string): void {
    setCustomByType((prev) => ({
      ...prev,
      [typeKey]: (prev[typeKey] ?? []).filter((n) => n !== name),
    }));
  }

  // Aggregate across ALL areas in the unified cart
  const allSelectedItems: Array<{ type: string; id: string; item: AncillaryStudyCatalogItem }> = [];
  let totalSelected = 0;
  for (const t of ANCILLARY_TYPES) {
    const set = selectedByType[t.id];
    if (set) {
      totalSelected += set.size;
      for (const id of set) {
        const st = studyIndex.get(id);
        if (st) allSelectedItems.push({ type: t.id, id, item: st });
      }
    }
    totalSelected += (customByType[t.id] ?? []).length;
  }

  const autoFasting = allSelectedItems.some((x) => x.item.requiresFasting);
  const fastingRequired = fastingOverride ?? autoFasting;

  const suggestedCodeSet = new Set(suggestedPanelCodes);
  const sortedPanels = [...panels].sort((a, b) => {
    const aSug = suggestedCodeSet.has(a.code) ? 0 : 1;
    const bSug = suggestedCodeSet.has(b.code) ? 0 : 1;
    return aSug - bSug;
  });

  const visibleSections =
    activeSection === 'ALL' || debouncedSearch.trim().length > 0
      ? sections
      : sections.filter((s) => s.section === activeSection);

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (totalSelected === 0) return;

    let allOk = true;
    for (const t of ANCILLARY_TYPES) {
      const ids = Array.from(selectedByType[t.id] ?? []);
      const customs = customByType[t.id] ?? [];
      if (ids.length === 0 && customs.length === 0) continue;

      const areaAutoFasting = ids.some((id) => studyIndex.get(id)?.requiresFasting);
      const ok = await onSubmitOrder({
        ancillaryType: t.id,
        priority,
        studyIds: ids,
        customStudies: customs,
        clinicalIndication: (clinicalIndication || defaultIndication).trim(),
        observations: observations.trim(),
        requestDetails: {
          fastingRequired: fastingOverride ?? areaAutoFasting,
          pregnancyStatus: isFemale ? pregnancyStatus : 'NO_APLICA',
          ...(isFemale && pregnancyStatus === 'SI' && lastMenstrualPeriod.trim()
            ? { lastMenstrualPeriod: lastMenstrualPeriod.trim() }
            : {}),
          ...(currentMedications.trim() ? { currentMedications: currentMedications.trim() } : {}),
          ...(specimenNotes.trim() ? { specimenNotes: specimenNotes.trim() } : {}),
        },
      });
      if (ok) {
        setSelectedByType((prev) => {
          const next = { ...prev };
          delete next[t.id];
          return next;
        });
        setCustomByType((prev) => {
          const next = { ...prev };
          delete next[t.id];
          return next;
        });
      } else {
        allOk = false;
      }
    }

    if (allOk) {
      setObservations('');
      setSpecimenNotes('');
      setFastingOverride(null);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
      {/* Selector rápido de tipo (sin perder selección al cambiar) + Prioridad */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap gap-1">
          {ANCILLARY_TYPES.map((t) => {
            const count =
              (selectedByType[t.id]?.size ?? 0) + (customByType[t.id]?.length ?? 0);
            const isAct = ancillaryType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setAncillaryType(t.id);
                  setSearch('');
                }}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  isAct
                    ? 'border-[#0C2947] bg-[#0C2947] text-white'
                    : 'border-border bg-background text-foreground hover:bg-muted'
                }`}
              >
                {t.label}
                {count > 0 ? (
                  <span
                    className={`rounded-full px-1.5 text-[10px] ${
                      isAct ? 'bg-teal-400 text-slate-950' : 'bg-primary/15 text-primary'
                    }`}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <Select
          className="h-7 w-28 text-[11px]"
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
        >
          <option value="ROUTINE">Rutina</option>
          <option value="URGENT">Urgente</option>
          <option value="STAT">STAT</option>
        </Select>
      </div>

      {/* Buscador en vivo */}
      <SearchInput
        value={search}
        onChange={setSearch}
        loading={loading}
        placeholder="Filtrar examen: hemograma, glucosa, orina, TSH, tórax..."
      />

      {/* Perfiles rápidos 1-clic */}
      {sortedPanels.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {sortedPanels.map((panel) => {
            const isSuggested = suggestedCodeSet.has(panel.code);
            const allChecked =
              panel.studyIds.length > 0 &&
              panel.studyIds.every((id) => currentSelectedIds.has(id));
            return (
              <button
                key={panel.id}
                type="button"
                title={panel.description ?? panel.studyNames.join(', ')}
                onClick={() => applyPanel(panel)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  allChecked
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : isSuggested
                      ? 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'border-border bg-background text-foreground hover:bg-muted'
                }`}
              >
                {isSuggested ? (
                  <Sparkles className="h-3 w-3" />
                ) : (
                  <CheckSquare className="h-3 w-3" />
                )}
                {panel.name}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Pestañas de área (evita matriz saturada con doble scroll) */}
      {sections.length > 1 && debouncedSearch.trim().length === 0 ? (
        <div className="flex flex-wrap gap-1 border-b border-border pb-1.5">
          <button
            type="button"
            onClick={() => setActiveSection('ALL')}
            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
              activeSection === 'ALL'
                ? 'bg-primary/15 text-primary'
                : 'text-muted-foreground hover:bg-muted'
            }`}
          >
            Todas ({sections.length})
          </button>
          {sections.map((sec) => {
            const cnt = sec.studies.filter((s) => currentSelectedIds.has(s.id)).length;
            return (
              <button
                key={sec.section}
                type="button"
                onClick={() => setActiveSection(sec.section)}
                className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                  activeSection === sec.section
                    ? 'bg-primary/15 text-primary'
                    : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                {sec.sectionLabel}
                {cnt > 0 ? ` (${cnt})` : ''}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Lista limpia de casillas por área */}
      <div className="space-y-2">
        {visibleSections.map((sec) => (
          <div key={sec.section} className="rounded-md border border-border bg-background p-2">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {sec.sectionLabel}
            </p>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {sec.studies.map((st) => {
                const checked = currentSelectedIds.has(st.id);
                return (
                  <label
                    key={st.id}
                    className={`flex cursor-pointer items-start gap-1.5 rounded px-1.5 py-1 text-xs transition-colors ${
                      checked
                        ? 'bg-teal-50 font-medium text-teal-950 ring-1 ring-teal-300'
                        : 'hover:bg-muted/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-3.5 w-3.5 accent-teal-600"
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
        ))}
        {!loading && sections.length === 0 ? (
          <p className="py-3 text-center text-xs text-muted-foreground">
            Sin resultados. Agregue un examen manual abajo.
          </p>
        ) : null}
      </div>

      {/* Examen libre fuera de lista */}
      <div className="flex gap-1.5">
        <Input
          className="h-8 text-xs"
          placeholder="Otro examen no listado..."
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustom();
            }
          }}
        />
        <Button type="button" size="sm" variant="outline" className="h-8" onClick={handleAddCustom}>
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Carrito unificado de exámenes seleccionados */}
      {totalSelected > 0 ? (
        <div className="rounded-md border border-teal-300 bg-teal-50/50 p-2">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[11px] font-bold text-teal-900">
              Seleccionados ({totalSelected})
              {fastingRequired ? ' · Ayuno 8–12 h' : ''}
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedByType({});
                setCustomByType({});
              }}
              className="text-[10px] text-muted-foreground underline hover:text-foreground"
            >
              Limpiar
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {allSelectedItems.map(({ type, id, item }) => (
              <span
                key={`${type}-${id}`}
                className="inline-flex items-center gap-1 rounded border border-border bg-white px-1.5 py-0.5 text-[10px]"
              >
                {item.name}
                <button type="button" onClick={() => toggleStudy(id, type)} aria-label="Quitar">
                  <X className="h-2.5 w-2.5 text-muted-foreground hover:text-rose-600" />
                </button>
              </span>
            ))}
            {ANCILLARY_TYPES.flatMap((t) =>
              (customByType[t.id] ?? []).map((name, idx) => (
                <span
                  key={`${t.id}-c-${idx}`}
                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px]"
                >
                  {name}
                  <button type="button" onClick={() => removeCustom(t.id, name)}>
                    <X className="h-2.5 w-2.5 text-muted-foreground hover:text-rose-600" />
                  </button>
                </span>
              )),
            )}
          </div>
        </div>
      ) : null}

      {/* Divulgación progresiva: Detalles preanalíticos (colapsado por defecto) */}
      <div className="rounded-md border border-border bg-background">
        <button
          type="button"
          onClick={() => setShowPreanalytical((v) => !v)}
          className="flex w-full items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
        >
          <span>
            Detalles preanalíticos (indicación, ayuno{isFemale ? ', gestación' : ''})
          </span>
          {showPreanalytical ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showPreanalytical ? (
          <div className="space-y-2 border-t border-border p-2.5">
            <div>
              <Label className="text-[11px]">Indicación clínica / Presunción</Label>
              <Input
                className="h-8 text-xs"
                placeholder={defaultIndication || 'Ej. Descarte de anemia, control metabólico...'}
                value={clinicalIndication}
                onChange={(e) => setClinicalIndication(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <Label className="text-[11px]">Medicación relevante</Label>
                <Input
                  className="h-8 text-xs"
                  placeholder="Anticoagulantes, levotiroxina..."
                  value={currentMedications}
                  onChange={(e) => setCurrentMedications(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-[11px]">Observaciones / sitio</Label>
                <Input
                  className="h-8 text-xs"
                  placeholder="Rodilla derecha, 1ra orina..."
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                />
              </div>
            </div>
            {isFemale ? (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-[11px]">Gestación</Label>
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
                    <Label className="text-[11px]">FUR</Label>
                    <Input
                      type="date"
                      className="h-8 text-xs"
                      value={lastMenstrualPeriod}
                      onChange={(e) => setLastMenstrualPeriod(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-teal-600"
                checked={fastingRequired}
                onChange={(e) => setFastingOverride(e.target.checked)}
              />
              Requiere ayuno (8–12 h)
              {autoFasting ? <Badge variant="warning" className="text-[9px]">Auto</Badge> : null}
            </label>
          </div>
        ) : null}
      </div>

      <Button
        type="submit"
        size="sm"
        className="w-full bg-[#0C2947] hover:bg-[#123D67]"
        disabled={busy || totalSelected === 0}
      >
        <FlaskConical className="h-4 w-4" />
        Emitir Orden ({totalSelected} examen{totalSelected === 1 ? '' : 'es'})
      </Button>
    </form>
  );
}
