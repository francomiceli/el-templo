---
phase: 225-el-resumen-del-a-o
plan: 17
subsystem: app
tags: [share, year-summary, cards, types-mirror, demo]
requires: [225-15, 225-16]
provides:
  - YEAR_CARD_N, YEAR_CARD_COUNT, ExerciseFamily, ExerciseLine, YearCard 1..6 en la app
  - YearHero.lead, YearListRow, YearCardSpec.list
  - textos de las tarjetas 3 y 4, 5 con Aura obligatoria, 6 sin antigüedad
  - demo con la forma nueva (caso una-sede)
affects: [225-18]
key-files:
  modified:
    - el-templo-app/src/modules/share/year-types.ts
    - el-templo-app/src/modules/share/year-copy.ts
    - el-templo-app/src/modules/share/demo-year.ts
    - el-templo-app/src/modules/share/useYear2026.ts
    - el-templo-app/src/pages/Mi2026DemoPage.vue
    - el-templo-app/src/modules/share/__tests__/ (year-copy, demo-year-source, compose-year-card, year-layout, year-api, use-year-2026)
metrics:
  tasks: 3
---

# Phase 225 Plan 17: La app con las seis tarjetas Summary

La app espeja la forma de seis tarjetas de la API (`YEAR_CARD_N` 1..6, comparado campo por campo con `year-summary-rules.ts` y `shareYearCardSchema`), arma los textos de las tarjetas nuevas (porcentaje y lista de ejercicios), exige Aura para «Más que entrenar», saca la antigüedad de la general y busca la general por `YEAR_CARD_N.general`. El dibujo de la lista y del `lead` es del plan 18.

## Commits

- `1c7bd404b` feat(225-17): tipos, textos, demo y fixtures de las seis tarjetas
- `35b4e7b86` feat(225-17): la general es la tarjeta 6

## Qué se hizo

- `year-types.ts`: `YEAR_CARD_N`, `YEAR_CARD_COUNT`, `ExerciseFamily`, `ExerciseLine`, tarjetas 3 (`branch`, `all`), 4 (`lines`), 5 (`aura` obligatoria), 6 (sin `tenure`). Sale `TenureUnit`. Suma `YearHero.lead`, `YearListRow`, `YearCardSpec.list`. Cabecera con la lista de archivos de la API a mirar.
- `year-copy.ts`: títulos por `YEAR_CARD_N` en constantes (Mi constancia, Lo que entrené, Más que entrenar, Mi 2026 en El Templo). Textos del porcentaje y etiquetas de ejercicios en constantes nombradas. Tarjeta 3: `lead` «Estoy dentro del», `P%`, unidad «que más entrenó en <calle>» o «todas las sedes», dato «N% / de todas las sedes». Tarjeta 4: filas «+ de / N / etiqueta», se saltean familia desconocida, unidad que no corresponde y monto no mostrable; sin filas, null. Tarjeta 5: null sin Aura. Tarjeta 6: sin dato de antigüedad. Se borraron `TENURE_HERO`, `TENURE_LABEL`, `MONTHS`, `monthYear`, `joinNames` y la tarjeta 3 vieja. `welcomeCardSpec` no cambió.
- `demo-year.ts`: casos con la forma nueva y el caso `una-sede`. `Mi2026DemoPage.vue`: solo el comentario de casos.
- `useYear2026.ts`: la general se busca con `YEAR_CARD_N.general`. El Aura máxima sigue siendo `cards.length * YEAR_CARD_AURA` (12 con seis).
- Fixtures: `year-layout.test.ts` usa un helper `lineSpec(value)` con una `YearCardSpec` literal (hero «en El Templo», modo línea), así se conservan «7 MESES» 198, «11 MESES» 168 y «3 AÑOS» 216 con los mismos números. Se borró solo el caso de la tarjeta 3 con sedes.

## Verificación

- Vitest `src/modules/share` + `src/modules/progression/pages/__tests__`: 28 archivos, 523 tests en verde (base del 225-12: 27 / 498).
- `check.sh app`: `app total 8 nuevos 0` (con el árbol de trabajo, y de nuevo sobre `35b4e7b86`).
- eslint de los archivos tocados: limpio.
- Mutación (no commiteada, revertida): volver a `c.spec.n === 5` en `useYear2026.ts` hace caer 3 tests de `use-year-2026.test.ts`.
- Greps: `ranking|puesto` en código de `year-copy.ts` = 0; `TenureUnit` en `year-types.ts` = 0; `n === 5` en `useYear2026.ts` = 0; `card3With` = 0. Lo que queda de la tarjeta 3 vieja: «Mi camino recién empieza» (bienvenida, `year-copy.ts`), `tenure` del nivel de la respuesta (bienvenida) y el literal `lineSpec` de `year-layout.test.ts` (modo línea, a propósito).

## Supuestos

- `YEAR_CARD_N` se fija con un test en `year-copy.test.ts` (el mismo literal que el de la API).
- Un porcentaje se muestra solo si es entero entre 1 y 100 y el nombre de sede no está vacío; si no, esa mitad se descarta (sin ninguna, null).
- `year-layout.test.ts` y `compose-year-card.test.ts` trabajan con las tarjetas con número grande (1, 2, 5, 6): la 3 con `lead` y la 4 en lista las prueba el plan 18 con su dibujo. Por eso el test de composición pasó de 6 a 5 specs (4 + bienvenida).
- «justo» del demo trae las tarjetas 1, 3, 4, 6 (no 2 ni 5), según el plan.

## Deviations from Plan

- **Rojo no anotado**: escribí los tests de `year-copy` y la implementación en la misma pasada, sin correr antes el rojo (corrí la suite ya con la implementación: 1 fallo, un error de mi propio test del dato «en El Templo», arreglado). La detección del índice de la general sí se verificó con la mutación de arriba.
- **Commit 1 con tipos rojos en `HEAD`**: `use-year-2026.test.ts` (fixtures viejos, no figura en la tarea 2 del plan) quedó para el commit 2, así que sobre `1c7bd404b` solo `check.sh app` daba 2 errores (`nuevos 2`); con el árbol completo y en `35b4e7b86` da `nuevos 0`. Los dos commits son consecutivos y sin push.

## Known Stubs

Ninguno. La lista y el `lead` aún no se dibujan: es el alcance del plan 18.

## Threat Flags

Ninguno. T-225-43 (líneas desconocidas o no mostrables se saltean) y T-225-44 (barrido sin «ranking/puesto/posición/clase» incluyendo `lead` y filas) cubiertos con tests.

## Self-Check: PASSED
