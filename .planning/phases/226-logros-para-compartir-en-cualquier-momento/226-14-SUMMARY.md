---
phase: 226-logros-para-compartir-en-cualquier-momento
plan: 14
subsystem: app
tags: [share, achievements, compositor, canvas, svg, tdd]
requires: ["226-13"]
provides:
  - "compose-piece-card.ts: case 'svg' (drawPieceSvg) que dibuja el halo, la moneda y la contramarca de la hazaña"
  - "canvas-compose.ts: loadImage(src, size?) con ancho y alto explícitos antes de la dirección"
  - "SharePage.vue: allowsPhoto (la hazaña no ofrece foto)"
affects: [226-15]
key-files:
  created:
    - el-templo-app/src/modules/share/__tests__/compose-piece-card-achievement.test.ts
    - el-templo-app/src/modules/share/__tests__/share-page-achievement-source.test.ts
  modified:
    - el-templo-app/src/modules/share/compose-piece-card.ts
    - el-templo-app/src/utils/canvas-compose.ts
    - el-templo-app/src/pages/SharePage.vue
key-decisions:
  - "Si no carga el halo, la moneda o la contramarca, la pieza se rechaza entera con «No se pudo cargar la moneda» (sin el SVG): nunca sale una imagen a medias"
  - "La hazaña no ofrece foto en la pantalla de compartir (decisión del planificador, a confirmar en el UAT)"
metrics:
  tasks: 2
  commits: 3
---

# Phase 226 Plan 14: Dibujo de la hazaña y compartir sin foto Summary

El compositor de piezas dibuja ahora la hazaña: un caso `svg` carga cada dibujo del layout (halo, moneda, contramarca) como imagen `data:` con ancho y alto explícitos, la espera, la dibuja en su caja y la suelta en el `finally`. La pantalla de compartir (223) no ofrece foto cuando la pieza es una hazaña. Con esto se llega, desde «Mis hazañas», a la imagen y al menú del teléfono.

## Commits

| Commit | Mensaje |
| ------ | ------- |
| `24a5e32f3` | test(226-14): dibujo de la pieza de hazaña (rojo) |
| `6d4f37ef7` | feat(226-14): el compositor dibuja la moneda de la hazaña |
| `79a009905` | feat(226-14): compartir una hazaña sin foto |

Más el commit de este resumen.

## Número de partida

`vitest run src/modules/share/__tests__` ANTES de tocar nada: **39 archivos, 1202 tests** (lo dice el SUMMARY del plan 13). Después de la tarea 1: **40 archivos, 1221 tests** (+19). Al terminar: **41 archivos, 1230 tests en verde** (+9 en el test de fuente de la página).

## Qué se hizo

- `compose-piece-card.ts`: `drawPieceSvg(ctx, el, res)` carga `coinDataUrl(el.svg)` (la misma fuente de moneda que la pantalla, D-23) con `loadImage`, mete la imagen en `res.images` (se suelta en el `finally` del compositor) y llama a `ctx.drawImage(img, el.x, el.y, el.width, el.height)`. Si la carga falla lanza `No se pudo cargar la moneda`, sin el SVG ni la dirección; el log existente (`error`, `kind`, `photo`) no lleva nada de la pieza. `case 'svg'` en el `switch`; cabecera actualizada. Sin números de posición, colores ni `innerHTML`.
- `canvas-compose.ts`: `loadImage(src, size?)`. Con `size`, el elemento recibe `width` y `height` ANTES de asignar la dirección (WebKit los pide para pintar un SVG). Sin `size` el comportamiento es el de siempre (los demás usos no cambian).
- `SharePage.vue`: `allowsPhoto = computed(() => piece?.key.kind !== 'achievement')`. Cuelga de `allowsPhoto` el chip `share-photo`, el chip `share-remove-photo`, el selector nativo de cámara/galería y el `<input type=file>`. El grupo de relieves, el interruptor del código, el `watch([photoState.photo, withCode, relief])` y el `+N` (`auraOffer` del contexto del servidor) no se tocaron.

