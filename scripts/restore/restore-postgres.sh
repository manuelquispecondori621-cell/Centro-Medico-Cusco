#!/usr/bin/env bash
set -euo pipefail

BACKUP_FILE=""
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/docker/docker-compose.yml}"
ENV_FILE="${ENV_FILE:-.env}"
POSTGRES_SERVICE="${POSTGRES_SERVICE:-postgres}"
TARGET_DB=""
DATABASE_USER=""
DATABASE_URL=""
MODE="auto"
CONFIRMED="false"

while [ $# -gt 0 ]; do
  case "$1" in
    --backup-file) BACKUP_FILE="$2"; shift 2 ;;
    --compose-file) COMPOSE_FILE="$2"; shift 2 ;;
    --target-db) TARGET_DB="$2"; shift 2 ;;
    --database-url) DATABASE_URL="$2"; shift 2 ;;
    --mode) MODE="$2"; shift 2 ;;
    --confirm) CONFIRMED="true"; shift 1 ;;
    *)
      if [ -z "$BACKUP_FILE" ]; then
        BACKUP_FILE="$1"; shift 1
      else
        echo "Unknown argument: $1" >&2; exit 1
      fi
      ;;
  esac
done

if [ "$CONFIRMED" != "true" ]; then
  echo "[restore-postgres] ERROR: Pass --confirm explicitly to confirm overwriting target PostgreSQL data." >&2
  exit 1
fi

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "[restore-postgres] ERROR: Backup file not found: ${BACKUP_FILE}" >&2
  exit 1
fi

if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

TARGET_DB="${TARGET_DB:-${POSTGRES_DB:-clinica}}"
DATABASE_USER="${DATABASE_USER:-${POSTGRES_USER:-clinica}}"
DATABASE_URL="${DATABASE_URL:-${DATABASE_URL:-}}"

HASH_FILE="${BACKUP_FILE}.sha256"
if [ ! -f "$HASH_FILE" ]; then
  echo "[restore-postgres] ERROR: Missing SHA-256 sidecar file: ${HASH_FILE}" >&2
  exit 1
fi

EXPECTED_HASH="$(awk '{print $1}' "$HASH_FILE" | head -n 1 | tr '[:upper:]' '[:lower:]')"
if command -v sha256sum >/dev/null 2>&1; then
  ACTUAL_HASH="$(sha256sum "$BACKUP_FILE" | awk '{print $1}' | tr '[:upper:]' '[:lower:]')"
else
  ACTUAL_HASH="$(shasum -a 256 "$BACKUP_FILE" | awk '{print $1}' | tr '[:upper:]' '[:lower:]')"
fi

if [ "$EXPECTED_HASH" != "$ACTUAL_HASH" ]; then
  echo "[restore-postgres] ERROR: SHA-256 mismatch (expected ${EXPECTED_HASH}, got ${ACTUAL_HASH})." >&2
  exit 1
fi
echo "[restore-postgres] SHA-256 verified (${ACTUAL_HASH})."

if [[ "$BACKUP_FILE" == *.logical.json ]] || [ "$MODE" = "logical" ]; then
  pnpm exec tsx scripts/backup/pg-logical-backup.ts verify --in "$BACKUP_FILE"
  pnpm exec tsx scripts/backup/pg-logical-backup.ts restore --database-url "$DATABASE_URL" --in "$BACKUP_FILE"
  echo "[restore-postgres] Logical restore completed and verified."
  exit 0
fi

if [ "$MODE" = "auto" ]; then
  if command -v pg_restore >/dev/null 2>&1 && [ -n "$DATABASE_URL" ]; then
    MODE="native"
  elif command -v docker >/dev/null 2>&1 && [ -f "$COMPOSE_FILE" ]; then
    MODE="docker"
  else
    echo "[restore-postgres] ERROR: No restore driver available." >&2
    exit 1
  fi
fi

if [ "$MODE" = "native" ]; then
  pg_restore --list "$BACKUP_FILE" >/dev/null
  pg_restore --clean --if-exists --no-owner --no-privileges --disable-triggers --single-transaction --dbname="$DATABASE_URL" "$BACKUP_FILE"
elif [ "$MODE" = "docker" ]; then
  CONTAINER_TMP="/tmp/clinica_restore_$(date +%Y%m%d_%H%M%S).dump"
  trap 'docker compose -f "$COMPOSE_FILE" exec -T "$POSTGRES_SERVICE" rm -f "$CONTAINER_TMP" >/dev/null 2>&1 || true' EXIT
  docker compose -f "$COMPOSE_FILE" cp "$BACKUP_FILE" "${POSTGRES_SERVICE}:${CONTAINER_TMP}"
  docker compose -f "$COMPOSE_FILE" exec -T "$POSTGRES_SERVICE" pg_restore --list "$CONTAINER_TMP" >/dev/null
  docker compose -f "$COMPOSE_FILE" exec -T "$POSTGRES_SERVICE" \
    pg_restore -U "$DATABASE_USER" -d "$TARGET_DB" --clean --if-exists --no-owner --no-privileges --disable-triggers --single-transaction "$CONTAINER_TMP"
fi

echo "[restore-postgres] PostgreSQL restore completed successfully."
