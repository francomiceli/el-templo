---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 15
subsystem: app
tags: [agora, encuentro-card, novelty, tokens]
requires: ["221-14"]
provides:
  - "EncuentroCard.vue: props context ('mi-templo' | 'agora', por defecto 'mi-templo') e isNew (por defecto false)"
  - "_premium-card.scss: tokens $pd-sand, $pd-light-line-soft y $pd-seg-track"
  - "encuentro-view.ts: ENCUENTRO_CARD_SKELETON_PX (194), compartida por Mi Templo y Ágora"
  - "AGORA_COPY.newLabel = 'Nuevo'"
affects: [221-16, 221-17, 221-18, 221-19, 221-20, 221-21]
key-files:
  modified:
    - el-templo-app/src/css/_premium-card.scss
    - el-templo-app/src/utils/encuentro-view.ts
    - el-templo-app/src/modules/progression/components/EncuentroCard.vue
    - el-templo-app/src/modules/progression/components/__tests__/encuentro-card-source.test.ts
    - el-templo-app/src/modules/progression/pages/MiTemplo.vue
    - el-templo-app/src/constants/agora-copy.ts
    - el-templo-app/src/constants/__tests__/agora-copy.test.ts
decisions: []
requirements: [COM-07]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 15: la tarjeta del encuentro para Ágora Summary

La tarjeta de Mi Templo sirve ahora en Ágora: la distancia es el rótulo, la marca "Nuevo" (punto + palabra) va al lado y la raíz se estira para que una fila de tarjetas mida lo mismo. Mi Templo no pasa las props nuevas y se ve como antes. Se trabajó en `/home/franco/projects/et-comunidad-2-app` (rama `feat/comunidad-2-app`, comprobada con `pwd` y `git rev-parse --abbrev-ref HEAD` antes de escribir y antes del commit). No se tocó `/home/franco/projects/et-comunidad-2` ni `/home/franco/projects/el-templo`.

## Commits

| Hash | Título |
|---|---|
| `753582207` | feat(221-15): la tarjeta del encuentro para Ágora (distancia como rótulo y "Nuevo") |
| (este documento) | docs(221-15): resumen del plan |

## Comprobado al empezar

`EncuentroCard.vue` tenía el Aura de fondo de la 220.1 (`asistoAuraBackdrop`, clase `enc-card__foot--aura`) y su test de fuente existía; `AGORA_COPY` y `useAgoraStore` existen (plan 14, HEAD `318631bb4`). Árbol limpio.

## Qué se hizo

- `EncuentroCard.vue`: `withDefaults` con `context?: 'mi-templo' | 'agora'` (`'mi-templo'`) e `isNew?: boolean` (`false`); las cuatro props de antes no cambian. Cabecera: el rótulo (`kicker`) y, solo con `isNew`, `<NoveltyDot />` más `<span class="enc-card__new" aria-hidden="true">{{ AGORA_COPY.newLabel }}</span>` (Montserrat 13/700, `$pd-ink`, 4 px a la derecha del punto, que ya trae sus 8 px). La parte derecha (`N fechas` o distancia) está en `<template v-if="context === 'mi-templo'">`. Sin etiqueta de Aura en la primera línea (Ajuste 1). El pie, el fondo de Aura, los estados y los textos no se tocaron.
- Estilos: `.enc-card` con `display: flex; flex-direction: column`, `&__body` con `flex: 1`; `$wait-bg` y `$foot-line` reemplazadas por `$pd-sand` y `$pd-light-line-soft` y borradas.
- `_premium-card.scss`: `$pd-sand`, `$pd-light-line-soft`, `$pd-seg-track` con su comentario.
- `encuentro-view.ts`: `ENCUENTRO_CARD_SKELETON_PX = 194` (el valor que tenía `MiTemplo.vue`, sin cambios de la 220.1) con el comentario de la constante vieja.
- `agora-copy.ts`: `AGORA_COPY.newLabel = 'Nuevo'` (su uso en `src/` es `EncuentroCard.vue`, así que el test "toda clave se usa" pasa).

