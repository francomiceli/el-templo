---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 13
requirements: [REQ-16]
completed: 2026-12-16
---

# Phase 228 Plan 13: Pantallas Vue del reproductor y ruta de desarrollo

Las 47 pantallas de los HTML 063 a 069 existen como componentes Vue y se pueden abrir en `/dev/camino/1` a `/dev/camino/7` (solo con `quasar dev`). Solo app: sin API, sin migraciones, sin dependencias nuevas. El reproductor NO está enganchado a la entrada del alumno (eso es 228-17 y 228-27). Las pantallas no se miraron en un navegador (las capturas y la comparación son de 228-14): lo verificado es tipos, tests de contenido y de fuente.

## Qué se hizo

1. **Helpers puros** (`screen-view.ts`, `camino-visuals.ts`): `caminoRomanClass`, `caminoDots`, `caminoOptionView`, `caminoIsFinalClose`, `caminoFlow` (dónde cae la figura entre los párrafos), `caminoKicker` (el `lead` del dolor), `parseCaminoDevQuery` y `caminoDevAnswerChoice` (la query `?s=&r=&f=` de las capturas, nunca lanza). `camino-visuals.ts` guarda solo `titleGap`, `bodyGaps` y `welcomeBodyWidth`, con los px de los HTML.
2. **Contenido**: `CAMINO_SKIP_LABEL = 'Saltear'` en `camino-content.ts` (único cambio), comparado en el test contra el `.skip` de cada pantalla de los siete HTML. No se agregó ningún otro texto.
3. **Componentes** (`components/`): `CaminoBackdrop` (fondo `.ob-bg` + `.ob-wash` sin logo ni polvo), `CaminoApertura` (apertura de 063 con los tiempos 0,4 / 4,2 / 8,0 / 11,8 / 14,3 s, un toque pasa, «Saltear» desde el primer render, cuadros quietos `fa1` `fa2` `final`), `CaminoScreenView` (bienvenida, lámina con pasos y capturas con anillo, lámina con figura de los 8 tipos, pregunta, objetivo, dolor, cierre con romanos y moneda) y `CaminoRich` (`**negrita**` e `[icon:…]` sin `v-html`).
4. **Página y ruta**: `pages/CaminoPlayerPage.vue` (modo `dev`; al terminar un capítulo o saltearlo pasa al siguiente en ronda 1 a 7; `onErrorCaptured`; sin red ni almacenamiento), `routes.ts` (`camino-dev` dentro de `...(import.meta.env.DEV ? [...] : [])`), `index.ts` y `registerCamino(router)` en `boot/modules.ts` justo después del onboarding.
5. Geologica 300 importada en `app.scss` (ya estaba instalada, no es dependencia nueva).

## Commits

- `af69f4752` feat(228-13): helpers de vista y decoración por pantalla
- `8ca4cbad9` feat(228-13): pantallas del reproductor
- `ea642927f` feat(228-13): página del reproductor y ruta de desarrollo

## Archivos

Creados: `src/modules/camino/{screen-view.ts, camino-visuals.ts, camino-images.ts, routes.ts, index.ts}`, `components/{CaminoBackdrop, CaminoApertura, CaminoScreenView, CaminoRich}.vue`, `pages/CaminoPlayerPage.vue`, `__tests__/{screen-view, camino-screens-source}.test.ts`. Modificados: `camino-content.ts` (+`CAMINO_SKIP_LABEL`), `test/camino/sketch-html.ts` (+`parseSketchSkipLabels`), `test/camino/camino-content-vs-sketch.test.ts` (+1 caso por capítulo, sin tocar afirmaciones existentes), `src/boot/modules.ts`, `src/css/app.scss`.

## Inventario de textos (Task 1)

Todo texto visible sale de `camino-content.ts`: apertura (`phrases`, `hint`), `kicker`, `title`, `paragraphs`, pasos (`steps[].text`), figuras, opciones, `ok`/`bad`, `CAMINO_FEEDBACK`, `primary`/`secondary`, romanos y moneda. Lo único que faltaba era «Saltear» (ahora `CAMINO_SKIP_LABEL`, de los HTML). No apareció ningún otro texto visible sin lugar en el contenido. Los números de paso de los bloques (1 a 4) se derivan del índice. Ningún texto `[BORRADOR]` nuevo.

## Tests (resultados reales)

- `vitest run src/modules/camino/__tests__/screen-view.test.ts test/camino/camino-content-vs-sketch.test.ts` (tras la Task 1): 2 archivos, 192 pasados (149 de contenido contra el HTML, antes 142, y 43 de vista).
- `vitest run src/modules/camino test/camino` (final): 4 archivos, 297 pasados, 0 fallados.
- `vitest run test/puertas-de-entrada.test.ts test/puertas-de-entrada-arranque.test.ts test/puertas-de-entrada-deep-link.test.ts test/router-guard.test.ts`: 4 archivos, 104 pasados. Archivos sin tocar.
- `vitest run` (suite entera de la app): 280 archivos, 6391 pasados, 0 fallados.
- `typecheck-app.sh`: `9 errores, 0 nuevos contra la base` (también chequeado a propósito con un error plantado en un `.vue`: lo detectó, o sea que los `.vue` y sus plantillas entran al chequeo).
- `eslint -c ./eslint.config.js src/modules/camino src/boot/modules.ts test/camino`: sale 0. `prettier --check`: limpio.
- API y admin: no corridos (el plan no los toca).

