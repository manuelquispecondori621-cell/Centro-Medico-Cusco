# Línea Base de Seguridad Clínica (Perú — Operación LAN)

## 1. Marco Regulatorio de Referencia (Perú)

El diseño de infraestructura y arquitectura sienta las bases técnicas para el cumplimiento futuro de:

- **Ley N° 29733** (Ley de Protección de Datos Personales y su Reglamento): clasificación de datos de salud como **datos sensibles**, principio de seguridad, control de acceso mínimo necesario y trazabilidad.
- **NTS N° 139-MINSA/2018/DGAIN** (Norma Técnica de Salud para la Gestión de la Historia Clínica): integridad, custodia, conservación y auditoría de registros clínicos.
- **Ley N° 30024** (Registro Nacional de Historias Clínicas Electrónicas — RENHICE) y disposiciones de **SUSALUD / IPRESS**.

## 2. Controles Implementados en la Infraestructura Base

1. **Aislamiento de Base de Datos y Storage**:
   - PostgreSQL (`5432`) y MinIO (`9000`/`9001`) se enlazan por defecto a `127.0.0.1` en el host y se comunican en la red interna aislada `clinica_internal_net`.
   - Ninguna estación de trabajo ni el navegador accede directamente a PostgreSQL ni a MinIO.
2. **Almacenamiento Privado de Documentos (MinIO)**:
   - Todos los buckets (`clinica-documents-private`, `clinica-attachments-private`, `clinica-backups-private`) se inicializan con política `anonymous set none`.
   - El acceso a archivos en módulos futuros deberá realizarse mediante flujos autorizados desde `@clinica/api` (streaming autenticado o URLs prefirmadas de vida corta con auditoría).
3. **Trazabilidad de Solicitudes**:
   - Cada solicitud HTTP al backend recibe un encabezado `x-request-id` mediante `RequestIdInterceptor` para correlación de logs y auditoría.
   - El filtro global `HttpExceptionFilter` estandariza respuestas de error sin exponer trazas internas ni credenciales.
4. **Gestión de Secretos**:
   - `.env` está excluido de Git (`.gitignore`). Solo `.env.example` con marcadores `CHANGE_ME_*` se versiona.
   - `scripts/maintenance/verify-env.mjs` bloquea el despliegue si detecta valores de plantilla sin reemplazar.
