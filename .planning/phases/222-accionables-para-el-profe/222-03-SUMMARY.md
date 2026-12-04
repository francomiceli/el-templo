---
phase: 222-accionables-para-el-profe
plan: 03
subsystem: api
tags: [accionables, preferencia, migracion, auth-me, tenancy]
requires: ["222-02"]
provides:
  - "Migración 0376: columna users.accionables_hide_bullets (boolean NOT NULL DEFAULT false)"
  - "PUT /api/admin/attendance/accionables/preference (todo el staff de asistencia, solo la preferencia del usuario del token)"
  - "GET /api/auth/me devuelve accionablesHideBullets"
affects: [222-06, 222-07]
tech-stack:
  added: []
  patterns: ["preferencia de interfaz guardada por usuario en el servidor; el id sale solo del token"]
key-files:
  created:
    - el-templo-api/src/db/migrations/0376_users_accionables_hide_bullets.sql
    - el-templo-api/test/migrations/0376-users-accionables-hide-bullets.test.ts
    - el-templo-api/test/accionables/accionables-preference.test.ts
  modified:
    - el-templo-api/src/db/schema/users.ts
    - el-templo-api/src/modules/accionables/routes.ts
    - el-templo-api/src/modules/accionables/schemas.ts
    - el-templo-api/src/modules/auth/routes.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
key-decisions:
  - "La migración es la 0376, no la 0375: origin/master y origin/staging ya tienen 0375_vaciar_fechas_nacimiento_imposibles"
metrics:
  duration: "~30 min"
  completed: 2026-12-03
requirements-completed: [ACC-02]
---

# Phase 222 Plan 03: Preferencia "Ocultar viñetas" por profe Summary

Cada profe guarda en el servidor si oculta las viñetas de los accionables (`users.accionables_hide_bullets`, por defecto `false`), la cambia con `PUT /api/admin/attendance/accionables/preference` y la recibe en `GET /api/auth/me`, así le sigue entre el celular y la compu.

## Commits

| Tarea | Commit | Mensaje |
|---|---|---|
| 1 | `04599aa3f` | feat(222-03): migración 0376 y columna users.accionables_hide_bullets (D-18) |
| 2 | `1c1363e78` | feat(222-03): PUT /preference y accionablesHideBullets en GET /auth/me (D-18) |

## Verificación

- `git fetch origin` antes de crear la migración: `origin/master` y `origin/staging` ya tienen `0375_vaciar_fechas_nacimiento_imposibles.sql` (ninguna tiene 0376). Se usó la **0376** en todo el plan (archivo, test, comentarios).
- API typecheck: **0 errores** (después de cada tarea).
- `test/migrations/0376-users-accionables-hide-bullets.test.ts`: 2/2 verdes (INFORMATION_SCHEMA `tinyint(1)` NOT NULL default 0 y guard estático del SQL).
- `test/accionables/accionables-preference.test.ts`: 7/7 verdes (casos a a g del plan).
- `lint:tenant`: `unlistedViolations: 0`, `DISCREPANCIAS: 0`.
- Tipos de los tests (`tsconfig.test-check.json`): terminó (639 líneas de base), ninguna línea de los archivos tocados.
- Greps de aceptación: un solo archivo `0376_*`; `ADD COLUMN` exacto = 1; sin `;` en comentarios; sin INSERT/UPDATE; `accionables_hide_bullets` en `users.ts` = 1; manifiesto: ruta nueva = 1, rutas de accionables = 4; `637 -> 638` = 1; `ENTRADAS_BASELINE = 638` = 1; `accionablesHideBullets` en `auth/routes.ts` sin comentarios = 2; sin `body.userId` en `routes.ts`.
- Prettier sobre todos los archivos tocados.
- `iso-01-manifiesto.test.ts` NO se corrió local (regla de un archivo de integración por tarea): queda para CI, con el chequeo mecánico hecho.

## Mutación

| # | Mutación | Resultado |
|---|---|---|
| 1 | sacar `eq(users.id, request.user.userId)` del `where` del PUT (queda solo `tenantWhere`) | ROJO: caen (c) "la preferencia de otro staff sigue en false" y (d) "un userId en el cuerpo no cambia a nadie más". Restaurada desde copia en el scratchpad, `eq(users.id, request.user.userId)` = 1 de nuevo. |

## Deviations from Plan

**1. [Número de migración] 0375 pasa a 0376**
- **Found during:** Tarea 1, `git fetch` previo (lo pide el plan).
- **Issue:** el hotfix de datos de nacimiento ya ocupa la 0375 en master y staging.
- **Fix:** todo el plan usa 0376. Los planes y documentos posteriores que dicen "0375" (EJECUTORES, ROADMAP, planes 06 a 08, UAT) deben leerse como 0376; el orquestador debería actualizarlos. En `222-EJECUTORES.md` el contrato aún dice 0375.
- **Commit:** `04599aa3f`.

**2. [Rule 1 - expectativa del plan] Cuerpo inválido y campos de más**
- El plan pide 400 para `{ hideBullets: true, userId: <id> }`. Fastify quita los campos no declarados (como en el plan 02): la ruta responde 200, guarda solo la preferencia del usuario del token y la del otro staff sigue en false. El test (d) afirma eso.
- `{ hideBullets: null }` tampoco da 400: Ajv coerciona `null` a `false` para un boolean. Es inocuo (el usuario queda con las viñetas visibles) y no se agregó lógica; el test (d) usa `"si"`, `{}` y un objeto para los 400.
- **Commit:** `1c1363e78`.

## Dudas para Franco

Ninguna. Nota: la ruta PUT usa el hook del plan 02 (`ATTENDANCE_ROLES`, sin chequeo de rol por handler), que es justo "todo el staff de asistencia" del contrato.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-222-09 mitigado y probado (id solo del token, `tenantWhere(users, ctx)`, test con dos staff y mutación vista en rojo); T-222-10 mitigado (una sola sentencia DDL, sin datos, guard estático).

## Lección para el siguiente plan

- Hacer `git fetch origin` y mirar el último número de migración en master y staging antes de escribir un número: la 0375 ya estaba tomada. El plan 08 y la documentación que mencione "0375" deben decir 0376.
- Ajv de Fastify coerciona `null` a `false` en un campo boolean: no esperar 400 con `null`.

## Self-Check: PASSED

- Archivos: `0376_users_accionables_hide_bullets.sql`, `0376-users-accionables-hide-bullets.test.ts` y `accionables-preference.test.ts` existen.
- Commits `04599aa3f` y `1c1363e78` presentes en `feat/222-accionables`.
