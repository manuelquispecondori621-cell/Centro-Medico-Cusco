#!/usr/bin/env bash
set -euo pipefail

BUNDLE_DIR=""
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/docker/docker-compose.yml}"
ENV_FILE="${ENV_FILE:-.env}"
TARGET_DB=""
DATABASE_URL=""
POSTGRES_MODE="auto"
CONFIRMED="false"

while [ $# -gt 0 ]; do
  case "$1" in
    --bundle-dir) BUNDLE_DIR="$2"; shift 2 ;;
    --compose-file) COMPOSE_FILE="$2"; shift 2 ;;
    --env-file) ENV_FILE="$2"; shift 2 ;;
    --target-db) TARGET_DB="$2"; shift 2 ;;
    --database-url) DATABASE_URL="$2"; shift 2 ;;
    --postgres-mode) POSTGRES_MODE="$2"; shift 2 ;;
    --confirm) CONFIRMED="true"; shift 1 ;;
    *)
      if [ -z "$BUNDLE_DIR" ]; then
        BUNDLE_DIR="$1"; shift 1
      else
        echo "Unknown argument: $1" >&2; exit 1
      fi
      ;;
  esac
done

if [ "$CONFIRMED" != "true" ]; then
  echo "[restore-full] ERROR: Pass --confirm explicitly to confirm restoring PostgreSQL and MinIO." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR_SCRIPTS="$(cd "${SCRIPT_DIR}/../backup" && pwd)"

bash "${BACKUP_DIR_SCRIPTS}/verify-backup.sh" --bundle-dir "$BUNDLE_DIR"

read -r PG_REL MINIO_DIR_REL < <(
  node -e '
    const fs = require("fs");
    const m = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    console.log([m.postgres.file, m.minio.dir].join(" "));
  ' "${BUNDLE_DIR}/bundle-manifest.json"
)

PG_PATH="${BUNDLE_DIR}/${PG_REL}"
MINIO_DIR="${BUNDLE_DIR}/${MINIO_DIR_REL}"

echo "=== [restore-full] Step 1/2: Restoring PostgreSQL from ${PG_PATH} ==="
PG_ARGS=(--backup-file "$PG_PATH" --compose-file "$COMPOSE_FILE" --mode "$POSTGRES_MODE" --confirm)
[ -n "$TARGET_DB" ] && PG_ARGS+=(--target-db "$TARGET_DB")
[ -n "$DATABASE_URL" ] && PG_ARGS+=(--database-url "$DATABASE_URL")
bash "${SCRIPT_DIR}/restore-postgres.sh" "${PG_ARGS[@]}"

echo "=== [restore-full] Step 2/2: Restoring MinIO from ${MINIO_DIR} ==="
bash "${SCRIPT_DIR}/restore-minio.sh" --backup-dir "$MINIO_DIR" --env-file "$ENV_FILE" --confirm

echo "=== [restore-full] Full system restore completed and verified ==="