## Resultado exacto de cada comando

| Comando | Resultado |
|---|---|
| RED (los casos nuevos antes de implementar) | 8 rojos (los de contexto, estilos, constante) |
| `vitest run encuentro-card-source.test.ts` | 28 de 28 verdes (los casos de la 220.1 sin modificar) |
| `vitest run agora-copy.test.ts` | 32 de 32 verdes |
| `vitest run encuentro-view.test.ts` y `pages/__tests__` | 129 y 3 verdes |
| Suite completa (`--exclude test/level-display.test.ts`, 31 s) | **168 archivos, 3072 tests verdes** (antes 3057: +15 casos nuevos) |
| `vue-tsc` por pares | IGUAL a "Pares de la app": 11 pares (3 axios-refresh-lock TS2322, 4 axios TS2339, 4 sentry TS2339, 1 staging-marker, 1 featureFlags, 2 OnboardingQuestion, 1 ChangePasswordPage, 1 IndexPage, 1 router/index TS2307, 1 routes TS7016, 1 logger) |
| eslint (los 7 archivos) | 0 errores; 1 aviso de que no hay config para `_premium-card.scss` (no es JS) |
| prettier `--write` | aplicado antes del `git add` (reformateó el test; se volvió a correr) |
| SCSS `220-scss-check.cjs` | `OK` en `EncuentroCard.vue` y `MiTemplo.vue` |
| grep `wait-bg\|foot-line` en `EncuentroCard.vue` (sin líneas de comentario) | 0 |
| grep `pd-sand` en `_premium-card.scss` | presente |

## Mutaciones (copia al scratchpad, restauración comprobada con `cmp`)

| # | Mutación | Resultado |
|---|---|---|
| (a) | la parte derecha de la cabecera siempre (`v-if="true"` en vez de `context === 'mi-templo'`) | **mordió**: 1 rojo, "la parte derecha de la cabecera sale cuando el contexto es agora" |
| (b) | quitar `aria-hidden` de la palabra "Nuevo" | **mordió**: 1 rojo, caso de "Nuevo" |
| (c) | quitar `flex-direction: column` de la raíz | **mordió**: 1 rojo, "la raíz es una columna flex y el cuerpo se estira" |
| (d) | "Nuevo" siempre (`v-if="true"` en lugar de `isNew`) | **mordió**: 1 rojo, caso de "Nuevo" |

Todas restauradas (`RESTORED` con `cmp`). Nota: la primera tanda de las mutaciones la corrí con un `grep` mal armado que no mostraba los rojos; la repetí completa con el filtro correcto y los resultados de arriba son los de la segunda tanda.

## Desviaciones y decisiones

1. **`MiTemplo.vue` cambia 3 líneas, no 2.** El plan dice "solo el import y el borrado de la local". Como la constante exportada se llama `ENCUENTRO_CARD_SKELETON_PX` (nombre del contrato) y la local era `ENCUENTRO_SKELETON_PX`, la plantilla también cambió su `:height=`. Es la forma más corta; el valor (194) no cambia.
2. **Envoltorio `.enc-card__lead` en la cabecera.** El plan no lo nombra. Hace falta para que el rótulo, el punto y la palabra queden pegados a la izquierda aunque la cabecera tenga `justify-content: space-between` y `gap: 8px` (sin él, el `gap` sumaría 8 px al margen que ya trae `NoveltyDot`, y con `space-between` el punto se iría al medio). En Mi Templo la cabecera sigue teniendo dos hijos (el envoltorio y la parte derecha): mismo alto (16 px del renglón) y mismas posiciones. Es el único cambio de DOM que ve Mi Templo y queda para el UAT.
3. **`flex: 1` literal** en el cuerpo (como pide el plan), no `flex: 1 1 auto`. En un contenedor columna de alto automático el `flex-basis: 0%` se resuelve como contenido, así que no cambia el alto en Mi Templo; si en algún iOS viejo el cuerpo colapsara, es lo primero a mirar.
4. **Orden RED/GREEN respetado:** los casos se escribieron y se vieron rojos (8) antes de tocar la tarjeta.
5. `min-height: 24px` del encabezado y la etiqueta de Aura: no se hacen (Ajuste 1).

