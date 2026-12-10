---
phase: 224-la-llegada-del-invitado
plan: 05
subsystem: api
tags: [referrals, public-routes, rate-limit, tenancy]
requires: ["224-04"]
provides:
  - "GET /api/public/invitations/:code (sin sesión, 200 con status ok | unavailable | not_found)"
  - "POST /api/public/invitations/:code/opens (sin sesión, 204)"
  - "RATE_LIMITS.publicInvitation y publicInvitationOpen (30 cada 10 minutos por IP)"
affects: [224-10, 224-11]
key-files:
  created:
    - el-templo-api/src/modules/referrals/public-schemas.ts
    - el-templo-api/src/modules/referrals/public-routes.ts
    - el-templo-api/test/referrals/public-invitation.test.ts
    - el-templo-api/test/referrals/invitation-opens.test.ts
  modified:
    - el-templo-api/src/modules/shared/rate-limits.ts
    - el-templo-api/src/modules-boot.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
requirements-completed: [SC-1, SC-3, SC-4, D-01, D-02, D-11, D-15]
---

# Phase 224 Plan 05: Rutas públicas de la invitación Summary

Dos rutas sin sesión (`GET /:code` y `POST /:code/opens`) bajo `/api/public/invitations`, con tope por IP, gimnasio fijado en el servidor, registradas en `temploMarketingModule` y en el manifiesto de tenancy (652 a 654), más dos archivos de integración para CI.

## Commits

| Tarea | Commit | Qué |
|---|---|---|
| 1 | `6a5878be0` | `feat(224-05): rutas públicas de la invitación con tope por IP` |
| 2 | `d20b63c27` | `test(224-05): integración de la página pública y del contador de aperturas` |

## Verificación

- `check.sh api`: `api total 5 nuevos 0` (tras cada tarea).
- `pnpm lint:tenant`: exit 0, `DISCREPANCIAS: 0`; `tenant-lint-allowlist.json` sin tocar (0 coincidencias en `git diff --name-only`).
- Prettier `--check` sobre los 8 archivos: limpio.
- Tipos de los tests con tsconfig acotado (`tsconfig.test-check.json` + los 2 archivos): errores solo en `src/app.ts` (3), `src/modules/campaigns/templates.ts` (2), `photo-reencode.ts` (1), `per-user-rate-limit.ts` (1) y `test/helpers.ts` (2), todos de la base. Ninguno en los tests nuevos.
- Tests de integración: escritos y NO corridos (MySQL, CI). Casos: `public-invitation.test.ts` 11, `invitation-opens.test.ts` 8.
- Greps: `request.headers|request.query.tenant|request.body.tenant` en `public-routes.ts` = 0; `rateLimit: RATE_LIMITS.publicInvitation` aparece 2 veces (una por ruta); ningún `userId: N` / `id = N` fijo en los tests.

## Conteos

- `ENTRADAS_BASELINE`: 652 a 654 (línea de historia fechada 2026-12-10). Era 652 al empezar, sin cambios previos.
- Registros de `temploMarketingModule`: 6 a 7 (docblocks actualizados).
- Tablas, `GYM_OWNED_TABLES`, `schemaTables`, `gymOwnedChecked`: sin cambios (148/153/148); este plan no toca tablas.

## Supuestos

- Los tests no tienen un lint propio: la API no tiene config de ESLint (no hay script `lint`), solo Prettier y `check.sh`.
- El test del GET compara `accesses` con `getInvitationAccessesPerCountry(...).AR` (y exige que no sea `null`) en lugar de con el `classes_per_week` del plan recién creado: esa función toma "un" plan Invitación del país con `limit(1)` sin orden, y si CI trae otro sembrado la comparación contra el plan propio sería frágil. Se siembra igual un plan con `createTrialPlan`.
- `branchLabel` usa solo `public_name` (como fija el plan 04): el test le pone un `public_name` conocido a la sede del invitador y lo restaura en `afterAll`. El plan decía "`public_name` (o `name`)"; se siguió el contrato del plan 04, que nunca cae a `name`.
- El caso de "clave extra" en el body del POST acepta 204 o 400 (según ajv: la config del proyecto puede remover o rechazar propiedades adicionales) y verifica que no se guarde nada del visitante; con 400 exige cero filas.
- Cada caso usa su propia IP (`10.224.x.y` / `10.225.x.y`) para no gastar el tope por IP; el 429 usa una IP exclusiva en cada archivo.
- `@fastify/rate-limit` no se importa en ningún archivo nuevo: las rutas solo declaran `config: { rateLimit: RATE_LIMITS.x }`, igual que `web-public`. Sin errores nuevos por el paquete ausente.

## Desvíos

Ninguno. El plan se ejecutó tal cual (salvo lo anotado en Supuestos).

## Bugs / sorpresas

Ninguno.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan. T-224-18, 19, 20, 21 y 22 quedan cubiertos: tope por IP con test del 429, upsert por día y pieza con código inexistente sin filas, `DEFAULT_PUBLIC_TENANT_ID` armado en el handler con test del segundo gimnasio, 200 con `status: "not_found"` en vez de 404, y `Cache-Control: no-store` con test.

## Self-Check: PASSED

Archivos creados presentes y commits `6a5878be0` y `d20b63c27` en `feat/compartir-logros`.
