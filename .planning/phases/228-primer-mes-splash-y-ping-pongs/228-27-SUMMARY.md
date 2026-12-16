---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 27
subsystem: app-oraculo
tags: [el-metodo, oraculo, reproductor, rutas, T-24, P-14]
requirements: [REQ-22]
requires: ["228-26"]
key-files:
  created:
    - el-templo-app/src/modules/camino/metodo.ts
    - el-templo-app/src/modules/camino/__tests__/metodo.test.ts
    - el-templo-app/src/modules/camino/__tests__/camino-player-page-metodo-source.test.ts
    - el-templo-app/src/modules/anatomy/pages/__tests__/metodo-portada-source.test.ts
  modified:
    - el-templo-app/src/modules/camino/player.ts
    - el-templo-app/src/modules/camino/player-session.ts
    - el-templo-app/src/modules/camino/routes.ts
    - el-templo-app/src/modules/camino/index.ts
    - el-templo-app/src/modules/camino/camino-content.ts
    - el-templo-app/src/modules/camino/pages/CaminoPlayerPage.vue
    - el-templo-app/src/modules/camino/components/CaminoScreenView.vue
    - el-templo-app/src/modules/camino/components/CaminoApertura.vue
    - el-templo-app/src/modules/camino/__tests__/player.test.ts
    - el-templo-app/src/modules/anatomy/pages/GuiaHomePage.vue
completed: 2026-12-16
---

# Fase 228 Plan 27: El método nuevo en Oráculo

Con el primer mes encendido (`profile.camino.on === true`), Oráculo muestra una portada de El método con los siete capítulos de Tu camino; cada fila abre `metodo-capitulo` (`/training/guia/metodo/:step`), el mismo reproductor sin preguntas, objetivo, dolor ni «Saltear», dibujado dentro del layout. Leer ahí no completa, no saltea, no registra eventos y no toca el store de Tu camino. Apagado, con API vieja o sin perfil queda El método de hoy, sin un cambio.

## Commits

- `c5e298508` decisión pura (`isMetodoNuevo`, `metodoChapterStep`, `metodoExitMode`), `caminoModeWrites` y ruta `metodo-capitulo` como hija del layout
- `cbaaf5b2d` el reproductor en modo `metodo` dentro del layout, sin escribir ni registrar; botón Volver; claves de `METODO_COPY`
- `7ade564f6` portada nueva de El método en `GuiaHomePage.vue` (encendido / apagado)

## Tests (resultado real, en primer plano)

| Comando | Resultado |
|---|---|
| `vitest run src/modules/camino` | 13 archivos, 467 pasados, 0 fallados |
| `vitest run src/modules/anatomy` | 64 pasados, 0 fallados (incluye `oraculo-home-source.test.ts` SIN tocar: 52 de 52 antes de sumar el nuevo) |
| `vitest run test/puertas-de-entrada*.test.ts test/router-guard.test.ts` | P 44, R 23, D 15, router-guard 22: 104 pasados, 0 fallados (sin tocar) |
| `vitest run` (suite entera de la app) | 302 archivos, 7.111 pasados, 0 fallados (incluye `test/camino/camino-content-vs-sketch.test.ts`) |
| `eslint` sobre los archivos tocados | sin salida (limpio); `prettier --check` limpio |
| `typecheck-app.sh` | 9 errores, 0 nuevos contra la base |

Mutaciones (de a una, revertidas, todas en rojo salvo la anotada):
- `isMetodoNuevo`: `=== true` por `!== false` → rojo 3 casos (API vieja, sin perfil, camino undefined).
- `caminoModeWrites` con `mode !== 'dev'` → rojo 4 casos (`player.test.ts` y `player-session.test.ts`).
- Página: sumar `metodo-capitulo` a `live` (daría sesión y escrituras) → rojo; sacar la regla `inset: auto` del modo método → rojo; sacar `if (isMetodo) goMetodoHome()` del `onErrorCaptured` → rojo; `if (isMetodo)` de `finish` cambiado por `if (false)` → SOBREVIVIÓ al primer test, se endureció la afirmación (ahora exige `if (isMetodo) { leaveMetodo()`) y quedó rojo.
- Portada: sacar el `v-if="!metodoNuevo"` de la de hoy → rojo 2; cambiar el nombre de ruta → rojo; `metodoNuevo = true` fijo → rojo; recortar `CAMINO_CHAPTERS` a 6 → rojo.

## Desvíos del plan

