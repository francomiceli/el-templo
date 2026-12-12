---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 04
subsystem: api/share
tags: [share, periodo, semana, mes, tdd, unit]
requires: ["227-03"]
provides:
  - "period-rules.ts: PeriodKind, PERIOD_MIN_SESSIONS, MONTH_NOTICE_LAST_DAY, lastClosedWeekRef, lastClosedMonthRef, lastClosedRef, periodWindowOf, isLastClosedRef, monthNoticeIsOpen, meetsPeriodMinimum"
  - "period-summary.ts: loadPeriodFacts con minSessions, countPeriodSessions, loadClosedPeriod, ClosedPeriod, re-export de readPeriodPieceState y PeriodPieceState"
  - "period-piece-state.ts: readPeriodPieceState"
affects: ["227-05", "227-06", "227-08"]
tech-stack:
  added: []
  patterns: ["reglas puras con «hoy» inyectado", "corte antes de la lectura cara (minSessions, stopIfSeen)"]
key-files:
  created:
    - el-templo-api/src/modules/share/period-piece-state.ts
    - el-templo-api/test/unit/share-period-closed-rules.test.ts
    - el-templo-api/test/unit/share-period-closed-load.test.ts
  modified:
    - el-templo-api/src/modules/share/period-rules.ts
    - el-templo-api/src/modules/share/period-summary.ts
    - el-templo-api/test/unit/share-achievement-imports.test.ts
key-decisions:
  - "readPeriodPieceState vive en un archivo propio (period-piece-state.ts) y period-summary.ts la re-exporta"
  - "isLastClosedRef es igualdad contra lastClosedRef: un ref viejo, en curso, futuro o que no es período da false"
requirements-completed: [SM-01, SM-02, SM-03]
duration: ~25 min
completed: 2026-12-11
---

# Phase 227 Plan 04: reglas y lecturas del último período cerrado

Reglas puras de «la última semana cerrada» y «el último mes cerrado» (con «hoy» como parámetro, mínimos 2 y 4, aviso del mes del día 1 al 10 inclusive) y las lecturas que las conectan con la base (`loadClosedPeriod` con cortes `minSessions` y `stopIfSeen`).

## Qué se hizo

**Tarea 1 (reglas, `period-rules.ts`):** `lastClosedWeekRef` (lunes de la semana anterior a la de hoy, como YYYYMMDD), `lastClosedMonthRef` (mes anterior, enero da diciembre del año anterior), `lastClosedRef`, `periodWindowOf`, `isLastClosedRef`, `monthNoticeIsOpen` (día <= 10), `meetsPeriodMinimum`, `PERIOD_MIN_SESSIONS = { week: 2, month: 4 }`. Con un `today` inválido lanzan `Error`. Ninguna lee el reloj.

**Tarea 2 (lecturas, `period-summary.ts` + `period-piece-state.ts`):** `loadPeriodFacts(..., opts.minSessions)` corta antes de `loadExerciseTotals`; `countPeriodSessions` (misma cuenta que la pieza, sin ejercicios); `readPeriodPieceState` (UNA consulta a `share_pieces` con `tenantWhere`, `userId`, `pieceKind`, `pieceRef`); `loadClosedPeriod` (con `stopIfSeen` el aviso corta antes de leer sesiones si la pieza ya se presentó o se compartió; sin él, la tarjeta de Ágora recibe el período con `presented`/`shared`).

## Commits

| Hash | Mensaje |
|------|---------|
| b76e9c6b7 | test(227-04): reglas del último período cerrado (rojo) |
| db6440255 | feat(227-04): la última semana y el último mes cerrados |
| 1ec6b103f | test(227-04): lecturas del período cerrado (rojo) |
| 084d6f7d1 | feat(227-04): lecturas del último período cerrado |

Gate TDD: cada tarea tiene su commit `test` (rojo verificado: 54 de 60 y 28 de 31 tests en rojo) seguido del `feat`.

## Verificaciones

