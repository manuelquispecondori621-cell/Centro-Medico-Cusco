# Operación en Red Local (LAN), Health Checks y Respaldos

## 1. Requisitos del Servidor Local (On-Premise)

- Node.js LTS (`>= 22.x`)
- `pnpm` (`>= 10.x`)
- Docker Engine / Docker Desktop con Docker Compose v2 (en Windows requiere WSL 2 activo).
- IP fija en la red local de la clínica (ejemplo: `192.168.1.10`).

## 2. Arranque de Servicios Base (PostgreSQL + MinIO)

```powershell
Copy-Item .env.example .env
# Editar .env reemplazando credenciales CHANGE_ME_* y ajustando CORS_ORIGINS / NEXT_PUBLIC_API_URL a la IP LAN

docker compose up -d
docker compose ps
```

Los volúmenes nombrados `clinica_postgres_data` y `clinica_minio_data` garantizan persistencia entre reinicios y actualizaciones de contenedores.

## 3. Verificación de Salud (Health Checks)

- **Contenedores Docker**:
  - `clinica-postgres`: `pg_isready` cada 10s.
  - `clinica-minio`: `curl -f http://127.0.0.1:9000/minio/health/live` cada 10s.
- **Aplicación**:
  - API Liveness: `GET http://<IP_SERVIDOR>:4000/api/v1/health/live`
  - API Readiness (PostgreSQL + MinIO): `GET http://<IP_SERVIDOR>:4000/api/v1/health/ready`
  - Web Frontend: `GET http://<IP_SERVIDOR>:3000/api/health`
- **Script consolidado**:
  - Windows: `.\scripts\maintenance\check-health.ps1`
  - Linux: `./scripts/maintenance/check-health.sh`

## 4. Respaldos y Restauración

- **Respaldo de PostgreSQL** (genera `.dump` + checksum `.sha256` en `infrastructure/backups/postgres/`):
  - Windows: `.\scripts\backup\backup-postgres.ps1`
  - Linux: `./scripts/backup/backup-postgres.sh`
- **Respaldo de MinIO** (espejo de buckets privados en `infrastructure/backups/minio/`):
  - Windows: `.\scripts\backup\backup-minio.ps1`
  - Linux: `./scripts/backup/backup-minio.sh`
- **Restauración de PostgreSQL** (verifica integridad SHA-256 y exige confirmación explícita):
  - Windows: `.\scripts\restore\restore-postgres.ps1 -DumpFile <ruta.dump> -ConfirmRestore`
  - Linux: `./scripts/restore/restore-postgres.sh <ruta.dump> --confirm`
