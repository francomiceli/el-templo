---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 13
subsystem: app
tags: [share, achievements, piece, layout, tdd]
requires: ["226-09", "226-10", "226-12"]
provides:
  - "piece-copy.ts: AchievementCard, achievementCardOf, ACHIEVEMENT_TITLE; pieceCardOf manda las hazañas con ref válido a su tarjeta"
  - "piece-card-layout.ts: PieceSvgElement, PIECE_CARD.achievement, layoutAchievementCard (rama de layoutPieceCard)"
  - "year-layout.ts: roles de texto coinMark, heroSup, foot"
affects: [226-14, 226-15]
key-files:
  created:
    - el-templo-app/src/modules/share/__tests__/piece-card-layout-achievement.test.ts
  modified:
    - el-templo-app/src/modules/share/piece-copy.ts
    - el-templo-app/src/modules/share/piece-card-layout.ts
    - el-templo-app/src/modules/share/year-layout.ts
    - el-templo-app/src/modules/share/__tests__/piece-copy.test.ts
key-decisions:
  - "La hazaña nunca lleva foto: siempre crema con relieve (a confirmar en el UAT)"
  - "Podio: primer puesto en cobre, segundo y tercero en bronce (a confirmar en el UAT)"
metrics:
  tasks: 2
  commits: 4
---

# Phase 226 Plan 13: Pieza de hazaña en el layout Summary

La pieza de una hazaña existe como layout puro: una tarjeta propia (`AchievementCard`) que arma `pieceCardOf` y un layout con la geometría de la S3 del sketch 059 (por 3), con un elemento `svg` nuevo para el halo, la moneda y el fondo de la contramarca. El dibujo en el lienzo es del plan 14.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `e6b50c076` | test(226-13): tarjeta de hazaña (rojo) |
| `d1dedad93` | feat(226-13): tarjeta de hazaña en las piezas |
| `24ed22d04` | test(226-13): layout de la pieza de hazaña (rojo) |
| `8904ae781` | feat(226-13): layout de la pieza de hazaña |

Más el commit de este resumen.

## Número de partida

`vitest run src/modules/share` en la app ANTES de tocar nada: **38 archivos, 1155 tests en verde** (deducido: la primera corrida completa, ya con los 11 tests nuevos de la tarea 1, dio 1166). Al terminar: **39 archivos, 1202 tests en verde** (+11 en `piece-copy.test.ts`, +36 en el test nuevo del layout).

## Qué se hizo

- `piece-copy.ts`: `AchievementCard` (`medalKey`, `metal`, `mark`, `title`, `hero {value, sup, unitLines}`, `foot {name, period}`), `achievementCardOf(spec)` (null si el `ref` no es de ninguna familia) y la rama de `pieceCardOf`. El metal sale de `coinMetalOf(key, dato del ref)` (antigüedad, sesiones, especiales) y, en el podio, del puesto (`'1'` cobre, el resto bronce). La contramarca: `tenureFace(dato)` en antigüedad («2» / «años»), el número en sesiones, «×N» en especiales, null en el podio. El pie: `ACHIEVEMENT_NAMES[key]` en mayúsculas y, solo en el podio, `podiumFootText(ref)` (cadena vacía → null). La separación de la unidad en renglones se extrajo a `unitLinesOf` (la usan `plainCard` y la hazaña; sin cambio de comportamiento).
- `year-layout.ts`: solo se sumaron los tres roles `coinMark`, `heroSup`, `foot` a `YearTextRole` con su comentario.
- `piece-card-layout.ts`: `PieceSvgElement` (`kind: 'svg'`) en la unión `PieceElement`; `PIECE_CARD.achievement` (cada medida con la regla del sketch); `layoutAchievementCard` con medir y ubicar separados (`measureAchievement` achica el número y el pie, `placeCoin` ubica halo, moneda y contramarca); rama `card.kind === 'achievement'` en `layoutPieceCard` (con foto elegida sale igual, sobre el relieve por defecto); cinco fuentes nuevas en `pieceCardFontSpecs()` sin sacar ninguna.
- Geometría (todo ×3 del sketch): relieve hasta 900 con fundido desde el 55 %; halo 750 centrado en (540, 504); moneda 450 en (315, 276); contramarca con su caja terminando 63 a la derecha y 33 abajo de la moneda (fuente 90, relleno .2/.32/.18 em); logo 312 × 69 en (72, 864) con «MI HAZAÑA» al lado (Montserrat 800 30 px); número Montserrat 900 de 252 (caja de .8, tope 966, -.03 em) con el «º» al .42, la unidad en renglones a su derecha; regla en 1212, 4,5 de alto, de 72 a 1008; pie con tope en 1242 (nombre a la izquierda, período alineado a la derecha en 1008); franja desde 1347 con `layoutCodeBand`.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| RED de la tarea 1 | 12 tests fallan (11 nuevos + el `it` reemplazado) por módulo/rama inexistente antes de implementar |
| RED de la tarea 2 | 28 de 36 fallan antes de implementar |
| `piece-copy.test.ts` | 50 tests (39 de partida, con el `it` de un logro reemplazado, +11 nuevos) |
| `piece-card-layout-achievement.test.ts` | 36 tests |
| `vitest run src/modules/share/__tests__` completo | 39 archivos, 1202 tests en verde (partida 38 / 1155) |
| Golden del año (`year-layout-golden.test.ts` + snapshot) | intacto (`git diff --quiet 2a40e1954 -- __snapshots__` sin salida); `piece-card-layout.test.ts` y `piece-card-layout-photo.test.ts` también sin diferencias |
| `git diff HEAD~N -- year-layout.ts` | solo los tres roles y su comentario |
| `grep -cE 'document\|window\|getContext\|console'` en `piece-card-layout.ts` | 0 |
| `check.sh app` | `app total 8 nuevos 0` (tras cada tarea) |
| ESLint (4 archivos) | limpio |
| Prettier | aplicado a mis archivos |

