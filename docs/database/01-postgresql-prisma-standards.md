# Estándares de Base de Datos y Convenciones — PostgreSQL 16 y Prisma ORM

## 1. Motor, Extensiones y Política de Persistencia

- **Motor exclusivo**: PostgreSQL 16 (`postgres:16-alpine` con volumen persistente `clinica_postgres_data`). SQLite está estrictamente prohibido.
- **Extensiones habilitadas**:
  - `uuid-ossp` y `pgcrypto` (claves UUID y funciones criptográficas).
  - `citext` (disponible para comparaciones insensibles a mayúsculas).
  - `btree_gist` (obligatoria para restricciones de exclusión GiST anti-doble reserva en `appointments`).
- **Propiedad exclusiva**: únicamente `@clinica/api` accede a PostgreSQL vía Prisma ORM. El frontend (`@clinica/web`) nunca se conecta directamente a la base de datos.

## 2. Convenciones de Nombres

| Elemento                      | Convención                               | Ejemplo                                        |
| :---------------------------- | :--------------------------------------- | :--------------------------------------------- |
| Modelos Prisma                | `PascalCase` singular                    | `AncillaryOrder`, `CashClosure`                |
| Campos Prisma                 | `camelCase`                              | `createdByUserId`, `totalAmountPen`            |
| Tablas físicas PostgreSQL     | `snake_case` plural (`@@map`)            | `ancillary_orders`, `cash_closures`            |
| Columnas físicas PostgreSQL   | `snake_case` (`@map`)                    | `created_by_user_id`, `total_amount_pen`       |
| Enums PostgreSQL              | `snake_case` (`@@map`)                   | `appointment_status`, `diagnosis_type`         |
| Claves primarias              | `id UUID` (`@db.Uuid`, `DEFAULT uuid()`) | `patients.id`                                  |
| Claves foráneas               | `<entidad>_id` o `<rol>_user_id`         | `patient_id`, `ordered_by_doctor_id`           |
| Restricciones CHECK / EXCLUDE | `<table>_<rule>_chk` / `_excl`           | `appointments_no_overlapping_doctor_slot_excl` |

## 3. Estándares Temporales, Monetarios y de Auditoría

1. **Zona horaria (`America/Lima`)**:
   - Todo instante de fecha y hora usa `TIMESTAMPTZ(6)` (`@db.Timestamptz(6)`), almacenado internamente en UTC por PostgreSQL y presentado/interpretado en la zona horaria de sesión `America/Lima` (`UTC-05:00`).
   - Fechas calendario puras (ej. `birth_date`, `period_start`, `queue_date`) usan `DATE`.
   - Horarios recurrentes diarios (`doctor_schedules`) usan `TIME(0)`.
2. **Importes monetarios (`PEN`)**:
   - Todo monto monetario usa `DECIMAL(12, 2)` (`@db.Decimal(12, 2)`), nunca `FLOAT`/`DOUBLE`.
   - Columna `currency CHAR(3) DEFAULT 'PEN'` protegida por restricción `CHECK (currency = 'PEN')`.
3. **Eliminación lógica vs. Historial inmutable**:
   - Maestros y entidades clínicas principales usan eliminación lógica mediante `deleted_at TIMESTAMPTZ(6)` y `is_active BOOLEAN`, preservando trazabilidad legal (NTS N° 139-MINSA).
   - Tablas de auditoría e historial (`audit_logs`, `appointment_status_history`, `ancillary_order_status_history`, `file_versions`, `cash_movements`) son **inmutables (append-only)** sin `deleted_at`.
4. **Integridad referencial**:
   - Todas las claves foráneas clínicas y financieras usan `ON DELETE RESTRICT` para impedir borrados en cascada accidentales.
5. **Usuarios responsables**:
   - Todas las tablas transaccionales y maestras registran `created_by_user_id` / `updated_by_user_id` (y actores específicos como `cashier_user_id`, `recorded_by_user_id`, `signed_by_doctor_id`, `cancelled_by_user_id`).
