# Sistema de Gestión Clínica (Local / Red Local LAN)

Sistema integral de gestión clínica diseñado para operación **local y en red local (LAN)** sin dependencias obligatorias de nube pública. Construido como un monorepo TypeScript con **NestJS 11**, **Next.js 16 (App Router)**, **PostgreSQL 16 (Prisma 6.19)** y almacenamiento privado compatible con S3 mediante **MinIO**.

---

## 1. Requisitos

| Componente                                       | Versión mínima recomendada                        | Uso                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Node.js**                                      | `>= 22.12.0`                                      | Ejecución del backend, frontend, scripts CLI y pruebas                                                         |
| **pnpm**                                         | `>= 10.x` (gestor del workspace: `pnpm@10.34.10`) | Instalación y orquestación del monorepo                                                                        |
| **Docker Desktop / Docker Engine + Compose v2**  | Docker Engine 24+ / Compose v2                    | Levantar PostgreSQL 16 (`btree_gist`) y MinIO local (o pila completa LAN)                                      |
| **PostgreSQL client tools** _(opcional en host)_ | `pg_dump` / `pg_restore` 16                       | Respaldos nativos fuera de Docker (alternativamente los scripts usan `docker compose exec` o modo lógico MVCC) |
| **Google Chrome** _(solo para E2E)_              | Estable reciente                                  | Ejecución de la suite Playwright E2E (`pnpm test:e2e`)                                                         |

---

## 2. Instalación

Desde la carpeta raíz del proyecto (`SistemaClinica`):

```powershell
# 1. Instalar dependencias del monorepo
pnpm install

# 2. Crear archivo de entorno local a partir de la plantilla
Copy-Item .env.example .env

# 3. Generar el cliente Prisma
pnpm db:generate
```

En Linux / macOS:

```bash
pnpm install
cp .env.example .env
pnpm db:generate
```

> **Importante:** Antes de iniciar en un entorno real de clínica, edite `.env` y cambie las contraseñas de PostgreSQL, MinIO y `SEED_ADMIN_INITIAL_PASSWORD` por secretos fuertes únicos.

---

## 3. Variables de entorno

Las variables principales definidas en `.env.example` y validadas con Zod al arranque del backend (`apps/api/src/config/env.validation.ts`) son:

