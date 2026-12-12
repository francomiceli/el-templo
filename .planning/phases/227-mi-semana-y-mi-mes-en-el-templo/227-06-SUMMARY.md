---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 06
subsystem: api/share
tags: [share, periodo, agora, ruta, schema, manifiesto, integracion]
requires: ["227-04", "227-05"]
provides:
  - "period-view.ts: loadSharePeriodView, toPeriodItem, SharePeriodItem, SharePeriodView"
  - "schemas.ts: sharePeriodItemSchema, sharePeriodResponseSchema, getSharePeriodSchema"
  - "GET /api/members/share/period (RATE_LIMITS.sharePeriod, 60/min)"
affects: ["227-08", "227-11", "227-12"]
tech-stack:
  added: []
  patterns: ["schema de respuesta cerrado en todos los niveles", "schema probado con el validador y el serializador reales de Fastify (sin importar ajv)"]
key-files:
  created:
    - el-templo-api/src/modules/share/period-view.ts
    - el-templo-api/test/unit/share-period-view.test.ts
    - el-templo-api/test/share/period-route.test.ts
  modified:
    - el-templo-api/src/modules/share/schemas.ts
    - el-templo-api/src/modules/share/routes.ts
    - el-templo-api/src/modules/shared/rate-limits.ts
    - el-templo-api/test/tenant-manifest.ts
    - el-templo-api/test/tenancy/iso-01-manifiesto.test.ts
    - el-templo-api/test/unit/share-achievement-imports.test.ts
key-decisions:
  - "El mes cerrado viaja todo el mes siguiente: la vista no usa monthNoticeIsOpen (D-10)"
  - "La tarjeta usa stopIfSeen: false: un período presentado o compartido sigue viniendo, con shared (D-09)"
requirements-completed: [SM-02]
duration: ~35 min
completed: 2026-12-11
---

# Phase 227 Plan 06: la ruta de la tarjeta de Ágora

`GET /api/members/share/period` devuelve en una sola llamada la última semana cerrada y el último mes cerrado del alumno (ref, inicio, fin, sesiones, hasta 4 líneas de ejercicios y si ya se compartió), o `null` en el que no llega al mínimo (2 y 4 sesiones). Menores y quien no es del grupo de prueba reciben `{ eligible: false }`.

## Qué se hizo

**Tarea 1.** `period-view.ts` (`loadSharePeriodView`: `branchToday` + `loadClosedPeriod(..., { stopIfSeen: false })` de semana y mes en paralelo; `toPeriodItem` descarta `kind` y `presented`; `auraPerShare` = `SHARE_PIECE_AURA.week` con la gamificación encendida, null apagada). Schema cerrado (`additionalProperties: false` en la respuesta y en cada período, `exercises` con `maxItems: 4` y `EXERCISE_LINE_SCHEMA`). Ruta `GET /period` con `resolveSharingViewer(fastify.db, ctx, requester, "week")`, `assertTenant(..., "share.member.period")`, tope `RATE_LIMITS.sharePeriod`. Manifiesto y `ENTRADAS_BASELINE` 660 → 661 en el mismo commit; `period-view.ts` en `LIGHT_ENTRIES`.

**Tarea 2.** `test/share/period-route.test.ts`: 16 casos contra MySQL, cada uno con su número en el título (los 13 del plan más coach, gamificación apagada y grupo de prueba).

## Commits

| Hash | Mensaje |
|------|---------|
| 6105d52ca | feat(227-06): ruta de la última semana y el último mes para Ágora (D-09, D-10) |
| 14fda5727 | test(227-06): la tarjeta de la semana y el mes de punta a punta (corre en CI) |

## Verificaciones

