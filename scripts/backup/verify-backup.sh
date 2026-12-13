#!/usr/bin/env bash
set -euo pipefail

BUNDLE_DIR=""
while [ $# -gt 0 ]; do
  case "$1" in
    --bundle-dir) BUNDLE_DIR="$2"; shift 2 ;;
    *)
      if [ -z "$BUNDLE_DIR" ]; then
        BUNDLE_DIR="$1"; shift 1
      else
        echo "Unknown argument: $1" >&2; exit 1
      fi
      ;;
  esac
done

MANIFEST_PATH="${BUNDLE_DIR}/bundle-manifest.json"
if [ ! -f "$MANIFEST_PATH" ]; then
  echo "[verify-backup] ERROR: bundle-manifest.json not found in ${BUNDLE_DIR}" >&2
  exit 1
fi

read -r PG_REL PG_SHA PG_FORMAT MINIO_DIR_REL MINIO_SHA < <(
  node -e '
    const fs = require("fs");
    const m = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    console.log([m.postgres.file, m.postgres.sha256, m.postgres.format, m.minio.dir, m.minio.manifestSha256].join(" "));
  ' "$MANIFEST_PATH"
)

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

PG_PATH="${BUNDLE_DIR}/${PG_REL}"
if [ ! -f "$PG_PATH" ]; then
  echo "[verify-backup] ERROR: PostgreSQL backup file missing: ${PG_PATH}" >&2
  exit 1
fi

ACTUAL_PG_SHA="$(sha256_file "$PG_PATH")"
if [ "$ACTUAL_PG_SHA" != "$PG_SHA" ]; then
  echo "[verify-backup] ERROR: PostgreSQL SHA-256 mismatch." >&2
  exit 1
fi

if [ "$PG_FORMAT" = "logical-json" ]; then
  pnpm exec tsx scripts/backup/pg-logical-backup.ts verify --in "$PG_PATH"
elif command -v pg_restore >/dev/null 2>&1; then
  pg_restore --list "$PG_PATH" >/dev/null
fi

MINIO_DIR="${BUNDLE_DIR}/${MINIO_DIR_REL}"
MINIO_MANIFEST="${MINIO_DIR}/manifest.sha256.json"
ACTUAL_MINIO_SHA="$(sha256_file "$MINIO_MANIFEST")"
if [ "$ACTUAL_MINIO_SHA" != "$MINIO_SHA" ]; then
  echo "[verify-backup] ERROR: MinIO manifest SHA-256 mismatch." >&2
  exit 1
fi

pnpm exec tsx scripts/backup/minio-backup-cli.ts verify --in-dir "$MINIO_DIR"
echo "[verify-backup] Bundle verified OK (PostgreSQL + MinIO SHA-256 intact): ${BUNDLE_DIR}"
