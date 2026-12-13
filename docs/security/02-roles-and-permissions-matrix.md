# Matriz de Roles, Permisos y Autorización por Recurso

Este documento especifica el modelo real de autenticación, autorización basada en permisos y **autorización por recurso (ABAC / Resource Policies)** implementado en `@clinica/api` sobre PostgreSQL.

---

## 1. Arquitectura de Autenticación y Protección de Sesiones

| Control                       | Implementación real en `@clinica/api`                                                                                                                                                                                                                                        |
| :---------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hash de contraseñas           | **Argon2id** (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`). Nunca se almacenan contraseñas en texto plano.                                                                                                                                                          |
| Sesión stateful               | Cookie **`clinica_sid`** (`HttpOnly`, `SameSite=Lax`, `Secure` según entorno/`COOKIE_SECURE`). En PostgreSQL (`user_sessions.refresh_token_hash`) se guarda únicamente `SHA-256(token)`. Nunca se devuelve el token en el JSON para evitar almacenamiento en `localStorage`. |
| Protección CSRF               | Token sincronizador vinculado a la sesión (`clinica_csrf` + cabecera **`x-csrf-token`**) comparado en tiempo constante (`timingSafeEqual`) contra `user_sessions.csrf_token_hash` en toda operación `POST`, `PUT`, `PATCH`, `DELETE`.                                        |
| Rate Limiting                 | `@nestjs/throttler` global (`100 req/min`) y límite estricto (`10 req/min` en login, `5 req/min` en recuperación).                                                                                                                                                           |
| Bloqueo por intentos fallidos | Tras `MAX_FAILED_LOGIN_ATTEMPTS` (default 5), bloqueo temporal en `users.locked_until` (`15 min`) + verificación dummy en tiempo constante contra enumeración de usuarios.                                                                                                   |
| CORS y cabeceras              | `helmet` + CORS restrictivo contra lista blanca `CORS_ORIGINS` (`credentials: true`).                                                                                                                                                                                        |
| Fuente de permisos            | **100% en servidor desde PostgreSQL** en cada solicitud (`SessionAuthGuard`). El frontend nunca determina permisos reales.                                                                                                                                                   |

---

## 2. Matriz de Roles Iniciales y Permisos (`ADMIN`, `RECEPCION`, `MEDICO`, `AUXILIAR`)

| Módulo / Permiso                                         | `ADMIN` | `RECEPCION` | `MEDICO` | `AUXILIAR` |
| :------------------------------------------------------- | :-----: | :---------: | :------: | :--------: |
| `users.read` (Consultar usuarios)                        |   ✅    |      —      |    —     |     —      |
| `users.manage` (Crear/editar/desactivar usuarios)        |   ✅    |      —      |    —     |     —      |
| `users.recover` (Emitir recuperación local administrada) |   ✅    |      —      |    —     |     —      |
| `roles.read` / `roles.manage`                            |   ✅    |      —      |    —     |     —      |
| `roles.assign` (Asignar roles a usuarios)                |   ✅    |      —      |    —     |     —      |
| `permissions.read` / `permissions.manage`                |   ✅    |      —      |    —     |     —      |
| `sessions.manage_any` (Gestionar sesiones de terceros)   |   ✅    |      —      |    —     |     —      |
| `audit.read` (Consultar bitácora de auditoría)           |   ✅    |      —      |    —     |     —      |
| `doctors.read`                                           |   ✅    |     ✅      |    ✅    |     ✅     |
| `doctors.manage`                                         |   ✅    |      —      |    —     |     —      |
| `schedules.manage`                                       |   ✅    |     ✅      |    —     |     —      |
| `patients.read`                                          |   ✅    |     ✅      |    ✅    |     ✅     |
| `patients.manage`                                        |   ✅    |     ✅      |    —     |     —      |
| `appointments.read`                                      |   ✅    |     ✅      |    ✅    |     ✅     |
| `appointments.manage`                                    |   ✅    |     ✅      |    —     |     —      |
| `queue.manage`                                           |   ✅    |     ✅      |    —     |     ✅     |
| `consultations.read`                                     |   ✅    |      —      |    ✅    |     —      |
| `consultations.write` / `consultations.sign`             |   ✅    |      —      |    ✅    |     —      |
| `vital_signs.write`                                      |   ✅    |      —      |    ✅    |     ✅     |
| `prescriptions.manage`                                   |   ✅    |      —      |    ✅    |     —      |
| `ancillary_orders.read`                                  |   ✅    |      —      |    ✅    |     ✅     |
| `ancillary_orders.manage`                                |   ✅    |      —      |    ✅    |     —      |
| `ancillary_results.read`                                 |   ✅    |      —      |    ✅    |     ✅     |
| `ancillary_results.write`                                |   ✅    |      —      |    —     |     ✅     |
| `ancillary_results.validate`                             |   ✅    |      —      |    ✅    |     —      |
| `cash.open_close` / `payments.manage`                    |   ✅    |     ✅      |    —     |     —      |
| `settlements.manage`                                     |   ✅    |      —      |    —     |     —      |
| `documents.read`                                         |   ✅    |     ✅      |    ✅    |     ✅     |
| `documents.manage`                                       |   ✅    |      —      |    ✅    |     ✅     |

---

## 3. Autorización por Recurso (`ResourcePolicyGuard` + `ResourcePolicyService`)

Además del permiso de acción, el backend evalúa **políticas sobre la instancia exacta del recurso en PostgreSQL**:

| Política                        | Recurso / Ruta                                                                    | Regla de evaluación real                                                                                                                           | Resultado ante denegación                                                               |
| :------------------------------ | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| `SESSION_OWNERSHIP_OR_ADMIN`    | `DELETE /api/v1/auth/sessions/:sessionId`                                         | Carga `user_sessions` por ID; permite solo si `session.userId === principal.userId` o si posee `sessions.manage_any`.                              | `403 RESOURCE_ACCESS_DENIED` + `AuditLog(DENIED)`                                       |
| `USER_READ_SELF_OR_PERMISSION`  | `GET /api/v1/users/:id`                                                           | Permite leer el propio perfil (`id === principal.userId`) o cualquier perfil solo si posee `users.read`.                                           | `403 RESOURCE_ACCESS_DENIED` + `AuditLog(DENIED)`                                       |
| `USER_SESSIONS_ACCESS`          | `GET /api/v1/users/:id/sessions`                                                  | Permite consultar sesiones propias (`id === principal.userId`) o de terceros solo con `sessions.manage_any`.                                       | `403 RESOURCE_ACCESS_DENIED` + `AuditLog(DENIED)`                                       |
| `USER_NOT_SELF_MUTATION`        | `PATCH /users/:id/status`, `DELETE /users/:id`, `POST /auth/recovery/admin-issue` | Impide que un usuario (incluso `ADMIN`) desactive, elimine o emita recuperación de emergencia sobre su propia cuenta activa.                       | `403 SELF_RESOURCE_MUTATION_FORBIDDEN` + `AuditLog(DENIED)`                             |
| `USER_ROLE_ASSIGNMENT_POLICY`   | `PUT /api/v1/users/:id/roles`                                                     | Impide que un `ADMIN` se retire a sí mismo el rol `ADMIN` e impide escalamiento de privilegios (asignar roles con permisos que el actor no posee). | `403 RESOURCE_POLICY_VIOLATION` / `PRIVILEGE_ESCALATION_FORBIDDEN` + `AuditLog(DENIED)` |
| `SYSTEM_ROLE_PROTECTION_POLICY` | `PATCH /roles/:id`, `PUT /roles/:id/permissions`                                  | Impide desactivar roles de sistema (`ADMIN`, `RECEPCION`, `MEDICO`, `AUXILIAR`) o retirar permisos administrativos críticos del rol `ADMIN`.       | `403 PROTECTED_SYSTEM_RESOURCE` + `AuditLog(DENIED)`                                    |

---

## 4. Procedimiento Local Administrado de Recuperación de Acceso (Sin Cloud)

1. El colaborador solicita recuperación desde su estación LAN (`POST /api/v1/auth/recovery/request`, respuesta genérica `202` sin enumeración de usuarios).
2. Tras verificación presencial de identidad (DNI), un `ADMIN` con permiso `users.recover` emite un código temporal de un solo uso (`POST /api/v1/auth/recovery/admin-issue`).
   - En `password_recovery_requests` se almacena solo `SHA-256(código)` con expiración corta (`15 min`).
   - Todas las sesiones activas del usuario objetivo se revocan inmediatamente.
   - El código se muestra **una sola vez** al administrador y nunca se registra en logs ni en `audit_logs`.
3. El usuario completa la recuperación privadamente (`POST /api/v1/auth/recovery/complete`), estableciendo su nueva contraseña (hasheada con Argon2id). El administrador nunca conoce la contraseña final del personal clínico.

---

## 5. Auditoría de Operaciones Sensibles y Redacción de Secretos

Todas las operaciones sensibles registran en `audit_logs`:

- `actor_user_id`, `session_id`, `action`, `entity_name`, `entity_id`, `occurred_at`, `outcome` (`SUCCESS`, `DENIED`, `FAILURE`), `request_id`, `ip_address`, `user_agent` y metadatos saneados.
- `redactSensitiveData()` elimina/redacta recursivamente cualquier clave que coincida con contraseñas, tokens, cookies, hashes o códigos de recuperación antes de escribir en PostgreSQL o en el logger JSON estructurado.
