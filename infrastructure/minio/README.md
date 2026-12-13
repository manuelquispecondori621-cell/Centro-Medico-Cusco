# Almacenamiento Privado de Archivos (MinIO)

MinIO provee almacenamiento de objetos compatible con S3 en la red local (LAN) sin depender de servicios cloud.

## Buckets privados iniciales

- `clinica-documents-private`: documentos clínicos firmados, PDFs de historia clínica y reportes.
- `clinica-attachments-private`: imágenes diagnósticas livianas, resultados externos y adjuntos.
- `clinica-backups-private`: copias locales de respaldo cifradas.

## Reglas de seguridad

1. Todos los buckets se inicializan mediante `init-buckets.sh` con política `anonymous set none` (acceso público estrictamente prohibido).
2. El frontend (`apps/web`) **nunca** se autentica ni consulta directamente a MinIO.
3. Toda carga o descarga se media a través de `apps/api` con control de acceso basado en roles y auditoría.
