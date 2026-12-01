---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 20
subsystem: app
tags: [agora, olimpo, aviso, deep-link, guia]
requires: [221-12, 221-18, 221-19]
provides:
  - "utils/agora-deep-link.ts: isAgoraPushRoute, parseAgoraDeepLink, AGORA_NOTICE_TABLE"
  - "resolveTapRoute deja pasar las dos formas de Ágora antes del destino de sección"
  - "OlimpoPanel: prop initial; focusTitle sin desplazar"
  - "AgoraPage: aterriza desde el aviso (también estando ya en Ágora) y limpia la dirección"
  - "Guía: punto Ágora en Todo en tu bolsillo"
key-files:
  created:
    - el-templo-app/src/utils/agora-deep-link.ts
    - el-templo-app/src/utils/__tests__/agora-deep-link.test.ts
  modified:
    - el-templo-app/src/boot/push-notifications.ts
    - el-templo-app/src/boot/__tests__/push-destination.test.ts
    - el-templo-app/src/modules/agora/components/OlimpoPanel.vue
    - el-templo-app/src/modules/agora/components/__tests__/olimpo-panel-source.test.ts
    - el-templo-app/src/modules/agora/pages/AgoraPage.vue
    - el-templo-app/src/modules/agora/components/__tests__/agora-encuentros-source.test.ts
    - el-templo-app/src/modules/guia/empeza-aca-content.ts
    - el-templo-app/src/modules/guia/__tests__/empeza-aca-content.test.ts
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 20: abrir Ágora desde el aviso del lunes y la guía Summary

Tocar el aviso del lunes abre Ágora con la tabla "Aura de la semana" (pedida por su clave `semana`), "Semana pasada" y "Todas las sedes", baja hasta el título "Olimpo" y le pasa el foco; la dirección queda limpia (`/agora`). Solo se aceptan dos formas de dirección; la historia "Todo en tu bolsillo" nombra Ágora. Copia de trabajo: `/home/franco/projects/et-comunidad-2-app` (rama `feat/comunidad-2-app`, comprobada con `pwd` y `git rev-parse --abbrev-ref HEAD` antes de escribir y de cada commit). No se tocó `/home/franco/projects/et-comunidad-2`.

## Commits

| Hash | Título |
|---|---|
| `7d3ac6a4d` | feat(221-20): la app reconoce la dirección de Ágora que trae el aviso del lunes |
| `f81cd8e7f` | feat(221-20): Ágora abre en la semana pasada al llegar desde el aviso, y la guía nombra Ágora |
| (este documento) | docs(221-20): resumen del plan |

## Comprobado al empezar

`221-12-SUMMARY.md` L48-49: el aviso llega con `route: "/agora?semana=pasada&sedes=todas"`, `destination: "app_section"`, `destinationSection: "mi_templo"`: coincide con lo que el plan da por hecho. `OlimpoPanel.vue` hace `resetOlimpo()` + `loadOlimpo()` al montar y expone `focusTitle()` (título `h2#agora-olimpo`); `loadOlimpo(partial)` sin selección previa manda solo lo recibido (`useAgoraStore.ts` L267-299). Nota: `221-12-SUMMARY.md` L137 todavía habla de `{ week: 'pasada', scope: 'todas' }`: está desactualizado, manda el contrato de D-29 (`{ table, period, scope }`).

## Resultado exacto de cada comando

