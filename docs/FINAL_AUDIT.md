# Informe de Auditoría Técnica Integral (`FINAL_AUDIT.md`)

- **Proyecto:** Sistema de Gestión Clínica (`SistemaClinica`)
- **Fecha de auditoría:** 2026-12-13
- **Alcance:** Auditoría integral de código, seguridad, base de datos PostgreSQL 16, almacenamiento privado MinIO S3, módulos funcionales (21 pantallas), respaldos, simulación de recuperación ante desastres (DR) en entorno limpio y preparación para ejecución local/LAN.

---

## 1. Arquitectura real

El sistema implementa una arquitectura **monorepo pnpm** estrictamente desacoplada por capas:

```text
SistemaClinica/
├── apps/
│   ├── api/                 # Backend monolito modular NestJS 11 (puerto 4000, prefijo /api/v1)
│   └── web/                 # Frontend Next.js 16 App Router + Tailwind + shadcn/ui (puerto 3000)
├── packages/
│   ├── shared/              # Tipos de dominio, roles, permisos y contratos compartidos
│   ├── validations/         # Esquemas Zod de entorno y validación compartida
│   └── config/              # Configuraciones base de TypeScript y herramientas
├── prisma/
│   ├── schema.prisma        # Modelo relacional PostgreSQL 16 (52 tablas)
│   ├── migrations/          # 7 migraciones SQL versionadas (incluye GiST y triggers)
│   └── seed.ts              # Seed idempotente (RBAC, métodos de pago, CAJA-01, admin inicial)
├── infrastructure/docker/   # Docker Compose local (PG16 + MinIO) y perfil completo LAN
├── scripts/
│   ├── backup/              # Respaldos PG (pg_dump + logical MVCC), MinIO S3 y paquete unificado
│   └── restore/             # Restauración verificada PG, MinIO y paquete completo
└── tests/
    ├── architecture/        # Reglas arquitectónicas automatizadas (cero acceso DB/MinIO en web)
    ├── database/            # Verificación de migraciones, 52 tablas, FKs, GiST y triggers
    └── e2e/                 # Pruebas end-to-end Playwright en navegador Chrome real
```

**Invariantes arquitectónicas verificadas automáticamente:**

- El frontend (`apps/web`) **no importa** `@prisma/client`, `pg` ni `minio`, y nunca recibe credenciales ni URLs públicas de MinIO.
- Toda operación clínica, documental y financiera pasa exclusivamente por `apps/api` con autenticación de sesión stateful en PostgreSQL (`HttpOnly`), protección CSRF (`x-csrf-token`), control RBAC por permisos y políticas por recurso (`ResourcePolicyGuard`).
- No existe código PHP heredado ni lógica clínica simulada en el cliente.

---

## 2. Módulos implementados

### Backend (`apps/api` — 16 módulos NestJS)

