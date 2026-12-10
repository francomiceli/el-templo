---
phase: 225-el-resumen-del-a-o
plan: 15
subsystem: api
tags: [share, year-summary, cards, renumbering, aura-validation]
requires: [225-13, 225-14]
provides:
  - YEAR_CARD_N, YEAR_CARD_COUNT, reachesFloor, yearLoadPlan en year-summary-rules.ts
  - loadYearSummary(db, ctx, userId, today, { only? })
  - shareYearCardSchema con branch, all, lines (sin tenure, startedMonth, branches)
affects: [225-16, 225-17]
key-files:
  modified:
    - el-templo-api/src/modules/share/year-summary-rules.ts
    - el-templo-api/src/modules/share/year-summary.ts
    - el-templo-api/src/modules/share/schemas.ts
    - el-templo-api/src/modules/share/year-piece.ts
    - el-templo-api/src/modules/share/types.ts
    - el-templo-api/test/unit/share-year-summary-rules.test.ts
    - el-templo-api/test/unit/share-piece-kinds.test.ts
  created:
    - el-templo-api/test/unit/share-year-summary-load.test.ts
metrics:
  tasks: 2
  files: 8
---

# Phase 225 Plan 15: Seis tarjetas en la API Summary

`GET /api/members/share/year` arma hasta seis tarjetas (1 entrenamiento, 2 momento, 3 porcentaje, 4 ejercicios, 5 Más que entrenar, 6 general) numeradas en un solo lugar (`YEAR_CARD_N`). Sale «Mi camino» y la antigüedad de la general; la validación del Aura acepta 20261..20266 y solo paga la lectura cara de la tarjeta que valida.

## Qué se hizo

- `year-summary-rules.ts`: `YEAR_CARD_N` / `YEAR_CARD_COUNT` (6); `buildYearSummary` usa `YEAR_CARD_N` para cada `n` y `ref`. Tarjeta 3 existe si `input.percent` no es null; la 4 con `exerciseLinesOf(...).length >= YEAR_EXERCISE_LINE_RULES.minLines`; la 5 con `auraEarned > 0` (los otros datos en null si son 0); la 6 sin antigüedad (extras = semanas, hora, Aura). `reachesFloor` y `yearLoadPlan` exportados. Salen `TenureUnit`, `tenureUnit`, `branchesOf`, `sessionBranches` y de `YEAR_SUMMARY_RULES`: `tenureMinMonths`, `tenureYearsFromMonths`, `branchNamesMax`, `moreThanTrainingMin`. `tenureOf` queda (bienvenida y `facts.tenure`). Importa solo las dos hojas (`year-exercise-lines.ts`, y de `year-percent-rules.ts` un `import type`).
- `year-summary.ts`: la consulta (a) lee fecha, `sessionLevel` y `dayId` de `completed_sessions` y ya no une `branches`. Después de (a), `yearLoadPlan(reachesFloor(fechas), options?.only)` decide si llama `loadTrainingDistribution` + `yearPercentOf` y/o `loadYearExerciseTotals`.
- `schemas.ts`: `branch`, `all`, `lines` declarados; sin `tenure`/`startedMonth`/`branches` en la tarjeta. El `tenure` del nivel de la respuesta se queda.
- `year-piece.ts`: importa `YEAR_CARD_COUNT`; `validateRef` llama con `{ only: ref % 10 }`. `types.ts`: comentario «1 a 6».

## Commits

- `ad1076998` test(225-15): seis tarjetas, sin Mi camino y lecturas caras por tarjeta (rojo)
- `5bc376509` feat(225-15): seis tarjetas, sale Mi camino, porcentaje y ejercicios cableados
- `4f85fafbf` docs(225-15): comentario de types.ts con las seis tarjetas

## Verificación

- Rojo (commit de test): fallaban 25 tests por lo esperado (`YEAR_CARD_N`, `reachesFloor`, `yearLoadPlan` inexistentes, tarjetas 3/4/5/6 con la forma vieja, `only` no pasado a `loadYearSummary`).
- Unit de los 8 archivos (`rules`, `piece-kinds`, `year-summary-load`, `year-splash`, `splash-providers`, `percent-rules`, `percent`, `exercise-rules`): 437 en verde (rules + piece-kinds + load: 86).
- `check.sh api`: `api total 5 nuevos 0` (tras el commit de implementación y tras el de `types.ts`).
- `prettier --check` limpio en los 8 archivos tocados. `pnpm lint:tenant`: código 0, `DISCREPANCIAS: 0`.
- `grep -v '^\s*//' year-summary-rules.ts | grep -c "tenureMinMonths|branchesOf|startedMonth|TenureUnit|drizzle-orm|session-view"` = 0; `grep -c startedMonth schemas.ts` = 0; `year-piece.ts` no declara `YEAR_CARD_COUNT` y pasa `only`.
- Ciclo de imports: `year-percent.ts` y `year-exercises.ts` importan de `year-summary-rules.ts` solo `YEAR_FIRST_DAY/LAST_DAY`; las reglas importan solo las hojas; `year-summary.ts` importa las tres (percent, exercises, reglas) y nadie de esas importa `year-summary.ts`. Sin ciclo nuevo. `year-piece.ts` ↔ `piece-kinds.ts` sigue igual que en el plan 03.
- `grep -rn tenure src/modules/share`: queda `tenure` en `year-summary-rules.ts` (`facts.tenure`, `tenureOf`: bienvenida, D-13) y en `schemas.ts:123` (el `tenure` del NIVEL de la respuesta, no de la tarjeta). Ninguno en las tarjetas.
- Integración: no corrida (CI). `test/share/year.test.ts` todavía describe la numeración vieja (p. ej. tarjeta 4 «Más que entrenar»): lo reescribe el plan 16.

## Mutation testing (no commiteado, revertido y verificado con `cmp`)

- (a) `auraEarned > 0` por `>= 0`: cae 1 test (Aura 0 con actividades y registros no genera tarjeta 5).
- (b) `>= minLines` por `> minLines`: caen 3 tests.
- (c) `general: 6` por `5` en `YEAR_CARD_N`: caen 5 tests.
- (d) `yearLoadPlan` devolviendo las dos lecturas para cualquier `only`: caen 5 tests (los de `yearLoadPlan` y los de `loadYearSummary` con `only` 3 y 4).

## Supuestos

- Test de `validateRef` en `share-piece-kinds.test.ts`: se mockea `year-summary` (`branchToday`, `loadYearSummary`) con `vi.mock`, para probar que 20261..20266 aceptan si la tarjeta existe, rechazan si no, y que se pasa `{ only: n }`.
- El `db` falso de `share-year-summary-load.test.ts` es un objeto encadenable con `then` que consume una cola (sin `any`): sirvió, no hizo falta el desvío previsto.
- Las lecturas caras de la ruta (sin `options`) siguen yendo las dos cuando hay piso; no se agregó caché de los ejercicios (el plan no lo pide).

## Deviations from Plan

- Pureza: la cabecera de `year-summary-rules.ts` nombraba `drizzle-orm`/`session-view`, lo que hacía fallar el grep de «Done» (da 0 solo sin esas palabras en comentarios de bloque); se reformuló sin los nombres. El test de pureza mira solo las líneas de import.
- Se tocó `types.ts` (comentario «1 a 5» → «1 a 6»), archivo fuera de la lista del plan; es solo un comentario.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: sin rutas ni consultas nuevas; las dos lecturas caras ya llevaban `tenantWhere` (planes 13 y 14). Mitigaciones T-225-37/38/39 cubiertas con tests.

## Self-Check: PASSED
