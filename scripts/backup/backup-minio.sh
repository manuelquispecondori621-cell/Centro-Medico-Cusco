#!/usr/bin/env bash
set -euo pipefail

OUTPUT_DIR="${OUTPUT_DIR:-backups/minio}"
ENV_FILE="${ENV_FILE:-.env}"

while [ $# -gt 0 ]; do
  case "$1" in
    --output-dir) OUTPUT_DIR="$2"; shift 2 ;;
    --env-file) ENV_FILE="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_DIR="${OUTPUT_DIR}/clinica_minio_${TIMESTAMP}"
mkdir -p "$TARGET_DIR"

echo "[backup-minio] Backing up all configured MinIO private buckets -> ${TARGET_DIR}"
pnpm exec tsx scripts/backup/minio-backup-cli.ts backup --out-dir "$TARGET_DIR"

echo "[backup-minio] Verifying local MinIO backup SHA-256 manifest..."
pnpm exec tsx scripts/backup/minio-backup-cli.ts verify --in-dir "$TARGET_DIR"

echo "[backup-minio] Backup completed and verified: ${TARGET_DIR}"
