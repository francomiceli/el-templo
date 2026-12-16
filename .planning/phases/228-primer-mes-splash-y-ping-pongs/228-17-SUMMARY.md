---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 17
subsystem: app-splash
tags: [splash, ping-pong, router, guia, fail-open, camino]
requirements: [REQ-02, REQ-03]
key-files:
  created:
    - el-templo-app/src/modules/camino/player-session.ts
    - el-templo-app/src/modules/camino/__tests__/player-session.test.ts
    - el-templo-app/src/modules/camino/__tests__/camino-player-source.test.ts
    - el-templo-app/src/modules/guia/__tests__/intro-auto-open-camino.test.ts
    - el-templo-app/src/layouts/__tests__/main-layout-camino-source.test.ts
  modified:
    - el-templo-app/src/modules/camino/routes.ts
    - el-templo-app/src/modules/camino/pages/CaminoPlayerPage.vue
    - el-templo-app/src/modules/camino/__tests__/camino-screens-source.test.ts
    - el-templo-app/src/utils/community-consent-view.ts
    - el-templo-app/src/utils/__tests__/community-consent-view.test.ts
    - el-templo-app/src/modules/guia/intro-auto-open.ts
    - el-templo-app/src/layouts/MainLayout.vue
completed: 2026-12-16
---

# Fase 228 Plan 17: splash y ping pong enganchados a la entrada (app)

`/bienvenida` (`camino-splash`) y `/tu-camino/:step` (`camino-ping-pong`) existen y están conectados al store y a la cola de eventos. Como `Router.hasRoute('camino-splash')` ahora es verdadero, el guard de 228-16 ya puede mandar al splash al alumno `nuevo` con el servidor ofreciéndolo (hasta ahora nadie lo veía). La Guía deja de abrirse sola SOLO para `nuevo`. No se tocó ningún archivo de caracterización ni `LoginPage.vue`, `boot/auth.ts`, `guards.ts`.

## Commits

- `4f3674100` feat(228-17): controlador puro del reproductor (splash y ping pong) que falla abierto
- `e05807e64` feat(228-17): rutas /bienvenida y /tu-camino/:step conectadas al controlador; el consentimiento espera
- `cb56f58b1` feat(228-17): la Guía no se abre sola para el camino nuevo y el logout limpia el camino
- `b97f1e1fc` test(228-17): la prueba de rutas y de vaciado de eventos ya no acepta el match de la otra ruta

## Qué se hizo

- `player-session.ts` (puro, 0 imports de vue/pinia/vue-router): `resolveCaminoPlayerMount`, `createCaminoPlayerSession`, `CAMINO_HOME_ROUTE`. Toda salida es UN `replace` a Mi Templo, idempotente (`exited`), sin esperar a la red y sin propagar nada. Marca local escrita en `start()` antes de la primera pantalla; `markSplashShown` sin esperar. `splash/shown` y `completeStep`/`skipStep` van sin `await`.
- `CaminoPlayerPage.vue`: en las rutas del alumno arma la sesión dentro de `try/catch` (`mountLive`); `onErrorCaptured` → `session.fail('render')`; cada manejador pasa por `run()` → `session.fail('handler')`; `onBeforeUnmount` vacía la cola de eventos. Último recurso: si `router.replace` rechaza, `window.location.href = '/mi-templo'` (nunca una pantalla vacía). El modo `camino-dev` queda como estaba (sin sesión, sin red, sin eventos).
- `routes.ts`: las dos rutas, de nivel raíz, `requiresAuth: true`, `:step(\\d)`; `camino-dev` sigue solo en desarrollo.
- Consentimiento: `CONSENT_WAIT_ROUTES` suma `camino-splash` y `camino-ping-pong`.
- Guía: `IntroAutoOpenInput.caminoMode?` y `if (caminoMode === 'nuevo') return 'skip'` DESPUÉS de esperar el gate (el intento se marca igual que hoy). `MainLayout.vue`: `caminoMode: resolveCaminoEntryMode(profile)` antes de `comienzo:` y, en el logout, `caminoStore.reset()` + `resetCaminoEvents()` entre `comienzoStore.reset()` y `planSummaryStore.reset()`.

## Resultados reales (todo en primer plano)

- `src/modules/camino/__tests__/player-session.test.ts`: 80 de 80 (F3, F4, F5, F6, F7, F10, F11, A18, REQ-03).
- `src/modules/camino` + `src/utils/__tests__/community-consent-view.test.ts`: 12 archivos, 425 de 425.
- `src/modules/guia/__tests__` + `src/layouts/__tests__`: 9 archivos, 216 de 216 (`intro-auto-open.test.ts` 39 y `main-layout-source.test.ts` 40, sin tocar).
- Caracterización y camino, sin tocar: `test/puertas-de-entrada.test.ts` 44, `-arranque` 23, `-deep-link` 15, `test/router-guard.test.ts` 22, `test/camino` (puertas 80 + contenido 149): 6 archivos, 333 de 333. `git diff c3b0eb641..HEAD` sobre los 4 de entrada, `main-layout-source.test.ts` e `intro-auto-open.test.ts`: vacío.
- Suite entera de la app: 292 archivos, 6813 de 6813 (antes 6695).
- `eslint` sobre todo lo tocado: 0 errores, 0 avisos. `prettier --check`: limpio.
- `typecheck-app.sh`: 9 errores, 0 nuevos contra la base.
- No se corrieron recorridos con navegador (son de 228-18): la página NO se vio dibujada; lo verificado es lógica pura, lectura de fuente y tipos.

## Mutaciones (de a una, revertidas; árbol limpio al final)