## Mutaciones (después de commitear, deshechas con una edición puntual; `git diff` limpio)

| Mutación | Qué cayó |
| -------- | -------- |
| (a) moneda en y 300 | «la moneda es de 450, centrada, con el tope en 276» |
| (b) contramarca también en el podio (`achievementMark` devuelve un número) | «el podio no lleva la contramarca» (layout) y «podio de la semana: … sin contramarca» (copy) |

## Supuestos

- **Moneda centrada sin el corrimiento del sketch.** En el sketch la caja de la moneda lleva `padding-right` = corrimiento, lo que la corre ~31 px a la izquierda del centro. El plan pide `x` 315 (centrada) y se siguió el plan; la contramarca sobresale 63 a la derecha de la moneda como en el sketch.
- **El pie lleva un solo color.** El sketch pone «30 NOV AL 6 DIC» en negrita tinta y «AURA SUMADA ·» en terracota. El plan pide exactamente dos textos `foot` (nombre y período), así que el período entero va en terracota. Si en el UAT se quiere la parte en tinta, es partir ese texto en dos en `layoutAchievementCard` (y que lo dibuje el plan 14 igual que cualquier otro texto).
- **Antigüedad: dos textos `coinMark`** (el número a 90 y la unidad «años»/«meses» a 70,2 = .78 del anterior, con el espacio y el margen .12 em del sketch). El plan hablaba de «un texto `coinMark`»; en antigüedad hay dos. Sesiones y especiales llevan uno.
- El fundido del relieve es el del sketch (.55) y no el de las piezas de 225.1 (.6); el relieve termina en 900 (`reliefBottom`), pasándole a `reliefElement` el tope `900 - reliefReach`.
- Espaciado del «º»: el `letter-spacing` heredado en CSS es absoluto, así que el «º» usa `-.03 / .42` em para tener el mismo espaciado en px que el número.
- El número lleva -.03 em como en el sketch (las tarjetas del año bajaron a -.02 por dígitos fundidos a 336 px). A 252 px hay que mirarlo en la primera captura real (plan 14/15); si se funden, es una sola constante (`PIECE_CARD.achievement.hero.letterSpacingEm`).
- El pie se achica con `fitSize` (hasta 18) si el nombre y el período no entran juntos; con los textos reales de hoy entran sin achicar.

## Desvíos

- La tarea 1 necesitaba que `check.sh app` diera `nuevos 0` con la unión `PieceCard` ya ampliada, y `layoutPieceCard` aún no tenía su rama: se dejó un adaptador provisorio (`blockCardOf`) en ese commit, que la tarea 2 eliminó. No queda rastro.
- Cantidades de tests del plan (`min_lines: 140` del test): el archivo nuevo supera las 140 líneas con holgura.

## Bugs o sorpresas

- Ninguno en código previo. Un error mío del test (el `ref` de un podio de mes es `5000000 + YYMM`, no `5261100`) lo atrapó el RED→GREEN.
- `piece-card-layout.ts` pasó a importar `achievement-coin.ts` y `piece-copy.ts` a importar `achievement-copy.ts`, `achievement-coin.ts` y `achievement-types.ts` (todos puros); no hay ciclo (`achievement-copy` solo importa tipos de `piece-spec`).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan. T-226-22: los tres `svg` salen de `haloSvg`/`coinSvg`/`contramarkSvg` con parámetros acotados (test: un número `<script>` y una unidad `"><b>` nunca aparecen dentro de un svg; ninguno lleva `<text`). T-226-28: golden y tests existentes del layout sin cambios y en verde.

## Self-Check: PASSED

Archivos y commits verificados (`e6b50c076`, `d1dedad93`, `24ed22d04`, `8904ae781`).
