---
phase: 222-accionables-para-el-profe
plan: 02
subsystem: api
tags: [accionables, tenant_settings, textos-editables, rutas-gerencia, tenancy]
requires: ["222-01"]
provides:
  - "settings.ts: loadAccionableTexts, listAccionableTextItems, saveAccionableText, resetAccionableText, loadGymName"
  - "Rutas GET/PUT/DELETE /api/admin/attendance/accionables/texts (owner y admin)"
  - "Gates de tenancy al día (manifiesto 637, namespace accionables.%)"
affects: [222-04, 222-05, 222-08]
tech-stack:
  added: []
  patterns: ["texto por gimnasio en tenant_settings, sin fila = original en código", "lectura fail-closed con log.warn"]
key-files:
  created:
    - el-templo-api/src/modules/accionables/settings.ts
    - el-templo-api/src/modules/accionables/schemas.ts
    - el-templo-api/src/modules/accionables/routes.ts
    - el-templo-api/test/accionables/accionables-texts.test.ts
  modified:
    - el-templo-api/src/app.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
    - el-templo-api/test/migrations/0190-0191-tenants.test.ts
key-decisions:
  - "El hook deja pasar a ATTENDANCE_ROLES (el plan 03 suma la preferencia para todo el staff); el 403 de gerencia va por handler con ADMIN_ROLES"
  - "Un campo de más en el PUT no da 400: Fastify lo quita (removeAdditional por defecto) y se guarda solo el contrato"
metrics:
  duration: "~35 min"
  completed: 2026-12-03
requirements-completed: [ACC-05, ACC-02]
---

# Phase 222 Plan 02: Textos de los accionables por gimnasio y rutas de gerencia Summary

Los textos de los 5 grupos se leen y guardan por gimnasio en `tenant_settings` (`accionables.text.<grupo>`), con el original de D-11 como valor por defecto, el nombre del gimnasio puesto en `{gimnasio}` y tres rutas de gerencia (GET, PUT, DELETE) solo para owner y admin.

## Commits

| Tarea | Commit | Mensaje |
|---|---|---|
| 1 | `98f0889eb` | feat(222-02): textos de los accionables por gimnasio y rutas de gerencia |
| 2 | `412a69604` | test(222-02): gates de tenancy y test de integración de los textos de accionables |

## Verificación

- API typecheck: solo los 5 errores de base (`@fastify/rate-limit` en `app.ts` L7 y L196 x2, `sharp`, `createRateLimit`); ninguno nuevo.
- `lint:tenant`: `unlistedViolations: 0`, `DISCREPANCIAS: 0`.
- Greps de aceptación de la tarea 1: `tenantWhere(tenantSettings, ctx)` = 2, `tenantValues(ctx` = 1, prefijo en `app.ts` = 1, `additionalProperties: false` = 2, sin `console.*` ni `any`.
- Chequeo mecánico de la tarea 2: 3 rutas en el manifiesto, `634 -> 637` = 1, `const ENTRADAS_BASELINE = 637` = 1, `"accionables.%"` = 1.
- Tipos de los tests (`tsconfig.test-check.json`): terminó (647 líneas de base), ninguna línea de los 4 archivos tocados.
- Prettier sobre todos los archivos tocados.
- Chequeo extra sin base (script descartable, no commiteado): los schemas montados en un Fastify mínimo dan 200 al texto válido, 400 a `:groupKey` = `resto`/`foo` (PUT y DELETE), 400 a 2 viñetas y a contexto de 161, y la respuesta descarta campos no declarados.

## Integración y mutaciones: queda para CI

`vitest run test/accionables/accionables-texts.test.ts` NO pudo correr local: `Access denied for user 'root'@'localhost' (using password: NO)` en `test/setup-global.ts` (el worktree no tiene credenciales de la base de test). Según la regla de la fase, queda para CI. Consecuencias:

- El test de integración (8 casos: a, b, c, d, d2, e, f, g) está escrito y typechequeado pero NO se vio verde ni rojo.
- Las mutaciones pedidas (cambiar `ADMIN_ROLES` por `ATTENDANCE_ROLES` en `routes.ts`; no aplicar `resolveGymName` en `settings.ts`) NO se hicieron: sin base no hay rojo que ver. Quedan pendientes: si en CI el test (b) no falla con la primera ni el (g) con la segunda, hay que revisarlos.
- `iso-01-manifiesto.test.ts` y `0190-0191-tenants.test.ts` tampoco corrieron (también CI, como ordena el plan).

## Deviations from Plan

**1. [Rule 1 - Bug en el test] "Campo de más" no da 400**
- **Found during:** chequeo de schemas sin base.
- **Issue:** el plan y mi primer test esperaban 400 con una propiedad extra. Fastify tiene `removeAdditional` activo por defecto: con `additionalProperties: false` quita la propiedad en vez de rechazar.
- **Fix:** el test afirma 200 y que lo guardado sea solo el contrato (el caso queda dentro del test (d), fuera de la lista de 400). El 400 de validación lo siguen dando los largos, las viñetas y los vacíos.
- **Commit:** `412a69604`.

Adiciones menores (no son desvíos de contrato): el test suma los casos "4 viñetas", "contexto o viñeta de solo espacios" (pasan el schema, los frena `normalizeAccionableText`), "comienzo de 41", filas rotas de tres formas distintas, y DELETE sobre un texto no editado (200).

## Dudas para Franco

Ninguna nueva. Nota de proceso: la rama `feat/222-accionables` no está en el espacio `worktree-agent-*` que asume la guarda genérica de commits; se commiteó igual porque la rama y el worktree son los que indicó el orquestador (no es una rama protegida).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-222-04 a T-222-07 mitigados en código (rol por handler, schema con `additionalProperties: false` + `normalizeAccionableText`, `tenantWhere`/`tenantValues` literales, lectura fail-closed con `log.warn`); su prueba de integración queda para CI.

## Lección para el siguiente plan

- La base de test local no tiene credenciales en este worktree: los planes con integración (03, 05) también van a "queda para CI". Con Fastify, `additionalProperties: false` quita campos, no rechaza: si un plan pide 400 por un campo de más, no se va a cumplir.

## Self-Check: PASSED

- Archivos: `settings.ts`, `schemas.ts`, `routes.ts` y `accionables-texts.test.ts` existen.
- Commits `98f0889eb` y `412a69604` presentes en `feat/222-accionables`.

## Verificación del orquestador (después del ejecutor)

- El worktree no tenía `el-templo-api/.env` (se enlazó al del checkout principal, como en `et-comunidad-2`) y los `node_modules` de la API apuntaban al checkout principal, al que le faltan `@fastify/rate-limit` y `sharp`. Se reapuntaron a `et-comunidad/el-templo-api/node_modules`, como el resto de los worktrees. Typecheck de la API: **0 errores**.
- `test/accionables/accionables-texts.test.ts`: **8/8 verdes**.
- Mutación 1 (`MANAGE_ROLES = ATTENDANCE_ROLES`): cae el caso (b). Mutación 2 (sin `resolveGymName`): caen (a), (f) y (g). Restauradas.
- `test/tenancy/iso-01-manifiesto.test.ts`: 13/13 verdes.
