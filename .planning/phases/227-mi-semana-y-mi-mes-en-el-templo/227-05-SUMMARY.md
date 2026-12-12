---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 05
subsystem: api/share
tags: [share, semana, mes, piezas, validateRef, tdd, integracion]
requires: ["227-04"]
provides:
  - "period-piece.ts: registerPeriodPieces, isShareablePeriodRef"
  - "piece-kinds.ts: registerPeriodPieces() al pie y replacePieceKindForTests (solo tests)"
  - "test/share/_helpers.ts: seedCompletedSessionDays, lastClosedWeekDays, lastClosedMonthDays, currentWeekDays"
affects: ["227-06", "227-08"]
tech-stack:
  added: []
  patterns: ["registro desde función llamada al pie del registro (sin efecto de importación)", "gancho de reemplazo solo para tests, vigilado por un test de fuente"]
key-files:
  created:
    - el-templo-api/src/modules/share/period-piece.ts
    - el-templo-api/test/unit/share-period-piece.test.ts
    - el-templo-api/test/share/period-events.test.ts
  modified:
    - el-templo-api/src/modules/share/piece-kinds.ts
    - el-templo-api/test/unit/share-piece-kinds.test.ts
    - el-templo-api/test/unit/share-achievement-imports.test.ts
    - el-templo-api/test/share/_helpers.ts
key-decisions:
  - "isShareablePeriodRef descarta el ref mal formado sin tocar la base, el que no es el último cerrado sin contar sesiones"
  - "replacePieceKindForTests vive solo en piece-kinds.ts; un test de fuente lo afirma (T-227-18)"
requirements-completed: [SM-01]
duration: ~30 min
completed: 2026-12-11
---

# Phase 227 Plan 05: semana y mes se pueden compartir

`week` y `month` pasan a ser piezas reales: compartir la última semana cerrada (2 sesiones o más) o el último mes cerrado (4 o más) suma +2 de Aura una sola vez por `(alumno, tipo, ref)`; cualquier otro ref da 400.

## Qué se hizo

**Tarea 1 (TDD).** `period-piece.ts`: `isShareablePeriodRef` (ref no entero o sin ventana → false sin tocar la base; `branchToday` de la sede del alumno; `isLastClosedRef`; solo entonces `countPeriodSessions` + `meetsPeriodMinimum`) y `registerPeriodPieces` (textos «Compartiste tu semana» / «Compartiste tu mes», sin `awardsAura`). `piece-kinds.ts` la llama al pie y expone `replacePieceKindForTests(def)`, que guarda lo que había, pone `def` y devuelve la función que restaura (o borra si no había nada). `period-piece.ts` entró a `SHARE_ENTRIES` del gate de importaciones (importa solo `piece-kinds`, `period-rules`, `period-summary`, `year-summary`, `year-db`).

**Tarea 2.** `registerFakeWeek` y `registerFakeMonthOwnedBy` pasaron por dentro a `replacePieceKindForTests` (misma firma, mismos `ref`); `context.test.ts`, `events.test.ts` y `splash-prompt.test.ts` sin tocar. Helpers nuevos: `seedCompletedSessionDays` (toma la sede del alumno de la base), `lastClosedWeekDays`, `lastClosedMonthDays`, `currentWeekDays`. `period-events.test.ts` con los 12 casos del plan, cada uno con su número en el título.

## Commits

| Hash | Mensaje |
|------|---------|
| b591888ce | test(227-05): piezas de semana y mes (rojo) |
| 48c9d47bc | feat(227-05): semana y mes se pueden compartir, solo los últimos cerrados |
| 9db03b42b | test(227-05): compartir semana y mes de punta a punta (corre en CI) |

Gate TDD: RED verificado antes de implementar (`share-piece-kinds`: 1 caso en rojo, `share-period-piece`: archivo sin poder cargar por falta de `period-piece.ts`), después GREEN.

## Verificaciones

- `<automated>` tarea 1: 7 archivos, 89 tests en verde (`share-period-piece` 22, `share-piece-kinds` 15, `share-achievement-piece` 6, `share-year-splash` 11, `share-splash-providers` 10, `share-piece-content-schema` 8, `share-achievement-imports` 17). Los `grep` del `<automated>` ok; prettier ok; `check.sh api` = `api total 5 nuevos 0`.
- `git diff 155752fcf -- test/unit/share-piece-kinds.test.ts`: sin líneas borradas; solo el `vi.mock` con su comentario, el import y el caso nuevo.
- `<automated>` tarea 2: `grep` ok (`replacePieceKindForTests` en `_helpers.ts`, sin `registerPieceKind(`; `context.test.ts` y `events.test.ts` sin cambios; 12 `it(`; sin ids fijos; sin `addDays(localToday()/today(), -N)`); prettier ok; tipado del `tsconfig.test-check.json` (8 GB): 0 errores en `_helpers`, `period-events`, `context`, `events`, `splash-prompt`, `share-period-piece`, `share-piece-kinds`; `check.sh api` `nuevos 0`; `lint:tenant` exit 0, `DISCREPANCIAS: 0`.
- Suite unit completa de la API: 102 archivos, 100 verdes, 3099 tests verdes; los 2 rojos son los admitidos (`olimpo-notice`, `profile-photo-reencode`: falta `sharp`).
- Integración `period-events.test.ts`: **no corrido local: corre en CI** (necesita MySQL).

### Mutaciones (revertidas; `git status` limpio después)

| Mutación | Qué cayó |
|----------|----------|
| (a) sacar el chequeo `isLastClosedRef` (acepta cualquier lunes / mes) | 6 tests: semana en curso, vieja, futura, que no es lunes, mes en curso/viejo, el hoy de la sede, enero, y «no cuenta sesiones» |
| (b) `PERIOD_MIN_SESSIONS.week` en 1 | 1 test: la última semana cerrada con 1 sesión |

## Supuestos

- El plan lista `period-piece.ts` importando solo `./piece-kinds`, `period-rules`, `period-summary`, `year-summary`; sumé `import type` de `DbInstance` desde `./year-db` (solo tipo, sin cierre nuevo).
- `seedCompletedSessionDays` no recibe `branchId` (la firma del plan): lo lee de `users` del alumno.
- En el test del registro del plan: «`registerPeriodPieces()` otra vez lanza ya registrado» está cubierto; la función de baja que devuelve `registerPeriodPieces` no tiene test propio (no se puede quitar el registro real sin afectar a otros casos del mismo archivo).

## Desvíos

- Cantidad de `it(` de `period-events.test.ts`: 12 (el plan pide mínimo 12 en los criterios y 3 en el `<automated>`); cumple ambos.
- `share-period-piece.test.ts` quedó en 22 tests (el plan no fija número).

## Bugs o sorpresas

- Ninguno nuevo. El rojo de `share-piece-content-schema` que dejó la 227-03 ya estaba corregido por `c93778ae6` y hoy pasa.
- `context.test.ts` caso (10) usa `?kind=week&ref=20250106`: con `week` real sigue dando 400 (ref viejo), por lo que no hizo falta tocarlo.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: no hay rutas ni consultas nuevas (reusa `countPeriodSessions` con `tenantWhere`); `lint:tenant` 0.

## Self-Check: PASSED
