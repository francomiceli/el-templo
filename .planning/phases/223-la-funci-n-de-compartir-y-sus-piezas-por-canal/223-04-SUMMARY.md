---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 04
subsystem: api
tags: [share, instagram, branches, migration, admin-routes, tenancy]
requires: []
provides:
  - "branches.instagram_handle (migracion 0384), nace vacia"
  - "share/instagram.ts: normalizeInstagramHandle, listBranchInstagram, setBranchInstagram, getBranchInstagramHandle"
  - "GET /api/admin/share/instagram y PUT /api/admin/share/instagram/:branchId"
affects: [223-05 admin UI, 223-06 imagen de invitacion]
tech-stack:
  added: []
  patterns: ["plugin de admin con hook de staff + ADMIN_ROLES por handler", "una sede ajena responde 404 igual que una inexistente"]
key-files:
  created:
    - el-templo-api/src/db/migrations/0384_branches_instagram_handle.sql
    - el-templo-api/src/modules/share/instagram.ts
    - el-templo-api/src/modules/share/admin-schemas.ts
    - el-templo-api/src/modules/share/admin-routes.ts
    - el-templo-api/test/unit/share-instagram-handle.test.ts
    - el-templo-api/test/migrations/0384-branches-instagram-handle.test.ts
    - el-templo-api/test/share/instagram-admin.test.ts
  modified:
    - el-templo-api/src/db/schema/branches.ts
    - el-templo-api/src/app.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
key-decisions:
  - "La cuenta se guarda sin arroba y se valida en un solo lugar (normalizeInstagramHandle): letras, numeros, punto y guion bajo, hasta 30. Una arroba sola es 400, no borra la cuenta."
  - "Cero datos en la migracion: ninguna cuenta ni sede concreta escrita en el codigo."
requirements-completed: [D-16, D-15]
duration: ~25min
completed: 2026-12-09
---

# Phase 223 Plan 04: Cuenta de Instagram por sede Summary

La cuenta de Instagram de cada sede se guarda en `branches.instagram_handle` y la administran el dueno y los admin por API, con la regla de formato en una sola funcion y aislamiento entre gimnasios.

## Tareas y commits

| Tarea | Commit |
| ----- | ------ |
| 1. Columna (migracion 0384) y reglas de la cuenta | `8b8ed0d0b` |
| 2. Rutas de admin, manifiesto y tests de integracion | `a8d1631f1` |

## Valores finales

- Migracion usada: **0384** (libre en la carpeta local, en `origin/master` y en `origin/staging`: ambas llegan hasta 0381).
- `ENTRADAS_BASELINE`: **648 -> 650** (titulo del `it` actualizado a "las 650 entradas").
- Tests de tenancy: sin cambios en los conteos (`GYM_OWNED_TABLES` 146, `schemaTables.size` 151): se agrego una columna a `branches`, no una tabla.

## Verificacion

- `check.sh api`: `== api: base 5, ahora 5, nuevos 0`.
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`.
- Test unitario `share-instagram-handle.test.ts`: 26 casos, corrido y en verde.
- Tipos de los tres tests nuevos y del manifiesto, con tsconfig acotado: solo los errores ajenos conocidos (`src/app.ts`, `test/helpers.ts`, `sharp`, `@fastify/rate-limit`).
- Los tests de integracion y el de migracion se escribieron y NO se corrieron (necesitan MySQL, corren en CI): 19 casos en `instagram-admin.test.ts` (401, 403 de alumno y profe, lista, guardar, arroba, borrar con null y con vacio, formatos invalidos con la columna intacta, sede inexistente, aislamiento en ambos sentidos con el segundo gimnasio, campo extra).
- Ninguna cuenta fija en `el-templo-api/src` (grep limpio).

## Deviations from Plan

- **`pnpm typecheck:tests` no se corrio**: se queda sin memoria (leccion de la fase). Se uso un tsconfig acotado en el scratchpad.
- **Registro en `app.ts`**, tal como dice el plan: las rutas son `tenant-scoped` del nucleo, no de un modulo de `modules-boot.ts`.
- `GET` devuelve ademas las sedes virtuales (con `isVirtual: true`) para que el admin vea todas las activas; `getBranchInstagramHandle` las trata como sin cuenta.
- Con el body `{ handle, tenantId }` Fastify quita el campo extra (200) en lugar de rechazarlo: el test acepta 200 o 400 y comprueba que nunca cambia otra sede.

## Issues / riesgos

- `prettier --check` marca `src/db/schema/branches.ts`: tres lineas previas (columnas `trial_*` y el unique de `web_slug`) ya no cumplian el formato antes de este plan. No se tocaron.
- Los 5 errores de tipos de la base (`@fastify/rate-limit`, `sharp`) siguen siendo ajenos.
- Sin verificar contra Instagram (T-223-17 aceptado): una cuenta bien formada pero ajena se guarda igual.

## Known Stubs

None.

## Threat Flags

None: las dos rutas nuevas estan cubiertas por T-223-14 a T-223-16 del plan.

## Self-Check: PASSED

Archivos y commits `8b8ed0d0b`, `a8d1631f1` verificados en el repositorio.
