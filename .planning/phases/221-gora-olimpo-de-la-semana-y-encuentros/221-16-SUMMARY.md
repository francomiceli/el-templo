---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 16
subsystem: app
tags: [agora, encuentros, rail, past, page]
requires: ["221-15"]
provides:
  - "AgoraEncuentrosRail.vue: fila deslizable de próximos con sus cuatro estados (cargando, error, vacío, lista)"
  - "AgoraPastEncuentros.vue: lista de los encuentros que ya pasaron"
  - "AgoraPage.vue real (ya no es la pantalla provisoria): h1 solo para lector, fila y pasados"
  - "upcomingRailState(status, count) en utils/agora-view.ts"
  - "AGORA_COPY: encuentrosTitle, upcomingListAria, encuentrosLoading, noUpcomingTitle, noUpcomingBody, encuentrosLoadError, pastTitle"
affects: [221-17, 221-18, 221-19, 221-20, 221-21]
key-files:
  created:
    - el-templo-app/src/modules/agora/components/AgoraEncuentrosRail.vue
    - el-templo-app/src/modules/agora/components/AgoraPastEncuentros.vue
    - el-templo-app/src/modules/agora/components/__tests__/agora-encuentros-source.test.ts
  modified:
    - el-templo-app/src/modules/agora/pages/AgoraPage.vue
    - el-templo-app/src/modules/agora/index.ts
    - el-templo-app/src/modules/agora/__tests__/agora-module.test.ts
    - el-templo-app/src/constants/agora-copy.ts
    - el-templo-app/src/constants/__tests__/agora-copy.test.ts
    - el-templo-app/src/constants/oraculo-copy.ts
    - el-templo-app/src/utils/agora-view.ts
    - el-templo-app/src/utils/__tests__/agora-view.test.ts
decisions: []
requirements: [COM-07]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 16: la fila de próximos encuentros, los pasados y la página de Ágora Summary

Ágora deja de ser la pantalla provisoria: arriba la fila deslizable con todos los encuentros próximos del país (la tarjeta "La plaza" de la 219 con `context="agora"`), "Anotarse" refresca solo esa tarjeta, y al final la lista de los que ya pasaron. Se trabajó en `/home/franco/projects/et-comunidad-2-app` (rama `feat/comunidad-2-app`, comprobada con `pwd` y `git rev-parse --abbrev-ref HEAD` antes de escribir y antes del commit). No se tocó `/home/franco/projects/et-comunidad-2` ni `/home/franco/projects/el-templo`.

## Commits

| Hash | Título |
|---|---|
| `af0e097e8` | feat(221-16): Ágora muestra los encuentros del país y los que ya pasaron |
| (este documento) | docs(221-16): resumen del plan |

## Comprobado al empezar

El plan 15 estaba completo (commits `753582207` y `a843ffcf5`, árbol limpio). Existen `useAgoraStore` con `loadUpcoming`, `loadPast`, `refreshEncuentro`, `upcoming`, `upcomingStatus`, `past`; `railKicker`, `pastDateLine`, `pastCountView`, `upcomingCountLabel` (`utils/agora-view.ts`); `EncuentroCard.vue` declara `context` e `isNew`; `AGORA_COPY.newLabel`; `ENCUENTRO_CARD_SKELETON_PX` en `encuentro-view.ts`; `useTodayBookingStore().now`.

## Qué se hizo

- **`AgoraEncuentrosRail.vue`** (habla con `useAgoraStore`; props `now: Date` y `busyId: number | null`; emite `attend(encuentro, waitlist)`, `reserve(encuentro)`, `open(id)` y `retry`). Encabezado con `<h2>` Display 22/700 y contador (solo con la lista a la vista). Cuatro estados en una cadena `v-if` / `v-else-if` / `v-else`: cargando (dos `CardSkeleton inline`, 194 px, radio 16, rótulo "Cargando los encuentros"), error (`role="alert"`, ícono `cloud_off` de 32, "No pudimos cargar los encuentros." y botón "Reintentar" de `ENCUENTROS_COPY.retry`), vacío (cuadro punteado `1.5px dashed $pd-light-edge`) y lista (`role="list"` con `aria-label`, cada tarjeta en un `role="listitem"`). Estilos de la tabla del UI-SPEC: `overflow-x: auto`, `scroll-snap-type: x mandatory`, `scroll-padding-left: 16px`, `align-items: stretch`, elemento `flex: none; width: min(340px, calc(100% - 40px)); scroll-snap-align: start`, uno solo a `width: 100%`, sin barra de scroll.
- **`AgoraPastEncuentros.vue`** (presentacional, prop `items: PastEncuentro[]`): raíz con `v-if="items.length > 0"`, `<h2>` con `mt-block-title` y `$pd-kicker-ink`, caja `pd-surface-light` de `padding: 0 16px`, filas de 64 con miniatura de 48 (`EncuentroCover`, `saturate(0.55)`, decorativa), `<h3>` de hasta dos renglones, fecha con `pastDateLine` y a la derecha el número fuerte (si lo hay) y la palabra de `pastCountView`. Sin click, role ni tabindex.
- **`AgoraPage.vue`** reescrita: `q-page` transparente de `padding: 16px 0 24px`, `<h1>` con `AGORA_TAB_LABEL` solo para lector de pantalla, la fila, un comentario donde entra el Olimpo (plan 18) y los pasados en un contenedor de `padding: 24px 16px 0` (solo con pasados, para no dejar 24 px vacíos). Al montar, `loadUpcoming()` y `loadPast()`. Sin marcar visto (plan 19) ni leer la query (plan 20).
- `agora-copy.ts`: las siete claves de la sección. `oraculo-copy.ts`: se borró `AGORA_PLACEHOLDER_COPY`; `AGORA_TAB_LABEL` se queda. `modules/agora/index.ts`: comentario actualizado. `grep -rn AGORA_PLACEHOLDER_COPY el-templo-app/src` da 0.

