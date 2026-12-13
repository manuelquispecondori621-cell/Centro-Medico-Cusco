# Diagrama Entidad-Relación (Mermaid)

Este documento presenta el modelo entidad-relación completo de los **9 dominios** del sistema clínico ambulatorio (49 tablas de dominio + `system_metadata`).

## 1. Vista Integral de Trazabilidad Clínica, Documental y Financiera

```mermaid
erDiagram
  users ||--o| doctors : "perfil_medico"
  patients ||--o{ appointments : "reserva"
  doctors ||--o{ appointments : "atiende"
  specialties ||--o{ appointments : "especialidad"
  consulting_rooms ||--o{ appointments : "consultorio"

  appointments ||--o| consultations : "genera"
  appointments ||--o{ appointment_services : "servicios_citados"

  consultations ||--o{ consultation_notes : "notas"
  consultations ||--o{ vital_signs : "signos_vitales"
  consultations ||--o{ consultation_diagnoses : "diagnosticos"
  cie10_catalog ||--o{ consultation_diagnoses : "codigo_cie10"
  consultations ||--o{ prescriptions : "recetas"
  consultations ||--o{ ancillary_orders : "ordenes_auxiliares"

  ancillary_orders ||--o{ ancillary_order_items : "examenes"
  ancillary_orders ||--o{ ancillary_results : "resultados"
  services_catalog ||--o{ appointment_services : "tarifa_cita"
  services_catalog ||--o{ ancillary_order_items : "tarifa_examen"

  payments ||--o{ payment_allocations : "imputa"
  appointment_services ||--o{ payment_allocations : "cobrado_en"
  ancillary_order_items ||--o{ payment_allocations : "cobrado_en"
  doctor_settlements ||--o{ payment_allocations : "liquida"

  files ||--o{ file_versions : "versiones_minio"
  files ||--o{ documents : "archivo_fisico"
  documents ||--o{ document_relations : "vincula"
  patients ||--o{ document_relations : "docs_paciente"
  consultations ||--o{ document_relations : "docs_consulta"
  ancillary_orders ||--o{ document_relations : "docs_orden"
  ancillary_results ||--o{ document_relations : "docs_resultado"
  payments ||--o{ document_relations : "docs_pago"
```

## 2. Dominio 1 — Seguridad y Auditoría

```mermaid
erDiagram
  users ||--o{ user_roles : "tiene"
  roles ||--o{ user_roles : "asignado_a"
  roles ||--o{ role_permissions : "posee"
  permissions ||--o{ role_permissions : "concedido_en"
  users ||--o{ user_sessions : "abre"
  users ||--o{ audit_logs : "ejecuta"
  user_sessions ||--o{ audit_logs : "contexto_sesion"
```

## 3. Dominio 2 — Médicos, Horarios y Consultorios

```mermaid
erDiagram
  users ||--o| doctors : "identidad_usuario"
  files ||--o{ doctors : "firma_digital"
  doctors ||--o{ doctor_specialties : "especialidades"
  specialties ||--o{ doctor_specialties : "agrupa"
  doctors ||--o{ doctor_schedules : "horarios_regulares"
  specialties ||--o{ doctor_schedules : "especialidad"
  consulting_rooms ||--o{ doctor_schedules : "consultorio_asignado"
  doctors ||--o{ doctor_schedule_exceptions : "excepciones_bloqueos"
  consulting_rooms ||--o{ doctor_schedule_exceptions : "consultorio_afectado"
```

## 4. Dominio 3 — Pacientes

```mermaid
erDiagram
  patients ||--o{ patient_identifiers : "documentos_identidad"
  patients ||--o{ patient_allergies : "alergias"
  patients ||--o{ patient_medical_histories : "antecedentes"
  cie10_catalog ||--o{ patient_medical_histories : "codigo_cie10_opcional"
  patients ||--o{ patient_contacts : "contactos_emergencia"
```

## 5. Dominio 4 — Agenda y Cola de Espera

```mermaid
erDiagram
  patients ||--o{ appointments : "paciente"
  doctors ||--o{ appointments : "medico"
  specialties ||--o{ appointments : "especialidad"
  consulting_rooms ||--o{ appointments : "consultorio"
  appointments ||--o{ appointments : "reprogramada_desde"
  appointments ||--o{ appointment_status_history : "historial_estados"
  appointments ||--o| waiting_queue : "ticket_espera"
  appointments ||--o{ appointment_services : "servicios"
  services_catalog ||--o{ appointment_services : "catalogo"
  appointments ||--o{ appointment_reminders : "recordatorios"
```

## 6. Dominios 5 y 6 — Historia Clínica y Medicamentos

```mermaid
erDiagram
  clinical_templates ||--o{ consultations : "plantilla"
  appointments ||--o| consultations : "origen_cita"
  consultations ||--o{ consultation_notes : "notas_adendas"
  consultations ||--o{ vital_signs : "signos_vitales"
  consultations ||--o{ consultation_diagnoses : "diagnosticos"
  cie10_catalog ||--o{ consultation_diagnoses : "cie10"
  consultations ||--o{ prescriptions : "emite_receta"
  prescriptions ||--o{ prescription_items : "detalle_dci"
  medications ||--o{ prescription_items : "catalogo_medicamento"
  prescriptions ||--o{ prescription_documents : "pdf_receta"
  documents ||--o{ prescription_documents : "documento"
```

## 7. Dominios 7, 8 y 9 — Auxiliares, Caja y Documentos

```mermaid
erDiagram
  ancillary_orders ||--o{ ancillary_order_items : "items"
  ancillary_orders ||--o{ ancillary_order_status_history : "trazabilidad"
  ancillary_orders ||--o{ ancillary_results : "resultados"
  ancillary_order_items ||--o{ ancillary_results : "resultado_por_item"
  services_catalog ||--o{ ancillary_order_items : "servicio_auxiliar"

  cash_registers ||--o{ cash_closures : "turnos_arqueo"
  cash_closures ||--o{ payments : "pagos_turno"
  payment_methods ||--o{ payments : "medio_pago"
  payments ||--o{ payment_allocations : "imputaciones"
  payments ||--o{ cash_movements : "movimiento_caja"
  cash_closures ||--o{ cash_movements : "libro_caja"
  doctors ||--o{ doctor_settlements : "liquidacion_pen"
  doctor_settlements ||--o{ payment_allocations : "items_liquidados"

  files ||--o{ file_versions : "versiones"
  files ||--o{ documents : "objeto_minio"
  documents ||--o{ document_relations : "arco_exclusivo"
```
