---
phase: 225-el-resumen-del-a-o
plan: 08
subsystem: app/share
tags: [share, year-summary, canvas, compose]
requires: [225-07]
provides:
  - composeYearCard(spec, invite): Promise<Blob> (JPEG 1080x1920, calidad 0,85)
affects: [225-09, 225-10, 225-11]
key-files:
  created:
    - el-templo-app/src/modules/share/compose-year-card.ts
    - el-templo-app/src/modules/share/__tests__/compose-year-card.test.ts
  modified:
    - el-templo-app/src/modules/share/compose-piece.ts
metrics:
  tasks: 1
  files: 3
  tests: 23
---

# Phase 225 Plan 08: dibujo de las tarjetas del año (app) Summary

`composeYearCard(spec, invite)` convierte una `YearCardSpec` en el JPEG de la tarjeta crema: pide las fuentes, mide con el `ctx.measureText` real, llama a `layoutYearCard` y pinta la lista de elementos tal cual (sin recalcular posiciones).

## Qué se hizo

- `compose-piece.ts`: solo se agregó `export` a `makeMeasure` y `drawSpaced` (diff de 2 líneas, comportamiento intacto).
- `compose-year-card.ts`:
  - Un canvas principal de 1080x1920 + canvas auxiliares (relieve y logo). Todo se anota en una lista y se suelta (ancho y alto a 0) en el `finally`; los auxiliares además se sueltan apenas se usan.
  - Orden: `ensureFonts(yearFontSpecs())` → medida real → `layoutYearCard` → fondo crema → `textBaseline = 'alphabetic'`, `textAlign = 'left'` → elementos en el orden que da el layout (relieve, logo, textos, regla, franja, textos de la franja) → `canvasToJpegBlob(…, 0.85)`.
  - Relieve (`bars-open.webp`): canvas auxiliar 1080x600; se dibuja con `ctx.filter = el.filter` solo si el navegador lo soporta; el fundido es un gradiente opaco→transparente del 66% al 100% con `destination-in`; luego se copia al principal en `(0, 0)`.
  - Logo: canvas auxiliar de 330x75, la imagen y `source-in` con el color del layout (tinta `#3d3732`).
  - Textos con `drawSpaced` (reusa `letterSpacing` nativo o letra por letra); los alineados a la derecha se dibujan con `x - width` en modo `left`, así el mismo camino sirve con y sin `ctx.letterSpacing`.
  - Ningún parámetro de foto ni nombre; `grep -c "photo\|Photo"` del archivo da 0. Los únicos dos activos que carga son `/bars-open.webp` y `/desafio-aura/el-templo.png` (repo, sin CDN).
- Test de 23 casos con un `createElement('canvas')` que devuelve un canvas simulado nuevo por llamada (principal y auxiliares) y anota texto, rectángulos, imágenes, filtros, gradientes y composición.

## Color de origen del logo

`public/desafio-aura/el-templo.png` es blanco (RGBA 958x216; los píxeles opacos son 255,255,255 o 252-254 en los bordes). El `source-in` lo pinta parejo de tinta; no hace falta ninguna corrección. Se dibuja a 330x75 (el alto del layout; la proporción real daría 74,4 px).

## Qué hace el camino sin `ctx.filter`

Si `'filter' in ctx` es falso, el relieve se dibuja sin filtro y se aproxima el tono sobre el canvas auxiliar: crema (`#f2ede5`) con `globalAlpha` 0,30 en `source-over` (lava el color) y otra pasada de crema con `multiply` y alpha 0,45. Después viene el fundido igual que siempre. Es una aproximación visual (los dos alphas son estimaciones, a revisar en un teléfono sin soporte); no rompe nada y el test lo cubre.

## Verificación

| Chequeo | Resultado |
|---|---|
| `vitest run compose-year-card.test.ts` | 23 de 23 (RED confirmado antes: módulo inexistente) |
| Con `compose-piece.test.ts` y `compose-piece-source.test.ts` | 3 archivos, 67 tests en verde |
| `vitest run src/modules/share` (app) | 21 archivos, 397 tests en verde (antes 20 y 374) |
| Mutaciones hechas a mano | `source-in`→`source-over`: 1 test falla. Sin `destination-in`: 1. Sin liberar canvas: 5. Sin `x - width` en textos a la derecha: 3. `auxCtx.filter` sin detectar: 1. Sin `textBaseline`: 1 (la primera pasada sobrevivió porque mi canvas falso arrancaba en `alphabetic`, igual que el real: lo cambié a `top` y ahora cae) |
| `eslint` de `compose-year-card.ts`, `compose-piece.ts` y el test | limpio |
| `check.sh app` | `app total 21 nuevos 0` (una pasada intermedia dio 8 nuevos por `'filter' in ctx` que estrecha el tipo a `never`; se resolvió con `supportsFilter()`) |
| `git diff` de `compose-piece.ts` | solo `export` en dos funciones |
| `grep -c "photo\|Photo"` en `compose-year-card.ts` | 0 |
| API / `lint:tenant` | no tocados |

## Supuestos

1. **Si el relieve o el logo no cargan, la función rechaza** (la conducta del plan: «el error sube»). La 223 en cambio sigue sin logo o sin fondo. Aquí la tarjeta sin relieve o sin logo no es la que se diseñó y los dos assets son del propio repo, así que un fallo implica un problema real; la pantalla (plan 09 o 10) debería mostrar el error y dejar reintentar.
2. **Línea base y medida real**: se dibuja exactamente `el.y` con `alphabetic`. Si en teléfono algún renglón queda desplazado unos píxeles (supuesto 1 del plan 07), se corrige en `year-layout.ts`, no acá.
3. **Aproximación sin `ctx.filter`**: alphas 0,30 y 0,45 son estimaciones; solo se pueden afinar mirando la imagen en un navegador sin soporte.
4. Los textos de la derecha («3 SESIONES GRATIS») quedan 1,8 px más adentro del borde de la columna por el espaciado de la última letra (el ancho medido lo incluye). Irrelevante a simple vista.
5. El código largo achicado a 36 px mínimo y los casos sin franja (sin código ni cuenta) los resuelve el layout; el dibujo simplemente no pinta franja.

## Desvíos del plan

Ninguno de fondo. El test `compose-piece-source.test.ts` ya existía y sigue verde.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-225-18: el compositor no recibe foto ni nombre (test sobre `composeYearCard.length` y sobre las imágenes cargadas; grep en 0). T-225-19: un canvas principal por llamada, auxiliares liberados apenas se usan y todos en el `finally` (tests con error de imagen, de texto y de JPEG).

## Commits

- `a84343b5b` test(225-08): dibujo de las tarjetas del año (rojo)
- `1333ad102` feat(225-08): dibujo de las tarjetas del año

## Self-Check: PASSED

- `compose-year-card.ts`, `compose-year-card.test.ts`: existen
- commits `a84343b5b` y `1333ad102` presentes en `feat/compartir-logros`
