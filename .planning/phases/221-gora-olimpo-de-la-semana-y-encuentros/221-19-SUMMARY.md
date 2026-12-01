---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 19
subsystem: app
tags: [agora, nav-tabs, punto, consentimiento, visto]
requires: [221-14, 221-16, 221-18]
provides:
  - "navTabDot('agora'): punto por encuentros nuevos sin ver; ENCUENTROS_PATH marca el botón Ágora"
  - "agoraDotLabel(n) en agora-copy.ts; shouldMarkAgoraSeen(input) en agora-view.ts"
  - "MainLayout: pide el conteo con gate 'clear' (watch y vuelta a primer plano) y hace agoraStore.reset() al cerrar sesión"
  - "AgoraPage: marca visto una vez por entrada"
key-files:
  modified:
    - el-templo-app/src/utils/nav-tabs.ts
    - el-templo-app/src/utils/agora-view.ts
    - el-templo-app/src/constants/agora-copy.ts
    - el-templo-app/src/layouts/MainLayout.vue
    - el-templo-app/src/modules/agora/pages/AgoraPage.vue
    - el-templo-app/src/utils/__tests__/nav-tabs.test.ts
    - el-templo-app/src/utils/__tests__/agora-view.test.ts
    - el-templo-app/src/constants/__tests__/agora-copy.test.ts
    - el-templo-app/src/layouts/__tests__/main-layout-source.test.ts
    - el-templo-app/src/modules/agora/components/__tests__/agora-encuentros-source.test.ts
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 19: punto de aviso del botón Ágora y marca de "visto" Summary

El botón Ágora lleva punto cuando hay un encuentro nuevo del país sin ver (el número sale del servidor), el punto no se dibuja estando en `/agora`, la página `/encuentros/:id` marca Ágora en la barra, y la página de Ágora marca "visto" una vez por entrada. Copia de trabajo: `/home/franco/projects/et-comunidad-2-app` (rama `feat/comunidad-2-app`, comprobada con `pwd` y `git rev-parse --abbrev-ref HEAD` antes de escribir y de cada commit). No se tocó `/home/franco/projects/et-comunidad-2`.

## Commits

| Hash | Título |
|---|---|
| `caa17b6af` | feat(221-19): el botón Ágora lleva punto por encuentros nuevos y se marca en la página de un encuentro |
| `6dc9a4fc6` | feat(221-19): Ágora pide el conteo de encuentros nuevos y lo apaga al entrar |
| (este documento) | docs(221-19): resumen del plan |

## Comprobado al empezar

Existen `useAgoraStore` con `unseenCount`, `refreshUnseenCount()`, `markSeen()`, `upcomingStatus` y `reset()` (SUMMARY 14); `AgoraPage.vue` carga encuentros al montar y tiene `<OlimpoPanel ref="olimpoPanel" />` (SUMMARY 16 y 18); `EncuentroCard` ya dibuja "Nuevo" con `isNew`. Árbol limpio, HEAD de partida `085731990`.

## Resultado exacto de cada comando

| Comando | Resultado |
|---|---|
| `nav-tabs.test.ts` | 82 de 82 verdes |
| `agora-view.test.ts` | 29 de 29 verdes |
| `agora-copy.test.ts` | 63 de 63 verdes (incluye "toda clave se usa" con `agoraDotLabel`) |
| `main-layout-source.test.ts` | 28 de 28 verdes |
| `agora-encuentros-source.test.ts` (+ `src/modules/agora` y `src/layouts`) | 5 archivos, 136 de 136 verdes |
| RED de la Task 2 | 3 casos del layout y 2 de la página rojos antes de implementar |
| Suite completa (`--exclude test/level-display.test.ts`) | **171 archivos, 3233 tests verdes** (antes 3203) |
| `vue-tsc` por pares (tras cada tarea) | IGUAL a "Pares de la app" (diff vacío, 11 pares, 20 errores) |
| eslint (`src/constants`, `src/utils` tocados, `src/layouts`, `src/modules/agora`) | 0 |
| prettier `--check` | limpio |
| SCSS `220-scss-check.cjs` | `OK` en `MainLayout.vue` y `AgoraPage.vue` |
| `git diff -U0` de `MainLayout.vue` | todos los hunks en el `<script>` (líneas 344+); la plantilla no cambió |

Los tests de `intro-auto-open`, `nav-tabs` (casos de Oráculo y Mi Templo) y los de Oráculo siguen verdes dentro de la suite.

## Mutaciones (copia al scratchpad antes, `cmp` después)

| # | Mutación | Resultado |
|---|---|---|
| (a) | `nav-tabs.ts`: quitar `!pathIsUnder(path, AGORA_PATH)` del punto | **mordió**: 2 rojos ("estando en /agora" y "/agora/algo no se dibuja") |
| (b) | `match: [AGORA_PATH]` (sin `ENCUENTROS_PATH`) | **mordió**: 3 rojos (`/encuentros`, `/encuentros/5`, `/encuentros/12`) |
| (c) | layout: mover `refreshUnseenCount()` del watch de `gate` al de `isAuthenticated` | **mordió**: 2 rojos |
| (d) | página: `store.markSeen()` al montar sin condición | **mordió**: 1 rojo ("marca visto solo cuando shouldMarkAgoraSeen lo permite...") |
| (e) | `onVisibilityChange`: llamar siempre, sin `consentStore.gate === 'clear'` | **mordió**: 1 rojo |
| (f) extra | página: pasar `upcomingStatus` sin la guarda `listFresh` | **mordió**: 1 rojo |

