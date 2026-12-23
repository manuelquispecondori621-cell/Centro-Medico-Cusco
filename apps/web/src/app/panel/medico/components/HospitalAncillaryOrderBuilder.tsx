'use client';

import * as React from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchInput } from '@/components/ui/search-input';
import { Select } from '@/components/ui/select';
import {
  clinicalApi,
  type AncillaryStudyCatalogItem,
  type AncillaryStudyPanelRecord,
  type AncillaryStudySection,
} from '@/lib/clinical-api';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { getLabRecommendationsForDiagnoses, type DiagnosisHint } from './cie10-lab-recommendations';

export interface HospitalOrderSubmitPayload {
  ancillaryType: string;
  priority: string;
  studyIds: string[];
  customStudies: string[];
  clinicalIndication?: string;
  observations?: string;
  requestDetails: {
    fastingRequired: boolean;
    fastingStudyNames?: string[];
  };
}

interface HospitalAncillaryOrderBuilderProps {
  busy: boolean;
  patientSex?: string | null;
  diagnoses?: DiagnosisHint[];
  suggestedPanelCodes?: string[];
  defaultIndication?: string;
  onSubmitOrder: (payload: HospitalOrderSubmitPayload) => Promise<boolean>;
}

const ANCILLARY_TYPES = [
  { id: 'LABORATORIO', label: 'Laboratorio' },
  { id: 'ECOGRAFIA', label: 'Ecografía' },
  { id: 'RADIOGRAFIA', label: 'Rayos X' },
  { id: 'TOMOGRAFIA', label: 'Tomografía' },
  { id: 'RESONANCIA', label: 'Resonancia' },
  { id: 'CARDIOLOGIA', label: 'Cardiología' },
  { id: 'ENDOSCOPIA', label: 'Endoscopía' },
  { id: 'ANATOMIA_PATOLOGICA', label: 'Patología' },
  { id: 'PROCEDIMIENTOS', label: 'Procedim.' },
];

interface CustomExamItem {
  name: string;
  requiresFasting: boolean;
}