| Comando | Resultado |
|---|---|
| `agora-deep-link.test.ts` | 35 de 35 verdes (14 rechazadas, 3 aceptadas, `parseAgoraDeepLink` con 13 entradas inválidas) |
| `push-destination.test.ts` + `push-tap.test.ts` (sin modificar) | RED: 1 caso rojo antes de tocar el boot; después los tres archivos (con `agora-deep-link.test.ts`) 68 de 68 verdes |
| `src/modules/agora` + `empeza-aca-content.test.ts` | 5 archivos, 126 de 126 verdes |
| Suite completa (`--exclude test/level-display.test.ts`) | **172 archivos, 3283 tests verdes** (antes 3233) |
| `vue-tsc` por pares (tras cada tarea) | IGUAL a "Pares de la app" (diff vacío, 11 pares, 20 errores) |
| eslint (los archivos tocados y `src/modules/agora`) | 0 |
| prettier | limpio en lo tocado (`--check` marca `src/boot/sentry.ts`, que NO se tocó: ya venía así) |
| SCSS `220-scss-check.cjs` | `OK` en `AgoraPage.vue` y `OlimpoPanel.vue` |
| `grep ': any\|as any'` en `agora-deep-link.ts` | 0 |
| `git diff` del plan contra `nav-tabs.ts`, `MainLayout.vue`, `NotificationsPage.vue`, `el-templo-api/`, `el-templo-admin/` | vacío |

## Mutaciones (copia al scratchpad antes, `cmp` después)

| # | Mutación | Resultado |
|---|---|---|
| (a) | `isAgoraPushRoute`: sin el ancla `$` del final | **mordió**: 11 rojos (`/agora/`, las de parámetro de más, `#x`, `..`, `/agoraX`, la de salto de línea y las de otro orden o valor) |
| (b) | `resolveTapRoute`: el paso de Ágora DESPUÉS del destino de sección | **mordió**: 1 rojo ("el aviso del lunes con destino mi_templo y la ruta de Ágora → la ruta") |
| (c) | página: borrar el `router.replace` que limpia la query al montar | **mordió**: 1 rojo ("limpia la dirección con router.replace y query: {} solo si la query traía algo") |
| (d) | panel: una segunda `loadOlimpo()` sin argumentos además de la de `initial` | **mordió**: 1 rojo ("hay UNA sola llamada de carga inicial al montar") |
| (e) extra | `watch` de la query: pedir solo `period` y `scope` (sin `table`) | **mordió**: 1 rojo |

Todas restauradas con `cmp`; `git status --short` limpio antes de este documento.

## Desviaciones y decisiones

1. **`focusTitle()` ahora usa `focus({ preventScroll: true })`** (el plan no lo pedía). El `focus()` normal del navegador desplaza la pantalla de golpe y pelea con el `scrollIntoView` suave de la página, que es quien baja. Cambio mínimo en `OlimpoPanel.vue`, con test.
2. **Cómo se espera "a que cargue" (el plan lo deja a elección):** la página tiene `isOlimpoSettled()` (sin primera respuesta: solo si falló; con cartel (`selection === null`): ya está; con lista: la entrada de la combinación no está en `loading`) y `olimpoSettled()` (promesa con un `watch` de una sola vez). Un `watch` pendiente se corta al desmontar la página y se reemplaza si llega otro aviso. Sin medir nada: después `await nextTick()`, `getElementById('agora-olimpo').scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })` y `focusTitle()`.
3. **Orden de los hijos:** el `onMounted` del panel (hijo) corre antes que el de la página, así que la carga con `initial` ya salió cuando la página llama `applyDeepLinkLanding()`; el `resetOlimpo()` del panel no pisa la carga del aviso. Cubierto por el caso "se aplica desde el onMounted de la página".
4. **Query inválida al montar:** se limpia igual (el plan: `Object.keys(route.query).length > 0`); el `watch` de `route.query` solo actúa si `parseAgoraDeepLink` acepta, y el `replace` que limpia la query lo dispara con query `{}` (que `parseAgoraDeepLink` rechaza): no hay bucle.
5. **Orden RED/GREEN:** el RED se comprobó en la Task 1 (1 rojo antes de tocar el boot) y en la Task 2 (3 casos ya rojos por texto cambiado, los demás se escribieron junto con el código). Las mutaciones (a) a (e) mordieron a la primera.
6. **Tests existentes que se actualizaron (cambio de contrato, no de comportamiento previo):** `olimpo-panel-source` ("al montar reinicia y pide" ahora exige `loadOlimpo(props.initial ?? undefined)` y la plantilla de la página `:initial="olimpoInitial"`) y `empeza-aca-content` (de 4 a 5 puntos; el caso que prohibía el punto Ágora se invirtió y la palabra prohibida se arma por partes).
7. **Texto de la guía:** `' — el Olimpo de la semana y los encuentros de la comunidad.'` [BORRADOR], tal cual la Propuesta 21. El comentario de cabecera de `empeza-aca-content.ts` suma la línea de la revisión de la fase 221.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo. T-221-76: regex exacta y anclada, 14 direcciones rechazadas, mutación (a). T-221-77: solo `sedes=todas`; el servidor valida la sede igual (403). T-221-78: la query se limpia (mutación (c)). T-221-79: la app solo elige qué pedir; el cartel lo decide el servidor (`isOlimpoSettled` trata `selection === null` como cartel). T-221-80: sin `getBoundingClientRect`, `offsetTop`, `scrollTop =` ni `window.scrollTo(` (caso de fuente).