## Dónde quedó el composable de acciones

En **`AgoraPage.vue`**: una sola instancia de `useEncuentroActions()` y su `actions.cleanup()` en `onBeforeUnmount`. La fila no lo conoce: avisa con eventos. `onAttend(e, waitlist)` de la página llama `actions.attend(e, waitlist)` y, si devuelve `'ok'` o `'lleno'`, `store.refreshEncuentro(e.id)` (nunca `loadUpcoming()`). `onReserve` → `actions.goToReservas(e)`, `onOpen(id)` → `actions.openEncuentro(id)`, `onRetry` → `store.loadUpcoming()`. Por eso el caso de fuente "llama a `refreshEncuentro` y no a `loadUpcoming` al anotarse" está en el bloque de la página y no en el de la fila (el plan lo permite: "se ajusta a dónde quedó"); el de la fila exige lo contrario (no tiene ni `refreshEncuentro` ni `useEncuentroActions`).

## Resultado exacto de cada comando

| Comando | Resultado |
|---|---|
| RED (antes de escribir los componentes) | la fuente de los tres `.vue` no existía (ENOENT), 7 casos de "toda clave se usa" rojos y el caso "usa el store de Ágora" rojo |
| `vitest run src/modules/agora` | 2 archivos, 44 de 44 verdes (`agora-encuentros-source` 34 casos nuevos + `agora-module` 10) |
| `vitest run agora-copy.test.ts` / `oraculo-copy.test.ts` | 39 de 39 y 16 de 16 verdes (`oraculo-copy.test.ts` sin cambios: nunca esperó `AGORA_PLACEHOLDER_COPY`) |
| `vitest run agora-view.test.ts` | 21 de 21 verdes (8 casos nuevos de `upcomingRailState`) |
| Suite completa (`--exclude test/level-display.test.ts`, 34 s) | **169 archivos, 3117 tests verdes** (antes 168 y 3072; +1 archivo, +45 casos) |
| `vue-tsc` por pares | IGUAL a "Pares de la app" (diff vacío contra el bloque de la línea de base: 11 pares, 20 errores) |
| eslint (`src/modules/agora` y los archivos de constantes y utils tocados) | 0 errores, 0 avisos |
| prettier `--check` | `All matched files use Prettier code style!` |
| SCSS `220-scss-check.cjs` | `OK` en `AgoraPage.vue`, `AgoraEncuentrosRail.vue` y `AgoraPastEncuentros.vue` |
| `grep -rn AGORA_PLACEHOLDER_COPY src` | 0 |
| `grep -rniE "convocad\|dirigido" src` (`.vue` y `.ts`) | 0 |
| `git diff --stat` del plan | solo `el-templo-app/src` (ni `useEncuentroActions`, `useEncuentrosStore`, `EncuentroPage`, `nav-tabs`, `MainLayout`, `EncuentroCard`, `MiTemplo`, la API ni el admin) |

## Mutaciones (copia al scratchpad, restauración comprobada con `cmp` en todas)

| # | Mutación | Resultado |
|---|---|---|
| (b) | en `onAttend` de la página, `refreshEncuentro` por `loadUpcoming` (recarga de la lista entera) | **mordió**: 1 rojo, "después de anotarse refresca ESA tarjeta y no recarga la fila entera" |
| (c) | sacar el `v-if` de la raíz de `AgoraPastEncuentros.vue` | **mordió**: 1 rojo, "la raíz se dibuja solo si hay elementos" |
| (d) extra | `context="mi-templo"` en la fila | **mordió**: 1 rojo (la tarjeta de la fila) |
| (e) extra | sacar `align-items: stretch` de la fila | **mordió**: 1 rojo (estilos de la fila deslizable) |
| (f) extra | `tabindex="0"` en las filas de pasados | **mordió**: 1 rojo (sin click/role/tabindex) |
| (g) extra | sacar `actions.cleanup()` del `onBeforeUnmount` | **mordió**: 1 rojo (una sola instancia y su `cleanup()`) |
| (h) extra | `upcomingRailState`: `list` solo con estado `ok` | **mordió**: 2 rojos ("loading con 2" y "error con 2") |

