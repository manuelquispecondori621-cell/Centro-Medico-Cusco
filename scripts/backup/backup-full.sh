#!/usr/bin/env bash
set -euo pipefail

OUTPUT_ROOT="${OUTPUT_ROOT:-backups/full}"
COMPOSE_FILE="${COMPOSE_FILE:-infrastructure/docker/docker-compose.yml}"
ENV_FILE="${ENV_FILE:-.env}"
POSTGRES_MODE="${POSTGRES_MODE:-auto}"

while [ $# -gt 0 ]; do
  case "$1" in
    --output-root) OUTPUT_ROOT="$2"; shift 2 ;;
    --compose-file) COMPOSE_FILE="$2"; shift 2 ;;
    --env-file) ENV_FILE="$2"; shift 2 ;;
    --postgres-mode) POSTGRES_MODE="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BUNDLE_DIR="${OUTPUT_ROOT}/clinica_full_${TIMESTAMP}"
PG_DIR="${BUNDLE_DIR}/postgres"
MINIO_DIR="${BUNDLE_DIR}/minio"
mkdir -p "$PG_DIR" "$MINIO_DIR"

echo "=== [backup-full] Starting full backup bundle: ${BUNDLE_DIR} ==="

bash "${SCRIPT_DIR}/backup-postgres.sh" --output-dir "$PG_DIR" --compose-file "$COMPOSE_FILE" --mode "$POSTGRES_MODE"
bash "${SCRIPT_DIR}/backup-minio.sh" --output-dir "$MINIO_DIR" --env-file "$ENV_FILE"

PG_FILE="$(find "$PG_DIR" -maxdepth 1 -type f \( -name '*.dump' -o -name '*.logical.json' \) | head -n 1)"
MINIO_SUBDIR="$(find "$MINIO_DIR" -maxdepth 1 -mindepth 1 -type d | head -n 1)"

if [ -z "$PG_FILE" ] || [ -z "$MINIO_SUBDIR" ]; then
  echo "[backup-full] ERROR: Missing PostgreSQL or MinIO artifact inside ${BUNDLE_DIR}." >&2
  exit 1
fi

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

PG_SHA="$(sha256_file "$PG_FILE")"
MINIO_MANIFEST="${MINIO_SUBDIR}/manifest.sha256.json"
MINIO_SHA="$(sha256_file "$MINIO_MANIFEST")"
PG_FORMAT="pg_dump-custom"
if [[ "$PG_FILE" == *.logical.json ]]; then
  PG_FORMAT="logical-json"
fi

cat > "${BUNDLE_DIR}/bundle-manifest.json" <<EOF
{
  "version": 1,
  "createdAt": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
  "postgres": {
    "file": "postgres/$(basename "$PG_FILE")",
    "sha256": "${PG_SHA}",
    "format": "${PG_FORMAT}"
  },
  "minio": {
    "dir": "minio/$(basename "$MINIO_SUBDIR")",
    "manifest": "minio/$(basename "$MINIO_SUBDIR")/manifest.sha256.json",
    "manifestSha256": "${MINIO_SHA}"
  }
}
EOF

bash "${SCRIPT_DIR}/verify-backup.sh" --bundle-dir "$BUNDLE_DIR"
echo "=== [backup-full] Full backup bundle created and verified: ${BUNDLE_DIR} ==="
