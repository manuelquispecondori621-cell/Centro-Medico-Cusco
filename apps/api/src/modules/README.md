# Módulos de Dominio (Monolito Modular)

Este directorio alojará los módulos clínicos y administrativos del sistema en fases posteriores.

## Convención de aislamiento modular

Cada módulo de negocio (por ejemplo: `identity-access`, `patients`, `appointments`, `clinical-records`, `orders`, `billing`, `audit`) deberá encapsular:

- `domain/` (reglas de negocio e invariantes)
- `application/` (casos de uso y fachadas públicas del módulo)
- `infrastructure/` (repositorios Prisma y adaptadores locales)
- `presentation/` (controladores REST HTTP y DTOs validados con Zod)

**Regla estricta**: ningún módulo podrá importar repositorios internos de otro módulo; la comunicación entre módulos del monolito se realizará únicamente mediante servicios/fachadas exportados por el módulo propietario.
