---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 05
subsystem: api
tags: [share, achievements, loader, tenancy, import-gate, tdd]
requires: ["226-01", "226-03"]
provides:
  - "achievement-summary.ts: loadAchievementFacts, AchievementReaders, DEFAULT_ACHIEVEMENT_READERS, AchievementFacts"
affects: [226-06, 226-07, 226-08]
key-files:
  created:
    - el-templo-api/src/modules/share/achievement-summary.ts
    - el-templo-api/test/unit/share-achievement-summary-load.test.ts
  modified:
    - el-templo-api/test/unit/share-achievement-imports.test.ts
key-decisions:
  - "AchievementFacts suma `sharedRefs` (conjunto de refs ya compartidos) ademas de `presentedRefs`: el validador del plan 07 lo necesita y ya estaba calculado"
  - "El test fija SHARE_PIECE_AURA.achievement = 2 con vi.mock (hoy es null) para que auraPerShare distinga la constante de null"
metrics:
  tasks: 2
  commits: 3
---

# Phase 226 Plan 05: Cargador de los hechos de las hazañas Summary

`loadAchievementFacts(db, ctx, userId, now, readers)`: una sola lectura que arma las cuatro medallitas de un alumno a partir de lo guardado (ingreso, sesiones, especiales, podios, piezas, estreno, gamificación), con lectores inyectables y consultas reales con `tenantWhere`. Solo lee; no importa nada pesado (entra al gate de importaciones livianas).

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `500e621e4` | test(226-05): armado de las hazañas de un alumno (rojo) |
| `b80246d4f` | feat(226-05): hechos de las hazañas de un alumno |
| `7cf404089` | test(226-05): fijar el Aura por compartir para distinguir la constante de null |

Más el commit de este resumen.

## Qué se hizo

- `achievement-summary.ts` con el contrato del plan (`AchievementUserRow`, `SharePieceState`, `AchievementReaders`, `AchievementFacts`, `DEFAULT_ACHIEVEMENT_READERS`, `loadAchievementFacts`). Orden: alumno (null corta todo) → `Promise.all` de estreno, gamificación, podios y piezas → `Promise.all` de sesiones y especiales con la fecha de estreno.
- Consultas reales: `users` + `branches` (LEFT JOIN con `tenantWhere` en ambas); sesiones con `COUNT(DISTINCT date)` y `COUNT(DISTINCT CASE WHEN date <= launch ...)`; especiales `attendance → schedules → activities` (`INNER JOIN`, `is_special`) con `COUNT(*)` y `COALESCE(SUM(session_date <= launch), 0)`, `tenantWhere` directo en las tres tablas; `share_pieces` con `piece_kind = 'achievement'`; podios por `readUserPodiums` (store liviano); estreno por `readAchievementsLaunchDate`; gamificación por `isModuleEnabled(.., "templo-gamification")`. Números de MySQL por `toNumber` (de `year-db.ts`).
- Antigüedad: `completedMonths(created, today)` y `stepAtLaunch` con los meses completos AL día del estreno (inclusivo).
- `share-achievement-imports.test.ts`: `achievement-summary.ts` agregado a `LIGHT_ENTRIES`.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| `share-achievement-summary-load.test.ts` | 18 tests en verde (18 `it`; el plan pedía 10 o más) |
| `share-achievement-rules.test.ts` | 93 en verde (sin tocar) |
| `share-achievement-imports.test.ts` | 10 en verde (9 más el nuevo caso por el archivo sumado) |
| Total de la corrida | 121 tests, 3 archivos |
| `check.sh api` | `api total 5 nuevos 0` |
| `tsc -p tsconfig.test-check.json` (heap 8 GB) | 0 errores en los archivos del plan |
| `pnpm lint:tenant` | código 0, `DISCREPANCIAS: 0`, allowlist sin tocar |
| Prettier (3 archivos) | limpio |
| `grep -c "tenantWhere(" achievement-summary.ts` | 7 (users, branches, completed_sessions, attendance, schedules, activities, share_pieces) |
| Imports de `service`/`splash-providers`/`piece-kinds`/`routes` | 0 |
| `.insert(`/`.update(`/`.delete(` | 0 |
| `COUNT(DISTINCT` | 3 apariciones |
| `<=` con el estreno (sesiones, especiales) | presentes; la antigüedad usa los meses al día del estreno |
| Integración contra MySQL | NO corrida (CI, plan 06) |

RED verificado: el test no cargaba (módulo ausente) antes de implementar.

## Mutaciones (después de commitear; deshechas con `git checkout --` sobre un archivo sin otros cambios; árbol limpio)

| Mutación | Qué cayó |
| -------- | -------- |
| (a) `COUNT(*)` en vez de `COUNT(DISTINCT date)` | Solo la integración del plan 06 la detecta: **cubierto en CI** (el fake no evalúa SQL) |
| (b) no vaciar los podios con la gamificación apagada | «con la gamificación apagada no hay podio aunque el lector traiga podios» |
| (c) `today` con `DEFAULT_TENANT_TIMEZONE` siempre | «hoy y el último período cerrado salen de la zona de la sede» y «la fecha de nacimiento se compara con hoy de la sede» |
| (d) importar `readUserPodiums` de `olimpo-podiums` | el gate «achievement-summary.ts no llega a notificaciones…» y «solo jobs/notification-cron.ts importa olimpo-podiums» (el test del cargador tampoco carga) |
| (e) antigüedad del estreno calculada hasta «hoy» (no al día del estreno) | «con el estreno el día anterior al aniversario el escalón es nuevo» |
| (f) `auraPerShare` sin mirar la gamificación | Sobrevivía porque la constante hoy es `null` (da igual). Se arregló fijando la constante en 2 con `vi.mock` en el test; ahora cae «gamificación apagada» |

La comparación inclusiva (`<=` en lugar de `<`) de sesiones y especiales vive en SQL: la prueba el test de integración del plan 06 (cubierto en CI). La antigüedad inclusiva sí se prueba acá (aniversario el mismo día del estreno → no es nuevo).

## Supuestos

- `AchievementFacts` incluye además `sharedRefs: Set<number>` (no estaba en el contrato). Es lo que el plan 07 necesita para validar sin releer `share_pieces`; no cambia nada de lo pedido.
- Si `users.created_at` no se puede convertir a fecha (no ocurre con `timestamp NOT NULL`), se usa «hoy» como ingreso (0 meses).
- El cargador no filtra por rol de alumno: quien llama (ruta, validador, aviso) decide por rol y por `minor`.
- Especiales: cuentan también las visitas Wellhub con horario de actividad especial (supuesto del CONTEXT, a confirmar en el UAT). Las visitas sin horario (`schedule_id` NULL) quedan fuera por el `INNER JOIN`.

## Deviations from Plan

None - plan executed exactly as written. Detalle: la mutación (f) no figuraba en el plan; se agregó para no dejar `auraPerShare` sin protección mientras la constante valga `null`.

## Bugs o sorpresas

Ninguno. No hizo falta ningún `vi.mock` de `sharp` ni `@fastify/rate-limit`: el cargador no arrastra imports prohibidos (lo confirma el gate transitivo).

## Known Stubs

Ninguno. `SHARE_PIECE_AURA.achievement` sigue en `null` hasta el plan 07 (el cargador lo lee, no lo copia).

## Threat Flags

Ninguno: sin rutas ni tablas nuevas; las siete consultas llevan `tenantWhere` y filtran por el `userId` recibido.

## Self-Check: PASSED

Archivos y commits verificados (`500e621e4`, `b80246d4f`, `7cf404089`).