1. **La página del reproductor no tiene `track`/`persist`.** El plan los pedía como guardas locales, pero 228-17 ya había movido todas las escrituras y eventos a la sesión (`player-session.ts`), que la página crea solo en las rutas del alumno (`live`). `metodo-capitulo` no es `live`: no hay sesión, no se importa ni se llama al store ni a la cola de eventos fuera de `mountLive`. La guarda única `caminoModeWrites(mode)` (nueva en `player.ts`) la reusa ahora la sesión (`const writes = caminoModeWrites(deps.mode)`), así que queda una sola definición. El test de fuente prueba por texto que `useCaminoStore(` y `trackCaminoEvent` solo aparecen dentro de `mountLive` y que `completeStep(`, `skipStep(`, `markSplashShown(` y la marca local no aparecen fuera. Los tests de 228-17 (`player-session.test.ts`, «los modos metodo y dev no escriben») ya probaban el comportamiento de la sesión en modo método.
2. **La sección de hoy no lleva `v-else`; va envuelta en `<template v-if="!metodoNuevo">`, y la nueva es una sección aparte con `v-if="metodoNuevo"`.** El plan ponía `v-if` en la sección nueva (primera en el archivo) y `v-else` en la de hoy, pero `oraculo-home-source.test.ts` (que no se puede cambiar) busca la PRIMERA aparición de `guia-home__card--guia`, exige que su etiqueta no tenga `v-if`, cuenta exactamente 2 elementos `guia-home__card ` y toma el primer `<section` como El método de hoy: 7 afirmaciones se rompían. Con la de hoy primera, su etiqueta de apertura intacta y la nueva usando `class="guia-home__card--metodo guia-home__card"` (modificador propio, el estilo `--guia` se comparte con un selector agrupado), las 52 afirmaciones previas pasan sin cambiar ninguna. Contenido y clases de la de hoy: idénticos (solo cambió la sangría por el `<template>`).
3. **Botón Volver propio.** El encabezado de la app no tiene «atrás» y El método no tiene «Saltear», así que el criterio «el botón de volver siempre está a la vista» se resolvió con un botón `camino-player__back` en la página (solo modo método, z-index 10, 44 px de alto), con texto `METODO_COPY.volver`. Sale con `router.back()` si la pantalla anterior es la portada (no la apila dos veces) y con `replace` a `guia-inicio` si no (deep link / sin historial). Último recurso si el router rechaza: navegación completa a `/training/guia/inicio`.
4. **Zona segura por variables.** Para no sumar dos veces la zona segura dentro del layout, las seis medidas `env(safe-area-inset-*)` de `CaminoScreenView.vue` y `CaminoApertura.vue` pasaron a `var(--camino-safe-top|bottom, env(...))`. El respaldo es el valor de siempre, así que los otros modos no cambian (las 51 capturas de 228-14 no deberían moverse; no se re-capturaron). El modo método pone ambas variables en `0px`.
5. **Raíz del reproductor en modo método = `QPage`** (con `<component :is>`; el resto sigue siendo un `div` a pantalla completa porque `QPage` no existe fuera del layout). El alto lo da el `min-height` que Quasar calcula entre encabezado y barra; no se mide nada desde JS.
6. `CAMINO_AUTO_STEP_BLOCKED_ROUTES` ya incluía `metodo-capitulo` (228-20): no hizo falta tocarla. El salto solo desde `mi-templo` sigue igual.
7. Nombres reales usados (difieren del plan): sesión `createCaminoPlayerSession` (no `track`/`persist`), `METODO_COPY.cierrePrimary` de 228-12.

## Decisiones tomadas

- T-24 probado en los dos casos (encendido para `nuevo` y `viejo`; apagado, sin `camino` y sin perfil = El método de hoy).
- Un capítulo fuera de 1 a 7 (`/training/guia/metodo/0`, `/8`, `/x`) o sin pantallas vuelve a la portada de El método con `replace`; un error al dibujar o en un manejador hace lo mismo. Nunca pantalla en blanco.
- Al terminar un capítulo se llega a «Volver a El método» (CTA de 228-12) y se sale por la misma ruta que el botón Volver.
- Al cambiar de capítulo por la URL con la página montada se reinicia el estado (`watch` sobre `route.fullPath`).

## Textos [BORRADOR] para Franco (`METODO_COPY` en `camino-content.ts`)

| Clave | Texto |
|---|---|
| `kicker` | El método |
| `titleLine1` | Cómo se entrena |
| `titleLine2` | en El Templo |
| `txt` | Los siete capítulos de Tu camino, para leer cuando quieras. |
| `chapterAria` | Abrir el capítulo (prefijo del aria-label de cada fila) |
| `volver` | Volver (botón siempre a la vista al leer un capítulo) |
| `cierrePrimary` | Volver a El método (ya listado en 228-12) |

Los títulos y números romanos de las filas salen de `CAMINO_CHAPTERS` (P-10), no son borrador.

## Lo que queda para Franco / 228-28

- Mirar en pantalla (captura a cargo de 228-28, `capitulo-1-inicio.png` / `capitulo-1-cierre.png`): que el reproductor dentro del layout no tape la barra de abajo, no quede cortado por el encabezado y que el Volver se vea bien sobre la apertura y sobre las láminas. No se probó en navegador en este plan (el plan no lo pedía).
- Las entradas «Las rutas» y «Los formatos» de la portada y sus rutas son de 228-28.
- La portada nueva no tiene la marca de novedad (`NoveltyDot`) del aviso de intro: es de El método de hoy.

## Self-Check: PASSED

Archivos creados existen; commits `c5e298508`, `cbaaf5b2d`, `7ade564f6` presentes; `oraculo-home-source.test.ts`, P, R, D y `router-guard.test.ts` sin cambios en sus archivos.
