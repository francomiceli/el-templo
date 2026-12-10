---
phase: 225-el-resumen-del-a-o
plan: 14
subsystem: api
tags: [share, year-summary, exercises, classification, tenancy]
requires: [225-13]
provides:
  - year-exercise-lines.ts (hoja pura) ExerciseFamily, EXERCISE_FAMILY_ORDER, YEAR_EXERCISE_LINE_RULES, FamilyTotals, YearExerciseTotals, ExerciseLine, floorToScale, exerciseLinesOf
  - year-exercise-rules.ts EXERCISE_FAMILIES, YEAR_EXERCISE_RULES, matchesFamily, classifyPrescription, isCooperativeBlock, sessionFamilyTotals, isPlanActivity, levelByDate, planDayCandidates, exerciseTotalsOf
  - year-exercises.ts loadYearExerciseTotals
affects: [225-15, 225-16]
key-files:
  created:
    - el-templo-api/src/modules/share/year-exercise-lines.ts
    - el-templo-api/src/modules/share/year-exercise-rules.ts
    - el-templo-api/src/modules/share/year-exercises.ts
    - el-templo-api/test/unit/share-year-exercise-rules.test.ts
metrics:
  tasks: 2
  files: 4
---

# Phase 225 Plan 14: Ejercicios del año (API sin cablear) Summary

Clasificación de ejercicios por familia en una sola constante (`EXERCISE_FAMILIES`), cruce asistencia → sesión aprobada con las mismas funciones que usa `/sessions`, totales por sesión (cooperativo a la mitad, sin bloques alternativos, el menor de los dos Deuteros), redondeo a escala en un archivo hoja y la lectura por alumno. Sin migración; el plan 15 lo cablea a la tarjeta 4.

## Qué se hizo

- `year-exercise-lines.ts`: archivo hoja sin imports (el test lo comprueba) con las escalas de D-33, `floorToScale` (mayor escalón <= valor) y `exerciseLinesOf` (orden dominadas, vertical, plancha, sentadillas; vertical y plancha en minutos).
- `year-exercise-rules.ts`: `EXERCISE_FAMILIES` como datos (contracciones, rutas, categorías, nombre por expresión o lista exacta, exclusiones por alternativa), con el porqué de cada exclusión en comentarios. `matchesFamily` por familia (para probar exclusividad) y `classifyPrescription`. `sessionFamilyTotals` agrupa por sesión y bloque, aplica el factor cooperativo, descarta `ALTERNATIVE_BLOCK_ROLES` (importada) y toma el menor por familia entre `DEUTEROS_1` y `DEUTEROS_2`. `planDayCandidates` usa `dateToWeekNumber`, `dateToDayName`, `weekDayToDate`, `effectiveLevelForDay` y `buildDayIdCandidates` tal cual, más el control de ida y vuelta de la semana.
- `year-exercises.ts`: `loadYearExerciseTotals` con 5 lecturas (asistencias con join a `schedules` y `activities`, nivel del alumno, `day_modes` ROM, sesiones aprobadas, prescripciones con `exercises` en `leftJoin`), `tenantWhere` en todas las tablas.

## Commits

- `f8da1cea9` test(225-14): clasificación y cruce de ejercicios (rojo)
- `f2b2fece5` feat(225-14): ejercicios del año por familia
- `569d56570` feat(225-14): lectura de los ejercicios del año

## Verificación

- Unit: `share-year-exercise-rules` 289 tests en verde (es el único archivo de tests que toca este plan).
- `check.sh api`: `api total 5 nuevos 0` (después de cada commit de código).
- `prettier --check` limpio en los 4 archivos.
- `pnpm lint:tenant`: código 0, `DISCREPANCIAS: 0`.
- `grep -c "^import" year-exercise-lines.ts` = 0. `grep -v '^\s*//' year-exercises.ts | grep -c tenantWhere` = 11. Sin `W${` armado a mano. `DbInstance` y `toNumber` importados de `year-db.ts`.
- Tests de integración: no corridos (los escribe el plan 16 con la ruta completa).

## Mutation testing (no commiteado, revertido y verificado con `cmp`)

- (a) quitar `PULL OVER` de las exclusiones: cae «queda afuera de pullUps: PL.UP PULL OVER STRICT» (1 test). Ver Supuestos: sin el caso sintético sobrevivía.
- (b) `cooperativeFactor` en 1: 4 tests (constantes, 100 sentadillas → 50, formatParams, y el de Deuteros cooperativo).
- (c) quitar el control de ida y vuelta de la semana: 2 tests (2026-02-20 y 2027-03-01).
- (d) `<=` por `<` en `floorToScale` (`>=` por `>` en la implementación): 4 tests (50 → 50, 1000 → 1000, líneas de dominadas, minutos).
- (e) quitar el descarte de `ALTERNATIVE_BLOCK_ROLES`: 2 tests.
- (f) sumar el mayor (`Math.max`) en vez del menor entre Deuteros: 4 tests. Sumar los dos tampoco pasa: el test D1=30/D2=20 espera 20.

## Supuestos

- Los casos reales del plan se clasificaron todos como dice el §4, sin tocar ninguno. Un solo detalle: ninguno de los casos reales con `PULL OVER`, `PRONE`, `INVERTED` ni `MUSCLE` en el nombre coincide con las reglas de inclusión (no tienen `PL.UP`/`CH.UP`/`PULL UP STRICT`), así que esas exclusiones no se ejercitan con los casos reales y la mutación (a) sobrevivía. Se sumaron casos SINTÉTICOS marcados como tales (`PL.UP PULL OVER STRICT`, `PL.UP PRONE RACK`, `PL.UP INVERTED RACK`, `PL.UP MUSCLE TRANSITION`, `PL.UP HIGH PULL`, `CHIN UP STRICT FALSE GRIP`) y exclusiones sintéticas para vertical y sentadillas, para que cada palabra excluida tenga un test que caiga.
- Las exclusiones y condiciones se modelaron por ALTERNATIVA (una familia entra si coincide cualquiera de sus alternativas; dentro de una alternativa se cumplen todas las condiciones). Así las exclusiones de sentadillas valen solo para la regla por nombre (la ruta PS entra con cualquier nombre), como pide el plan.
- `matchesFamily(family, row)` es una función exportada extra (no estaba en el contrato) para probar exclusividad familia por familia.
- `EXERCISE_FAMILIES` se declara `as const satisfies Record<ExerciseFamily, FamilyDefinition>` y `matchesFamily` lo lee como `FamilyDefinition`.
- Un bloque Deuteros sin ninguna prescripción `main` no llega al loader (solo trae filas de prescripciones), así que el otro Deuteros cuenta entero. Es un caso raro y está anotado en la cabecera de `year-exercise-rules.ts`; el piso podría pasarse por esa cuenta en ese borde.
- `levelByDate`: si una fecha tiene dos filas `presencial-…`, gana la primera (el plan no lo define).
- `fallbackLevel` es `users.level`; si el alumno no existe en el gimnasio queda `""` y todas sus fechas se saltean.

## Deviations from Plan

None - plan executed exactly as written (más `matchesFamily` y los casos sintéticos anotados arriba).

## Known Stubs

Ninguno. `loadYearExerciseTotals` todavía no lo llama nadie: lo cablea el plan 15 (`loadYearSummary` le pasa las filas de `completed_sessions`).

## Threat Flags

Ninguno: las consultas nuevas llevan `tenantWhere` en las 9 tablas (T-225-34); ninguna ruta nueva.

## Self-Check: PASSED

Archivos y commits verificados con `git log` y `ls`.
