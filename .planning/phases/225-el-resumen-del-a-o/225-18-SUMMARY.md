---
phase: 225-el-resumen-del-a-o
plan: 18
subsystem: app/share
tags: [share, year-summary, layout, list, percent-card]
requires: [225-17]
provides:
  - layoutList (tarjeta 4, filas «+ DE / número / etiqueta»)
  - hero.lead encima del número y unidad en hasta 2 renglones (tarjeta 3)
  - roles heroLead, listPrefix, listValue, listLabel
key-files:
  modified:
    - el-templo-app/src/modules/share/year-layout.ts
    - el-templo-app/src/modules/share/__tests__/year-layout.test.ts
    - el-templo-app/src/modules/share/__tests__/compose-year-card.test.ts
metrics:
  tasks: 2
---

# Phase 225 Plan 18: Layout de la tarjeta 3 (con `lead`) y de la tarjeta 4 en lista Summary

`year-layout.ts` dibuja la lista de ejercicios (1 a 4 filas) y la tarjeta del porcentaje («ESTOY DENTRO DEL» / número / unidad en hasta 2 renglones). `compose-year-card.ts` NO se tocó: dibuja cualquier `text` ubicado.

## Commits

- `4c6f3c105` feat(225-18): la lista de ejercicios y la tarjeta del porcentaje
- `15bc78344` test(225-18): el compositor dibuja la lista y el porcentaje

## Qué se hizo

- `YEAR_LAYOUT.unit` suma `wrapMinSize: 33` y `maxLines: 2`. `layoutUnit`: si a 39 entra, igual que antes; si no y un renglón quedaría por debajo de 33, se parte con `wrapText` al mayor tamaño entre 39 y 20 en que los renglones (<= 2) entran.
- `hero.lead`: renglón en el estilo de la unidad (800, .22em, `accent`, `fitSize` con piso 33) encima del número; el número queda a `unit.marginTop` (30) del `lead`.
- `YEAR_LAYOUT.list` con los valores de partida del plan, sin cambios: `marginTop 48`, `startSize {1:168, 2:168, 3:138, 4:114}`, `minSize 60`, `prefixRatio .36`, `prefixGapEm .12`, `labelSize 36`, `labelMinSize 26`, `labelMaxLines 2`, `labelGap 36`, `rulePad 24`, `bottomClearance 36`; sumé `step: 6` y `prefixRaise: 0.7` (constantes que el plan tenía en prosa).
- `layoutList`/`buildList`: «+ DE» a la izquierda con la cima alineada al número, números en una sola columna, etiquetas en una sola columna, bloque de etiqueta centrado en la altura del número, raya `tan` entre filas (sin raya antes de la primera). Achique: 1) número de a 6 px si una etiqueta no entra en 2 renglones o una palabra se sale; 2) etiqueta de a 1 px hasta 26; 3) número de a 6 px si pisa `band.top - 36`.
- `layoutYearCard`: `welcome = spec.welcome === true` (ya no `hero === null`); con `list` no vacía se llama a `layoutList` y no hay número grande ni datos. El cuerpo del número grande y los datos pasó a `layoutHeroAndFacts` (misma lógica de antes con `lead` y unidad en renglones).
- Tests: 16 casos nuevos en `year-layout.test.ts` (bloques `lista de ejercicios (D-31)` y `tarjeta del porcentaje (D-30)`), 2 en `compose-year-card.test.ts`.

## Verificación

- `vitest year-layout.test.ts`: 50 en verde (antes 34).
- `vitest src/modules/share src/modules/progression/pages/__tests__`: 28 archivos, 541 en verde (antes 523).
- `check.sh app`: `app total 8 nuevos 0`.
- eslint de los tres archivos: limpio.
- Mutaciones (no commiteadas, revertidas): (a) `welcome = spec.welcome === true || spec.hero === null` rompe 10 tests; (b) sin el achique por etiqueta rompe 2; (c) `wrapMinSize: 20` rompe 2.

## Valores medidos con la medida falsa del test

- «QUE MÁS ENTRENÓ EN CONSTITUCIÓN» sale en un renglón a 34 px (931 de ancho); «… JUAN B. JUSTO» a 34 px; «… MORENO» a 39 px; «… TODAS LAS SEDES» y una calle muy larga, 2 renglones.
- Número del porcentaje con el dato «2% / DE TODAS LAS SEDES» y calle larga: 300 px (no 336), fin del contenido 1345,7.

## Supuestos

- Aplico la regla del plan al pie de la letra: un renglón a >= 33 px NO se parte. Con la medida falsa del test, «Juan B. Justo» y «Constitución» quedan en un renglón a 34 px; con la Montserrat real puede ser más ancha y partirse. Si en las capturas del plan 19 una calle sale demasiado chica en un renglón, subir `wrapMinSize` (p. ej. a 36) lo parte antes. Los tests no asumen una u otra salida (<= 2 renglones, >= 33, dentro de 936).
- Etiquetas de la lista en Montserrat 800 (no Geologica), como las unidades.

## Desvíos

- **[Rule 1/2 - número chico]** El plan pide número a 336 en la tarjeta 3 Y que con el dato «2% / DE TODAS LAS SEDES» termine antes de `band.top`. Con el `lead` (+78 px) y la unidad en dos renglones eso no entra a 336 (da ~1420 contra 1347). Agregué un achique del número grande de a 6 px mientras los datos pisen la franja (piso 60). Sin dato o con unidad corta queda a 336 (test); con el dato y calle larga baja a 300. Afecta a cualquier tarjeta con número grande que pisara la franja; las existentes no la pisaban y no cambian (suite verde).
- **Rojo no anotado**: escribí la implementación antes de los tests de layout (corrí vitest con la suite vieja en verde y después con los tests nuevos en verde). La verdad de los tests se comprobó con las tres mutaciones de arriba.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-225-46: tests de márgenes, franja de Instagram y fin antes de la franja con 4 filas y los peores valores.

## Self-Check: PASSED

- `year-layout.ts`, `year-layout.test.ts`, `compose-year-card.test.ts` modificados y commits `4c6f3c105` y `15bc78344` presentes en `feat/compartir-logros`; el árbol solo queda con `.planning/STATE.md` modificado (no es mío).