Controlador (18): A18 sin chequeo, A18 solo modo, F11 sin marca, marca después del servidor, `fail` sin idempotencia, `completeStep` repetido, `skipStep` tras completar, escribir en metodo/dev, `track` sin atrapar, `choice` sin cortar, ruta de salida distinta, `replace` que rechaza sin atrapar, `log` que lanza, paso 8 aceptado, `start` sin atrapar, pantalla fuera de rango en el evento, `shown` tras salir: todas en rojo. SOBREVIVE una: `go()` sin su propio `if (exited) return` (equivalente: cada método público ya chequea `exited` antes de llamarlo; es una segunda defensa).
Guía y layout (6): `!== 'viejo'` (6 rojos), `nuevo` da wait, regla antes del gate, layout sin `caminoMode`, logout sin `caminoStore.reset()`, logout sin `resetCaminoEvents()`: todas en rojo. Consentimiento sin `camino-splash`: rojo.
Página y rutas (8): `onErrorCaptured` que devuelve true, render que no sale, `push` en vez de `replace`, cierre sin cuerpo, `splashPending` fijo, `mountLive` sin salida: rojo. Dos SOBREVIVIERON en la primera versión del test de fuente (splash sin `requiresAuth`, porque el regex lazy tomaba el `meta` de la otra ruta; página sin vaciar la cola, porque solo buscaba el nombre) y se endurecieron: ahora caen (3 de 3 rojas).

## Desvíos y decisiones tomadas

- **[Plan vs plan] F4 «manejador que lanza (track que lanza dentro de answer)» contradice F7 «trackCaminoEvent lanza → el avance sigue».** Se eligió F7: un `track` que lanza se traga con `log.warn` (sacar al alumno de la pantalla por un fallo de telemetría sería peor). El caso F4 se prueba con otras causas reales: `store.skipStep` o `store.completeStep` que lanzan SÍNCRONO, `writeLocalMark`/`hasLocalMark`/`markSplashShown` que lanzan en `start()`, y un `log.error` que lanza. Todos terminan en `fail('handler')` o salen igual a Mi Templo.
- **Cambié 3 afirmaciones existentes de `camino-screens-source.test.ts` (228-13), no listado en el plan.** Eran marcadores temporales de 228-13 que fallan por diseño al agregar las rutas de este plan: «todavía no están las rutas del splash (228-17)» (invertida), «no pide sesión» (ahora solo la ruta de desarrollo) y «el arreglo es exactamente el spread DEV» (ahora el spread y después las dos rutas). No son archivos de caracterización de entrada. Alternativa descartada: poner las rutas en otro archivo solo para no tocar el test (se aparta del plan, `routes.ts` es el artefacto declarado).
- **`skip` tras completar:** si el capítulo ya se completó (`completeStep` ya se llamó), saltear el cierre NO llama a `skipStep` (no lo cuenta como salteado). Extra no pedido, con test.
- **`choice` se corta a 60 caracteres y `step`/`screen` fuera de 1 a 7 se omiten del evento:** la API (`schemas.ts`) rechaza el LOTE entero con 400 si un campo se pasa. Hoy ninguna opción pasa de 36 y los capítulos tienen 6 o 7 pantallas, pero es una defensa barata. `errorCode` usa solo `render`/`handler`/`content_missing` (cumplen el patrón de la API).
- **Último recurso `window.location.href = '/mi-templo'`** cuando `router.replace` rechaza (no estaba en el plan; el plan solo pedía `log.warn`). Evita una pantalla vacía sin «Saltear» si Mi Templo no carga. La marca local ya está escrita, así que la recarga no vuelve al splash.
- **Nombre de la propiedad `step`:** `props: true` entrega `step` a la página; el computed que tenía ese nombre se renombró `chapterStep` (regla `vue/no-dupe-keys`).
- **La ruta no se reevalúa si cambia `:step` con la página montada** (no se llega a eso desde la app: toda salida va a Mi Templo; editar la URL a mano recarga).
- `CaminoPlayerPage` ya no trata «cualquier `meta.caminoPlayerMode`» como dev: el modo sale del nombre de la ruta (`camino-splash` → splash, `camino-ping-pong` → pingpong, el resto dev).
- Los archivos de test del plan están en `src/…/__tests__/` (como pedía el plan); el enunciado nombra `test/main-layout-source.test.ts` y `test/community-consent-view.test.ts`, pero esos archivos viven en `src/layouts/__tests__/` y `src/utils/__tests__/`.
- Atribución de los commits: la del entorno (Claude Sonnet 5.5), como en planes anteriores.

## Textos [BORRADOR]

Ninguno: este plan no agrega textos para el alumno.

## Para 228-18 y para Franco

- 228-18 (recorridos con navegador): ahora el splash sale de verdad. Recorrer: alumno nuevo → splash (con y sin «Saltear»), recarga a mitad (debe ir a Mi Templo sin splash), API cortada (el `splash/shown` y los eventos fallan: igual entra), `/bienvenida` a mano con un alumno viejo (sale a Mi Templo), contenido que no carga, deep link y toque de notificación (no disparan el splash), cierre de sesión y otro alumno en el mismo teléfono.
- La página NO se vio dibujada en este plan. Si el segundo `replace` o el `onErrorCaptured` se comportan distinto con el router real, el recorrido lo muestra.
- Pendiente de Franco: nada de este plan.

## Known Stubs

Ninguno.

## Self-Check: PASSED

- Archivos creados y commits `4f3674100`, `e05807e64`, `cb56f58b1`, `b97f1e1fc` verificados en `feat/primer-mes`.