## Mutaciones (una por vez, sin commitear, revertidas)

| # | Cambio | Resultado |
|---|---|---|
| 1 | `titleGap` de 064 #2: 14 a 12 | 2 fallas en `screen-view.test.ts` |
| 2 | `CAMINO_SKIP_LABEL` = `'Saltar'` | 7 fallas en el test de contenido (una por capítulo) y 2 de vista |
| 3 | `bodyGaps` de 067 #3: `top: 12` a `10` | 3 fallas en `screen-view.test.ts` |
| 4 | `...(import.meta.env.DEV` por `...(true` en `routes.ts` | 1 falla en el test de fuente |
| 5 | `@click.stop` del saltear de la apertura sin `.stop` | 1 falla en el test de fuente |
| 6 | `11.8s` por `11.9s` en la apertura | 1 falla en el test de fuente |

## Desvíos del plan

- **`parseSketchSkipLabels` aparte del parser.** El plan pedía que `parseSketchScreens` devolviera `skipLabel`. Eso cambia la forma de `ParsedScreen`, que otros tests comparan con `toStrictEqual`. En su lugar hay una función nueva `parseSketchSkipLabels(html)` y el parser sigue tirando si el `.skip` no dice «Saltear» (afirmación existente intacta).
- **`bodyGaps` es `{ top?, bottom? }[]`, no `number[]`.** Con números sueltos no se distingue `margin-top` de `margin-bottom` (065 #2 usa bottom 14, el resto top 10 y 12). Los px son los mismos del HTML y el test los compara.
- **Dos archivos extra**: `camino-images.ts` (el `import.meta.glob` de las capturas, con `/// <reference types="vite/client" />`; en un `.vue` esa referencia no es segura) y `CaminoRich.vue` (el texto con marcas se usa en párrafos y en pasos: evita repetirlo).
- **Escalones con etiqueta.** 066 #3 tiene `style="margin-top:30px"` en `.stairs` (no estaba en la lista del plan). No se duplicó en la tabla: la vista lo deduce de `figure.bars[].label`, y un test lo compara contra el HTML.
- **`.big-icon`** está en el CSS de 066 a 069 pero ningún markup lo usa: no se dibujó.
- **«Final» del cierre del VII** se deduce (`caminoIsFinalClose`: romanos y moneda a la vez), no con una marca nueva en el contenido. En El método, sin moneda, no es «final».
- **Fondos por variable CSS**: la URL sale de `CAMINO_BACKGROUNDS` (variable `--camino-bar-train` / `--camino-bars-open` en un `style`), no escrita en el CSS.
- **`8.0s` queda como `8s`**: Prettier lo normaliza; el test acepta ambas formas (el plan también).
- **Nombres del código** usados en lugar de los del plan donde difieren: `regalo.text`, `escalones.bars`, y el capítulo I abre con `apertura` (no tiene `bienvenida`).

## Decisiones tomadas

- Las opciones de las preguntas no se deshabilitan al responder: `answerCaminoScreen` ya ignora el segundo intento (P-11). Menos estado en la vista.
- El saltear es un `<button>` con zona de toque ampliada (`::after` de -10 px) sin cambiar el aspecto; `.top` va con `z-index: 6` y `top: env(safe-area-inset-top)`; `.hint` y `.close-cta` suman `env(safe-area-inset-bottom)`. Como `.top` no está dentro de ningún contenedor con scroll ni de la tarjeta, queda visible con teclado abierto y en pantallas chicas.
- La página trata cualquier `meta.caminoPlayerMode` como `dev` y solo arma el estado cuando `route.name === 'camino-dev'` (al salir de la ruta no avisa nada).
- Las capturas por URL: `?s=N&r=none|bien|mal&f=fa1|fa2|final` (misma semántica que `#p=N&r=…&f=…` del sketch; en objetivo y dolor, `r` distinto de `none` elige la opción de índice 1).

## Queda para Franco / siguientes planes

- **228-14 (capturas): `camino-dev` NO está en `authAgnosticRoutes`** (el plan pide no tocar el guard). Sin sesión, `/dev/camino/N` redirige a login. Hay que entrar con un usuario con onboarding completo, o 228-14 decide agregar `'camino-dev'` a esa lista (como hicieron las demos de 223 a 227, con su test de fuente).
- Nada se vio en pantalla todavía: las diferencias de CSS contra los HTML (espaciados, sombras, `backdrop-filter`) aparecerán en la comparación de 228-14.
- `CaminoScreenView` espera `chapter`, `screen`, `index`, `total`, `state`, `mode`, `still` y emite `next`, `skip`, `answer`, `primary`, `secondary`: 228-17 y 228-27 lo reutilizan con otros modos.

## Known Stubs

Ninguno.

## Self-Check: PASSED

- Archivos creados verificados en disco; commits `af69f4752`, `8ca4cbad9` y `ea642927f` en `feat/primer-mes`.
