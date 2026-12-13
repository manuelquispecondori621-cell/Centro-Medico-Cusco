#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR=""
ENV_FILE="${ENV_FILE:-.env}"
CONFIRMED="false"

while [ $# -gt 0 ]; do
  case "$1" in
    --backup-dir) BACKUP_DIR="$2"; shift 2 ;;
    --env-file) ENV_FILE="$2"; shift 2 ;;
    --confirm) CONFIRMED="true"; shift 1 ;;
    *)
      if [ -z "$BACKUP_DIR" ]; then
        BACKUP_DIR="$1"; shift 1
      else
        echo "Unknown argument: $1" >&2; exit 1
      fi
      ;;
  esac
done

if [ "$CONFIRMED" != "true" ]; then
  echo "[restore-minio] ERROR: Pass --confirm explicitly to confirm writing objects into target MinIO." >&2
  exit 1
fi

if [ -z "$BACKUP_DIR" ] || [ ! -d "$BACKUP_DIR" ]; then
  echo "[restore-minio] ERROR: MinIO backup directory not found: ${BACKUP_DIR}" >&2
  exit 1
fi

if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

echo "[restore-minio] Verifying SHA-256 manifest before restore..."
pnpm exec tsx scripts/backup/minio-backup-cli.ts verify --in-dir "$BACKUP_DIR"

echo "[restore-minio] Restoring objects and verifying live post-restore SHA-256..."
pnpm exec tsx scripts/backup/minio-backup-cli.ts restore --in-dir "$BACKUP_DIR"

echo "[restore-minio] MinIO restore completed and live integrity verified."
