---
phase: 219-encuentros
plan: 01
subsystem: database
tags: [mysql, drizzle, tenancy, migration, encuentros]
requires: []
provides:
  - tablas encuentro_grupos, encuentros y encuentro_inscripciones (migración 0364)
  - schema Drizzle encuentroGrupos, encuentros, encuentroInscripciones
  - registro strict del módulo `encuentros` en los gates de tenancy
affects: [219-02, 219-03, 219-04, 219-05]
tech-stack:
  added: []
  patterns:
    - columna generada VIRTUAL dentro de un UNIQUE (live_slot, modelo bookings.active_slot de la 0360)
key-files:
  created:
    - el-templo-api/src/db/migrations/0364_encuentros.sql
    - el-templo-api/src/db/schema/encuentros.ts
    - el-templo-api/test/migrations/0364-encuentros.test.ts
    - .planning/phases/219-encuentros/219-TYPECHECK-BASELINE.md
  modified:
    - el-templo-api/src/db/schema/index.ts
    - el-templo-api/src/db/tenant-tables.ts
    - el-templo-api/test/db/tenant-tables.test.ts
    - el-templo-api/test/migrations/0192-0195-tenant-columns.test.ts
    - el-templo-api/test/migrations/0196-tenant-unique-contracts.test.ts
    - el-templo-api/test/helpers.ts
    - el-templo-api/test/fixtures/second-tenant.ts
key-decisions:
  - "Número de migración 0364 libre (máximo en origin/master y origin/staging: 0362, en el worktree: 0363). El plan 03 usa 0365."
  - "Las FKs sin cascada (tenant, branch_id) no llevan KEY explícito: InnoDB crea el índice solo, igual que en 0349."
requirements-completed: [EVT-01, EVT-02, EVT-04]
duration: ~45 min
completed: 2026-11-27
---

# Phase 219 Plan 01: Tablas de encuentros Summary

Tres tablas strict (grupo, fecha, inscripción) con inscripción viva única por alumno y fecha vía `live_slot` generada, registradas en todos los gates de tenancy.

## Qué se hizo

- **Task 1** (`015d40443`): `219-TYPECHECK-BASELINE.md`. API 0 errores y `DISCREPANCIAS: 0`; app 20 y admin 36 errores de `vue-tsc`, mismos pares archivo+código que la 218.
- **Task 2** (`f1be2b750`): migración `0364_encuentros.sql` (3 `CREATE TABLE`, 1 columna `VIRTUAL GENERATED`, sin datos, sin `;` en comentarios, parseo del runner = 3 sentencias), schema Drizzle, `TENANT_STRICT_MODULES.encuentros`, conteos 139→142 y 144→147, `TABLES_TO_CLEAN` (inscripciones, fechas, grupos antes de `communityListOpens`) y limpieza del segundo gimnasio.
- **Task 3** (`5ff51b8dd`): `0364-encuentros.test.ts` con 9 casos: tenant_id, defaults, nulabilidad, `live_slot` VIRTUAL, candado de inscripción viva (`ER_DUP_ENTRY`, baja libera, historial de 3 filas), dos fechas del mismo grupo, cascadas, reglas ON DELETE de las 10 FKs, guard estático del SQL.

## Verificación

- `tsc --noEmit` API: 0 errores. `pnpm lint:tenant`: 0 discrepancias.
- `tsc -p tsconfig.test-check.json`: ninguna línea menciona encuentros (20 líneas de deuda ajena, igual que antes).
- `0364-encuentros.test.ts`: **9/9 verde** en la segunda corrida (la primera dio 2 fallas por mi test: el sentinel de tenancy exige `tenant_id` en todo SELECT/UPDATE/DELETE crudo sobre tablas strict).
- `test/db/tenant-tables.test.ts`, `0192-0195-tenant-columns.test.ts` y `0196-tenant-unique-contracts.test.ts`: `test/setup.ts` agotó el hook de 120 s en 2 intentos (uno por archivo y otro en conjunto), todo "skipped". **Quedan para CI** los conteos 142/147.

## Deviations from Plan

- **Reintento de un archivo de integración**: `0364-encuentros.test.ts` se corrió dos veces, porque la primera arrancó la base y falló por un error del propio test (sentinel). `tenant-tables.test.ts` también se corrió dos veces (la segunda junto con 0192 y 0196); ambas se colgaron.
- **Test de cascada de usuario**: el plan pedía solo cascadas de fecha y grupo. En lugar de borrar un alumno real (arrastra muchas FKs ajenas) se afirman las 10 FKs por `INFORMATION_SCHEMA` (T-219-03).
- Se usó `createTestMember` (como el modelo 0349) en lugar de `registerUser`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay endpoints ni rutas nuevas.

## Self-Check: PASSED

- `0364_encuentros.sql`, `encuentros.ts`, `0364-encuentros.test.ts`, `219-TYPECHECK-BASELINE.md` existen.
- Commits `015d40443`, `f1be2b750`, `5ff51b8dd` presentes en `feat/comunidad-2`.
