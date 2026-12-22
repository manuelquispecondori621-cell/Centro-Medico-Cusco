'use client';

import * as React from 'react';
import { Layers, Pill, Plus, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchInput } from '@/components/ui/search-input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  clinicalApi,
  type MedicationCatalogItem,
  type MedicationGroupRecord,
} from '@/lib/clinical-api';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';

export interface DraftRxItem {
  medicationId?: string;
  medicationName: string;
  commercialName: string;
  presentation: string;
  concentration: string;
  pharmaceuticalForm: string;
  dose: string;
  frequency: string;
  duration: string;
  administrationRoute: string;
  totalQuantity: string;
  quantityUnit: string;
  instructions: string;
}

export interface RxConsentState {
  acknowledged: boolean;
  givenBy: 'PATIENT' | 'REPRESENTATIVE';
  signerName: string;
  signerDocument: string;
  signerRelation: string;
  text: string;
  checklist: {
    explainedDiagnosis: boolean;
    explainedMedications: boolean;
    explainedWarningSigns: boolean;
    answeredQuestions: boolean;
  };
}

export const DEFAULT_CONSENT_TEXT =
  'Declaro que el médico tratante me explicó de manera clara y comprensible mi diagnóstico, el esquema terapéutico (dosis, horarios, vía y duración), posibles efectos adversos y signos de alarma, habiendo absuelto todas mis dudas. Me comprometo a seguir las indicaciones y acudir a control o emergencia ante signos de alarma.';

interface PrescriptionBuilderSectionProps {
  busy: boolean;
  patientFullName: string;
  patientDocument?: string;
  patientAllergies?: string[];
  suggestedGroupCodes?: string[];
  rxItems: DraftRxItem[];
  setRxItems: React.Dispatch<React.SetStateAction<DraftRxItem[]>>;
  rxValidUntil: string;
  setRxValidUntil: React.Dispatch<React.SetStateAction<string>>;
  rxGeneralIndications: string;
  setRxGeneralIndications: React.Dispatch<React.SetStateAction<string>>;
  consent: RxConsentState;
  setConsent: React.Dispatch<React.SetStateAction<RxConsentState>>;
  onEmitPrescription: (e: React.FormEvent) => Promise<void>;
}

const FREQ_PRESETS = ['Cada 6 horas', 'Cada 8 horas', 'Cada 12 horas', 'Cada 24 horas', 'Dosis única'];
const DUR_PRESETS = ['3 días', '5 días', '7 días', '10 días', '14 días', '30 días'];