| Grupo               | Variable                                  | Ejemplo / Valor por defecto                                            | Descripción                                                                                                                |
| ------------------- | ----------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **General**         | `NODE_ENV`                                | `development` / `production`                                           | Entorno de ejecución                                                                                                       |
| **General**         | `TZ`                                      | `America/Lima`                                                         | Zona horaria clínica y de reportes                                                                                         |
| **PostgreSQL**      | `POSTGRES_DB`                             | `clinica_db`                                                           | Nombre de la base de datos                                                                                                 |
| **PostgreSQL**      | `POSTGRES_USER`                           | `clinica_app`                                                          | Usuario de aplicación                                                                                                      |
| **PostgreSQL**      | `POSTGRES_PASSWORD`                       | _(secreto fuerte)_                                                     | Contraseña de PostgreSQL                                                                                                   |
| **PostgreSQL**      | `DATABASE_URL`                            | `postgresql://clinica_app:...@127.0.0.1:5432/clinica_db?schema=public` | Cadena de conexión Prisma/API                                                                                              |
| **API / Red**       | `API_HOST`                                | `0.0.0.0`                                                              | Interfaz de escucha del backend (`0.0.0.0` para LAN)                                                                       |
| **API / Red**       | `API_PORT`                                | `4000`                                                                 | Puerto HTTP del backend NestJS                                                                                             |
| **API / Red**       | `CORS_ORIGINS`                            | `http://localhost:3000,http://192.168.1.50:3000`                       | Lista CSV de orígenes web permitidos                                                                                       |
| **Seguridad**       | `COOKIE_SECURE`                           | `false` (HTTP LAN) / `true` (HTTPS)                                    | Bandera `Secure` en cookies de sesión HttpOnly                                                                             |
| **Seguridad**       | `COOKIE_SAME_SITE`                        | `lax`                                                                  | Política `SameSite` de cookies                                                                                             |
| **Seguridad**       | `SESSION_TTL_MINUTES`                     | `480`                                                                  | Duración máxima de sesión activa                                                                                           |
| **Seguridad**       | `MAX_UPLOAD_FILE_SIZE_MB`                 | `15`                                                                   | Límite configurable de carga documental (PDF/JPG/PNG)                                                                      |
| **Seed**            | `SEED_ADMIN_INITIAL_PASSWORD`             | _(secreto temporal)_                                                   | Contraseña inicial de `admin` (exige rotación al primer ingreso)                                                           |
| **MinIO (Privado)** | `MINIO_ENDPOINT`                          | `127.0.0.1` (host) / `minio` (Docker)                                  | Host interno de MinIO (nunca exponer al frontend)                                                                          |
| **MinIO (Privado)** | `MINIO_API_PORT`                          | `9000`                                                                 | Puerto S3 interno de MinIO                                                                                                 |
| **MinIO (Privado)** | `MINIO_USE_SSL`                           | `false`                                                                | TLS interno hacia MinIO                                                                                                    |
| **MinIO (Privado)** | `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` | _(secretos fuertes)_                                                   | Credenciales privadas de acceso S3 solo en backend                                                                         |
| **MinIO (Privado)** | `MINIO_BUCKET_DOCUMENTS`                  | `clinica-documents-private`                                            | Bucket privado de documentos clínicos y recetas                                                                            |
| **MinIO (Privado)** | `MINIO_BUCKET_ATTACHMENTS`                | `clinica-attachments-private`                                          | Bucket privado de adjuntos auxiliares                                                                                      |
| **Frontend**        | `NEXT_PUBLIC_API_URL`                     | `http://localhost:4000/api/v1`                                         | URL base del backend (si se omite o apunta a `localhost`, el cliente detecta automáticamente la IP LAN desde el navegador) |
| **Frontend**        | `NEXT_BUILD_STANDALONE`                   | `false` (`true` en Docker)                                             | Activa `output: 'standalone'` solo para imagen Docker                                                                      |

---

## 4. Docker

### Modo 1: Solo infraestructura local (PostgreSQL 16 + MinIO)

Ideal para desarrollo o ejecución nativa de Node.js en el servidor Windows/Linux:

```powershell
pnpm infra:up      # Levanta postgres, minio y minio-init (buckets privados)
pnpm infra:ps      # Verifica estado y healthchecks
pnpm infra:logs    # Consulta logs en tiempo real
pnpm infra:down    # Detiene contenedores (conserva volúmenes)
```

### Modo 2: Pila completa en Docker para red local (LAN)

Levanta PostgreSQL 16, MinIO privado, API NestJS (`4000`, con migraciones y seed idempotente automáticos al arrancar) y Web Next.js (`3000`) en contenedores:

```powershell
# Atajo recomendado
pnpm lan:up

# Equivalente directo con Docker Compose
docker compose --env-file .env -f docker-compose.yml -f infrastructure/docker/docker-compose.lan.yml up -d --build
```

---

## 5. Base de datos

- **Motor:** PostgreSQL 16 con extensión `btree_gist` (para exclusión de solapamiento de citas en concurrencia).
- **Esquema:** `prisma/schema.prisma` + 7 migraciones SQL versionadas en `prisma/migrations/`.
- **Integridad:** 52 tablas relacionales, llaves foráneas explícitas, índices compuestos, `NUMERIC(12,2)` (sin `float` en dinero), triggers SQL que bloquean modificaciones silenciosas en consultas finalizadas y eliminaciones/mutaciones en pagos y movimientos de cierres de caja cerrados (`SQLSTATE P0001`).
- **Zona horaria:** `America/Lima` (`UTC-5`).