## Para el orquestador

- `resolveTapRoute` (paso 2) deja pasar `/encuentros/<n>` y las dos formas de Ágora; `NotificationsPage.vue` y `decideTapNavigation` no cambiaron y lo heredan.
- El aviso con la app cerrada y sin sesión guarda la ruta pendiente entera (`/agora?semana=pasada&sedes=todas`) y la usa después de iniciar sesión: el paso por el login no se probó con un teléfono (ver UAT).
- No quedan funciones del contrato del 221-EJECUTORES sin crear en la app: `isAgoraPushRoute`, `AGORA_NOTICE_TABLE`, `parseAgoraDeepLink`, `shouldMarkAgoraSeen`, `agoraDotLabel`.

## Para el UAT

1. **Sin esperar al lunes:** con sesión iniciada, abrir en el navegador `/agora?semana=pasada&sedes=todas`: Ágora abre con "Semana pasada", "Aura de la semana" y "Todas las sedes" elegidas, baja al título "Olimpo" y la barra de direcciones queda en `/agora`. Volver a otra pantalla y entrar de nuevo a Ágora no repite el salto y arranca en "Esta semana".
2. **Estando ya en Ágora** con "Aura del mes" elegida, abrir otra vez esa dirección (o tocar el aviso): cambia a "Aura de la semana", semana pasada, todas las sedes, y baja de nuevo.
3. **Direcciones raras:** `/agora?semana=pasada` o `/agora?semana=pasada&sedes=todas&x=1` abren Ágora normal (en el navegador la app las deja entrar a `/agora` y limpia la query; solo la notificación las filtra con `isAgoraPushRoute`).
4. **Con "reducir movimiento" activado** en el sistema: baja de golpe, sin animación.
5. **Alumno oculto, menor o sin plan:** abre Ágora, baja hasta "Olimpo" y se ve su cartel, sin lista.
6. **Notificación real (teléfono, app 1.9.x vs nueva):** la app nueva abre Ágora como en el punto 1, y la vieja abre Mi Templo. Con la app cerrada y sin sesión, iniciar sesión y verificar que cae en Ágora con la semana pasada. Los otros avisos (encuentros, secciones, WhatsApp de ventas) abren lo mismo que antes.
7. **Guía:** en Empezá acá, "Todo en tu bolsillo" muestra cinco puntos y el cuarto, "Ágora", dice "el Olimpo de la semana y los encuentros de la comunidad." antes de Oráculo.

## Self-Check: PASSED

- Existen los 2 archivos nuevos y los 8 modificados; commits `7d3ac6a4d` y `f81cd8e7f` en `feat/comunidad-2-app`.
- Las cinco mutaciones restauradas con `cmp`; `git status --short` sin cambios pendientes antes de este documento.