export function PrescriptionBuilderSection({
  busy,
  patientFullName,
  patientDocument = '',
  patientAllergies = [],
  suggestedGroupCodes = [],
  rxItems,
  setRxItems,
  rxValidUntil,
  setRxValidUntil,
  rxGeneralIndications,
  setRxGeneralIndications,
  consent,
  setConsent,
  onEmitPrescription,
}: PrescriptionBuilderSectionProps): React.JSX.Element {
  // Buscador en vivo de medicamentos individuales
  const [medQuery, setMedQuery] = React.useState('');
  const debouncedMedQuery = useDebouncedValue(medQuery, 220);
  const [medResults, setMedResults] = React.useState<MedicationCatalogItem[]>([]);
  const [medLoading, setMedLoading] = React.useState(false);

  // Buscador en vivo de grupos terapéuticos (IRA, ITU, Gastritis, etc.)
  const [groupQuery, setGroupQuery] = React.useState('');
  const debouncedGroupQuery = useDebouncedValue(groupQuery, 220);
  const [groupPop, setGroupPop] = React.useState<'ALL' | 'ADULT' | 'PEDIATRIC'>('ALL');
  const [groups, setGroups] = React.useState<MedicationGroupRecord[]>([]);
  const [groupLoading, setGroupLoading] = React.useState(false);
  const [showGroups, setShowGroups] = React.useState(false);
  const [showConsentDetails, setShowConsentDetails] = React.useState(false);

  // Real-time Allergy <-> Medication DCI cross-check (patient safety!)
  const allergyConflicts = React.useMemo(() => {
    if (patientAllergies.length === 0 || rxItems.length === 0) return [];
    const normAllergies = patientAllergies.map((a) => a.trim().toLowerCase()).filter(Boolean);
    const hits: string[] = [];
    for (const item of rxItems) {
      const med = item.medicationName.trim().toLowerCase();
      if (!med) continue;
      for (const al of normAllergies) {
        if (med.includes(al) || al.includes(med)) {
          hits.push(`${item.medicationName} ↔ Alergia: ${al}`);
        }
      }
    }
    return hits;
  }, [patientAllergies, rxItems]);

  // Búsqueda en vivo de medicamentos (se dispara al empezar a escribir)
  React.useEffect(() => {
    const q = debouncedMedQuery.trim();
    if (!q) return;
    let active = true;
    void (async () => {
      setMedLoading(true);
      const res = await clinicalApi.searchMedications(q, 15);
      if (!active) return;
      setMedLoading(false);
      if (res.ok && res.data) {
        setMedResults(res.data.items);
      }
    })();
    return () => {
      active = false;
    };
  }, [debouncedMedQuery]);

  const visibleMedResults = medQuery.trim() ? medResults : [];

  // Búsqueda en vivo de grupos de medicamentos
  React.useEffect(() => {
    let active = true;
    void (async () => {
      setGroupLoading(true);
      const res = await clinicalApi.searchMedicationGroups(debouncedGroupQuery, groupPop);
      if (!active) return;
      setGroupLoading(false);
      if (res.ok && res.data) {
        setGroups(res.data.items);
      }
    })();
    return () => {
      active = false;
    };
  }, [debouncedGroupQuery, groupPop]);

  const [allergyOverrideConfirmed, setAllergyOverrideConfirmed] = React.useState(false);

  React.useEffect(() => {
    setAllergyOverrideConfirmed(false);
  }, [allergyConflicts.length]);

  function estimateTotalQuantity(
    dose: string,
    frequency: string,
    duration: string,
    quantityUnit: string,
    fallback: string,
  ): string {
    const unitNorm = quantityUnit.toLowerCase();
    if (/frasco|tubo|inhalador|spray|crema|gel|jarabe|susp|gotero|colirio/.test(unitNorm)) {
      return fallback;
    }
    const freqMatch = frequency.match(/cada\s+(\d+)\s*h/i);
    let dosesPerDay = 0;
    if (freqMatch) {
      const hours = Number(freqMatch[1]);
      if (hours > 0 && hours <= 24) dosesPerDay = 24 / hours;
    } else if (/una\s+vez|1\s+vez|diario|cada\s+24/i.test(frequency)) {
      dosesPerDay = 1;
    } else if (/dos\s+veces|2\s+veces/i.test(frequency)) {
      dosesPerDay = 2;
    } else if (/tres\s+veces|3\s+veces/i.test(frequency)) {
      dosesPerDay = 3;
    }
    const durMatch = duration.match(/(\d+)\s*d[ií]a/i);
    const days = durMatch ? Number(durMatch[1]) : /dosis\s+[uú]nica/i.test(duration) ? 0.0001 : 0;
    if (days === 0.0001) return '1';
    if (!dosesPerDay || !days) return fallback;
    const doseMatch = dose.match(/^(\d+(?:\.\d+)?)/);
    const perDose = doseMatch ? Number(doseMatch[1]) : 1;
    const total = Math.ceil(perDose * dosesPerDay * days);
    return total > 0 ? String(total) : fallback;
  }

  function addMedicationToRx(med: MedicationCatalogItem): void {
    setRxItems((prev) => {
      const exists = prev.some(
        (it) =>
          (med.id && it.medicationId === med.id) ||
          (it.medicationName.toLowerCase() === med.genericName.toLowerCase() &&
            it.concentration.toLowerCase() === med.concentration.toLowerCase()),
      );
      if (exists) return prev;
      const qtyUnit = med.pharmaceuticalForm.endsWith('a')
        ? `${med.pharmaceuticalForm}s`
        : med.pharmaceuticalForm;
      const defaultQty = /frasco|tubo|inhalador|spray|crema|gel|jarabe|susp|gotero|colirio/i.test(
        med.pharmaceuticalForm,
      )
        ? '1'
        : '15';
      return [
        ...prev,
        {
          medicationId: med.id,
          medicationName: med.genericName,
          commercialName: med.commercialName ?? '',
          presentation: med.presentation ?? '',
          concentration: med.concentration,
          pharmaceuticalForm: med.pharmaceuticalForm,
          dose: `1 ${med.pharmaceuticalForm.toLowerCase()}`,
          frequency: 'Cada 8 horas',
          duration: '5 días',
          administrationRoute: med.administrationRoute,
          totalQuantity: defaultQty,
          quantityUnit: qtyUnit,
          instructions: '',
        },
      ];
    });
    setMedQuery('');
    setMedResults([]);
  }

  function addGroupToRx(group: MedicationGroupRecord, includeOptional = false): void {
    const chosen = group.items.filter((it) => includeOptional || !it.isOptional);
    const toAdd: DraftRxItem[] = (chosen.length > 0 ? chosen : group.items).map((it) => ({
      medicationId: it.medicationId ?? undefined,
      medicationName: it.genericName,
      commercialName: it.commercialName ?? '',
      presentation: it.presentation ?? '',
      concentration: it.concentration,
      pharmaceuticalForm: it.pharmaceuticalForm,
      dose: it.dose,
      frequency: it.frequency,
      duration: it.duration,
      administrationRoute: it.administrationRoute,
      totalQuantity: String(it.totalQuantity),
      quantityUnit: it.quantityUnit,
      instructions: it.instructions ?? '',
    }));
    setRxItems((prev) => {
      const filtered = toAdd.filter(
        (cand) =>
          !prev.some(
            (ex) =>
              (cand.medicationId && ex.medicationId === cand.medicationId) ||
              (ex.medicationName.toLowerCase() === cand.medicationName.toLowerCase() &&
                ex.concentration.toLowerCase() === cand.concentration.toLowerCase()),
          ),
      );
      return [...prev, ...filtered];
    });
  }

  const suggestedCodeSet = new Set(suggestedGroupCodes);
  const sortedGroups = [...groups].sort((a, b) => {
    const aSug = suggestedCodeSet.has(a.code) ? 0 : 1;
    const bSug = suggestedCodeSet.has(b.code) ? 0 : 1;
    return aSug - bSug;
  });

  function updateChecklist(key: keyof RxConsentState['checklist'], val: boolean): void {
    setConsent((prev) => {
      const nextCl = { ...prev.checklist, [key]: val };
      const allChecked = Object.values(nextCl).every(Boolean);
      return { ...prev, checklist: nextCl, acknowledged: allChecked || prev.acknowledged };
    });
  }

  return (
    <form onSubmit={(e) => void onEmitPrescription(e)} className="space-y-4">
      {/* A. GRUPOS / ESQUEMAS DE MEDICAMENTOS (IRA, ITU, Gastritis, etc.) */}
      <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
            <Layers className="h-4 w-4" />
            Grupos / Esquemas de Medicamentos (IRA, ITU, Gastritis, Dolor, Pediatría...)
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 text-[11px]"
            onClick={() => setShowGroups((s) => !s)}
          >
            {showGroups ? 'Ocultar grupos' : 'Mostrar grupos'}
          </Button>
        </div>

        {showGroups ? (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <div className="min-w-[200px] flex-1">
                <SearchInput
                  value={groupQuery}
                  onChange={setGroupQuery}
                  loading={groupLoading}
                  placeholder="Buscar grupo terapéutico (ej. IRA, amigdalitis, ITU, gastritis, soroche)..."
                  className="h-8 bg-background text-xs"
                />
              </div>
              <Select
                className="h-8 w-36 bg-background text-xs"
                value={groupPop}
                onChange={(e) => setGroupPop(e.target.value as 'ALL' | 'ADULT' | 'PEDIATRIC')}
              >
                <option value="ALL">Todos</option>
                <option value="ADULT">Adultos</option>
                <option value="PEDIATRIC">Pediatría</option>
              </Select>
            </div>

            <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {sortedGroups.slice(0, 12).map((grp) => {
                const isSuggested = suggestedCodeSet.has(grp.code);
                const hasOptional = grp.items.some((i) => i.isOptional);
                return (
                  <div
                    key={grp.id}
                    className={`flex flex-col justify-between rounded-md border p-2 text-xs ${
                      isSuggested
                        ? 'border-amber-400 bg-amber-50/70'
                        : 'border-border bg-background'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        {isSuggested ? (
                          <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        ) : null}
                        <strong className="text-foreground">{grp.name}</strong>
                        <Badge variant="outline" className="ml-auto px-1 py-0 text-[9px]">
                          {grp.population === 'PEDIATRIC' ? 'Niño' : 'Adulto'}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {grp.items
                          .map(
                            (i) =>
                              `${i.genericName} ${i.concentration}${i.isOptional ? ' (opc.)' : ''}`,
                          )
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={isSuggested ? 'default' : 'outline'}
                        className="h-6 px-2 text-[11px]"
                        onClick={() => addGroupToRx(grp, false)}
                      >
                        <Plus className="h-3 w-3" />
                        Agregar esquema
                      </Button>
                      {hasOptional ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[11px]"
                          onClick={() => addGroupToRx(grp, true)}
                        >
                          + con opcionales
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* B. BUSCADOR EN VIVO DE MEDICAMENTOS INDIVIDUALES */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[240px] flex-1">
            <SearchInput
              value={medQuery}
              onChange={setMedQuery}
              loading={medLoading}
              placeholder="Buscar medicamento (empiece a escribir DCI, marca o concentración: amoxicilina, losartan, paracetamol)..."
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              setRxItems((prev) => [
                ...prev,
                {
                  medicationName: '',
                  commercialName: '',
                  presentation: '',
                  concentration: '',
                  pharmaceuticalForm: 'Tableta',
                  dose: '1 tableta',
                  frequency: 'Cada 8 horas',
                  duration: '5 días',
                  administrationRoute: 'Oral',
                  totalQuantity: '15',
                  quantityUnit: 'Tabletas',
                  instructions: '',
                },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Manual
          </Button>
        </div>

        {visibleMedResults.length > 0 ? (
          <ul className="max-h-44 divide-y divide-border overflow-y-auto rounded-md border border-border bg-background text-xs shadow-xs">
            {visibleMedResults.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-muted/70"
              >
                <div>
                  <strong>{m.genericName}</strong>{' '}
                  <span className="font-medium text-primary">{m.concentration}</span>
                  {m.commercialName ? (
                    <span className="text-muted-foreground"> ({m.commercialName})</span>
                  ) : null}
                  <span className="ml-1.5 text-[11px] text-muted-foreground">
                    · {m.pharmaceuticalForm} · {m.administrationRoute}
                    {m.presentation ? ` · ${m.presentation}` : ''}
                  </span>
                  {m.therapeuticClass ? (
                    <Badge variant="outline" className="ml-2 px-1 py-0 text-[9px]">
                      {m.therapeuticClass}
                    </Badge>
                  ) : null}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 shrink-0 text-[11px]"
                  onClick={() => addMedicationToRx(m)}
                >
                  Agregar
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {/* C. LISTA DE MEDICAMENTOS DE LA RECETA */}
      {rxItems.map((it, idx) => (
        <div
          key={idx}
          className="space-y-2 rounded-md border border-border bg-muted/20 p-2.5 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-primary">
              Medicamento #{idx + 1}
              {it.medicationName ? ` — ${it.medicationName} ${it.concentration}` : ''}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 w-6 p-0 text-rose-600"
              onClick={() => setRxItems((prev) => prev.filter((_, i) => i !== idx))}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Input
              required
              placeholder="Nombre DCI / Genérico *"
              value={it.medicationName}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, medicationName: e.target.value } : r)),
                )
              }
            />
            <Input
              placeholder="Nombre comercial (opcional)"
              value={it.commercialName}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, commercialName: e.target.value } : r)),
                )
              }
            />
            <Input
              placeholder="Concentración (ej. 500 mg)"
              value={it.concentration}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, concentration: e.target.value } : r)),
                )
              }
            />
            <Input
              placeholder="Forma farmacéutica (Tableta, Jarabe...)"
              value={it.pharmaceuticalForm}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) =>
                    i === idx ? { ...r, pharmaceuticalForm: e.target.value } : r,
                  ),
                )
              }
            />
            <Input
              placeholder="Presentación (Caja x 30)"
              value={it.presentation}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, presentation: e.target.value } : r)),
                )
              }
            />
            <Input
              required
              placeholder="Vía (Oral, Tópica, IM...) *"
              value={it.administrationRoute}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) =>
                    i === idx ? { ...r, administrationRoute: e.target.value } : r,
                  ),
                )
              }
            />
            <Input
              required
              placeholder="Dosis (ej. 1 tableta) *"
              value={it.dose}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, dose: e.target.value } : r)),
                )
              }
            />
            <div className="space-y-1">
              <Input
                required
                placeholder="Frecuencia (ej. Cada 8 horas) *"
                value={it.frequency}
                onChange={(e) =>
                  setRxItems((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, frequency: e.target.value } : r)),
                  )
                }
              />
              <div className="flex flex-wrap gap-1">
                {FREQ_PRESETS.map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    onClick={() =>
                      setRxItems((prev) =>
                        prev.map((r, i) =>
                          i === idx
                            ? {
                                ...r,
                                frequency: fp,
                                totalQuantity: estimateTotalQuantity(
                                  r.dose,
                                  fp,
                                  r.duration,
                                  r.quantityUnit,
                                  r.totalQuantity,
                                ),
                              }
                            : r,
                        ),
                      )
                    }
                    className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] hover:bg-muted"
                  >
                    {fp}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <Input
                required
                placeholder="Duración (ej. 7 días) *"
                value={it.duration}
                onChange={(e) =>
                  setRxItems((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, duration: e.target.value } : r)),
                  )
                }
              />
              <div className="flex flex-wrap gap-1">
                {DUR_PRESETS.map((dp) => (
                  <button
                    key={dp}
                    type="button"
                    onClick={() =>
                      setRxItems((prev) =>
                        prev.map((r, i) =>
                          i === idx
                            ? {
                                ...r,
                                duration: dp,
                                totalQuantity: estimateTotalQuantity(
                                  r.dose,
                                  r.frequency,
                                  dp,
                                  r.quantityUnit,
                                  r.totalQuantity,
                                ),
                              }
                            : r,
                        ),
                      )
                    }
                    className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px] hover:bg-muted"
                  >
                    {dp}
                  </button>
                ))}
              </div>
            </div>
            <Input
              required
              type="number"
              min="0.01"
              step="0.01"
              placeholder="Cantidad total *"
              value={it.totalQuantity}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, totalQuantity: e.target.value } : r)),
                )
              }
            />
            <Input
              required
              placeholder="Unidad (Tabletas, Frasco...) *"
              value={it.quantityUnit}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, quantityUnit: e.target.value } : r)),
                )
              }
            />
            <Input
              placeholder="Indicaciones específicas (ej. Con alimentos)"
              value={it.instructions}
              onChange={(e) =>
                setRxItems((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, instructions: e.target.value } : r)),
                )
              }
            />
          </div>
        </div>
      ))}

      {/* D. VIGENCIA (DIGEMID D.S. 014-2011-SA) E INDICACIONES GENERALES */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div>
          <Label className="text-xs">Vigencia DIGEMID</Label>
          <Input
            type="date"
            className="h-8 text-xs"
            value={rxValidUntil}
            onChange={(e) => setRxValidUntil(e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <Label className="text-xs">Indicaciones generales y signos de alarma</Label>
          <Input
            className="h-8 text-xs"
            placeholder="Hidratación, no automedicarse, acudir a emergencia ante signos de alarma..."
            value={rxGeneralIndications}
            onChange={(e) => setRxGeneralIndications(e.target.value)}
          />
        </div>
      </div>

      {/* ALERTA CRÍTICA: CRUCE ALERGIA <-> MEDICAMENTO */}
      {allergyConflicts.length > 0 ? (
        <div className="space-y-2 rounded-lg border-2 border-rose-500 bg-rose-50 p-2.5 text-xs text-rose-950">
          <p className="font-bold">⚠️ ALERTA DE ALERGIA DETECTADA EN RECETA:</p>
          <ul className="mt-1 list-disc pl-4">
            {allergyConflicts.map((c, idx) => (
              <li key={idx} className="font-semibold">
                {c}
              </li>
            ))}
          </ul>
          <label className="flex cursor-pointer items-center gap-2 border-t border-rose-300 pt-2 font-semibold text-rose-900">
            <input
              type="checkbox"
              className="h-4 w-4 accent-rose-600"
              checked={allergyOverrideConfirmed}
              onChange={(e) => setAllergyOverrideConfirmed(e.target.checked)}
            />
            Confirmo bajo criterio médico mantener este medicamento pese a la alerta de alergia
          </label>
        </div>
      ) : null}

      {/* E. CONFORMIDAD NTS 139 COMPACTA (divulgación progresiva) */}
      <div className="rounded-lg border border-emerald-300 bg-emerald-50/40 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-emerald-900">
            <input
              type="checkbox"
              className="h-4 w-4 accent-emerald-700"
              checked={consent.acknowledged}
              onChange={(e) => {
                const checked = e.target.checked;
                setConsent((prev) => ({
                  ...prev,
                  acknowledged: checked,
                  checklist: checked
                    ? {
                        explainedDiagnosis: true,
                        explainedMedications: true,
                        explainedWarningSigns: true,
                        answeredQuestions: true,
                      }
                    : prev.checklist,
                }));
              }}
            />
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            Paciente informado (Conformidad NTS 139)
          </label>
          <button
            type="button"
            onClick={() => setShowConsentDetails((v) => !v)}
            className="text-[11px] font-medium text-emerald-800 underline"
          >
            {showConsentDetails ? 'Ocultar detalle' : 'Firmante / Detalle'}
          </button>
        </div>

        {showConsentDetails ? (
          <div className="mt-2.5 space-y-2 border-t border-emerald-200 pt-2">
            <div className="grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-emerald-700"
                  checked={consent.checklist.explainedDiagnosis}
                  onChange={(e) => updateChecklist('explainedDiagnosis', e.target.checked)}
                />
                Explicó diagnóstico
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-emerald-700"
                  checked={consent.checklist.explainedMedications}
                  onChange={(e) => updateChecklist('explainedMedications', e.target.checked)}
                />
                Explicó dosis, vía y duración
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-emerald-700"
                  checked={consent.checklist.explainedWarningSigns}
                  onChange={(e) => updateChecklist('explainedWarningSigns', e.target.checked)}
                />
                Explicó signos de alarma
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5 accent-emerald-700"
                  checked={consent.checklist.answeredQuestions}
                  onChange={(e) => updateChecklist('answeredQuestions', e.target.checked)}
                />
                Absolvió dudas
              </label>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <Label className="text-[11px]">Firma la conformidad</Label>
                <Select
                  className="h-8 bg-background text-xs"
                  value={consent.givenBy}
                  onChange={(e) =>
                    setConsent((prev) => ({
                      ...prev,
                      givenBy: e.target.value as 'PATIENT' | 'REPRESENTATIVE',
                      signerName:
                        e.target.value === 'PATIENT' ? patientFullName : prev.signerName,
                      signerDocument:
                        e.target.value === 'PATIENT' ? patientDocument : prev.signerDocument,
                    }))
                  }
                >
                  <option value="PATIENT">El propio paciente</option>
                  <option value="REPRESENTATIVE">Familiar / Apoderado / Padre</option>
                </Select>
              </div>
              {consent.givenBy === 'REPRESENTATIVE' ? (
                <div>
                  <Label className="text-[11px]">Nombre del responsable</Label>
                  <Input
                    className="h-8 bg-background text-xs"
                    placeholder="Nombre completo"
                    value={consent.signerName}
                    onChange={(e) =>
                      setConsent((prev) => ({ ...prev, signerName: e.target.value }))
                    }
                  />
                </div>
              ) : null}
            </div>
            {consent.givenBy === 'REPRESENTATIVE' ? (
              <div className="grid grid-cols-2 gap-1.5">
                <Input
                  className="h-8 bg-background text-xs"
                  placeholder="DNI / Doc"
                  value={consent.signerDocument}
                  onChange={(e) =>
                    setConsent((prev) => ({ ...prev, signerDocument: e.target.value }))
                  }
                />
                <Input
                  className="h-8 bg-background text-xs"
                  placeholder="Parentesco (Madre, Hijo...)"
                  value={consent.signerRelation}
                  onChange={(e) =>
                    setConsent((prev) => ({ ...prev, signerRelation: e.target.value }))
                  }
                />
              </div>
            ) : null}
            <Textarea
              rows={2}
              className="bg-background text-xs"
              value={consent.text}
              onChange={(e) => setConsent((prev) => ({ ...prev, text: e.target.value }))}
            />
          </div>
        ) : null}
      </div>

      <Button
        type="submit"
        size="sm"
        className="w-full bg-[#0C2947] hover:bg-[#123D67]"
        disabled={
          busy || rxItems.length === 0 || (allergyConflicts.length > 0 && !allergyOverrideConfirmed)
        }
      >
        <Pill className="h-4 w-4" />
        Emitir Receta DCI y Generar PDF ({rxItems.length})
      </Button>
    </form>
  );
}