1. **Auth, Sessions, Users, Roles & Permissions:** Login con Argon2id, bloqueo por fuerza bruta, rotación obligatoria de contraseña inicial, sesiones revocables en PostgreSQL, CSRF en mutaciones y auditoría de accesos (`AuditModule`).
2. **Patients:** Registro, búsqueda, identificador único (DNI/CE/Pasaporte), datos clínicos base, alergias y antecedentes.
3. **Specialties, Doctors & Schedules:** Catálogo de especialidades, médicos (CMP/RNE, código corto), horarios recurrentes, refrigerios, excepciones y feriados.
4. **Appointments & Agenda:** Cálculo real de disponibilidad, creación/modificación/cancelación con motivo, registro de llegada, cola de espera en tiempo real, historial inmutable de estados (`PROGRAMADA`, `EN_ESPERA`, `EN_CONSULTA`, `ATENDIDA`, `CANCELADA`, `NO_ASISTIO`), exclusión de doble reserva en concurrencia mediante constraint `EXCLUDE USING gist` en PostgreSQL y generación honesta de enlaces `wa.me` sin simular envío automático.
5. **Consultations (HCE) & Clinical Catalogs:** Pantalla del médico, notas SOAP, signos vitales con cálculo de IMC, catálogo CIE-10 importable con búsqueda por código/descripción, diagnósticos (presuntivo/definitivo/repetitivo), bloqueo de edición silenciosa al finalizar (reforzado con trigger SQL) y soporte de **addendas** y **rectificaciones** con autoría y trazabilidad.
6. **Prescriptions & Medications:** Catálogo de medicamentos importable desde Excel (`.xlsx`), emisión de recetas con **copia inmutable (snapshot)** de los datos del medicamento al momento de emitir y generación de **receta PDF profesional** con `pdfkit` almacenada en MinIO privado.
7. **Documents & MinIO Private Storage (`ObjectStoragePort` / `MinioStorageService`):** Carga con validación real de magic bytes y extensión (`PDF`, `JPG`, `JPEG`, `PNG`), límite configurable de tamaño, hash **SHA-256**, versionado inmutable, eliminación lógica, verificación de integridad en vivo (`GET /documents/:id/verify-integrity`) y descarga autorizada con cabeceras `Cache-Control: private, no-store` y `X-Content-Type-Options: nosniff`.
8. **Ancillary (Laboratorio e Imágenes):** Bandeja de órdenes (`LABORATORIO`, `ECOGRAFÍA`, `RADIOGRAFÍA`, `OTROS`), filtros, transición de estados, informes, observaciones, adjuntos múltiples en MinIO y consulta autorizada desde la Historia Clínica del paciente.
9. **Cash, Payments, Closures & 8 Real Reports:** Tarifario, obligaciones desacopladas de estado clínico, cobros por cita y ventas directas, pagos completos, parciales y **pagos combinados** (p. ej. S/ 60 Efectivo + S/ 40 Yape guardados como dos pagos independientes vinculados a la misma obligación), idempotencia ante reintentos, descuentos, devoluciones parciales/totales, anulaciones justificadas, apertura/movimientos/cierre de caja con arqueo y diferencias, liquidación de honorarios médicos, 8 reportes reales desde PostgreSQL con filtros por fecha y profesional, aritmética entera exacta en centavos (`BigInt`) + `NUMERIC(12,2)` (cero `float`) y triggers de inmutabilidad en pagos y turnos cerrados.
10. **System Config & Health:** Configuración institucional persistida en PostgreSQL y endpoints `/health/live` y `/health/ready`.

### Frontend (`apps/web` — 21 pantallas conectadas al backend real)

Todas las pantallas solicitadas están implementadas y conectadas a la API real con TanStack Query, TanStack Table, React Hook Form + Zod, FullCalendar y Recharts: Login, Dashboard, Recepción, Pacientes, Médicos, Especialidades, Horarios, Agenda, Cola de espera, Consultorio médico, Historia clínica, Diagnósticos, Recetas, Laboratorio, Imágenes, Documentos, Caja, Reportes, Usuarios, Roles y permisos, y Configuración.

---

## 3. Hallazgos encontrados y corregidos durante la auditoría

