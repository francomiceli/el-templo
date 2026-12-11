---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 09
subsystem: app
tags: [share, achievements, coin, svg, tdd]
requires: ["226-01", "226-06", "226-07"]
provides:
  - "achievement-types.ts: contrato de GET /achievements en la app, MEDAL_ORDER, familias y decodificación de refs"
  - "achievement-coin.ts: coinSvg, haloSvg, contramarkSvg, coinMetalOf, COIN_METALS, COIN_SYMBOLS, coinPolygon, coinDataUrl"
affects: [226-10, 226-11, 226-12, 226-13, 226-14, 226-15]
key-files:
  created:
    - el-templo-app/src/modules/share/achievement-types.ts
    - el-templo-app/src/modules/share/achievement-coin.ts
    - el-templo-app/src/modules/share/__tests__/achievement-types.test.ts
    - el-templo-app/src/modules/share/__tests__/achievement-coin.test.ts
key-decisions:
  - "La moneda sale de una sola fuente (SVG por código) y se muestra como imagen con coinDataUrl, nunca con v-html"
  - "Cobre desde antigüedad 12, sesiones 100, especiales 5, podio 5 (cortes del oro del sketch)"
metrics:
  tasks: 2
  commits: 4
---

# Phase 226 Plan 09: Contrato de hazañas y moneda en SVG Summary

La app ya conoce el contrato de `GET /members/share/achievements` y tiene el generador de la moneda (dirección A del sketch 059, bronce y cobre, reloj de arena en «La Histórica»), sin texto adentro y con ancho y alto explícitos. Sin pantallas todavía.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `8506395fb` | test(226-09): contrato de las hazañas en la app (rojo) |
| `fa31c0146` | feat(226-09): tipos y familias de las hazañas en la app |
| `375dfc25b` | test(226-09): moneda en SVG (rojo) |
| `01667e6dd` | feat(226-09): moneda de las hazañas en SVG |

Más el commit de este resumen.

## Número de partida

`vitest run src/modules/share` en la app, ANTES de tocar nada: **33 archivos, 1030 tests en verde**. Al terminar: **35 archivos, 1072 tests en verde** (+13 de tipos, +29 de moneda).

## Qué se hizo

- `achievement-types.ts` (puro): `MedalKey`, `MEDAL_ORDER`, `ACHIEVEMENT_REF_BASE`, `ACHIEVEMENT_FAMILY`, `SESSION_STEPS`, `SPECIAL_STEPS`, las interfaces de la respuesta (`AchievementStepMedal`, `AchievementTenureMedal`, `AchievementCountMedal`, `AchievementPodiumItem`, `AchievementPodiumMedal`, `AchievementMedals`, `AchievementsData`, `AchievementsResponse`) y `achievementFamilyOf`, `achievementDatoOf`, `medalKeyOfFamily`, `podiumPeriodOfRef` (misma decodificación que la API, con ida y vuelta por `Date.UTC`). El contrato se contrastó campo por campo con `shareAchievementsResponseSchema` de `schemas.ts` (tenure con `months`, sessions y specials con `count`, los seis campos de escalón con `null` donde la API los permite, podio con `count` y `recent`, los siete campos de cada podio).
- `achievement-coin.ts` (puro): puerto línea por línea de `A_SYM`, `METALS`, `coinPoly` y `A_medal` del sketch, sin la contramarca. Bronce y gris con los valores exactos del sketch; cobre `#f6c2a6 / #d07a52 / #a24a2c / #6e2a17`, base `#bd6440`. `coinSvg` valida el tamaño (entero entre 8 y 1080), usa el id `coin-{key}-{metal}`, gráfila de 36 puntos desde 60 px y de 22 por debajo, relieve de tres capas; la gris lleva el símbolo al .5 y las rayas del cospel. `haloSvg` (degradé .92 / .75 al 38 % / 0 al 70 %, radio de media diagonal como en CSS) y `contramarkSvg` (rx = .32 del alto) sin texto. `coinDataUrl`.
- Revisión visual: se renderizó una hoja con las cuatro monedas en bronce, cobre y gris (ImageMagick) y se miró: el reloj de arena, las anillas, la antorcha y el podio con estrella se leen, el bronce y el cobre se distinguen, la gris es un cospel sin acuñar. La hoja es temporal (en el directorio de trabajo de la sesión), no se commitea.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| RED de ambos tests | falla por módulo inexistente antes de implementar |
| `achievement-types.test.ts` | 13 tests, 41 `expect(` |
| `achievement-coin.test.ts` | 29 tests, 90 `expect(` |
| `vitest run src/modules/share` completo | 35 archivos, 1072 tests (partida 33 / 1030); los tests del año y de las piezas intactos y en verde |
| `grep -cE 'document\|window\|getContext\|console'` en `achievement-types.ts` | 0 |
| `grep -ciE 'document\|window\|getContext\|console\|oro'` en `achievement-coin.ts` | 0 |
| `grep -c "<text"` en `achievement-coin.ts` | 0 |
| `check.sh app` | `app total 8 nuevos 0` (tras cada tarea) |
| ESLint (4 archivos) | limpio |
| Prettier (4 archivos) | aplicado antes de commitear |