Todas restauradas y comprobadas con `cmp`; `git status --short` limpio antes de este documento.

## Desviaciones y decisiones

1. **Guarda `listFresh` en `AgoraPage.vue` (no está en el plan; Rule 1, carrera).** El store conserva `upcoming` y `upcomingStatus` entre visitas y decisión 3 del plan 14 hace que un refresco con datos ya en `'ok'` NO pase por `'loading'`. Con el `watch` literal del plan (`{ immediate: true }` sobre estado y gate), a partir de la segunda entrada `upcomingStatus` ya vale `'ok'` al montar y `markSeen()` saldría ANTES de que el servidor responda `GET /upcoming`; el servidor calcula `isNew` con `agora_seen_at`, así que las tarjetas perderían su "Nuevo" (o dependería de la carrera entre los dos pedidos). Fix: `listFresh` (ref local) se vuelve `true` cuando el `loadUpcoming()` de ESTA entrada devuelve `'ok'`; el `watch` suma `listFresh` como tercera fuente y le pasa a `shouldMarkAgoraSeen` `upcomingStatus: fresh ? upcomingStatus : 'loading'`. `shouldMarkAgoraSeen` y sus tests quedan como pide el plan. Cubierto por un test de fuente y la mutación (f).
2. **`dotLabel` vs `agoraDotLabel`.** El UI-SPEC lo llama `dotLabel(n)`; se usó `agoraDotLabel(n)` como pide el plan y para no chocar con otros nombres de `agora-copy.ts`. Textos tal cual el UI-SPEC [BORRADOR].
3. **Casos del test existente cambiados:** `['/encuentros/12', null]` pasó a `'agora'` (Propuesta 15 / DP-23) y `it.each(['agora','entrenar','reservas'])('nunca lleva punto (D-16)')` quedó como `['entrenar','reservas']` (más el caso con `agoraUnseen: 5`).
4. **Orden RED/GREEN.** En la Task 1 el código se escribió junto con los tests (RED comprobado solo en la Task 2); compensado por las mutaciones (a) y (b), que mordieron a la primera.
5. **Prueba "El Olimpo no prende el punto"**: se afirma listando las claves de `baseInput` (`agoraUnseen`, `evaluationEligible`, `notices`, `path`): ningún dato del Olimpo entra a la barra.
6. **T-221-75 (aceptado):** si `POST /seen` falla, el conteo local no se pone en 0 (lo decide `markSeen` del store, plan 14) y se reintenta la próxima entrada; `marked` solo vive mientras la página está montada.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo. T-221-72: `shouldMarkAgoraSeen` + `listFresh` + test de fuente + mutaciones (d) y (f). T-221-73: `agoraStore.reset()` en la rama de logout (caso de fuente). T-221-74: el conteo solo se pide con `gate === 'clear'`, también al volver de segundo plano (mutaciones (c) y (e)).

## Para el orquestador

- `nav-tabs.ts` exporta `ENCUENTROS_PATH = '/encuentros'`; `NavTabsInput` suma `agoraUnseen: number`; `buildNavTabs` es la única entrada y `MainLayout.vue` la llama con `agoraStore.unseenCount`.
- `AgoraPage.vue` ahora tiene `consentStore`, `marked`, `listFresh` y un `watch([() => store.upcomingStatus, () => consentStore.gate, listFresh], ..., { immediate: true })`. `onMounted` es `store.loadUpcoming().then(...)` + `store.loadPast()`. El plan 20 no debe tocar nada de eso; agrega su lectura de la query aparte.
- `OlimpoPanel` hace `resetOlimpo()` y `loadOlimpo()` al montar: cualquier carga que venga del aviso va DESPUÉS de que el panel monte (plan 20).

## Para el UAT

1. Con la app ya abierta, publicar un encuentro desde el panel, mandar la app a segundo plano y volver: el botón Ágora tiene el punto (lector de pantalla: "Novedad: encuentro nuevo" o "Novedades: N encuentros nuevos").
2. Entrar a Ágora: el punto desaparece; las tarjetas nuevas dicen "Nuevo". Salir y volver a entrar: ya no dicen "Nuevo" y no hay punto. Volver a entrar una segunda vez en la misma sesión también debe conservar el "Nuevo" de la primera entrada (guarda `listFresh`).
3. Abrir la página de un encuentro (`/encuentros/:id`): el botón Ágora aparece marcado y, si hay nuevos, con punto.
4. Con un pop-up de consentimiento pendiente: no hay punto hasta responderlo, y entrar a Ágora no apaga nada hasta que el consentimiento esté resuelto.
5. Con la red cortada al entrar a Ágora: no se marca visto (el punto sigue).
6. Cerrar sesión y entrar con otro socio: no queda el punto del anterior. El punto de Oráculo y el de Mi Templo no cambian; Entrenar y Reservas siguen sin punto. El Olimpo (el lunes, cambiar de puesto) no prende nada.

## Self-Check: PASSED

- Existen en `feat/comunidad-2-app` los commits `caa17b6af` y `6dc9a4fc6`; los 10 archivos de `files_modified` fueron tocados.
- Las seis mutaciones restauradas con `cmp`; `git status --short` sin cambios pendientes antes de este documento.
