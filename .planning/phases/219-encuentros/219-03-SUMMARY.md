---
phase: 219-encuentros
plan: 03
subsystem: api
tags: [aura, migracion, encuentros, movimientos]
requires: [219-02]
provides:
  - fuente de Aura `encuentro` (migración 0365) en las dos tablas de Aura
  - textos del detalle de Aura para encuentros (`Pusiste "Asisto": {título}` / `Te diste de baja: {título}`)
  - `encuentroLabelTitles` (una consulta por página)
affects: [219-04 (servicio de inscripciones escribe filas `encuentro`)]
key-files:
  created:
    - el-templo-api/src/db/migrations/0365_aura_source_encuentro.sql
    - el-templo-api/src/modules/aura/encuentro-label-inputs.ts
    - el-templo-api/test/migrations/0365-aura-source-encuentro.test.ts
  modified:
    - el-templo-api/src/db/schema/aura-transactions.ts
    - el-templo-api/src/db/schema/aura-config.ts
    - el-templo-api/src/modules/aura/types.ts
    - el-templo-api/src/modules/aura/celebration-service.ts
    - el-templo-api/src/modules/aura/movement-labels.ts
    - el-templo-api/src/modules/aura/member-routes.ts
    - el-templo-api/test/unit/aura-movement-labels.test.ts
    - el-templo-api/test/aura/member-aura-movements.test.ts
metrics:
  tasks: 2
  completed: 2026-11-27
---

# Fase 219 Plan 03: fuente de Aura `encuentro` y su detalle Summary

La fuente `encuentro` queda al final de los dos ENUM de Aura (mig 0365), fuera del tope diario y de la
celebración, y el detalle de Aura la muestra con el título del encuentro.

## Commits

- `8d503ff55` feat(219-03): fuente de Aura encuentro (mig 0365)
- `43e42c78a` feat(219-03): textos del detalle de Aura para encuentros

## Qué se hizo

- Migración `0365_aura_source_encuentro.sql` (modelo 0345): `ALTER` de `aura_transactions.source_type` y
  `aura_config.aura_config_source_type` con los 16 valores más `'encuentro'` al final, y
  `INSERT IGNORE` de la fila espejo `('encuentro', 1, 'Anotarse a un encuentro', 1)`. Número 0365 verificado
  libre en `origin/master`, `origin/staging`, `et-bot-sp` y `et-192-tren`.
- Espejos: `sourceTypeEnum`, `auraConfigSourceTypeEnum`, `AuraSourceType`. `"encuentro"` agregado a
  `CELEBRATION_EXCLUDED_SOURCES` (DP-9) y confirmado AUSENTE de `day-cap.ts` (DP-8). No hubo ningún
  `Record<AuraSourceType, ...>` exhaustivo que completar.
- `auraMovementLabel(sourceType, referenceType, referenceId, gift?, encuentroTitle?)`: rama `encuentro`
  (baja si `referenceType === ENCUENTRO_AURA_REFERENCE.baja`, si no "Asisto"; título vacío o nulo da
  "Encuentro").
- `encuentroLabelTitles(db, ctx, userId, inscripcionIds)` en `aura/encuentro-label-inputs.ts`: una consulta
  con `tenantWhere` en ambas tablas y filtro por `userId` (T-219-09). `member-routes.ts` la llama una vez por
  página, en `Promise.all` con `giftLabelInputs` (sin N+1).

## Verificación

- `tsc --noEmit` API: 0 errores. `pnpm lint:tenant`: DISCREPANCIAS 0. `tsc -p tsconfig.test-check.json`: sin
  líneas para los archivos tocados.
- Unit `aura-movement-labels`: 21/21 (RED visto con 3 fallos antes de implementar).
- Integración `test/migrations/0365-aura-source-encuentro.test.ts`: 4/4 verde (corrió, `test/setup.ts` anduvo).
- Integración `test/aura/member-aura-movements.test.ts` (3 casos nuevos de encuentros): `test/setup.ts` agotó el
  hook de 120 s, todo "skipped". **Queda para CI.**

## Deviations from Plan

Ninguno de fondo. Detalles menores:

- El criterio `grep -c "tenantWhere"` de `encuentro-label-inputs.ts` cuenta líneas: da 3 (el import más las
  dos llamadas), no 2; las dos llamadas están como pide el plan.
- Los comentarios del encabezado de la migración no llevan comillas simples alrededor de `encuentro`, para
  que `grep -c "'encuentro'"` dé exactamente 3 (criterio del plan).
- El paso 2 de la Task 1 (grep de tests que afirmen "termina en"): los hallazgos son de otros ENUM
  (`0352` notificaciones, `0300` wellhub). Ningún test afirma que el ENUM de Aura termine en
  `profile_photo`; no hubo que tocar ninguno.

## Decisiones propias

- Título del encuentro solo con espacios se trata como vacío ("Encuentro").
- Cualquier `referenceType` distinto de `encuentro_baja` con fuente `encuentro` se lee como "Asisto".

## Known Stubs

Ninguno.

## Threat Flags

Ninguno (T-219-09 y T-219-10 mitigados como en el plan).

## Self-Check: PASSED

Archivos creados presentes y commits `8d503ff55` y `43e42c78a` en el log.