- `<automated>` tarea 1: `share-period-view` (17 tests) + `share-achievement-imports` (18) + `share-piece-content-schema` (8) = 3 archivos, 43 tests en verde. Los `grep` ok (manifiesto, `ENTRADAS_BASELINE = 661`, `sharePeriod`, `resolveSharingViewer(fastify.db, ctx, requester, "week")` ignorando espacios y saltos de línea, `period-view.ts` en el gate). `lint:tenant` salió con código 0 y `DISCREPANCIAS: 0`. Prettier ok sobre los 8 archivos. `check.sh api` = `api total 5 nuevos 0`.
- `<automated>` tarea 2: 16 `it(` (mínimo 3, pedido 13), sin ids fijos, sin `addDays(localToday()/today(), -N)`, usa `currentWeekDays()` y `closeShareAccess(`; prettier ok; `tsc -p tsconfig.test-check.json` (8 GB): 0 errores en `period-route.test` y en `share-period-view.test`.
- Suite unit completa de la API: 103 archivos, 101 verdes, 3117 tests verdes; los 2 rojos son los admitidos (`olimpo-notice`, `profile-photo-reencode`: falta `sharp`).
- Integración `period-route.test.ts`: **no corrido local: corre en CI** (necesita MySQL).
- Manifiesto/`ENTRADAS_BASELINE`: el valor real de partida era 660; quedó en 661 (también el título del `it`, «las 661 entradas»).

### Mutación

| Mutación | Qué cayó |
|----------|----------|
| `maxItems: 4` → `6` en `sharePeriodItemSchema` (revertida con edición puntual) | 1 test: «acepta cuatro ejercicios y rechaza cinco» |

## Supuestos

- El plan pide probar el schema «con ajv como en `share-piece-content-schema.test.ts`», pero ese test no usa ajv y `ajv` no es dependencia directa de la API (no resuelve). Se prueba con el propio Fastify: validador real (el schema como `body` de una ruta de prueba: acepta `{ eligible: false }`, la vista con ambos `null`, 4 ejercicios; rechaza 5 y un período sin `shared`) y serializador real (el schema como `response`: un campo no declarado se borra, uno declarado sale).
- `week` y `month` usan `type: ["object", "null"]` (patrón de `tenure` en `/year`) en vez de `anyOf [item, null]`.
- `auraPerShare` usa `SHARE_PIECE_AURA.week` (la semana y el mes valen igual: 2).
- La ruta lee la gamificación con `isModuleEnabled(ctx.tenantId, "templo-gamification", fastify.db)` en la propia ruta (como `/achievements` lo hace dentro de `loadAchievementFacts`); `loadSharePeriodView` recibe el booleano.
- Error leyendo el acceso: se propaga (500), igual que `/year`; nunca cuenta como abierto.
- Caso (9) de la integración: las líneas con plani se siembran con `seedPlanAttendance` + `seedPlanSession` con `dayId` calculado con `dateToWeekNumber`/`dateToDayName` sobre los días de la semana cerrada; se afirma la propiedad (1 a 4 líneas, tres campos cada una, `atLeast > 0`), no los números de la escala, que ya los prueba `period.test.ts`.
- Caso (12): el segundo gimnasio usa la sede con su zona por defecto; se asume la misma zona que El Templo para que la «última semana cerrada» coincida (si el fixture usara otra zona, los domingos a la noche podrían diferir).

## Desvíos

- Cantidad de casos de integración: 16 (el plan pide 13; sumé coach, gamificación apagada y grupo de prueba con alumno dentro y fuera).
- Cantidad de tests del unit nuevo: 17 (el plan no fija número).

## Bugs o sorpresas

- Ninguno. El schema de respuesta NO impide por sí solo que `{ eligible: false }` lleve otros campos (están declarados como opcionales); que no los lleve lo garantiza la ruta (devuelve exactamente `{ eligible: false }`) y lo afirma la integración (casos 10 y 11 comprueban las claves). Anotado en el unit.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del modelo del plan: la única consulta nueva ya existía (`loadClosedPeriod`, con `tenantWhere` y filtro por alumno); `lint:tenant` 0. Mitigaciones: T-227-13 (casos 8 y 12), T-227-06 (casos 10, 11 y 16), T-227-19 (tope de 60/min y corte por mínimo antes de leer ejercicios), T-227-20 (schema cerrado, unit y casos 10 y 11).

## Self-Check: PASSED

Archivos creados y los 2 commits verificados.
