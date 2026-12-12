---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 16
subsystem: app (el-templo-app), Ágora
tags: [agora, tarjeta, resumen, periodo, esqueleto]
requires: ["227-15", "227-11", "227-14b"]
provides:
  - "AgoraPeriodCard.vue: tarjeta presentacional «Tu resumen» con control SEMANA | MES"
  - "AgoraPage.vue: sección TU RESUMEN primera, condicional, con esqueleto condicionado y recarga al volver de compartir"
  - "CardKey agoraResumen"
affects: ["227-19", "227-20"]
key-files:
  created:
    - el-templo-app/src/modules/agora/components/AgoraPeriodCard.vue
    - el-templo-app/src/modules/agora/components/__tests__/agora-period-card-source.test.ts
  modified:
    - el-templo-app/src/modules/agora/pages/AgoraPage.vue
    - el-templo-app/src/modules/agora/components/__tests__/agora-portada-source.test.ts
    - el-templo-app/src/constants/agora-copy.ts
    - el-templo-app/src/composables/useCardHadContentStorage.ts
    - el-templo-app/src/composables/__tests__/useCardHadContentStorage.test.ts
requirements-completed: [SM-05]
---

# Fase 227 Plan 16: la tarjeta «Tu resumen» arriba de todo en Ágora

## Qué se hizo

- `AgoraPeriodCard.vue` (presentacional: props `tabs`, `selected`, `view`, `relief`; eventos `select` y `share`; sin stores, router, red ni logger). Marco `pd-frame-light` y cuerpo `#fbf8f3` radio 16; franja de relieve de 64 px `aria-hidden` con fondo CSS (`PIECE_RELIEFS`: ancho en % del lienzo de 1080, posición X e Y) con el filtro exacto y máscara hacia el crema; rótulo a 16 px abajo a la izquierda; control `radiogroup` «Elegí semana o mes» solo con dos pestañas (32 px visibles, 44 tocables por pseudo-elemento, elegida `$pd-terra-ink` con texto `#fff`, flechas izquierda y derecha con foco); número 40/800 con unidad por línea de base, período, filete y ejercicios solo si hay, botón `pd-cta` de 44 px con `ios_share` y `AuraPickup` solo con Aura y sin compartir, compartida con `pd-cta-secondary-light` y nota debajo.
- `AgoraPage.vue`: primera sección de la pila, `v-if="resumenVisible"`, con `h2` «TU RESUMEN», esqueleto (296 px, radio 16, «Cargando tu resumen») solo si carga y `cardFlags.hadContent('agoraResumen')`, y la tarjeta si el dato llegó y hay pestañas. Error: no se dibuja nada (el composable ya registra). Pestaña inicial por `initialPeriodTab` al llegar el dato (si ya había una elegida y sigue disponible, se conserva). La marca `agoraResumen` se escribe solo en el watch del estado `ready`. `onResumenShare`: `pieceStore.open(periodPendingPiece(...))` y `router.push({ name: 'compartir' })` (el mismo camino que la tanda). Carga al montar; `resumen.cleanup()` al desmontar.
- `agora-copy.ts`: `resumenTitle`, `resumenLoading`, `periodTabsAria`, `periodShare`.
- `useCardHadContentStorage`: `'agoraResumen'` en `CardKey` y `CARD_KEYS`.

## Commits

| Hash | Mensaje |
|------|---------|
| 77bfea2e0 | feat(227-16): tarjeta Tu resumen de Ágora (D-09) |
| 96825a654 | feat(227-16): sección Tu resumen arriba de todo en Ágora (D-09, D-10, D-11) |

## Verificaciones

- `agora-period-card-source.test.ts`: 13 tests en verde. Grep prohibidos (`getBoundingClientRect`, `offsetWidth`, `clientWidth`, `ResizeObserver`, `v-html`, `useRouter`, `console.`) sin resultados.
- `src/modules/agora` + `useCardHadContentStorage.test.ts`: 10 archivos, 270 tests en verde.
- eslint limpio en todos los archivos tocados. `check.sh app`: `app total 8 nuevos 0` (dos veces).
- Vitest completo de la app: 263 archivos pasan, 5766 tests pasan; únicos rojos: `test/level-display.test.ts` (2 tests, admitido).
- Mutación: se quitó `cardFlags.hadContent('agoraResumen')` de la condición del esqueleto: cayó 1 test («el esqueleto de TU RESUMEN solo si la última vez hubo tarjeta…»). Revertida con `git checkout` de un archivo ya commiteado.

## Supuestos

- La ruta de Ágora no está en un `keep-alive` (no hay en `layouts/` ni `router/`): al volver de `compartir` la página se monta de nuevo y `onMounted` vuelve a pedir el dato. No se agregó `onActivated`. Si algún día se cachea la página, hay que sumarlo.
- El archivo de textos del módulo es `src/constants/agora-copy.ts` (el mismo que nombra `files_modified`).
- El texto «SEMANA»/«MES» de las pestañas y los ids viven en el componente (constante `TAB_LABELS`); lo demás va en `AGORA_COPY`.
- El relieve se pide con `useShareReliefStorage().load()` al montar; hasta que responde se usa «Las anillas» (la franja es decorativa, no hay salto de layout).
- Tamaño del relieve en CSS: `width / 1080` del lienzo de la pieza como porcentaje del ancho de la tarjeta, con la posición de `PIECE_RELIEFS` como porcentaje. Es el mismo criterio que el de la cabecera del año (170 % para «Las anillas»).
- Máscara de la franja: `#000 40% → transparent 100%` (el UI-SPEC pide «se funde al crema» sin porcentaje; el rótulo queda sobre crema).

## Desvíos

- En `agora-portada-source.test.ts` además de los dos casos pedidos (secciones y `h2`) se tocó el caso del enlace de ENCUENTROS, que tomaba el primer `<header>` de la página (ahora sería el de TU RESUMEN): se ubica el `<header>` por `agora-sec-encuentros`. Más cuatro casos nuevos para la sección. El resto no cambia.
- Prettier había reformateado líneas viejas de `AgoraPage.vue` y del test de la portada; se restauraron a mano para que el diff solo muestre lo del plan.

## Stubs / Threat flags

Ninguno. Mitigaciones: T-227-29 (sin `v-html`, con test), T-227-31 (sin medidas de layout, con test), T-227-38 (error no dibuja nada y no escribe la marca, con test).

## Self-Check: PASSED