Todas mordieron a la primera. Las siete restauradas (`RESTORED` con `cmp`); `git status --short` limpio después del commit.

## Desviaciones y decisiones

1. **`upcomingRailState` (extra, en `agora-view.ts`).** El estado de la fila (`loading | error | empty | list`) sale de una función pura con tabla de casos en vez de lógica suelta en el componente. Con tarjetas a la vista siempre es `list` (coherente con la decisión 3 del plan 14: un refresco que falla las conserva); `idle` cuenta como cargando (así no se ve "No hay encuentros próximos" un instante antes de pedir). `agora-view.ts` suma un `import type` desde el store (se borra al compilar).
2. **Alto del esqueleto: 194, no 202.** El UI-SPEC (Pantalla 4) dice 202 porque contaba el encabezado de 36 con el `min-height: 24px`; el Ajuste 1 del orquestador lo anula y el plan 15 dejó `ENCUENTRO_CARD_SKELETON_PX = 194`. Se usa la constante, que es la que miden las tarjetas reales.
3. **El elemento de la fila es un grid de una columna** (`display: grid; grid-template-columns: minmax(0, 1fr)`) para que la tarjeta se estire al alto de la más alta sin `:deep` ni medir nada. Es el mecanismo del "todas miden lo mismo" del UI-SPEC; el plan no lo especificaba.
4. **Contenedor de los pasados solo con pasados** (`v-if` también en la página): evita 24 px vacíos arriba del borde cuando no hay ninguno (la raíz del componente ya tiene su propio `v-if`, que es el que pide el plan).
5. **Sin `@include pd-sheen-keyframes`** en la fila: el botón "Reintentar" usa `pd-cta` + `pd-cta-secondary-light` (que oculta el destello), así no se arrastra una animación que la fase no pide.
6. **Palabras prohibidas armadas por partes** en el test (`convocad`, `dirigido`, `AGORA_PLACEHOLDER_COPY`) para que los greps de la fase sobre `src` den 0, y el comentario de cabecera de la fila no las nombra.
7. **`refreshEncuentro` conserva `isNew`** (diseño del plan 14): tras anotarse, la tarjeta sigue diciendo "Nuevo" hasta recargar Ágora. No se tocó (el UI-SPEC no pide quitarlo en el momento); queda anotado por si el UAT lo marca.
8. **`oraculo-copy.test.ts` no cambió**: ya no mencionaba `AGORA_PLACEHOLDER_COPY` (solo `AGORA_TAB_LABEL`), así que el borrado del texto no necesitó tocarlo.
9. **Textos [BORRADOR]:** `upcomingListAria`, `encuentrosLoading` y `encuentrosLoadError` (los marca el UI-SPEC); quedan anotados en el comentario de cabecera de `agora-copy.ts`.

## Known Stubs

Ninguno. La fila y los pasados dibujan lo que el store guarda; el hueco del Olimpo es un comentario de la plantilla que llena el plan 18.

## Threat Flags

Ninguno nuevo. T-221-59: la tarjeta dibuja solo `encuentro.faces`; la fila no arma personas ni las pide. T-221-87: sin `getBoundingClientRect`, `offsetWidth`, `offsetHeight` ni `ResizeObserver` (caso de fuente en los tres `.vue`). T-221-61: el doble toque lo frena `busyId` del composable existente (la fila solo lo pasa a `:busy`).

## Para el orquestador

Nombres que quedan para los planes 17 a 20:

- **Componentes** (`el-templo-app/src/modules/agora/components/`): `AgoraEncuentrosRail.vue` (props `now`, `busyId`; eventos `attend(e, waitlist)`, `reserve(e)`, `open(id)`, `retry`), `AgoraPastEncuentros.vue` (prop `items: PastEncuentro[]`).
- **Página** `modules/agora/pages/AgoraPage.vue`: `store = useAgoraStore()`, `actions = useEncuentroActions()` (única instancia), `todayBookingStore`. Funciones: `onAttend`, `onReserve`, `onOpen`, `onRetry`; `onMounted` pide `loadUpcoming()` y `loadPast()`; `onBeforeUnmount` llama `actions.cleanup()`. El plan 18 pone el Olimpo en el comentario "Plan 18" de la plantilla (entre la fila y `.agora-page__past`); el plan 19 suma ahí el marcar visto, esperando `consentStore.gate === 'clear'`; el plan 20 suma la lectura de la query.
- **Función pura nueva** `upcomingRailState(status: AgoraListStatus, count: number): 'loading' | 'error' | 'empty' | 'list'` en `utils/agora-view.ts`.
- **Textos** `AGORA_COPY`: `encuentrosTitle`, `upcomingListAria`, `encuentrosLoading`, `noUpcomingTitle`, `noUpcomingBody`, `encuentrosLoadError`, `pastTitle`. `AGORA_PLACEHOLDER_COPY` ya no existe.
- **Convenciones que dejé** para el Olimpo: título de sección = `<h2>` Montserrat 22/700 `-0.01em` `$pd-ink`, `margin: 0`; el `.agora-rail` ya trae `margin-bottom: 8px` (más los 16 del `padding` de la fila) hasta "Olimpo"; el contenedor de pasados lleva `padding: 24px 16px 0`, o sea que el Olimpo debe terminar sin margen inferior propio.
- La clase "solo lector de pantalla" vive en `AgoraPage.vue` (`.agora-page__sr`), copia del bloque de `NoveltyDot`; si el Olimpo necesita otra (el anuncio al cambiar de tabla), conviene copiarla en su componente.

## Para el UAT (nadie vio la pantalla: mirar en un teléfono)

1. **Entrar a Ágora** (botón de la barra): se ve el título "Encuentros" con "N próximos" al lado, la fila de tarjetas y, abajo, "ENCUENTROS QUE YA PASARON" si hay. No debe verse ningún título "Ágora" (es solo para lector de pantalla) ni la pantalla vieja con "Muy pronto".
2. **Fila deslizable a 320, 360 y 390 de ancho:** la tarjeta mide 248 / 288 / 318 (`ancho − 72`) y asoma unos 40 px de la siguiente; deslizando, cada tarjeta frena alineada con el margen izquierdo; sin barra de scroll visible. Con un solo encuentro ocupa todo el ancho y no se desliza. Tarjetas de distinto alto en la misma fila: las dos miden lo mismo y el pie queda abajo.
3. **Pie de la tarjeta con cupo lleno y con lista de espera** (a 360 y 320): "14 de 20 lugares" puede pasar a dos renglones; nada se recorta ni se pisa; el botón "Lista de espera" / la pastilla "Sos el 5.º en espera" se ven enteros. Con "Asisto" y Aura, el número de fondo sigue recortado como en Mi Templo.
4. **Rótulo y "Nuevo":** cada tarjeta dice la distancia en mayúsculas ("HOY", "MAÑANA", "EN 7 DÍAS", "EN 2 SEMANAS") y, si es nueva, "● Nuevo" a continuación. A la derecha de esa línea no va nada (ni distancia ni "N fechas"). Después de anotarse, la tarjeta sigue diciendo "Nuevo" hasta volver a entrar (ver desviación 7).
5. **Tocar "Asisto":** el botón queda en carga, sale el aviso de Quasar, la tarjeta cambia en su lugar (pastilla "Vas") y la fila no vuelve al principio ni se reordena. Tocar el resto de la tarjeta abre la página del encuentro; "Reservar" lleva a Reservas con el horario ubicado. Con el cupo lleno justo antes del toque: aviso y la tarjeta pasa sola a "Lista de espera".
6. **Estados:** con la red cortada al entrar, cuadro con nube tachada, "No pudimos cargar los encuentros." y "Reintentar" (toca y vuelve a pedir); sin encuentros, cuadro punteado "No hay encuentros próximos / Cuando se publique uno lo vas a ver acá."; al cargar, dos rectángulos quietos del alto de una tarjeta.
7. **Pasados:** filas de 64 con miniatura apagada, título (hasta dos renglones), "Sábado 28 de noviembre" y, a la derecha, "**18** anotados" o "**16** fueron" (o "Nadie se anotó" / "Nadie fue") sin partirse. Tocarlas no hace nada. Sin pasados no aparece ni el rótulo.
8. **Con lector de pantalla:** la fila se anuncia como lista "Próximos encuentros"; la palabra "Nuevo" no se lee dos veces ("Novedad" una sola vez).
9. **Mi Templo** sigue viéndose como antes (ver `221-15-SUMMARY.md`, punto 1 del UAT).

## Self-Check: PASSED

- Existen los 3 archivos nuevos (`AgoraEncuentrosRail.vue`, `AgoraPastEncuentros.vue`, `agora-encuentros-source.test.ts`) y los 8 modificados; el commit `af0e097e8` está en `feat/comunidad-2-app`.
- Las siete mutaciones restauradas con `cmp`; `git status --short` sin cambios pendientes antes de este documento.
