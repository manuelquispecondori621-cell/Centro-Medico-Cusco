# Prisma ORM & PostgreSQL

Este directorio centraliza el esquema relacional completo de los **9 dominios clínicos y operacionales** (50 tablas totales), las migraciones SQL reales de PostgreSQL y el seed técnico inicial.

## Migraciones incluidas

1. `prisma/migrations/20261213001500_initial_clinical_schema/migration.sql`: DDL PostgreSQL generado por Prisma para las 50 tablas, 33 enums, claves foráneas, restricciones únicas e índices.
2. `prisma/migrations/20261213001600_postgresql_agenda_exclusion_and_integrity/migration.sql`: migración SQL personalizada de PostgreSQL con:
   - Extensión `btree_gist` y restricciones `EXCLUDE USING gist` anti-doble reserva para médicos y consultorios.
   - Triggers PL/pgSQL con `pg_advisory_xact_lock` para concurrencia entre citas y excepciones de horario.
   - Índices únicos parciales (`cash_closures`, `patient_identifiers`), arco exclusivo en `document_relations` y `CHECK`s de dominio/moneda `PEN`.

## Comandos principales

```powershell
pnpm db:validate        # Valida prisma/schema.prisma
pnpm db:generate        # Genera Prisma Client tipado
pnpm db:migrate:deploy  # Aplica migraciones en PostgreSQL (requiere PostgreSQL 16 activo)
pnpm db:seed            # Ejecuta prisma/seed.ts (sin datos clínicos reales ni catálogos inventados)
pnpm test:db            # Verifica las migraciones SQL y restricciones reales en motor PostgreSQL (PGlite)
```