- `<automated>` tarea 1: `share-period-closed-rules` + `share-period-rules` + `share-achievement-imports` = 3 archivos, 182 tests en verde (el nuevo de reglas tiene 61); `git diff 155752fcf -- share-period-rules.test.ts` vacío; prettier OK; `check.sh api` = `api total 5 nuevos 0`.
- `<automated>` tarea 2: `share-period-closed-load` (31) + `share-period-summary-load` + `share-period-closed-rules` + `share-achievement-imports` = 4 archivos, 131 tests en verde; con `share-period-rules` suman 5 archivos, 238 tests; `share-period-summary-load.test.ts` sin cambios (diff vacío); `lint:tenant` salió con código 0 y `DISCREPANCIAS: 0`; prettier OK; `check.sh api` = `nuevos 0`.
- Gate de importaciones: `period-rules.ts`, `period-summary.ts` y `period-piece-state.ts` en `LIGHT_ENTRIES`, en verde (no llegan a `service`, `piece-kinds` ni notificaciones).
- Tipos de los tests (`tsconfig.test-check.json`, 8 GB): 0 errores en `share-period-closed-*`, `share-achievement-imports`, `period-*`.
- Todos los unit de `share` (`vitest run ... share`): 24 archivos, 917 tests, 916 verdes y 1 rojo ajeno (ver Bugs).
- Integración: no se corrió (MySQL). No agregué tests de integración: las lecturas contra MySQL (ventana, tenancy, alumno) las cubren los planes 05, 06 y 08, como dice el plan.

### Mutaciones (no commiteadas, revertidas; `git status` limpio después)

| Mutación | Qué cayó |
|----------|----------|
| `<= 10` por `< 10` en `monthNoticeIsOpen` | 2 tests: los días 10 de diciembre y de enero |
| semana en curso en vez de la anterior (`mondayOf(today)` sin `-7`) | 19 tests |
| quitar el corte `stopIfSeen` | 2 tests: pieza presentada y pieza compartida |
| `minSessions: 1` en vez de `PERIOD_MIN_SESSIONS[kind]` | 2 tests: semana con 1 sesión y mes con 3 |

## Supuestos

- `loadClosedPeriod` recibe `today` ya resuelto (quien llama usa `branchToday`); por eso `period-summary.ts` NO importa `year-summary.ts` (el plan decía «puede»): sin esa importación el cierre del gate queda más chico.
- `isLastClosedRef` no mira el día 10 del aviso (D-10: la tarjeta sigue mostrando el mes cerrado todo el mes siguiente). El corte del día 10 es solo `monthNoticeIsOpen`, para el aviso.
- Un `ref` no entero o fuera de rango da `false` (no lanza); lo que lanza es un `today` inválido.

## Desvíos

1. **[Rule 3 - bloqueo] `readPeriodPieceState` en un archivo nuevo.** El plan la pone en `period-summary.ts`, pero `share-period-summary-load.test.ts` (225.1, no editable) afirma que `period-summary.ts` no contiene `.from(`. Una consulta propia ahí lo rompe. Se creó `period-piece-state.ts` (hoja liviana, en `LIGHT_ENTRIES`) y `period-summary.ts` la re-exporta con `PeriodPieceState`. La interfaz que consumen los planes siguientes no cambia (`import { readPeriodPieceState } from "./period-summary"` sigue valiendo). Archivo nuevo fuera de `files_modified`.
2. **Test de reglas, ejemplos propios.** Un caso mío tenía mal el día de la semana (el 29/02/2028 es martes, no sábado); se corrigió el caso del test antes de commitear la implementación (mismo commit `feat`), y se sumó un sábado real (4/03/2028). No es un cambio de comportamiento.
3. Cantidad de tests: el plan no fija un número; el test de reglas quedó en 61 casos y el de lecturas en 31.

## Bugs o sorpresas

- **`test/unit/share-piece-content-schema.test.ts` falla desde la 227-03, no por este plan.** El test «ningún archivo de share ni de communications nombra PieceRoute ni zones» busca la palabra `zones` y `share/access-admin.ts` (commit `60f5f208a`, plan 03) usa `zones` como nombre de variable en las líneas 97, 99, 101 y 133. Fix mínimo: renombrar la variable (por ejemplo `timezones`). No lo toqué (fuera del alcance de este plan). Hay que arreglarlo antes del cierre de la fase o en el plan que toque `access-admin.ts`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: la única consulta nueva (`share_pieces`) lleva `tenantWhere` y filtro por alumno (T-227-13); `lint:tenant` 0.

## Self-Check: PASSED

Archivos creados y los 4 commits verificados.
