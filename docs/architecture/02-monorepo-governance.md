# Gobernanza del Monorepo y Workspaces

## 1. Estructura de Workspaces (`pnpm-workspace.yaml`)

- `apps/web` (`@clinica/web`): aplicación web en Next.js App Router, Tailwind CSS y `shadcn/ui`.
- `apps/api` (`@clinica/api`): monolito modular en NestJS con Prisma ORM y cliente MinIO.
- `packages/shared` (`@clinica/shared`): contratos y constantes técnicas sin dependencias de frameworks.
- `packages/validations` (`@clinica/validations`): esquemas de validación Zod reutilizables.
- `packages/config` (`@clinica/config`): presets centralizados de TypeScript, ESLint, Prettier y Jest.

## 2. Grafo de Dependencias Permitidas

```mermaid
flowchart TD
  Web["@clinica/web"] --> Shared["@clinica/shared"]
  Web --> Validations["@clinica/validations"]
  Api["@clinica/api"] --> Shared
  Api --> Validations
  Validations --> Shared
```

## 3. Estándares de Calidad y Pruebas de Arquitectura

- **TypeScript estricto**: `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `useUnknownInCatchVariables: true`, `noUnusedLocals: true` y `noUnusedParameters: true`.
- **Pruebas automatizadas de gobierno arquitectónico (`tests/architecture/architecture-constraints.spec.ts`)**:
  - Verifican la existencia de la estructura base completa.
  - Garantizan cero archivos PHP y cero uso de SQLite.
  - Verifican que `@clinica/web` no dependa de Prisma, PostgreSQL ni MinIO.
  - Verifican que `@clinica/api` no introduzca microservicios (`@nestjs/microservices`).
  - Validan estáticamente `docker-compose.yml` (servicios, volúmenes persistentes y health checks).