| Área                               | Hallazgo detectado                                                                                                                                                                                                      | Corrección aplicada                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Manejo de errores API**          | `HttpExceptionFilter` leía `record['error']` antes que `record['code']`, causando que códigos personalizados de dominio (p. ej. en `CashService`) cayeran a `HTTP_409`.                                                 | Actualizado [http-exception.filter.ts](file:///C:/Users/Usuario/Documents/SistemaClinica/apps/api/src/common/filters/http-exception.filter.ts) para priorizar `record['code']`.                                                                                                                                                                            |
| **Seguridad en cabeceras HTTP**    | `Content-Disposition` en descargas de documentos y recetas PDF no sanitizaba comillas ni saltos de línea; la ruta de PDF de recetas no incluía `Cache-Control: private, no-store` ni `X-Content-Type-Options: nosniff`. | Sanitización de nombres de archivo y endurecimiento de cabeceras en [documents.controller.ts](file:///C:/Users/Usuario/Documents/SistemaClinica/apps/api/src/modules/documents/documents.controller.ts) y [prescriptions.controller.ts](file:///C:/Users/Usuario/Documents/SistemaClinica/apps/api/src/modules/prescriptions/prescriptions.controller.ts). |
| **Acceso LAN desde frontend**      | Si `NEXT_PUBLIC_API_URL` apuntaba a `localhost`, clientes LAN que abrían `http://<IP-LAN>:3000` intentaban llamar a su propio `localhost:4000`.                                                                         | Actualizado [env.ts](file:///C:/Users/Usuario/Documents/SistemaClinica/apps/web/src/lib/env.ts) para resolver automáticamente `${protocol}//${host}:4000/api/v1` cuando el navegador accede por IP/hostname LAN.                                                                                                                                           |
| **Ejecución local Next.js**        | `output: 'standalone'` estaba forzado siempre en `next.config.ts`, generando advertencias al ejecutar `next start` localmente.                                                                                          | Hecho opt-in mediante `NEXT_BUILD_STANDALONE=true` en [next.config.ts](file:///C:/Users/Usuario/Documents/SistemaClinica/apps/web/next.config.ts) y activado en [web.Dockerfile](file:///C:/Users/Usuario/Documents/SistemaClinica/infrastructure/docker/web.Dockerfile).                                                                                  |
| **Docker LAN**                     | Faltaba `healthcheck` explícito del servicio `api` y variable `COOKIE_SECURE` configurable para LAN HTTP en `docker-compose.lan.yml`.                                                                                   | Añadidos en [docker-compose.lan.yml](file:///C:/Users/Usuario/Documents/SistemaClinica/infrastructure/docker/docker-compose.lan.yml).                                                                                                                                                                                                                      |
| **Scripts de respaldo PostgreSQL** | `backup-postgres.ps1` y `restore-postgres.ps1` redirigían binarios `pg_dump -Fc` a través de pipelines PowerShell (`Set-Content -Encoding Byte`), lo que corrompe archivos binarios en Windows PowerShell 5.1.          | Reescritos para usar `-f` nativo o `docker compose exec -f /tmp/...` + `docker compose cp`, con verificación obligatoria de `pg_restore --list` y `.sha256`, más motor lógico MVCC (`pg-logical-backup.ts`).                                                                                                                                               |
| **Scripts de respaldo MinIO**      | `backup-minio.ps1` solo respaldaba `clinica-documents-private` (omitiendo `clinica-attachments-private`), no generaba manifiesto SHA-256 y no existía script de restauración ni de paquete unificado.                   | Creado [minio-backup-cli.ts](file:///C:/Users/Usuario/Documents/SistemaClinica/scripts/backup/minio-backup-cli.ts) (respalda ambos buckets privados, genera `manifest.sha256.json` y re-verifica SHA-256 en vivo tras restaurar) y scripts `backup-minio`, `restore-minio`, `backup-full`, `verify-backup` y `restore-full` (`.ps1` y `.sh`).              |

---

## 4. Funcionalidades incompletas o fuera de alcance

1. **Facturación electrónica SUNAT (CPE / XML UBL / OSE):** El módulo de caja emite registros internos de pago, arqueos, cierres y reportes financieros exactos, pero **no** emite comprobantes electrónicos oficiales ante SUNAT.
2. **Envío automatizado de WhatsApp / SMS / Correo:** Las notificaciones de citas generan enlaces `wa.me` con mensaje prellenado para envío manual desde recepción; no existe integración con WhatsApp Business Cloud API ni servidor SMTP automatizado (y el sistema no simula envíos).
3. **Visor DICOM / PACS:** Los estudios de imágenes soportan informes estructurados y adjuntos privados `PDF`, `JPG`, `JPEG` y `PNG` con hash SHA-256; no incluye visor médico DICOM especializado.
4. **Firma digital criptográfica PKI (certificado digital / RENIEC):** Las recetas PDF muestran la identificación del médico (CMP/RNE) y una imagen de rúbrica cuando está configurada; no realiza firmado criptográfico X.509/PAdES.
5. **Autenticación multifactor (2FA/TOTP):** La seguridad actual usa Argon2id + sesiones stateful + CSRF + bloqueo por intentos fallidos, sin 2FA TOTP todavía.

---

## 5. Pruebas ejecutadas y resultados

Todas las pruebas listadas a continuación fueron **ejecutadas realmente** en este workspace mediante `pnpm verify:all` y `pnpm test:e2e`:

| Categoría                                  | Comando ejecutado                          | Alcance verificado                                                                                                                                                                                                                                                                                         | Resultado                  |
| ------------------------------------------ | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| **Formato**                                | `pnpm format:check`                        | Consistencia Prettier en `.ts`, `.tsx`, `.json`, `.md`                                                                                                                                                                                                                                                     | **APROBADO (exit 0)**      |
| **Lint**                                   | `pnpm lint`                                | ESLint en `apps/api`, `apps/web`, `packages/*`, `tests`, `scripts`, `prisma`                                                                                                                                                                                                                               | **APROBADO (exit 0)**      |
| **Typecheck**                              | `pnpm typecheck`                           | Compilación estricta TypeScript en todo el monorepo                                                                                                                                                                                                                                                        | **APROBADO (exit 0)**      |
| **Unitarias**                              | `pnpm test`                                | Seguridad de archivos (`file-inspector`), aritmética monetaria entera (`money.spec.ts`), utilidades                                                                                                                                                                                                        | **APROBADO (exit 0)**      |
| **Integración — Seguridad y Auth**         | `test/security-auth.integration.ts`        | Login, rotación obligatoria, bloqueo, sesiones, CSRF, RBAC, auditoría                                                                                                                                                                                                                                      | **APROBADO (exit 0)**      |
| **Integración — Maestros Clínicos**        | `test/clinical-master.integration.ts`      | Pacientes, médicos, especialidades, horarios, feriados                                                                                                                                                                                                                                                     | **APROBADO (exit 0)**      |
| **Integración — Agenda y Concurrencia**    | `test/appointments-agenda.integration.ts`  | Disponibilidad real, doble reserva concurrente (GiST), estados, cola de espera, enlaces `wa.me`                                                                                                                                                                                                            | **APROBADO (exit 0)**      |
| **Integración — Módulo Médico (HCE)**      | `test/medical-consultation.integration.ts` | SOAP, signos vitales/IMC, CIE-10, Excel medicamentos, recetas PDF + snapshot, inmutabilidad, addendas y rectificaciones                                                                                                                                                                                    | **APROBADO (exit 0)**      |
| **Integración — MinIO y Auxiliares**       | `test/storage-ancillary.integration.ts`    | Carga PDF/PNG/JPEG, rechazo de formatos/magic bytes, SHA-256, versionado, permisos, órdenes Lab/Imágenes                                                                                                                                                                                                   | **APROBADO (exit 0)**      |
| **Integración — Caja y Finanzas**          | `test/cash-finance.integration.ts`         | Caso obligatorio S/ 60 Efectivo + S/ 40 Yape, idempotencia, pagos parciales, devolución, anulación, cierre con diferencia, 8 reportes reales, honorarios y trigger `P0001`                                                                                                                                 | **APROBADO (exit 0)**      |
| **Integración — Simulación DR Clean-Room** | `test/backup-recovery.integration.ts`      | Entorno A (PG16 + S3 SDK real + App A) → Respaldo completo (52 tablas + MinIO SHA-256) → Detección de corrupción de 1 byte → Destrucción total de A → Restauración en Entorno B vacío → Verificación de login, HCE, descarga exacta v1/v2/PNG/Receta PDF, reportes financieros S/ 100.00 y trigger `P0001` | **APROBADO (exit 0)**      |
| **Arquitectura**                           | `pnpm test:architecture`                   | Aislamiento frontend (sin Prisma/PG/MinIO), variables `.env.example`, cero PHP                                                                                                                                                                                                                             | **APROBADO (exit 0)**      |
| **Base de datos SQL**                      | `pnpm test:db`                             | 7 migraciones, conteo exacto de 52 tablas, FKs, índices, GiST y triggers                                                                                                                                                                                                                                   | **APROBADO (exit 0)**      |
| **Build de producción**                    | `pnpm build`                               | Compilación de `@clinica/shared`, `@clinica/validations`, `apps/api` (NestJS) y `apps/web` (Next.js)                                                                                                                                                                                                       | **APROBADO (exit 0)**      |
| **E2E Navegador real**                     | `pnpm test:e2e`                            | 4 pruebas Playwright contra Google Chrome real + Next.js + NestJS + PostgreSQL (login/rotación, navegación de módulos, pacientes/agenda, cobro en caja)                                                                                                                                                    | **APROBADO (4/4, exit 0)** |

---

## 6. Vulnerabilidades o riesgos pendientes

1. **HTTP sin cifrar en LAN por defecto:** Si se opera con `http://<IP-LAN>:3000` y `COOKIE_SECURE=false` sin reverse proxy TLS, las credenciales y datos clínicos viajan sin cifrado de transporte dentro de la red local. **Mitigación requerida:** desplegar Nginx o Caddy con TLS/HTTPS interno y activar `COOKIE_SECURE=true`.
2. **Protección física y ACL de `.env` y respaldos:** Las credenciales de PostgreSQL y MinIO residen en `.env` y los respaldos contienen datos personales y clínicos sensibles. **Mitigación requerida:** restringir permisos NTFS/POSIX de `.env` y cifrar las copias externas (`backups/`) en reposo (p. ej. BitLocker / GPG / 7-Zip AES-256).
3. **Ausencia de 2FA para cuentas `ADMIN`:** Recomendado añadir TOTP antes de exponer cualquier administración fuera de una red estrictamente segmentada.
4. **Dependencia de rotación manual de secretos:** No hay bóveda dinámica de secretos (Vault); se requiere procedimiento operativo de rotación periódica.

---

## 7. Limitaciones del entorno auditado

Con total transparencia técnica:

- En la estación Windows donde se ejecutó esta auditoría **no estaban instalados** los binarios del sistema operativo `docker`, `pg_dump`, `pg_restore`, `psql` ni `mc` (`MinIO Client`).
- Por este motivo, todas las pruebas automatizadas de migraciones, concurrencia GiST, seguridad, finanzas, E2E y la simulación de recuperación ante desastres (`backup-recovery.integration.ts`) se ejecutaron contra el motor **PostgreSQL 16 real embebido (`@electric-sql/pglite` + `PGLiteSocketServer`)** y contra un servidor S3 HTTP real ejercitado con el SDK oficial **`minio@8.0.7`** y la clase `MinioStorageService` sin modificar.
- **Validación pendiente en el servidor destino:** Antes de entrar en operación real, el administrador debe ejecutar una prueba de humo de `.\scripts\backup\backup-full.ps1` y `.\scripts\restore\restore-full.ps1 -TargetDb clinica_dr_test -ConfirmRestore` directamente sobre el servidor que tenga Docker Desktop o PostgreSQL 16 nativo (`pg_dump`/`pg_restore`) y MinIO en ejecución.

---

## 8. Procedimiento de respaldo

1. **Nunca** copiar archivos en caliente del volumen de datos de PostgreSQL.
2. Ejecutar desde la raíz del repositorio:
   ```powershell
   .\scripts\backup\backup-full.ps1
   ```
   _(En Linux/macOS: `bash scripts/backup/backup-full.sh`.)_
3. Confirmar que el script finalice con el mensaje `Bundle verified OK (PostgreSQL + MinIO SHA-256 intact)`.
4. Copiar la carpeta resultante `backups\full\clinica_full_YYYYMMDD_HHMMSS` a un medio externo/offline siguiendo estrategia **3-2-1** (idealmente cifrado).

---

## 9. Procedimiento de recuperación

1. Levantar una instancia limpia de PostgreSQL 16 y MinIO (`pnpm infra:up`) y aplicar la verificación previa del paquete:
   ```powershell
   .\scripts\backup\verify-backup.ps1 -BundleDir "backups\full\clinica_full_YYYYMMDD_HHMMSS"
   ```
2. Ejecutar la restauración completa (o contra una base de prueba aislada con `-TargetDb`):
   ```powershell
   .\scripts\restore\restore-full.ps1 `
     -BundleDir "backups\full\clinica_full_YYYYMMDD_HHMMSS" `
     -ConfirmRestore
   ```
3. Iniciar backend y frontend y comprobar:
   - `GET /api/v1/health/ready` → PostgreSQL `up` y MinIO `up`.
   - Login con usuarios existentes.
   - Muestreo de documentos clínicos mediante `GET /api/v1/documents/:id/verify-integrity` (`intact: true`) y descarga de PDFs/imágenes.
   - Cuadre de reportes financieros (`/api/v1/cash/reports/daily-income` e `income-by-method`).

---

## 10. Dictamen y recomendaciones antes de producción

### Dictamen

- **Estado técnico:** **Apto para ejecución local y piloto controlado en red local (LAN)** sin errores críticos ni funcionalidades clínicas esenciales simuladas.
- **Cumplimiento normativo:** **NO se declara cumplimiento normativo legal** (p. ej. Ley N° 29733 de Protección de Datos Personales del Perú, NTS N° 139-MINSA/2018 de Gestión de la Historia Clínica, ni obligaciones tributarias SUNAT) ya que ello requiere una auditoría jurídica, clínica y administrativa formal independiente del código fuente.

### Recomendaciones obligatorias antes de producción clínica real

1. **Habilitar HTTPS/TLS en la LAN** mediante reverse proxy (Nginx/Caddy) y configurar `COOKIE_SECURE=true`.
2. **Validar `backup-full` y `restore-full` en el servidor físico destino** con Docker/PostgreSQL 16 nativo y programar backups diarios automatizados (Task Scheduler / cron) con copia externa cifrada y simulacro mensual de restauración.
3. **Endurecer el servidor host:** Firewall permitiendo solo puertos de acceso web/API, puertos `5432`, `9000` y `9001` restringidos a `127.0.0.1`, permisos estrictos en `.env` y rotación de contraseñas por defecto.
4. **Evaluar integración tributaria SUNAT** si la clínica requiere emitir boletas/facturas electrónicas desde el mismo sistema.
5. **Realizar validación legal/sanitaria** de políticas de retención de historias clínicas, consentimientos informados y respaldo de firmas antes de reemplazar registros oficiales en papel.
