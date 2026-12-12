---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 17
subsystem: app
tags: [mi-templo, limpieza, D-12]
requires: ["227-16"]
provides: ["Mi Templo sin el bloque «Tus sesiones»"]
key-files:
  deleted:
    - el-templo-app/src/modules/progression/components/WeekStrip.vue
  modified:
    - el-templo-app/src/modules/progression/pages/MiTemplo.vue
    - el-templo-app/src/modules/progression/utils/mi-templo-slots.ts
    - el-templo-app/src/modules/progression/utils/check-in-summary.ts
    - el-templo-app/src/composables/useCardHadContentStorage.ts
    - el-templo-app/src/modules/progression/components/CheckInPanel.vue
  created:
    - el-templo-app/src/modules/progression/pages/__tests__/mi-templo-sin-semana-source.test.ts
metrics:
  completed: 2026-12-11
---

# Phase 227 Plan 17: Mi Templo sin «Tus sesiones» Summary

Se borra `WeekStrip.vue` y todo lo que solo él usaba; Mi Templo sube lo de abajo sin dejar hueco y la semana queda leída solo por la tarjeta de hoy y el reproductor (`useWeekData`).

## Commits

- `d572311b9` feat(227-17): Mi Templo sin «Tus sesiones» (D-12)
- `258c2b6f8` test(227-17): gate de Mi Templo sin Tus sesiones

## Qué se hizo

- `WeekStrip.vue` borrado con `git rm`. En `MiTemplo.vue` se quitan el import, el esqueleto «Cargando tus sesiones», `WEEKSTRIP_SKELETON_PX`, `completedDates` y `hasData` del desestructurado de `useWeekData` y la entrada `week` del input de slots; los comentarios que nombraban «Tus sesiones» pasan a nombrar la evaluación de nivel.
- `mi-templo-slots.ts`: sin `weekStrip` (lista de claves, tipo, cálculo, registro y salida) y sin `week` en `MiTemploSlotsInput`. Ningún otro slot usaba `week`.
- `useCardHadContentStorage.ts`: `weekStrip` fuera de `CardKey` y `CARD_KEYS`.
- `check-in-summary.ts`: borrados `WeekDot`, `weekDots`, la función `sessionsThisWeek`, `dotAriaLabel`, `sessionsTotalCaption`, `LETTERS`, `DAY_NAMES`, el import `addDaysStr` y la mención del encabezado. El grep previo confirmó que solo los usaban `WeekStrip.vue` y el test. Quedan `nextUnanswered`, `answeredCount`, `checkInAdvice`.
- Tests: `check-in-summary.test.ts` sin los 3 `describe` borrados; `mi-templo-slots.test.ts` sin el bloque `weekStrip` y con un bloque nuevo (sin clave `weekStrip` en la salida ni en `records`, una marca vieja no reserva lugar, secuencia de esqueletos: comienzo, novedades, encuentro, registro, patrocinadores, evaluación); `useCardHadContentStorage.test.ts` con un caso nuevo (marca `weekStrip: true` vieja se descarta sin warn) y sin `weekStrip: null` del caso de claves desconocidas; gate de fuente `mi-templo-sin-semana-source.test.ts` (4 tests); `mi-2026-entry-source.test.ts` solo cambia el título del caso («después de la evaluación de nivel»), misma afirmación.
- NO tocados: `useWeekData`, el campo `stats.sessionsThisWeek` (`types.ts`, `TrainingStats.vue`, `SessionSummaryPage.vue`).

## Verificaciones

- Tests de `progression`, `composables/__tests__` y `training`: 57 archivos, 1021 tests en verde. `pages/__tests__`: 4 archivos, 30 tests en verde.
- Vitest completo de la app: 265 archivos, 5758 tests; único rojo `test/level-display.test.ts` (2 tests, admitido).
- `check.sh app`: total 8, `nuevos 0` (dos veces, tras cada tarea).
- eslint sobre todos los archivos tocados: 0.
- Grep del `<automated>` (usos reales fuera de `__tests__/` y comentarios): vacío.

## Supuestos

- La entrada `week` del input de `resolveMiTemploSlots` se quitó (nadie más la usaba); `weekLoaded` y `weekError` se siguen usando en la página para la tarjeta de hoy y el pedido de la semana.
- El test del caso «marca vieja» en la salida de slots pasa `hadContent` con un cast a `Record<string, boolean>` para poder nombrar una clave que ya no existe en el tipo.
- «Tus sesiones» ya no aparece en ningún comentario de `MiTemplo.vue`; la cabecera ahora dice «Evaluación de nivel (si aplica) → Mi 2026 → Para vos».

## Desvíos

Ninguno. Sin bugs ni sorpresas.

## Self-Check: PASSED
