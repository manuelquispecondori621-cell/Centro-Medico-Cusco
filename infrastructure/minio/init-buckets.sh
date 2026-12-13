#!/bin/sh
set -eu

MINIO_ALIAS="localclinica"
MINIO_URL="http://minio:9000"

mc alias set "$MINIO_ALIAS" "$MINIO_URL" "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"

for BUCKET in \
  "${MINIO_BUCKET_DOCUMENTS:-clinica-documents-private}" \
  "${MINIO_BUCKET_ATTACHMENTS:-clinica-attachments-private}" \
  "${MINIO_BUCKET_BACKUPS:-clinica-backups-private}"
do
  mc mb --ignore-existing "${MINIO_ALIAS}/${BUCKET}"
  # Política estrictamente privada: cero acceso anónimo/público
  mc anonymous set none "${MINIO_ALIAS}/${BUCKET}"
done

echo "Buckets privados de MinIO inicializados correctamente."