## Verificación

| Verificación | Resultado |
| ------------ | --------- |
| RED de la tarea 1 | 15 de 19 tests fallan antes de implementar (los 4 que pasan son los de relieve/logo, que ya existían) |
| `compose-piece-card-achievement.test.ts` | 19 tests en verde |
| `share-page-achievement-source.test.ts` | 9 tests en verde |
| `vitest run src/modules/share/__tests__` | 41 archivos, 1230 tests en verde |
| `vitest run src/utils src/modules/bar-challenge` (usan `loadImage`) | 70 archivos, 1415 tests en verde |
| Tests existentes sin tocar | `git diff --quiet 2a40e1954` sobre `compose-piece-card-source.test.ts`, `compose-piece-card.test.ts`, `share-page-source.test.ts`, `share-photo-source.test.ts`: sin diferencias; la foto dorada del año y los tests de semana, mes, invitación y año siguen en verde |
| `check.sh app` | `app total 8 nuevos 0` (tras cada tarea) |
| ESLint (archivos tocados) | limpio |
| Prettier | aplicado a mis archivos |

## Mutaciones (después de commitear, deshechas; `git status` limpio)

| Mutación | Qué cayó |
| -------- | -------- |
| (a) no guardar la imagen del SVG en `res.images` | 3 tests: «suelta todas las imágenes» (al terminar bien, tras fallar la moneda, tras fallar el JPEG) |
| (b) `loadImage` sin el tamaño de la caja | «cada SVG se carga con el ancho y el alto de su caja ya puestos (WebKit)» |
| (c) sacar `v-if="allowsPhoto"` del chip de foto | «el chip de agregar o cambiar la foto va bajo allowsPhoto» y «allowsPhoto se usa en exactamente esos cuatro lugares» |

## Supuestos

- **`loadImage` suma un parámetro opcional** (`size`). El plan no lista `canvas-compose.ts`, pero la indicación del orquestador pide «imagen con width/height explícitos» y `loadImage` crea el elemento: era la única forma de ponerlos antes de la dirección. Es retrocompatible (los demás usos y sus tests no cambian).
- **Un solo mensaje para los tres SVG**: «No se pudo cargar la moneda» sirve para el halo, la moneda y la contramarca (la pantalla solo muestra «Reintentar»).
- **Esperar la carga** es el `onload` de `loadImage`; no se agregó `img.decode()` (el lienzo falso no lo tiene y `onload` basta con un SVG `data:`).
- **Orden de los tests de la tarea 2**: la página se editó antes del test de fuente (la tarea 2 del plan no es `tdd`); la mutación (c) comprueba que el test falla sin el cambio.
- La foto se sigue pasando al compositor (`photo: photoState.photo.value`): la hazaña la ignora en el layout (plan 13), no en la página.

## Desvíos

- Ninguno respecto del plan, salvo el cambio retrocompatible de `canvas-compose.ts` descrito arriba.

## Bugs o sorpresas

- Ninguno en código previo. El lienzo falso trata toda dirección `data:` como foto de 1200 x 1600; para ver el tamaño puesto antes de la dirección, el test envuelve `Image` con un `Proxy` (el helper `fake-canvas.ts` no se tocó).
- Sin verificar en un navegador real: el comportamiento de WebKit (lienzo «manchado» al dibujar SVG, T-226-29) queda para el UAT en un iPhone; si el JPEG no se puede exportar, el compositor rechaza y la pantalla ofrece «Reintentar» y «compartir solo el link».

## Known Stubs

Ninguno.

## Threat Flags

Ninguno fuera del registro del plan. T-226-22: el SVG sale del layout (código propio, sin texto del servidor) y se carga como `<img>`. T-226-30: el log no lleva el SVG ni el contenido de la pieza (tests de «el halo», «la moneda» y «la contramarca»).

## Self-Check: PASSED

Archivos y commits verificados (`24a5e32f3`, `6d4f37ef7`, `79a009905`).