---

## 6. Migraciones

Para aplicar las migraciones pendientes sobre PostgreSQL:

```powershell
pnpm db:migrate:deploy
```

Solo durante desarrollo de nuevos cambios de esquema:

```powershell
pnpm db:migrate:dev
```

---

## 7. Seed

El seed (`prisma/seed.ts`) es idempotente y crea:

- Roles base (`ADMIN`, `RECEPCION`, `MEDICO`, `LABORATORIO_IMAGENES`, `CAJERO`) y permisos granulares RBAC.
- Métodos de pago (`CASH`, `YAPE`, `PLIN`, `CARD_POS`, `BANK_TRANSFER`) y caja inicial (`CAJA-01`).
- Configuración institucional inicial.
- Usuario administrador inicial `admin` con bandera `mustChangePassword = true` (el sistema obliga a rotar la contraseña en el primer inicio de sesión).

Ejecución:

```powershell
pnpm db:seed
```

---

## 8. Inicio del backend

### Desarrollo (recarga automática)

```powershell
pnpm dev:api
```

### Ejecución local compilada (recomendada para operación local)

```powershell
pnpm --filter @clinica/api build
pnpm --filter @clinica/api start
```

Endpoints clave del backend (puerto `4000`):

- **API base:** `http://localhost:4000/api/v1`
- **Health (liveness):** `http://localhost:4000/api/v1/health/live`
- **Health (readiness PG + MinIO):** `http://localhost:4000/api/v1/health/ready`
- **Documentación OpenAPI / Swagger:** `http://localhost:4000/api/docs`

---

## 9. Inicio del frontend

### Desarrollo

```powershell
pnpm dev:web
```

### Ejecución local compilada (recomendada para operación local)

```powershell
pnpm --filter @clinica/web build
pnpm --filter @clinica/web start
```

Interfaz disponible en `http://localhost:3000`.

---

## 10. Acceso por red local (LAN)

Para que recepción, consultorios, laboratorio y caja accedan desde otras PCs o tablets de la red local (por ejemplo, si el servidor tiene la IP fija `192.168.1.50`):

1. Configure una **IP estática LAN** en el servidor (ej. `192.168.1.50`).
2. En `.env` configure:
   ```env
   API_HOST=0.0.0.0
   CORS_ORIGINS=http://localhost:3000,http://192.168.1.50:3000
   COOKIE_SECURE=false
   ```
   _(Si despliega proxy inverso HTTPS con Nginx/Caddy en la LAN —recomendado antes de producción—, configure `COOKIE_SECURE=true` y `CORS_ORIGINS=https://clinica.local`.)_
3. El frontend (`apps/web/src/lib/env.ts`) resuelve automáticamente `http://<IP-del-servidor>:4000/api/v1` cuando los usuarios abren `http://192.168.1.50:3000` en su navegador.
4. En el **Firewall de Windows / Linux**, permita tráfico entrante LAN **únicamente** en los puertos TCP `3000` (Web) y `4000` (API). Mantenga los puertos `5432` (PostgreSQL), `9000` y `9001` (MinIO) bloqueados hacia la red externa o vinculados solo a `127.0.0.1`.

---

## 11. Respaldo

> **REGLA CRÍTICA:** **NUNCA** copie directamente en caliente los archivos internos del volumen de datos de PostgreSQL (`/var/lib/postgresql/data`) mientras el motor está encendido. Utilice siempre los scripts oficiales basados en `pg_dump` (formato custom `-Fc` con verificación `pg_restore --list`) o snapshot lógico MVCC (`REPEATABLE READ READ ONLY`) junto con la copia S3 verificada de MinIO.

### Respaldo completo (PostgreSQL + todos los buckets privados de MinIO + verificación SHA-256)

Windows (PowerShell):

