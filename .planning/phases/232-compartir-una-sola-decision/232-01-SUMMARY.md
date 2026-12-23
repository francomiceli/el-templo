---
phase: 232-compartir-una-sola-decision
plan: 01
subsystem: share
tags: [layout, canvas, sticker, hazañas]
requires: []
provides:
  [
    composePieceCutout,
    stickerPlateOf,
    "PIECE_RELIEFS[id].short",
    "CodeBandOptions.top",
  ]
key-files:
  created:
    - el-templo-app/src/modules/share/__tests__/piece-card-layout-achievement-golden.test.ts
    - el-templo-app/src/modules/share/__tests__/piece-card-layout-achievement-photo.test.ts
    - el-templo-app/src/modules/share/__tests__/compose-piece-cutout.test.ts
  modified:
    - el-templo-app/src/modules/share/year-layout.ts
    - el-templo-app/src/modules/share/piece-card-layout.ts
    - el-templo-app/src/modules/share/compose-piece-card.ts
requirements: [D-05, D-06, D-07, D-08]
---

# Fase 232, plan 01: diseño de la pieza

Placa más baja, degradé más suave, hazañas con foto o video y sticker suelto en PNG. Ninguna pantalla cambia todavía.

## Hecho

- **D-06.** Semana, mes e invitación sin foto: franja en 1488. Con foto o video: pie del código a 170 px del borde. «Mi 2026» y la hazaña sin foto no cambian (`layoutCodeBand` recibe `top`; por defecto usa el del año).
- **D-07.** Fundido al 0,82 con `reach` 200, velo 500 / 250 / 0,50 y sombra del título 0,42 / 120.
- **D-08.** Las cuatro clases de hazaña con foto: medalla de 270 px abajo a la derecha, sin halo, contramarca a la misma escala, datos sobre la franja. El bloque de datos es una sola función para las dos superficies.
- **D-05.** `composePieceCutout`: PNG del tamaño de la placa, transparente fuera de ella. Comparte el armado con `composePieceSticker` (`composeOverlay`).

## Commits

- `45d89a9bf` golden de la hazaña sin foto, antes de tocar el código
- `827f09731` franja y degradé
- `f1f89921c` hazañas con foto o video
- `8717db1b9` sticker suelto
- `test(232-01)` + docs: caso de unidad corta y este resumen

## Verificación

- `src/modules/share`: 72 archivos, 2003 tests en verde, y después 4 casos más en el archivo de la hazaña con foto (103 en verde).
- Tipos: 13 errores, los mismos de la base. Lint de `src/modules/share` limpio.
- `year-layout-golden` y su `.snap` sin tocar.
- Mutaciones, deshechas: franja del año a 1488 (caen 154 casos del golden), escala de la contramarca solo en `size` (caen 5) y `heroClearance` en −200 (caen 3).

## Desvíos

1. La ejecución se cortó con la tarea 3 sin guardar. Otra sesión la leyó, la verificó y la guardó sin cambiarle el código.
2. `heroClearance` en −200 solo rompía el test de la constante: con las unidades reales la columna ya achica el número antes que la medalla. Se sumó el caso «10000 con unidad corta».
3. En `piece-card-layout.test.ts` cambiaron dos cosas que el plan no nombraba y que salen de bajar la franja: la imagen del templo ahora entra entera (corrimiento 0), y el pie de la franja se compara con `1920 − codeBottomGap` en vez de `safeBottom`.

## Sin comprobar

- El dibujo real en un navegador: lo mira el plan 05 con capturas.
- La placa y el sticker en una historia de Instagram (Franco).
