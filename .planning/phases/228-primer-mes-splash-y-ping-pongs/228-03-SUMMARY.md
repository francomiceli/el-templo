---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 03
subsystem: api-db
tags: [migracion, drizzle, tenancy, camino]
requirements: [REQ-07, REQ-17]
key-files:
  created:
    - el-templo-api/src/db/migrations/0392_primer_mes_camino.sql
    - el-templo-api/src/db/schema/camino-steps.ts
    - el-templo-api/src/db/schema/camino-events.ts
    - el-templo-api/test/migrations/0392-primer-mes-camino.test.ts
  modified:
    - el-templo-api/src/db/schema/member-profiles.ts
    - el-templo-api/src/db/schema/member-logins.ts
    - el-templo-api/src/db/schema/index.ts
    - el-templo-api/src/db/tenant-tables.ts
    - el-templo-api/test/helpers.ts
    - el-templo-api/test/db/tenant-tables.test.ts
    - el-templo-api/test/migrations/0192-0195-tenant-columns.test.ts
    - el-templo-api/test/migrations/0196-tenant-unique-contracts.test.ts
    - el-templo-api/test/migrations/0190-0191-tenants.test.ts
completed: 2026-12-15
---

# Fase 228 Plan 03: migración 0392 y base del camino nuevo

Migración 0392 escrita a mano (6 sentencias): 3 columnas en `member_profiles`, tablas `camino_steps` y `camino_events` (gym-owned, strict en el módulo `camino`), 2 columnas en `member_logins` y siembra idempotente de `primer_mes.desde` / `primer_mes.activo` para El Templo.

## Commits

- `4b96bac0f` feat(228-03): migración 0392 y schema del camino nuevo
- `813dd2824` feat(228-03): test de la migración 0392 y conteos de tenancy 152/5/157

## Verificación

- `0392` libre: sin coincidencias en `origin/master`, `origin/staging` ni en local (después de `git fetch origin`). No se corrió ningún número.
- `tsc --noEmit -p .` (API): 0 errores.
- Criterios de la tarea 1: separadores `-->` = 5, `;` en comentarios = 0, `INTERVAL 29` = 0, `pain_point`/`onboarding_completed_at` fuera de comentarios = 0, `schema.camino*` en helpers = 2.
- Tests (de a uno, en primer plano, contra la base local de tests; la migración se aplicó solo por el camino de los tests):
  - `test/migrations/0392-primer-mes-camino.test.ts`: 10 de 10
  - `test/db/tenant-tables.test.ts`: 18 de 18
  - `test/migrations/0192-0195-tenant-columns.test.ts`: 6 de 6
  - `test/migrations/0196-tenant-unique-contracts.test.ts`: 12 de 12
  - `test/migrations/0190-0191-tenants.test.ts`: 12 de 12
  - `test/entrada/puertas-de-entrada.test.ts`: 24 de 24
  - `test/entrada/contrato-app-vieja.test.ts`: 25 de 25 (`git diff` de `test/entrada/` vacío)
- `tsx src/db/scripts/lint-tenant.ts`: `DISCREPANCIAS: 0`.
- Mutaciones (rojas y revertidas): `'reached_home'` -> `'reached_homeX'` en el test: falla el caso (f). Sacar `"camino_steps"` de `GYM_OWNED_TABLES`: fallan 3 casos de `tenant-tables.test.ts`.

## Desvíos del plan

1. **`test/helpers.ts`** (no estaba en el outline): `schema.caminoEvents` y `schema.caminoSteps` entran en `TABLES_TO_CLEAN` porque tienen FK a `users` y `cleanAllTestData` borra `users`. Necesario.
2. **Criterio `grep -c '"camino_steps"\|"camino_events"' tenant-tables.ts`**: el plan esperaba 4, imprime 3 porque `camino: ["camino_events", "camino_steps"]` es una sola línea (grep cuenta líneas). Las 4 menciones están (2 en gym-owned, 2 en strict).
3. El caso (j) cuenta `WHERE NOT EXISTS` solo en el código SQL (los comentarios de la cabecera también lo nombran); primera versión del test falló por eso y se corrigió.
4. No hizo falta registrar `uq_camino_steps_tenant_user_step` en `verify-tenant-uniques.ts`: el UNIQUE empieza por `tenant_id` y el test 0196 pasa sin tocarlo.
5. Conteos viejos: `grep -rn "toBe(150)\|toBe(155)\|las 150" test` no dejó ningún otro conteo de tablas (los que quedan son montos y duraciones ajenos).

## Decisiones tomadas

- `CAMINO_EVENT_KINDS` y el tipo `CaminoEventKind` se exportan desde `camino-events.ts`: lista única del enum para 228-07 (la app la copia).
- El caso (i) valida la forma de `primer_mes.desde` (fecha real) y no el día, y que ningún otro tenant tenga claves `primer_mes.%`.

## Textos [BORRADOR]

Ninguno (el plan no toca textos para el alumno).

## Para Franco / el orquestador

- La migración corre en staging y prod al desplegar (servidor MySQL compartido): `primer_mes.desde` queda con el día del deploy y `primer_mes.activo = 1`. Nada se aplicó a bases remotas.
- La API aún no lee estas columnas: es la base de 228-04 en adelante.
- Aviso de entorno: el vitest de este worktree muestra rutas de sourcemap de `et-comunidad` (los `node_modules` están enlazados desde otro worktree). No afecta los resultados.

## Self-Check: PASSED

Archivos creados y commits `4b96bac0f` y `813dd2824` verificados en el árbol.