```powershell
# Crea paquete en backups\full\clinica_full_YYYYMMDD_HHMMSS y verifica todos los SHA-256
.\scripts\backup\backup-full.ps1
```

Linux / macOS (Bash):

```bash
bash scripts/backup/backup-full.sh
```

### Respaldos individuales y verificación

```powershell
# Solo PostgreSQL (Auto: pg_dump nativo -> Docker -> Logical MVCC)
.\scripts\backup\backup-postgres.ps1

# Solo MinIO (ambos buckets privados + manifest.sha256.json)
.\scripts\backup\backup-minio.ps1

# Verificar integridad de un paquete completo existente
.\scripts\backup\verify-backup.ps1 -BundleDir "backups\full\clinica_full_20261213_120000"
```

---

## 12. Restauración

Ningún respaldo debe considerarse válido hasta probar su restauración en un entorno o base de datos aislada. Todos los scripts de restauración exigen confirmación explícita (`-ConfirmRestore` / `--confirm`) y abortan automáticamente si detectan cualquier discrepancia SHA-256.

### Restauración completa (PostgreSQL + MinIO)

Windows (PowerShell):

```powershell
.\scripts\restore\restore-full.ps1 `
  -BundleDir "backups\full\clinica_full_20261213_120000" `
  -ConfirmRestore
```

Linux / macOS (Bash):

```bash
bash scripts/restore/restore-full.sh \
  --bundle-dir backups/full/clinica_full_20261213_120000 \
  --confirm
```

### Restauración individual (con soporte de base de datos de prueba aislada `-TargetDb`)

```powershell
# Restaurar PostgreSQL en una BD separada de prueba sin tocar producción
.\scripts\restore\restore-postgres.ps1 `
  -BackupFile "backups\postgres\clinica_pg_20261213_120000.dump" `
  -TargetDb "clinica_dr_test" `
  -ConfirmRestore

# Restaurar MinIO y re-verificar SHA-256 descargando cada objeto desde destino
.\scripts\restore\restore-minio.ps1 `
  -BackupDir "backups\minio\clinica_minio_20261213_120000" `
  -ConfirmRestore
```

---

## 13. Solución de problemas

- **No se guarda la sesión al ingresar desde otra PC en la LAN (HTTP sin TLS):** Verifique que `COOKIE_SECURE=false` esté configurado en `.env` cuando acceda por `http://` en red local, y que `CORS_ORIGINS` incluya exactamente `http://<IP-SERVIDOR>:3000`.
- **Error de CORS en el navegador:** Asegúrese de que la URL exacta de la barra del navegador (esquema + IP/host + puerto) figure en `CORS_ORIGINS` y reinicie el backend.
- **El usuario `admin` solicita cambio de contraseña al iniciar:** Es el comportamiento esperado de seguridad tras `pnpm db:seed`; defina una nueva contraseña de al menos 10 caracteres con mayúsculas, minúsculas, números y símbolo.
- **Cuenta bloqueada temporalmente (`423` / `401`):** Tras 5 intentos fallidos consecutivos, la cuenta se bloquea por seguridad; espere la ventana configurada (`AUTH_LOCKOUT_MINUTES`) o desbloquee desde administración.
- **`/api/v1/health/ready` reporta MinIO `degraded` o `down`:** Compruebe que el servicio `minio` esté activo (`pnpm infra:ps`) y que los buckets `clinica-documents-private` y `clinica-attachments-private` existan.
- **Puerto `3000` o `4000` ocupado:** Cierre el proceso anterior o ajuste `API_PORT` / `PORT` en `.env`.
- **Ejecución de pruebas automatizadas completas:**
  ```powershell
  pnpm verify:all   # Formato, ESLint, TypeScript, Unit, 7 Integration suites (PG16 + S3 + DR), Arquitectura, DB 52 tablas, Build API + Web
  pnpm test:e2e     # Suite Playwright E2E en Google Chrome real
  ```