## Mutaciones (no commiteadas; el archivo se restauró desde una copia, árbol limpio)

| Mutación | Qué cayó |
| -------- | -------- |
| (a) trazo del reloj de arena cambiado por otro en `tenure` | «La Histórica lleva el reloj de arena» |
| (b) `<text>` agregado al SVG de la moneda | «lleva ancho y alto explícitos… y ningún texto» y «no dibuja texto y no nombra el oro» |
| (c) cobre de sesiones en 150 | «sesiones: bronce hasta 50, cobre desde 100» |
| (extra, en `achievement-types.ts`) `SESSION_STEPS` con 75 en vez de 100 | «los escalones de sesiones y de especiales son los mismos» (el que lee la API) |

## Supuestos

- `achievement-coin.ts` importa el VALOR `MEDAL_ORDER` de `achievement-types.ts` (para la semilla = posición + 1) además del tipo `MedalKey`; el plan decía «solo tipos». Es un archivo puro, así que no cambia nada.
- `contramarkSvg` dibuja el borde con `rgb(240,213,143)` y `stroke-opacity=".55"` (equivale al `rgba(240, 213, 143, .55)` del sketch) y valida enteros positivos hasta 2160. `haloSvg` valida además que el color sea hex de seis cifras (T-226-22).
- El cobre es la propuesta del plan, a confirmar en teléfono. Los cortes de cobre son los del oro del sketch (antigüedad 12, sesiones 100, especiales 5, podio 5).
- El gradiente del halo usa `r=".7071"` (media diagonal) para imitar el `radial-gradient(circle, …)` de CSS, que llega a la esquina.

## Desvíos

- El test de la moneda gris del RED esperaba también `base`/`hi` de `COIN_METALS.gris` dentro del SVG gris; en el sketch la gris dibuja su símbolo con grises fijos (`#7c766d`, `#b2aba1`) y solo usa del metal las cuatro paradas del degradé. Se corrigió el test (la expectativa era errónea, no el código) en el commit de la implementación.

## Bugs o sorpresas

Ninguno. Nota para los planes siguientes: el SVG se muestra siempre como `<img src=coinDataUrl(...)>`; el número de la moneda es CSS en pantalla y texto del lienzo en la pieza (la moneda de `coinSvg` nunca lo lleva).

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan (T-226-22 y T-226-23 mitigados: parámetros acotados con tests que lanzan, y el test que lee las reglas de la API).

## Self-Check: PASSED

Archivos y commits verificados (`8506395fb`, `fa31c0146`, `375dfc25b`, `01667e6dd`).
