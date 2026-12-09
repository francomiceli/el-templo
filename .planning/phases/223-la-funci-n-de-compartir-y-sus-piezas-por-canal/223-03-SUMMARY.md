---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 03
subsystem: api-db
tags: [migration, tenancy, share, drizzle]
requires: []
provides:
  - tabla share_pieces (migración 0383), strict por gimnasio en el módulo `share`
affects: [223-03b, 223-06]
tech-stack:
  added: []
  patterns: [tabla gym-owned strict desde que nace, una fila por alumno y cosa]
key-files:
  created:
    - el-templo-api/src/db/migrations/0383_share_pieces.sql
    - el-templo-api/src/db/schema/share-pieces.ts
    - el-templo-api/test/migrations/0383-share-pieces.test.ts
  modified:
    - el-templo-api/src/db/schema/index.ts
    - el-templo-api/src/db/tenant-tables.ts
    - el-templo-api/test/db/tenant-tables.test.ts
    - el-templo-api/test/migrations/0192-0195-tenant-columns.test.ts
    - el-templo-api/test/migrations/0196-tenant-unique-contracts.test.ts
    - el-templo-api/test/helpers.ts
    - el-templo-api/test/fixtures/second-tenant.ts
decisions:
  - "piece_kind es varchar(20) y no enum: las fases 225 a 227 suman tipos sin migrar"
metrics:
  tasks: 2
  commits: 1
completed: 2026-12-09
requirements: [SC-4, D-22, D-30]
---

# Phase 223 Plan 03: share_pieces Summary

Tabla `share_pieces` (una fila por alumno y pieza, con primeras y últimas fechas de presentada, abierta y compartida, más un contador) nacida strict en el módulo `share`, con todos los gates de tenancy.

## Número de migración

0383. Chequeado contra la carpeta local (último 0382, del plan 01), `origin/master` y `origin/staging` (ambos terminan en 0381): libre. El plan 04 debe tomar 0384 o el siguiente libre.

## Conteos de tenancy finales

- `GYM_OWNED_TABLES.length`: 145 -> 146
- `schemaTables.size`: 150 -> 151
- `gymOwnedChecked` (0192-0195 y 0196, título, mensaje y `toBe`): 145 -> 146
- `MODULOS_DECLARADOS` y `TENANT_STRICT_MODULES`: nuevo módulo `share: ["share_pieces"]`
- `TABLES_TO_CLEAN`: `schema.sharePieces` justo después de `schema.auraGrants`, antes de `users`
- `second-tenant.ts`: `DELETE FROM share_pieces WHERE tenant_id = TENANT_DOS` antes de los `users`
- No quedan conteos viejos en `el-templo-api/test` (grep de `gymOwnedChecked|MODULOS_DECLARADOS|GYM_OWNED_TABLES.length`). `tenant-lint-allowlist.json` sin cambios.

## Verificación

- `check.sh api`: `== api: base 5, ahora 5, nuevos 0`
- `pnpm lint:tenant`: `DISCREPANCIAS: 0`
- Prettier: limpio en todos los archivos tocados.
- Tsc acotado (src + los dos tests nuevos o tocados): solo los errores ajenos conocidos (`src/app.ts`, `test/helpers.ts`, `rate-limit`, `sharp`).
- SQL sin `;` en comentarios y sin `INSERT`.
- Tests de integración escritos, NO corridos (necesitan MySQL, los corre CI).

## Deviations from Plan

- `pnpm typecheck:tests` no se corrió (se queda sin memoria, regla de la fase); se usó un tsconfig acotado.
- Tasks 1 y 2 en un solo commit, como pide el plan: `1d109aa0a`.
- Trailer de commit: `Co-Authored-By: Claude Sonnet 5.5` (el modelo real) en vez de "Fable 5.2" de las reglas.
- Además de lo del plan, se actualizó el texto largo del mensaje de `0196` (lista de tablas) sumando `share_pieces`.

## Known Stubs

Ninguno.

## Issues / Riesgos

- Ninguno nuevo. Las rutas y el servicio que usan la tabla vienen en los planes 03b y 06.

## Self-Check: PASSED

- Archivos creados existen; commit `1d109aa0a` presente.
