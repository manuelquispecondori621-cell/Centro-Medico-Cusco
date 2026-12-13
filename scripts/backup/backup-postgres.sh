#!/usr/bin/env bash
set -euo pipefail

OUTPUT_DIR="${OUTPUT_DIR:-backups/postgres}"
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/docker/docker-compose.yml}"
ENV_FILE="${ENV_FILE:-.env}"
POSTGRES_SERVICE="${POSTGRES_SERVICE:-postgres}"
MODE="${MODE:-auto}"

if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

DATABASE_NAME="${POSTGRES_DB:-clinica}"
DATABASE_USER="${POSTGRES_USER:-clinica}"
DATABASE_URL="${DATABASE_URL:-}"

while [ $# -gt 0 ]; do
  case "$1" in
    --output-dir) OUTPUT_DIR="$2"; shift 2 ;;
    --compose-file) COMPOSE_FILE="$2"; shift 2 ;;
    --mode) MODE="$2"; shift 2 ;;
    --database-url) DATABASE_URL="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

mkdir -p "$OUTPUT_DIR"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

if [ "$MODE" = "auto" ]; then
  if command -v pg_dump >/dev/null 2>&1 && [ -n "$DATABASE_URL" ]; then
    MODE="native"
  elif command -v docker >/dev/null 2>&1 && [ -f "$COMPOSE_FILE" ]; then
    MODE="docker"
  elif [ -n "$DATABASE_URL" ]; then
    MODE="logical"
  else
    echo "[backup-postgres] ERROR: No backup driver available (pg_dump, docker compose, or DATABASE_URL)." >&2
    exit 1
  fi
fi

if [ "$MODE" = "logical" ]; then
  OUT_FILE="${OUTPUT_DIR}/clinica_pg_${TIMESTAMP}.logical.json"
  echo "[backup-postgres] Running logical MVCC snapshot -> ${OUT_FILE}"
  pnpm exec tsx scripts/backup/pg-logical-backup.ts backup --database-url "$DATABASE_URL" --out "$OUT_FILE"
  pnpm exec tsx scripts/backup/pg-logical-backup.ts verify --in "$OUT_FILE"
  echo "[backup-postgres] Logical backup verified: ${OUT_FILE}"
  exit 0
fi

DUMP_FILE="${OUTPUT_DIR}/clinica_pg_${TIMESTAMP}.dump"
HASH_FILE="${DUMP_FILE}.sha256"

if [ "$MODE" = "native" ]; then
  echo "[backup-postgres] Running native pg_dump -> ${DUMP_FILE}"
  pg_dump --format=custom --no-owner --no-privileges --file="$DUMP_FILE" "$DATABASE_URL"
  if command -v pg_restore >/dev/null 2>&1; then
    pg_restore --list "$DUMP_FILE" >/dev/null
  fi
elif [ "$MODE" = "docker" ]; then
  CONTAINER_TMP="/tmp/clinica_pg_${TIMESTAMP}.dump"
  trap 'docker compose -f "$COMPOSE_FILE" exec -T "$POSTGRES_SERVICE" rm -f "$CONTAINER_TMP" >/dev/null 2>&1 || true' EXIT
  echo "[backup-postgres] Running pg_dump in container ${POSTGRES_SERVICE} -> ${CONTAINER_TMP}"
  docker compose -f "$COMPOSE_FILE" exec -T "$POSTGRES_SERVICE" \
    pg_dump -U "$DATABASE_USER" -d "$DATABASE_NAME" --format=custom --no-owner --no-privileges -f "$CONTAINER_TMP"
  docker compose -f "$COMPOSE_FILE" exec -T "$POSTGRES_SERVICE" \
    pg_restore --list "$CONTAINER_TMP" >/dev/null
  docker compose -f "$COMPOSE_FILE" cp "${POSTGRES_SERVICE}:${CONTAINER_TMP}" "$DUMP_FILE"
else
  echo "[backup-postgres] ERROR: Unsupported mode '${MODE}'." >&2
  exit 1
fi

if [ ! -s "$DUMP_FILE" ]; then
  echo "[backup-postgres] ERROR: Dump file missing or empty: ${DUMP_FILE}" >&2
  exit 1
fi

if command -v sha256sum >/dev/null 2>&1; then
  HASH="$(sha256sum "$DUMP_FILE" | awk '{print $1}')"
else
  HASH="$(shasum -a 256 "$DUMP_FILE" | awk '{print $1}')"
fi
printf "%s  %s\n" "$HASH" "$(basename "$DUMP_FILE")" > "$HASH_FILE"

echo "[backup-postgres] Backup completed and verified:"
echo "  Dump   : ${DUMP_FILE}"
echo "  SHA256 : ${HASH_FILE} (${HASH})"
