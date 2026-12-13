# Arquitectura de Monolito Modular — Clínica Ambulatoria (Perú)

## 1. Decisión Arquitectónica

El sistema adopta una arquitectura de **Monolito Modular con Frontend y Backend separados**, desplegable íntegramente en una **red local (LAN)** on-premise sin dependencia de servicios cloud externos.

### ¿Por qué Monolito Modular en lugar de Microservicios?

- **Consistencia transaccional ACID**: los flujos clínicos y administrativos (admisión, historia clínica, órdenes, caja) requieren transacciones atómicas en una única instancia de PostgreSQL sin la complejidad operacional de sagas distribuidas.
- **Operación on-premise en clínica ambulatoria**: un equipo técnico reducido puede operar, respaldar y auditar una unidad de backend (`@clinica/api`), una unidad de frontend (`@clinica/web`), PostgreSQL y MinIO en un único servidor LAN.
- **Aislamiento lógico real**: los módulos de dominio se encapsulan dentro de `apps/api/src/modules/` con contratos claros, permitiendo escalar o extraer capacidades solo si la clínica crece a un nivel que realmente lo justifique.

## 2. Diagrama de Contenedores (Red Local LAN)

```mermaid
flowchart LR
  Estaciones["Estaciones de Trabajo LAN (Navegador)"] -->|HTTP/HTTPS LAN| Web["@clinica/web (Next.js App Router :3000)"]
  Estaciones -->|REST JSON /api/v1| Api["@clinica/api (NestJS Monolito Modular :4000)"]
  Web -->|HTTP Interno /api/v1| Api
  Api -->|Prisma ORM / TCP 5432| Pg[("PostgreSQL 16 (Volumen Persistente)")]
  Api -->|MinIO SDK Privado / TCP 9000| Minio[("MinIO S3 Local (Buckets Privados)")]
```

## 3. Reglas de Separación de Capas

1. **Frontend (`apps/web`)**:
   - Responsable únicamente de presentación, navegación, accesibilidad y consumo de la API HTTP.
   - **Prohibido** importar `@prisma/client`, `pg` o `minio`. Esta regla se verifica mediante ESLint (`no-restricted-imports`) y pruebas automatizadas en `tests/architecture/`.
   - No depende de fuentes externas de Google ni CDNs públicos para operar en LAN sin internet.
2. **Backend (`apps/api`)**:
   - Único propietario de la lógica de negocio, control de acceso, auditoría, acceso a PostgreSQL vía Prisma ORM y acceso a MinIO privado.
   - Expone `/api/v1/health/live` (liveness) y `/api/v1/health/ready` (readiness verificando PostgreSQL y MinIO).
3. **Paquetes Compartidos (`packages/*`)**:
   - `@clinica/shared`: contratos HTTP, constantes regionales (`es-PE`, `America/Lima`, `PEN`) y tipos de salud.
   - `@clinica/validations`: esquemas Zod compartidos para validación estricta de entorno y payloads.
   - `@clinica/config`: configuraciones unificadas de TypeScript estricto, ESLint, Prettier y Jest.