## Known Stubs

Ninguno. `isNew` y `context` los pasa la página (plan 16); mientras nadie los pase, la tarjeta se comporta como antes.

## Threat Flags

Ninguno nuevo. T-221-60: sin `getBoundingClientRect`, `offsetWidth`, `offsetHeight` ni `ResizeObserver` (caso del test de fuente). T-221-62: props con valor por defecto, los casos de la 220.1 corren sin modificarse, `MiTemplo.vue` cambia solo la constante.

## Para el orquestador

- `EncuentroCard.vue` (en `modules/progression/components/`, NO se movió): props `encuentro`, `kicker` (en Ágora, la distancia: `railKicker(e, now)`), `now`, `busy`, `context?: 'mi-templo' | 'agora'`, `isNew?: boolean`. Eventos: `open`, `attend(waitlist)`, `reserve`. Con `context="agora"` solo se oculta la parte derecha; la página tiene que pasar `kicker` ella misma.
- Para Ágora, el plan 16 pasa `context="agora"` y `:is-new="item.isNew"`, y para el esqueleto usa `ENCUENTRO_CARD_SKELETON_PX` de `src/utils/encuentro-view`.
- Tokens listos: `$pd-sand`, `$pd-light-line-soft`, `$pd-seg-track` (los tres sin uso todavía salvo los dos de la tarjeta; el tercero es para `OlimpoTables`).
- `AGORA_COPY.newLabel` ('Nuevo'). Los demás textos de la tarjeta siguen en `encuentros-copy.ts`.
- La raíz de la tarjeta es columna flex: en una fila (`display: flex` con `align-items: stretch`) todas miden la más alta sin nada más.

## Para el UAT (nadie vio la pantalla: mirar en un teléfono)

1. **Mi Templo, tarjeta del próximo encuentro:** debe verse igual que antes (rótulo "PRÓXIMO ENCUENTRO" a la izquierda, distancia o "N fechas" a la derecha, mismas alturas y márgenes). Es lo que más puede haber movido el `display: flex` nuevo de la raíz y el envoltorio del rótulo. Comparar con una captura de antes si hay.
2. **Esqueleto de Mi Templo:** al cargar, el hueco reservado mide lo mismo que la tarjeta (194 px sin aviso); no debe saltar al llegar el dato.
3. **Pie a 320, 360 y 390 px de ancho:** con cupo lleno (botón "Lista de espera") y con lista de espera (pastilla arena "Sos el 5.º en espera"): el contador, las caras y el botón no se pisan; con "Asisto" y Aura, el número de fondo sigue recortado como en la 220.1. La pastilla de espera usa ahora `$pd-sand` (mismo `#f3ede4`) y el separador del pie `$pd-light-line-soft` (mismo `#f0e8dc`): no debe cambiar ningún color.
4. **Cuando exista la fila de Ágora (plan 16):** con un encuentro nuevo se ve "● Nuevo" a continuación del rótulo, el punto a 8 px y la palabra a 4 px, sin nada a la derecha; un lector de pantalla dice "Novedad" una sola vez (la palabra visible está oculta). Con dos tarjetas de distinto alto en la misma fila, las dos miden lo mismo y el pie queda abajo.

## Self-Check: PASSED

- Existen los 7 archivos modificados y el commit `753582207` está en `feat/comunidad-2-app` (`git log --oneline -1`).
- Las cuatro mutaciones restauradas con `cmp`; `git status --short` sin cambios pendientes antes de este documento.
