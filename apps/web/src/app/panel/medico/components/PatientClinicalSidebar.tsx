'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  FlaskConical,
  History,
  Plus,
  ShieldAlert,
  UserRound,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { clinicalApi, type PatientClinicalHistoryResponse } from '@/lib/clinical-api';
import { cn } from '@/lib/utils';

interface PatientClinicalSidebarProps {
  history: PatientClinicalHistoryResponse;
  activeConsultationId?: string | null;
  onSelectConsultation: (consultationId: string) => void;
  onRefreshHistory: () => Promise<void>;
  onOpenPrescriptionPdf: (prescriptionId: string) => Promise<void>;
  onOpenDocument: (documentId: string) => Promise<void>;
}

const SEVERITY_STYLE: Record<string, string> = {
  LIFE_THREATENING: 'border-rose-500 bg-rose-100 text-rose-950 font-bold',
  SEVERE: 'border-rose-400 bg-rose-100 text-rose-900 font-semibold',
  MODERATE: 'border-amber-400 bg-amber-100 text-amber-950',
  MILD: 'border-amber-200 bg-amber-50 text-amber-900',
};

export function PatientClinicalSidebar({
  history,
  activeConsultationId,
  onSelectConsultation,
  onRefreshHistory,
  onOpenPrescriptionPdf,
  onOpenDocument,
}: PatientClinicalSidebarProps): React.JSX.Element {
  const [showAllergyForm, setShowAllergyForm] = React.useState(false);
  const [showAntecedentForm, setShowAntecedentForm] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [allergyForm, setAllergyForm] = React.useState({
    allergenType: 'MEDICATION',
    allergenName: '',
    severity: 'MODERATE',
    reactionDescription: '',
  });

  const [antForm, setAntForm] = React.useState({
    category: 'PATHOLOGICAL',
    conditionName: '',
    familyRelationship: '',
    diagnosedYear: '',
    notes: '',
  });

  async function handleAddAllergy(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const res = await clinicalApi.addPatientAllergy(history.patient.id, {
      allergenType: allergyForm.allergenType,
      allergenName: allergyForm.allergenName.trim(),
      severity: allergyForm.severity,
      ...(allergyForm.reactionDescription.trim()
        ? { reactionDescription: allergyForm.reactionDescription.trim() }
        : {}),
    });
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error ?? 'No se pudo registrar la alergia');
      return;
    }
    setAllergyForm({
      allergenType: 'MEDICATION',
      allergenName: '',
      severity: 'MODERATE',
      reactionDescription: '',
    });
    setShowAllergyForm(false);
    await onRefreshHistory();
  }

  async function handleAddAntecedent(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const res = await clinicalApi.addPatientMedicalHistory(history.patient.id, {
      category: antForm.category,
      conditionName: antForm.conditionName.trim(),
      ...(antForm.category === 'FAMILY' && antForm.familyRelationship.trim()
        ? { familyRelationship: antForm.familyRelationship.trim() }
        : {}),
      ...(antForm.diagnosedYear ? { diagnosedYear: Number(antForm.diagnosedYear) } : {}),
      ...(antForm.notes.trim() ? { notes: antForm.notes.trim() } : {}),
    });
    setSaving(false);
    if (!res.ok) {
      setFormError(res.error ?? 'No se pudo registrar el antecedente');
      return;
    }
    setAntForm({
      category: 'PATHOLOGICAL',
      conditionName: '',
      familyRelationship: '',
      diagnosedYear: '',
      notes: '',
    });
    setShowAntecedentForm(false);
    await onRefreshHistory();
  }

  const hasSevereAllergy = history.highlightedAllergies.some(
    (a) => a.severity === 'SEVERE' || a.severity === 'LIFE_THREATENING',
  );

  return (
    <div className="space-y-4">
      {/* Ficha resumida del paciente */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <UserRound className="h-4 w-4 text-primary" />
            {history.patient.fullName}
          </CardTitle>
          <CardDescription>
            HC: <strong>{history.patient.medicalRecordNumber}</strong> ·{' '}
            {history.patient.primaryIdentifier
              ? `${history.patient.primaryIdentifier.identifierType} ${history.patient.primaryIdentifier.identifierNumber}`
              : 'Sin doc.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5 text-xs">
          <Badge variant="outline">{history.patient.calculatedAge.label}</Badge>
          <Badge variant="outline">{history.patient.biologicalSex}</Badge>
          {history.patient.bloodType ? (
            <Badge variant="secondary">Grupo: {history.patient.bloodType}</Badge>
          ) : null}
        </CardContent>
      </Card>

      {formError ? <Alert variant="error">{formError}</Alert> : null}

      {/* ALERGIAS DESTACADAS */}
      <Card
        className={cn(
          history.highlightedAllergies.length > 0
            ? hasSevereAllergy
              ? 'border-2 border-rose-500 bg-rose-50/70'
              : 'border-amber-400 bg-amber-50/70'
            : 'border-emerald-300 bg-emerald-50/40',
        )}
      >
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle
              className={cn(
                'flex items-center gap-1.5 text-sm',
                history.highlightedAllergies.length > 0 ? 'text-rose-900' : 'text-emerald-900',
              )}
            >
              {hasSevereAllergy ? (
                <ShieldAlert className="h-4 w-4 text-rose-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              )}
              Alergias Destacadas ({history.highlightedAllergies.length})
            </CardTitle>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => setShowAllergyForm((p) => !p)}
            >
              <Plus className="h-3 w-3" />
              Agregar
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {history.highlightedAllergies.length === 0 ? (
            <p className="text-emerald-900">
              Sin alergias activas registradas en historia clínica.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {history.highlightedAllergies.map((a) => (
                <li
                  key={a.id}
                  className={cn(
                    'rounded-md border px-2.5 py-1.5',
                    SEVERITY_STYLE[a.severity] ?? 'border-amber-300 bg-amber-50',
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span>{a.allergenName}</span>
                    <span className="text-[10px] uppercase">{a.severity}</span>
                  </div>
                  {a.reactionDescription ? (
                    <p className="mt-0.5 text-[11px] font-normal opacity-90">
                      Reacción: {a.reactionDescription}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {showAllergyForm ? (
            <form
              onSubmit={(e) => void handleAddAllergy(e)}
              className="space-y-2 rounded-md border border-border bg-card p-2.5"
            >
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <Label className="text-[11px]">Tipo</Label>
                  <Select
                    value={allergyForm.allergenType}
                    onChange={(e) =>
                      setAllergyForm((s) => ({ ...s, allergenType: e.target.value }))
                    }
                  >
                    <option value="MEDICATION">Medicamento</option>
                    <option value="FOOD">Alimento</option>
                    <option value="ENVIRONMENTAL">Ambiental</option>
                    <option value="LATEX">Látex</option>
                    <option value="OTHER">Otro</option>
                  </Select>
                </div>
                <div>
                  <Label className="text-[11px]">Severidad</Label>
                  <Select
                    value={allergyForm.severity}
                    onChange={(e) => setAllergyForm((s) => ({ ...s, severity: e.target.value }))}
                  >
                    <option value="MILD">Leve</option>
                    <option value="MODERATE">Moderada</option>
                    <option value="SEVERE">Severa</option>
                    <option value="LIFE_THREATENING">Riesgo vital</option>
                  </Select>
                </div>
              </div>
              <Input
                placeholder="Alérgeno (ej. Penicilina)"
                required
                value={allergyForm.allergenName}
                onChange={(e) => setAllergyForm((s) => ({ ...s, allergenName: e.target.value }))}
              />
              <Input
                placeholder="Descripción de reacción"
                value={allergyForm.reactionDescription}
                onChange={(e) =>
                  setAllergyForm((s) => ({ ...s, reactionDescription: e.target.value }))
                }
              />
              <Button type="submit" size="sm" className="w-full" disabled={saving}>
                Guardar alergia
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>

      {/* ANTECEDENTES PERSONALES Y FAMILIARES */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-sm">Antecedentes</CardTitle>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => setShowAntecedentForm((p) => !p)}
            >
              <Plus className="h-3 w-3" />
              Agregar
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          <div>
            <p className="font-semibold text-muted-foreground">Personales</p>
            {history.antecedents.personal.length === 0 ? (
              <p className="text-muted-foreground">Sin antecedentes personales registrados.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {history.antecedents.personal.map((h) => (
                  <li key={h.id} className="rounded bg-muted/40 px-2 py-1">
                    <span className="font-medium text-foreground">{h.conditionName}</span>
                    {h.diagnosedYear ? ` (${h.diagnosedYear})` : ''}
                    <span className="ml-1 text-[10px] text-muted-foreground">[{h.category}]</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <p className="font-semibold text-muted-foreground">Familiares</p>
            {history.antecedents.family.length === 0 ? (
              <p className="text-muted-foreground">Sin antecedentes familiares registrados.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {history.antecedents.family.map((h) => (
                  <li key={h.id} className="rounded bg-muted/40 px-2 py-1">
                    <span className="font-medium text-foreground">{h.conditionName}</span>
                    {h.familyRelationship ? ` · ${h.familyRelationship}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {showAntecedentForm ? (
            <form
              onSubmit={(e) => void handleAddAntecedent(e)}
              className="space-y-2 rounded-md border border-border bg-muted/20 p-2.5"
            >
              <Select
                value={antForm.category}
                onChange={(e) => setAntForm((s) => ({ ...s, category: e.target.value }))}
              >
                <option value="PATHOLOGICAL">Patológico</option>
                <option value="SURGICAL">Quirúrgico</option>
                <option value="PHARMACOLOGICAL">Farmacológico</option>
                <option value="HABITS">Hábitos</option>
                <option value="FAMILY">Familiar</option>
                <option value="OTHER">Otro</option>
              </Select>
              <Input
                placeholder="Condición / antecedente"
                required
                value={antForm.conditionName}
                onChange={(e) => setAntForm((s) => ({ ...s, conditionName: e.target.value }))}
              />
              {antForm.category === 'FAMILY' ? (
                <Input
                  placeholder="Parentesco (ej. Madre)"
                  value={antForm.familyRelationship}
                  onChange={(e) =>
                    setAntForm((s) => ({ ...s, familyRelationship: e.target.value }))
                  }
                />
              ) : (
                <Input
                  type="number"
                  placeholder="Año diagnóstico (opcional)"
                  value={antForm.diagnosedYear}
                  onChange={(e) => setAntForm((s) => ({ ...s, diagnosedYear: e.target.value }))}
                />
              )}
              <Button type="submit" size="sm" className="w-full" disabled={saving}>
                Guardar antecedente
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>

      {/* RESULTADOS AUXILIARES AUTORIZADOS (LABORATORIO E IMÁGENES) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-sm">
            <FlaskConical className="h-4 w-4 text-primary" />
            Resultados Auxiliares Autorizados ({history.authorizedAncillaryResults?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {!history.authorizedAncillaryResults ||
          history.authorizedAncillaryResults.length === 0 ? (
            <p className="text-muted-foreground">
              Sin resultados autorizados de laboratorio o imágenes registrados.
            </p>
          ) : (
            history.authorizedAncillaryResults.map((res) => (
              <div
                key={res.id}
                className={`space-y-1.5 rounded-md border p-2.5 ${
                  res.isCriticalAbnormal
                    ? 'border-destructive/60 bg-destructive/5'
                    : 'border-border bg-muted/20'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <strong className="text-foreground">
                    {res.reportTitle ?? res.ancillaryOrder.requestedStudyName ?? res.resultCode}
                  </strong>
                  <div className="flex items-center gap-1">
                    {res.isCriticalAbnormal ? (
                      <Badge
                        variant="outline"
                        className="border-rose-300 bg-rose-100 text-[10px] text-rose-800"
                      >
                        CRÍTICO
                      </Badge>
                    ) : null}
                    <Badge variant="outline" className="text-[10px]">
                      {res.ancillaryOrder.ancillaryTypeLabel}
                    </Badge>
                  </div>
                </div>
                {res.reportContent ? (
                  <p className="whitespace-pre-wrap text-foreground">{res.reportContent}</p>
                ) : null}
                {res.observations ? (
                  <p className="text-[11px] text-muted-foreground">Obs: {res.observations}</p>
                ) : null}
                <p className="text-[10px] text-muted-foreground">
                  Autorizado: {new Date(res.authorizedAt).toLocaleDateString('es-PE')} · Resp:{' '}
                  {res.performedBy?.fullName ?? '-'}
                </p>
                {res.attachments.length > 0 ? (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {res.attachments.map((att) => (
                      <Button
                        key={att.id}
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[10px]"
                        onClick={() => void onOpenDocument(att.id)}
                      >
                        <Download className="h-3 w-3" />
                        {att.originalFilename}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* ATENCIONES ANTERIORES (HISTORIAL DEL PACIENTE) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-sm">
            <History className="h-4 w-4 text-primary" />
            Atenciones Anteriores ({history.previousConsultations.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {history.previousConsultations.length === 0 ? (
            <p className="text-muted-foreground">Sin atenciones médicas registradas aún.</p>
          ) : (
            history.previousConsultations.map((c) => {
              const isCurrent = c.id === activeConsultationId;
              return (
                <div
                  key={c.id}
                  className={cn(
                    'space-y-1.5 rounded-md border p-2.5',
                    isCurrent ? 'border-primary bg-primary/5' : 'border-border bg-card',
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      className="text-left font-semibold text-primary hover:underline"
                      onClick={() => onSelectConsultation(c.id)}
                    >
                      {c.appointment.date} · {c.specialty.name}
                    </button>
                    <Badge variant="outline" className="text-[10px]">
                      {c.status === 'SIGNED_CLOSED'
                        ? 'Firmada'
                        : c.status === 'AMENDED'
                          ? 'Enmendada'
                          : 'Borrador'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Dr(a). {c.doctor.fullName} · {c.consultationCode}
                  </p>
                  {c.chiefComplaint ? (
                    <p className="line-clamp-2 text-foreground">{c.chiefComplaint}</p>
                  ) : null}
                  {c.diagnoses.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {c.diagnoses.map((d) => (
                        <Badge key={d.id} variant="secondary" className="text-[10px]">
                          {d.code} ({d.diagnosisTypeLabel})
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  {c.prescriptions.length > 0 ? (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {c.prescriptions.map((rx) => (
                        <Button
                          key={rx.id}
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10px]"
                          onClick={() => void onOpenPrescriptionPdf(rx.id)}
                        >
                          <FileText className="h-3 w-3" />
                          PDF {rx.prescriptionNumber}
                        </Button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
