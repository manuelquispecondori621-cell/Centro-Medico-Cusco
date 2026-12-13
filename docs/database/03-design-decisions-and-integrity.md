# Decisiones de Diseño, Integridad y Protección de Agenda

## 1. Relaciones de Extremo a Extremo (Pacientes, Consultas, Órdenes, Resultados, Documentos y Pagos)

El esquema está diseñado para mantener trazabilidad bidireccional completa sin duplicar información:

1. **Paciente -> Cita -> Consulta**:
   - `patients` concentra la identidad clínica y el número único de historia clínica (`medical_record_number`). Los documentos de identidad (DNI, Carnet de Extranjería, Pasaporte, etc.) se normalizan en `patient_identifiers` para soportar cambios/actualizaciones sin duplicar pacientes.
   - Una cita (`appointments`) se vincula opcionalmente 1-a-1 con una consulta (`consultations.appointment_id UNIQUE`), permitiendo distinguir citas canceladas o no asistidas de atenciones clínicas efectivas.
2. **Consulta -> Recetas y Órdenes Auxiliares -> Resultados**:
   - `prescriptions` depende obligatoriamente de `consultations`, mientras que `ancillary_orders.consultation_id` es nullable para soportar tanto órdenes emitidas durante consulta como órdenes ambulatorias directas de laboratorio/imágenes.
   - Tanto `appointment_services` como `ancillary_order_items` referencian un único catálogo maestro `services_catalog`, evitando duplicar nombres, códigos o tarifas en PEN.
   - `ancillary_results` se vincula a `ancillary_orders` y opcionalmente al ítem exacto `ancillary_order_items`.
3. **Documentos y Archivos Privados MinIO (`files` -> `file_versions` -> `documents` -> `document_relations`)**:
   - La ubicación física en MinIO (`storage_bucket`, `storage_object_key`, `checksum_sha256`) vive únicamente en `files` y su historial inmutable `file_versions`.
   - `documents` registra el documento clínico lógico y `document_relations` lo conecta con pacientes, citas, consultas, recetas, órdenes auxiliares, resultados o pagos mediante un **Arco Exclusivo** validado por PostgreSQL (`document_relations_exclusive_target_chk`), garantizando 100% de integridad referencial (sin punteros polimórficos huérfanos).
4. **Pagos, Imputaciones y Liquidaciones Médicas (`payments` -> `payment_allocations` -> `doctor_settlements`)**:
   - `payments` registra el cobro en `PEN` dentro de un turno de caja abierto (`cash_closures`).
   - `payment_allocations` distribuye el pago hacia `appointment_services` y/o `ancillary_order_items`, registrando el médico ejecutor (`performing_doctor_id`), el honorario calculado (`doctor_fee_amount_pen`) y su posterior enlace a `doctor_settlements`.

---

## 2. Arquitectura Anti-Doble Reserva y Concurrencia en Agenda (PostgreSQL)

Prisma no soporta declarativamente restricciones `EXCLUDE USING gist` ni triggers PL/pgSQL. Por ello, la migración personalizada [20261213001600_postgresql_agenda_exclusion_and_integrity/migration.sql](file:///C:/Users/Usuario/Documents/SistemaClinica/prisma/migrations/20261213001600_postgresql_agenda_exclusion_and_integrity/migration.sql) implementa cuatro capas de defensa a nivel del motor PostgreSQL:

1. **Restricción de exclusión GiST por médico (`appointments_no_overlapping_doctor_slot_excl`)**:
   - Usa la extensión `btree_gist` con `("doctor_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&)` filtrada por `WHERE ("deleted_at" IS NULL AND "status" NOT IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED'))`.
   - El intervalo semiabierto `'[)'` permite citas contiguas (`09:00-09:20` y `09:20-09:40`) y bloquea atómicamente cualquier superposición, incluso bajo transacciones concurrentes simultáneas (error SQLSTATE `23P01`).
   - Cancelar, marcar `NO_SHOW`, reprogramar o eliminar lógicamente una cita libera automáticamente el horario sin borrar el historial.
2. **Restricción de exclusión GiST por consultorio (`appointments_no_overlapping_room_slot_excl`)**:
   - Impide que dos médicos distintos reserven simultáneamente el mismo consultorio físico (`consulting_room_id`).
3. **Triggers transaccionales con bloqueo consultivo (`pg_advisory_xact_lock`) para excepciones de horario**:
   - `trg_appointments_check_schedule_exceptions` y `trg_schedule_exceptions_check_appointments` adquieren el mismo `pg_advisory_xact_lock(hashtext(NEW.doctor_id::text))` dentro de la transacción.
   - Esto elimina condiciones de carrera entre un recepcionista agendando una cita y dirección médica registrando un bloqueo (`BLOCKED`, `VACATION`, `MEDICAL_LEAVE`) para el mismo médico en el mismo instante.
4. **Control de concurrencia optimista (`appointments.version`)**:
   - Permite a la capa de aplicación detectar actualizaciones simultáneas sobre una misma cita.

---

## 3. Otras Restricciones Críticas de Integridad

- **Una sola caja abierta por registradora (`cash_closures_one_open_per_register_idx`)**: índice único parcial `WHERE (status = 'OPEN')`.
- **Un solo documento de identidad principal activo por paciente (`patient_identifiers_one_primary_per_patient_idx`)**: índice único parcial `WHERE (is_primary = true AND deleted_at IS NULL)`.
- **Arco exclusivo en `document_relations`**: `num_nonnulls(...) = 1` emparejado exactamente con `target_type`.
- **Validaciones monetarias y de rango (`CHECK`)**: montos `>= 0`, `currency = 'PEN'`, `doctor_fee_amount_pen <= allocated_amount_pen`, `default_doctor_fee_pct BETWEEN 0 AND 100`, `day_of_week BETWEEN 1 AND 7`, `end_time > start_time`, `ends_at > starts_at`, `pain_scale_score BETWEEN 0 AND 10`.
- **No duplicación de datos**: `doctors` no duplica nombre ni correo del usuario (`user_id UNIQUE`); `documents` no duplica rutas MinIO (`file_id`).

---

## 4. Política sobre Catálogos Oficiales y Seed Inicial

- `cie10_catalog` y `medications` se crean con estructura completa lista para importación oficial (MINSA/OMS y DIGEMID/PNUME), pero permanecen **vacías** en `prisma/seed.ts`.
- El seed inicial ([prisma/seed.ts](file:///C:/Users/Usuario/Documents/SistemaClinica/prisma/seed.ts)) es 100% idempotente y carga únicamente metadatos técnicos, roles, permisos, usuario administrador inicial (`must_change_password = true`), métodos de pago base y `CAJA-01`.