export function HospitalAncillaryOrderBuilder({
  busy,
  diagnoses = [],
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
  const [showFullCatalog, setShowFullCatalog] = React.useState(false);
  const [activeSection, setActiveSection] = React.useState<string>('ALL');
  const [loading, setLoading] = React.useState(false);

  // Selección acumulada por tipo para poder mezclar Lab + Imágenes en un solo clic
  const [selectedByType, setSelectedByType] = React.useState<Record<string, string[]>>({});
  const [studyIndex, setStudyIndex] = React.useState<Record<string, AncillaryStudyCatalogItem>>({});
  const [customByType, setCustomByType] = React.useState<Record<string, CustomExamItem[]>>({});
  const [customInput, setCustomInput] = React.useState('');
  const [customFasting, setCustomFasting] = React.useState(false);

  // Nota breve opcional para Laboratorio
  const [labNote, setLabNote] = React.useState('');

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    void clinicalApi
      .getAncillaryStudyCatalog(ancillaryType, debouncedSearch.trim())
      .then((res) => {
        if (!active) return;
        setLoading(false);
        if (res.ok && res.data) {
          setSections(res.data.sections);
          setPanels(res.data.panels);
          setActiveSection('ALL');
          setStudyIndex((prev) => {
            const next = { ...prev };
            for (const sec of res.data!.sections) {
              for (const st of sec.studies) next[st.id] = st;
            }
            return next;
          });
        }
      });
    return () => {
      active = false;
    };
  }, [ancillaryType, debouncedSearch]);

  const cieRecommendations = React.useMemo(
    () => getLabRecommendationsForDiagnoses(diagnoses, suggestedPanelCodes),
    [diagnoses, suggestedPanelCodes],
  );

  const recommendedStudyCodeSet = React.useMemo(
    () => new Set(cieRecommendations.studyCodes),
    [cieRecommendations.studyCodes],
  );
  const recommendedPanelCodeSet = React.useMemo(
    () => new Set(cieRecommendations.panelCodes),
    [cieRecommendations.panelCodes],
  );

  const allStudiesInType = React.useMemo(
    () => sections.flatMap((s) => s.studies),
    [sections],
  );

  const recommendedStudies = React.useMemo(() => {
    if (recommendedStudyCodeSet.size === 0) return [];
    return allStudiesInType.filter((st) => recommendedStudyCodeSet.has(st.code));
  }, [allStudiesInType, recommendedStudyCodeSet]);

  const recommendedPanels = React.useMemo(() => {
    if (recommendedPanelCodeSet.size === 0) return [];
    return panels.filter((p) => recommendedPanelCodeSet.has(p.code));
  }, [panels, recommendedPanelCodeSet]);

  const currentSelectedIds = React.useMemo(
    () => new Set(selectedByType[ancillaryType] ?? []),
    [selectedByType, ancillaryType],
  );

  const allSelectedItems = React.useMemo(() => {
    const list: Array<{ type: string; id: string; item: AncillaryStudyCatalogItem }> = [];
    for (const [type, ids] of Object.entries(selectedByType)) {
      for (const id of ids) {
        const item = studyIndex[id];
        if (item) list.push({ type, id, item });
      }
    }
    return list;
  }, [selectedByType, studyIndex]);

  const totalCustom = React.useMemo(
    () => Object.values(customByType).reduce((acc, arr) => acc + arr.length, 0),
    [customByType],
  );
  const totalSelected = allSelectedItems.length + totalCustom;

  function toggleStudy(studyId: string, type = ancillaryType): void {
    setSelectedByType((prev) => {
      const cur = new Set(prev[type] ?? []);
      if (cur.has(studyId)) cur.delete(studyId);
      else cur.add(studyId);
      return { ...prev, [type]: Array.from(cur) };
    });
  }

  function applyPanel(panel: AncillaryStudyPanelRecord): void {
    setSelectedByType((prev) => {
      const cur = new Set(prev[ancillaryType] ?? []);
      const allPresent =
        panel.studyIds.length > 0 && panel.studyIds.every((id) => cur.has(id));
      if (allPresent) {
        panel.studyIds.forEach((id) => cur.delete(id));
      } else {
        panel.studyIds.forEach((id) => cur.add(id));
      }
      return { ...prev, [ancillaryType]: Array.from(cur) };
    });
  }

  function handleAddCustom(): void {
    const clean = customInput.trim();
    if (!clean) return;
    setCustomByType((prev) => {
      const existing = prev[ancillaryType] ?? [];
      if (existing.some((x) => x.name.toLowerCase() === clean.toLowerCase())) return prev;
      return {
        ...prev,
        [ancillaryType]: [...existing, { name: clean, requiresFasting: customFasting }],
      };
    });
    setCustomInput('');
    setCustomFasting(false);
  }

  function removeCustom(type: string, name: string): void {
    setCustomByType((prev) => ({
      ...prev,
      [type]: (prev[type] ?? []).filter((x) => x.name !== name),
    }));
  }

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (totalSelected === 0) return;

    const typesToEmit = ANCILLARY_TYPES.map((t) => t.id).filter(
      (t) => (selectedByType[t]?.length ?? 0) > 0 || (customByType[t]?.length ?? 0) > 0,
    );

    for (const t of typesToEmit) {
      const studyIds = selectedByType[t] ?? [];
      const customItems = customByType[t] ?? [];
      const customStudyNames = customItems.map((c) =>
        c.requiresFasting ? `${c.name} [Requiere ayuno]` : `${c.name} [Sin ayuno]`,
      );
      const fastingNames = [
        ...studyIds
          .map((id) => studyIndex[id])
          .filter((st): st is AncillaryStudyCatalogItem => Boolean(st?.requiresFasting))
          .map((st) => st.name),
        ...customItems.filter((c) => c.requiresFasting).map((c) => c.name),
      ];

      await onSubmitOrder({
        ancillaryType: t,
        priority,
        studyIds,
        customStudies: customStudyNames,
        clinicalIndication: defaultIndication.trim() || undefined,
        observations: labNote.trim() || undefined,
        requestDetails: {
          fastingRequired: fastingNames.length > 0,
          ...(fastingNames.length > 0 ? { fastingStudyNames: fastingNames } : {}),
        },
      });
    }

    setSelectedByType({});
    setCustomByType({});
    setLabNote('');
    setSearch('');
  }

  const visibleSections = React.useMemo(() => {
    if (activeSection === 'ALL') return sections;
    return sections.filter((s) => s.section === activeSection);
  }, [sections, activeSection]);

  const isSearching = debouncedSearch.trim().length > 0;

  function renderStudyRow(st: AncillaryStudyCatalogItem) {
    const checked = currentSelectedIds.has(st.id);
    return (
      <label
        key={st.id}
        className={`flex cursor-pointer items-start gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
          checked
            ? 'border-teal-400 bg-teal-50/90 text-teal-950'
            : 'border-border bg-white hover:bg-muted/40'
        }`}
      >
        <input
          type="checkbox"
          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-teal-600"
          checked={checked}
          onChange={() => toggleStudy(st.id)}
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium leading-tight text-foreground">{st.name}</span>
            {st.requiresFasting ? (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                Ayuno obligatorio
              </span>
            ) : (
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                Sin ayuno
              </span>
            )}
          </div>
          {(st.specimen || st.preparation) ? (
            <p className="text-[10px] leading-snug text-muted-foreground">
              {st.specimen ? <strong>{st.specimen}</strong> : null}
              {st.specimen && st.preparation ? ' · ' : null}
              {st.preparation ?? ''}
            </p>
          ) : null}
        </div>
      </label>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3 rounded-lg border border-border bg-muted/15 p-3"
    >
      {/* Selector de tipo + prioridad */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {ANCILLARY_TYPES.map((t) => {
            const count = (selectedByType[t.id]?.length ?? 0) + (customByType[t.id]?.length ?? 0);
            const isAct = ancillaryType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setAncillaryType(t.id);
                  setSearch('');
                }}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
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

      {/* 1. EXÁMENES SUGERIDOS SEGÚN EL DIAGNÓSTICO CIE-10 */}
      {!isSearching ? (
        <div className="space-y-2 rounded-lg border border-teal-200 bg-teal-50/40 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#163F73]">
              <Sparkles className="h-3.5 w-3.5 text-teal-600" />
              Exámenes sugeridos según Diagnóstico CIE-10
            </span>
            {cieRecommendations.matchedLabels.length > 0 ? (
              <span className="text-[10px] font-medium text-teal-800">
                {cieRecommendations.matchedLabels.slice(0, 2).join(' · ')}
              </span>
            ) : null}
          </div>

          {diagnoses.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              Coloque primero un diagnóstico CIE-10 arriba para mostrar automáticamente los exámenes
              indicados para este caso, o busque cualquier prueba en el catálogo de abajo.
            </p>
          ) : recommendedStudies.length === 0 && recommendedPanels.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              No hay exámenes de <strong>{ANCILLARY_TYPES.find((t) => t.id === ancillaryType)?.label}</strong>{' '}
              asociados directamente a este CIE-10. Use el buscador o cambie de pestaña si necesita
              pedir otro estudio.
            </p>
          ) : (
            <div className="space-y-2">
              {recommendedPanels.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {recommendedPanels.map((panel) => {
                    const allChecked =
                      panel.studyIds.length > 0 &&
                      panel.studyIds.every((id) => currentSelectedIds.has(id));
                    return (
                      <button
                        key={panel.id}
                        type="button"
                        title={panel.description ?? panel.studyNames.join(', ')}
                        onClick={() => applyPanel(panel)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          allChecked
                            ? 'border-teal-600 bg-teal-600 text-white'
                            : 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        }`}
                      >
                        <CheckSquare className="h-3 w-3" />
                        Perfil: {panel.name}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {recommendedStudies.length > 0 ? (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {recommendedStudies.map((st) => renderStudyRow(st))}
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {/* 2. BUSCADOR DEL CATÁLOGO COMPLETO (PARA AGREGAR CUALQUIER OTRO EXAMEN) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label className="text-[11px] font-semibold text-foreground">
            Buscar y agregar otro examen del catálogo completo
          </Label>
          {!isSearching ? (
            <button
              type="button"
              onClick={() => setShowFullCatalog((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              {showFullCatalog ? (
                <>
                  Ocultar catálogo completo <ChevronUp className="h-3 w-3" />
                </>
              ) : (
                <>
                  Ver catálogo completo ({allStudiesInType.length}) <ChevronDown className="h-3 w-3" />
                </>
              )}
            </button>
          ) : null}
        </div>

        <SearchInput
          value={search}
          onChange={setSearch}
          loading={loading}
          placeholder="Buscar cualquier examen: hemograma, glucosa, orina, TSH, vitamina D, eco, rayos X..."
        />

        {(isSearching || showFullCatalog) ? (
          <div className="space-y-2">
            {/* Pestañas de secciones cuando explora el catálogo completo */}
            {sections.length > 1 && !isSearching ? (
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

            <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
              {visibleSections.map((sec) => (
                <div key={sec.section} className="rounded-md border border-border bg-background p-2">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {sec.sectionLabel}
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {sec.studies.map((st) => renderStudyRow(st))}
                  </div>
                </div>
              ))}
              {!loading && sections.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  Sin resultados en catálogo. Puede escribirlo manualmente abajo.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* 3. EXAMEN EN BLANCO / LIBRE (POR SI NO ESTÁ EN LA BASE DE DATOS) */}
      <div className="rounded-md border border-dashed border-border bg-white p-2">
        <Label className="text-[11px] font-semibold text-muted-foreground">
          ¿No encuentra el examen? Escríbalo manualmente:
        </Label>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <Input
            className="h-8 flex-1 min-w-[180px] text-xs"
            placeholder="Ej. Perfil inmunológico especial, Eco doppler brazo derecho..."
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustom();
              }
            }}
          />
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-foreground">
            <input
              type="checkbox"
              className="h-3.5 w-3.5 accent-amber-600"
              checked={customFasting}
              onChange={(e) => setCustomFasting(e.target.checked)}
            />
            Requiere ayuno
          </label>
          <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={handleAddCustom}>
            <Plus className="h-3.5 w-3.5" />
            Agregar
          </Button>
        </div>
      </div>

      {/* 4. RESUMEN DE EXÁMENES SELECCIONADOS (CON INDICACIÓN INDIVIDUAL DE AYUNO) */}
      {totalSelected > 0 ? (
        <div className="rounded-md border border-teal-300 bg-teal-50/60 p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-xs font-bold text-teal-900">
              Exámenes a solicitar ({totalSelected})
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedByType({});
                setCustomByType({});
              }}
              className="text-[11px] text-muted-foreground underline hover:text-foreground"
            >
              Quitar todos
            </button>
          </div>
          <ul className="space-y-1">
            {allSelectedItems.map(({ type, id, item }) => (
              <li
                key={`${type}-${id}`}
                className="flex items-center justify-between gap-2 rounded border border-border bg-white px-2 py-1 text-[11px]"
              >
                <div className="min-w-0 flex-1">
                  <span className="font-medium text-foreground">{item.name}</span>
                  <span className="ml-1.5">
                    {item.requiresFasting ? (
                      <Badge variant="warning" className="px-1 py-0 text-[9px]">
                        Ayuno
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-emerald-300 bg-emerald-50 px-1 py-0 text-[9px] text-emerald-800">
                        Sin ayuno
                      </Badge>
                    )}
                  </span>
                  {item.preparation ? (
                    <p className="text-[10px] text-muted-foreground">{item.preparation}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => toggleStudy(id, type)}
                  className="rounded p-0.5 text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Quitar"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
            {ANCILLARY_TYPES.flatMap((t) =>
              (customByType[t.id] ?? []).map((item, idx) => (
                <li
                  key={`${t.id}-c-${idx}`}
                  className="flex items-center justify-between gap-2 rounded border border-amber-300 bg-amber-50/70 px-2 py-1 text-[11px]"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-foreground">{item.name}</span>{' '}
                    {item.requiresFasting ? (
                      <Badge variant="warning" className="px-1 py-0 text-[9px]">
                        Ayuno
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="border-emerald-300 bg-emerald-50 px-1 py-0 text-[9px] text-emerald-800">
                        Sin ayuno
                      </Badge>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCustom(t.id, item.name)}
                    className="rounded p-0.5 text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              )),
            )}
          </ul>
        </div>
      ) : null}

      {/* 5. NOTA OPCIONAL BREVE (SIN CAMPOS TÉCNICOS CONFUSOS) */}
      <div>
        <Input
          className="h-8 bg-white text-xs"
          placeholder="Nota breve para laboratorio (opcional, ej. urgencia, lado derecho/izquierdo...)"
          value={labNote}
          onChange={(e) => setLabNote(e.target.value)}
        />
      </div>

      <Button
        type="submit"
        size="sm"
        className="w-full bg-[#0C2947] hover:bg-[#123D67]"
        disabled={busy || totalSelected === 0}
      >
        <FlaskConical className="h-4 w-4" />
        Enviar orden a Laboratorio ({totalSelected} examen{totalSelected === 1 ? '' : 'es'})
      </Button>
    </form>
  );
}
